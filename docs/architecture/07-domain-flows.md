# 07 — Domain Flows & State Machines

Tài liệu này tổng hợp các luồng nghiệp vụ xuyên module và các máy trạng thái **theo đúng code hiện chạy**.

## 1. Luồng đặt tráng/scan Film → Xử lý Lab → Kho ảnh số

```mermaid
sequenceDiagram
    actor C as Customer
    participant BKG as booking
    participant FL as filmlab
    participant PAY as payment
    participant VNP as VNPay
    participant WFL as labworkflow
    participant S3 as MinIO / S3
    participant ARC as digitalarchive
    participant AI as aiassistant

    C->>BKG: POST /api/v1/bookings/orders
    BKG->>FL: reserveCapacity(labId, processType, qty)
    BKG-->>C: LabOrder (PENDING_PAYMENT)

    C->>PAY: POST /api/v1/payments/checkout-url (VNPAY | WALLET)
    alt Thanh toán VNPay
        PAY-->>C: checkoutUrl
        C->>VNP: Thanh toán -> redirect + IPN
        VNP->>PAY: GET /webhooks/payment/vnpay-ipn
    end
    PAY->>PAY: Ghi Sổ cái ESCROW_IN + tạo EscrowHold (HELD)
    PAY->>BKG: PaymentSucceededEvent (đồng bộ @EventListener)
    BKG->>BKG: LabOrder -> PAID_WAITING_FILM
    BKG->>WFL: initializeRollsForOrder -> tạo FilmRoll (AWAITING_CHECKIN)

    Note over C,WFL: Lab nhận cuộn & xử lý Kanban
    WFL->>WFL: Quét QR check-in -> CHECKED_IN -> DEVELOPING -> WASHING_DRYING -> SCANNING
    WFL-->>BKG: FilmRollStatusChangedEvent (CHECKED_IN -> Order IN_LAB_PROCESSING)

    opt Phát hiện cuộn trắng (Blank Roll)
        WFL->>BKG: BlankRollDetectedEvent
        BKG->>PAY: partialRefundBlankRoll -> hoàn phí scan vào ví Customer
    end

    WFL->>S3: Initiate batch -> Presigned PUT URLs (private/tenants/...)
    WFL->>WFL: Confirm batch -> sinh thumb/web WebP, Roll -> POST_PROCESSING_QC
    WFL->>ARC: RollScanUploadedEvent (@EventListener)
    ARC->>ARC: Tạo ArchiveRoll (raw_expires_at = +30d) + ArchiveFrame
    ARC->>S3: Sinh Contact Sheet (contact_sheet.jpg)
    ARC--)AI: ArchiveRollCreatedEvent (@ApplicationModuleListener)
    AI->>AI: Stage 1 Classical CV -> (nếu < 75đ, tối đa 3 frame) Stage 2 Vision LLM
    AI->>ARC: updateFrameQuality(qcStatus, score)
```

> **Khoảng trống cần biết:** `LabOrderService` có tính phí ship (`deliveryFeeVnd`), và `BookingPaymentAndDeliveryListener` có lắng nghe `FilmBagPickedUpEvent` / `FilmBagDeliveredToLabEvent`, nhưng trong code `booking` **chưa có chỗ nào gọi `DeliveryFacade.createDeliveryTask`** (chỉ `marketplace` mới gọi). Xem [10](./10-known-gaps.md).

### Vòng đời `LabOrder` (`bkg_lab_orders.status`, kiểu `String`)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT
    PENDING_PAYMENT --> PAID_WAITING_FILM : PaymentSucceededEvent
    PENDING_PAYMENT --> CANCELLED : Quá hạn 15p / Customer huỷ
    PAID_WAITING_FILM --> IN_DELIVERY_TO_LAB : FilmBagPickedUpEvent
    PAID_WAITING_FILM --> IN_LAB_PROCESSING : FilmBagDeliveredToLab / CHECKED_IN
    PAID_WAITING_FILM --> CANCELLED : Customer huỷ / Lab từ chối (full refund)
    IN_DELIVERY_TO_LAB --> IN_LAB_PROCESSING : FilmBagDeliveredToLab / CHECKED_IN
    IN_LAB_PROCESSING --> SCAN_DELIVERED : Tất cả cuộn COMPLETED / BLANK_ROLL_DETECTED
    IN_LAB_PROCESSING --> DISPUTED : Mở tranh chấp
