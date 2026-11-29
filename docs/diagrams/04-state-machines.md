# 04 — Máy Trạng thái Nghiệp vụ (State Machines)

## 1. `LabOrder` (`bkg_lab_orders.status`)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT
    PENDING_PAYMENT --> PAID_WAITING_FILM : PaymentSucceededEvent
    PENDING_PAYMENT --> CANCELLED : UnpaidOrderAutoCancelScheduler / Customer hủy
    PAID_WAITING_FILM --> IN_DELIVERY_TO_LAB : FilmBagPickedUpEvent
    PAID_WAITING_FILM --> IN_LAB_PROCESSING : FilmBagDeliveredToLab / Roll CHECKED_IN
    PAID_WAITING_FILM --> CANCELLED : Customer hủy / Lab từ chối (full refund)
    IN_DELIVERY_TO_LAB --> IN_LAB_PROCESSING : FilmBagDeliveredToLab / Roll CHECKED_IN
    IN_LAB_PROCESSING --> SCAN_DELIVERED : Toàn bộ cuộn COMPLETED / BLANK_ROLL_DETECTED
    IN_LAB_PROCESSING --> DISPUTED : Mở tranh chấp
    SCAN_DELIVERED --> DISPUTED : Mở tranh chấp
```

---

## 2. `FilmRoll` (`RollKanbanService.ALLOWED_TRANSITIONS`)

```mermaid
stateDiagram-v2
    [*] --> AWAITING_CHECKIN
    AWAITING_CHECKIN --> CHECKED_IN : Quét QR Check-in (tính slaDeadlineAt)
    CHECKED_IN --> DEVELOPING
    CHECKED_IN --> CANCELLED
    DEVELOPING --> WASHING_DRYING
    DEVELOPING --> BLANK_ROLL_DETECTED : Báo cuộn trắng (hoàn phí scan)
    WASHING_DRYING --> SCANNING
    WASHING_DRYING --> BLANK_ROLL_DETECTED
    WASHING_DRYING --> COMPLETED : Chỉ tráng, không scan
    SCANNING --> POST_PROCESSING_QC : Confirm Scan Batch
    SCANNING --> BLANK_ROLL_DETECTED
    POST_PROCESSING_QC --> COMPLETED
    BLANK_ROLL_DETECTED --> NEGATIVE_RETURNED
    BLANK_ROLL_DETECTED --> COMPLETED
    COMPLETED --> NEGATIVE_RETURNED
```

---

## 3. `MarketOrderStatus` (`mkt_orders.status`)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT
    PENDING_PAYMENT --> ESCROW_HELD_AWAITING_SHIP : PaymentSucceededEvent
    PENDING_PAYMENT --> CANCELLED : Hết hạn / Hủy
    ESCROW_HELD_AWAITING_SHIP --> SHIPPED : Seller đóng gói & giao hàng
    SHIPPED --> DELIVERED_INSPECTING : MarketParcelDeliveredEvent (+72h kiểm tra)
    DELIVERED_INSPECTING --> COMPLETED : Buyer xác nhận / Auto-release Escrow
    DELIVERED_INSPECTING --> DISPUTED : Buyer mở khiếu nại
    SHIPPED --> DISPUTED : Mở khiếu nại
    ESCROW_HELD_AWAITING_SHIP --> DISPUTED : Mở khiếu nại
    DISPUTED --> COMPLETED : Admin phán quyết RELEASE_SELLER / SPLIT
    DISPUTED --> REFUNDED : Admin phán quyết REFUND_BUYER
```

---

## 4. `DeliveryTaskStatus` (`DeliveryStateMachineValidator`)

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> ASSIGNING_DRIVER
    CREATED --> CANCELLED
    CREATED --> DLV_CANCELLED
    ASSIGNING_DRIVER --> DRIVER_ASSIGNED : Shipper nhận / Webhook
    ASSIGNING_DRIVER --> TIMEOUT_FAILED : DeliveryTimeoutScheduler
    ASSIGNING_DRIVER --> CANCELLED
    ASSIGNING_DRIVER --> DLV_CANCELLED
    TIMEOUT_FAILED --> ASSIGNING_DRIVER : Điều phối lại
    TIMEOUT_FAILED --> CANCELLED
    TIMEOUT_FAILED --> DLV_CANCELLED
    DRIVER_ASSIGNED --> PICKED_UP
    DRIVER_ASSIGNED --> DELIVERY_FAILED
    DRIVER_ASSIGNED --> CANCELLED
    DRIVER_ASSIGNED --> DLV_CANCELLED
    PICKED_UP --> IN_TRANSIT
    PICKED_UP --> DELIVERED
    PICKED_UP --> DELIVERY_FAILED
    IN_TRANSIT --> DELIVERED
    IN_TRANSIT --> DELIVERY_FAILED
    DELIVERY_FAILED --> RETURNED_TO_SENDER
```

---

## 5. `EscrowStatus` (`pay_escrow_holds.status`)

```mermaid
stateDiagram-v2
    [*] --> HELD : ESCROW_IN (VNPay IPN / Ví)
    HELD --> PARTIALLY_REFUNDED : Hoàn phí scan cuộn trắng
    HELD --> RELEASED_TO_PAYEE : Hoàn tất đơn / EscrowAutoReleaseScheduler
    HELD --> REFUNDED_TO_PAYER : Hủy đơn đã thanh toán
    HELD --> FROZEN_BY_DISPUTE : Mở tranh chấp
    PARTIALLY_REFUNDED --> RELEASED_TO_PAYEE
    PARTIALLY_REFUNDED --> FROZEN_BY_DISPUTE
    FROZEN_BY_DISPUTE --> RELEASED_TO_PAYEE : Phán quyết RELEASE_SELLER
    FROZEN_BY_DISPUTE --> REFUNDED_TO_PAYER : Phán quyết REFUND_BUYER
    FROZEN_BY_DISPUTE --> SPLIT_SETTLED : Phán quyết SPLIT
```

---

## 6. `DisputeStatus` (`adm_disputes.status`)

```mermaid
stateDiagram-v2
    [*] --> OPENED
    OPENED --> AWAITING_RESPONDENT_EVIDENCE
    OPENED --> UNDER_ADMIN_REVIEW
    AWAITING_RESPONDENT_EVIDENCE --> UNDER_ADMIN_REVIEW
    UNDER_ADMIN_REVIEW --> RESOLVED_REFUND_BUYER
    UNDER_ADMIN_REVIEW --> RESOLVED_RELEASE_SELLER
    UNDER_ADMIN_REVIEW --> RESOLVED_SPLIT
```