```

### Vòng đời `FilmRoll` (`RollKanbanService`, kiểu `String`)

```mermaid
stateDiagram-v2
    [*] --> AWAITING_CHECKIN
    AWAITING_CHECKIN --> CHECKED_IN : Quét QR Check-in
    CHECKED_IN --> DEVELOPING
    CHECKED_IN --> CANCELLED
    DEVELOPING --> WASHING_DRYING
    DEVELOPING --> BLANK_ROLL_DETECTED : Báo cuộn trắng (hoàn phí scan)
    WASHING_DRYING --> SCANNING
    WASHING_DRYING --> BLANK_ROLL_DETECTED
    WASHING_DRYING --> COMPLETED : Chỉ tráng, không scan
    SCANNING --> POST_PROCESSING_QC : Confirm batch upload
    SCANNING --> BLANK_ROLL_DETECTED
    POST_PROCESSING_QC --> COMPLETED
    BLANK_ROLL_DETECTED --> NEGATIVE_RETURNED
    BLANK_ROLL_DETECTED --> COMPLETED
    COMPLETED --> NEGATIVE_RETURNED
```

## 2. Luồng Chợ máy ảnh C2C (Offer / Swap / Escrow / Giao nhận / Tranh chấp)

```mermaid
sequenceDiagram
    actor B as Buyer
    actor S as Seller
    participant MKT as marketplace
    participant MSG as messaging
    participant PAY as payment
    participant DLV as delivery
    participant ADM as admin

    opt Thương lượng giá hoặc Đổi máy bù tiền (Swap)
        B->>MKT: Gửi Offer (PRICE / SWAP / SWAP_WITH_CASH)
        MKT->>MSG: getOrCreateConversation + sendOfferCardMessage (OFFER_CARD)
        S->>MKT: Chấp nhận Offer (OfferStatus -> ACCEPTED)
    end

    B->>MKT: Tạo đơn MarketplaceOrder (PENDING_PAYMENT)
    MKT->>MKT: Khoá tin đăng (ListingStatus -> RESERVED)
    B->>PAY: Checkout VNPay / Ví
    PAY--)MKT: PaymentSucceededEvent (@ApplicationModuleListener)
    MKT->>MKT: Order -> ESCROW_HELD_AWAITING_SHIP

    S->>MKT: Xác nhận giao hàng
    MKT->>DLV: createDeliveryTask (C2C_SHIPPING)
    DLV-->>MKT: MarketParcelDeliveredEvent -> Order DELIVERED_INSPECTING

    alt Buyer xác nhận nhận hàng hoặc hết hạn Escrow
        B->>MKT: Confirm received (hoặc EscrowAutoReleaseScheduler)
        MKT->>PAY: releaseEscrow -> trừ hoa hồng (PlatformConfig), cộng ví Seller
        MKT->>MKT: Order -> COMPLETED, Listing -> SOLD
    else Buyer mở tranh chấp (DISPUTE)
        B->>ADM: POST /api/v1/disputes
        ADM->>PAY: freezeForDispute (Escrow -> FROZEN_BY_DISPUTE)
        ADM->>MKT: markOrderDisputed (Order -> DISPUTED)
        Note over B,ADM: Hai bên nộp bằng chứng (DisputeEvidence)
        ADM->>ADM: Phán quyết (hoàn tiền / nhả tiền / chia tiền)
        ADM->>PAY: fullRefund / release / resolveDisputeSplit
        ADM->>MKT: resolveOrderDispute (REFUNDED / COMPLETED)
    end
```

### Vòng đời `MarketplaceOrder` & `DeliveryTask`

- **`MarketOrderStatus`:** `PENDING_PAYMENT` → `ESCROW_HELD_AWAITING_SHIP` → `SHIPPED` → `DELIVERED_INSPECTING` → `COMPLETED` | `DISPUTED` → `REFUNDED` (hoặc `CANCELLED`).
- **`DeliveryTaskStatus` (`DeliveryStateMachineValidator`):**
  `CREATED` → `ASSIGNING_DRIVER` → `DRIVER_ASSIGNED` → `PICKED_UP` → `IN_TRANSIT` → `DELIVERED`
  (nhánh lỗi: `ASSIGNING_DRIVER` → `TIMEOUT_FAILED` → retry `ASSIGNING_DRIVER` hoặc huỷ; `PICKED_UP/IN_TRANSIT/DRIVER_ASSIGNED` → `DELIVERY_FAILED` → `RETURNED_TO_SENDER`).

## 3. Sổ cái kép & Ký quỹ (`payment`)

- **Loại ví (`WalletType`):** `USER_WALLET`, `LAB_WALLET`, `SYSTEM_ESCROW`, `SYSTEM_REVENUE`.
- **Khoá chống deadlock:** `WalletLedgerService.lockWalletsInOrder` sắp xếp `walletIds` theo thứ tự trước khi `SELECT ... FOR UPDATE`.
- **Loại bút toán (`LedgerEntryType`):** `ESCROW_IN`, `ESCROW_RELEASE`, `PLATFORM_FEE`, `BLANK_ROLL_REFUND`, `FULL_REFUND`, `PAYOUT_LOCK`, `PAYOUT_SETTLE`. Mỗi giao dịch ghi các cặp chân `DEBIT`/`CREDIT` cân bằng vào bảng bất biến `pay_wallet_ledger_entries`.
- **Trạng thái Escrow (`EscrowStatus`):** `HELD` → `PARTIALLY_REFUNDED` | `RELEASED_TO_PAYEE` | `REFUNDED_TO_PAYER` | `FROZEN_BY_DISPUTE` → `SPLIT_SETTLED` / `RELEASED_TO_PAYEE` / `REFUNDED_TO_PAYER`.
- **Chi trả (Payout):** Seller/Lab tạo `PayoutRequest` (`PAYOUT_LOCK` khoá số dư khả dụng) → Admin duyệt (`PAYOUT_SETTLE` / `COMPLETED` hoặc từ chối hoàn khoá). Có API đối soát sổ cái (`reconcileLedger`).

## 4. Onboarding Lab & Expert + Cộng đồng (`iam`, `filmlab`, `community`, `admin`)

1. User nộp `RoleApplication` (`LAB_OWNER` | `EXPERT` | `DELIVERY_PARTNER`) → phát `RoleApplicationSubmittedEvent` → `admin` tạo `ModerationTicket`.
2. Admin duyệt:
   - Cấp role qua `IamFacade.grantRole`.
   - Nếu là `LAB_OWNER`: gọi `FilmLabFacade.provisionLabFromApprovedApplication` tạo `Lab` + `LabMember` (sau đó duyệt mở Lab qua `approveLabOpening` phát `FilmLabCreatedEvent` → `search` lập chỉ mục ES + `aiassistant` tạo embedding).
3. `Expert` đăng bài (`ExpertArticle`: `DRAFT` → `PUBLISHED` / `RETRACTED`). Khi bài xuất bản đạt chuẩn RAG, phát `ArticleApprovedForRagEvent` → `aiassistant` tự băm chunk & nhúng vector vào `ai_knowledge_chunks` (hoặc xoá khi `ArticleRetractedEvent`).
4. `Expert` mở `Workshop` (`DRAFT` → `OPEN` → `FULL` / `COMPLETED` / `CANCELLED`); người dùng đăng ký & thanh toán (`WORKSHOP_TICKET`) → `WorkshopTicketPaymentListener` xác nhận vé (`CONFIRMED`) và sinh mã QR điểm danh.
