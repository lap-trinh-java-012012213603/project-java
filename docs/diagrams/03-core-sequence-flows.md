# 03 — Sơ đồ Tuần tự Các Luồng Nghiệp vụ Chính

## 1. Xác thực, Xoay vòng Refresh Token & Axios Single-Flight Mutex

```mermaid
sequenceDiagram
    actor U as Client / Browser
    participant AX as httpClient (Axios)
    participant FIL as JwtAuthenticationFilter
    participant AUTH as AuthController / AuthService
    participant FAM as RefreshTokenFamilyService
    participant DB as iam_refresh_tokens
    participant RD as Redis

    U->>AX: Request API (Access Token AT1 hết hạn)
    AX->>FIL: GET /api/... (Bearer AT1)
    FIL-->>AX: 401 AUTH_403
    Note over AX: Giữ các request 401 đồng thời vào failedQueue
    AX->>AUTH: POST /api/v1/auth/refresh (R1 + Idempotency-Key)
    AUTH->>FAM: validateAndRotate(R1)
    FAM->>DB: SELECT ... FOR UPDATE (SHA-256 R1)
    alt R1 hợp lệ chưa bị thu hồi
        FAM->>DB: UPDATE R1.revoked_at = now
        FAM->>DB: INSERT R2 (cùng token_family_id)
        AUTH-->>AX: AT2 + R2
        AX->>AX: Cập nhật useAuthStore + replay failedQueue với AT2
    else R1 đã revoked (Reuse Detection)
        FAM->>DB: Thu hồi toàn bộ token cùng token_family_id
        FAM->>RD: SET auth:user_revoked_after:{userId} (TTL 15m)
        AUTH-->>AX: 401 AUTH_404
        AX->>U: logout() + redirect /auth/login
    end
```

---

## 2. Đặt đơn Lab → Thanh toán VNPay → Kanban → Batch S3 → Archive & AI QC

```mermaid
sequenceDiagram
    actor C as Customer
    actor L as Lab Staff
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
    BKG-->>C: 201 LabOrder (PENDING_PAYMENT)

    C->>PAY: POST /api/v1/payments/checkout-url (VNPAY)
    PAY-->>C: checkoutUrl
    C->>VNP: Thanh toán -> redirect callback
    VNP->>PAY: GET /api/v1/webhooks/payment/vnpay-ipn
    PAY->>PAY: Verify HMAC-SHA512 -> Ledger ESCROW_IN + EscrowHold (HELD)
    PAY->>BKG: PaymentSucceededEvent (@EventListener đồng bộ)
    BKG->>WFL: initializeRollsForOrder -> FilmRoll (AWAITING_CHECKIN)

    L->>WFL: POST .../rolls/qr-checkin
    WFL-->>C: STOMP /topic/orders/{orderId}/rolls (CHECKED_IN)
    L->>WFL: PATCH .../status (DEVELOPING -> WASHING_DRYING -> SCANNING)

    opt Phát hiện cuộn trắng (Blank Roll)
        L->>WFL: POST .../blank-roll
        WFL->>BKG: BlankRollDetectedEvent
        BKG->>PAY: partialRefundBlankRoll -> ví Customer
    end

    L->>WFL: POST .../scan-batches/presign
    WFL-->>L: Presigned PUT URLs (private/tenants/...)
    L->>S3: PUT từng file ảnh gốc trực tiếp
    L->>WFL: POST .../scan-batches/{batchId}/confirm
    WFL->>S3: Tải gốc -> Thumbnailator sinh WebP preview/thumb
    WFL->>ARC: RollScanUploadedEvent (@EventListener)
    ARC->>ARC: Tạo ArchiveRoll (+30d raw_expires_at) & ArchiveFrame
    ARC->>S3: Upload contact_sheet.jpg
    ARC--)AI: ArchiveRollCreatedEvent (@ApplicationModuleListener)
    AI->>AI: Stage 1 ClassicalCvAnalyzer (Virtual Threads) -> <= 3 frame < 75đ qua Stage 2 Vision LLM
    AI->>ARC: updateFrameQuality(qcStatus, score)
```

---

## 3. Chợ C2C: Offer → Escrow → Delivery → Xác nhận / Tranh chấp

```mermaid
sequenceDiagram
    actor B as Buyer
    actor S as Seller
    participant MKT as marketplace
    participant MSG as messaging
    participant PAY as payment
    participant DLV as delivery
    participant ADM as admin

    B->>MKT: POST /listings/{id}/offers (PRICE | SWAP | SWAP_WITH_CASH)
    MKT->>MSG: sendOfferCardMessage -> STOMP /user/queue/messages
    S->>MKT: PATCH /offers/{offerId} (ACCEPT)

    B->>MKT: POST /marketplace/orders (Listing -> RESERVED)
    B->>PAY: Checkout VNPay / INTERNAL_WALLET
    PAY--)MKT: PaymentSucceededEvent -> Order ESCROW_HELD_AWAITING_SHIP

    S->>MKT: POST /orders/{id}/ship
    MKT->>DLV: createDeliveryTask (C2C_SHIPPING)
    DLV-->>MKT: MarketParcelDeliveredEvent -> Order DELIVERED_INSPECTING

    alt Giao dịch bình thường
        B->>MKT: POST /orders/{id}/confirm-received (hoặc EscrowAutoReleaseScheduler)
        MKT->>PAY: releaseEscrow (trừ hoa hồng -> ví Seller)
    else Tranh chấp
        B->>ADM: POST /api/v1/disputes
        ADM->>PAY: freezeForDispute (FROZEN_BY_DISPUTE)
        ADM->>MKT: markOrderDisputed (DISPUTED)
        ADM->>ADM: POST /api/v1/admin/disputes/{id}/resolve
        ADM->>PAY: fullRefund / release / resolveDisputeSplit
        ADM->>MKT: resolveOrderDispute
    end
```

---

## 4. Pipeline RAG Trợ lý Buồng tối (`aiassistant`)

```mermaid
sequenceDiagram
    actor U as User
    participant API as AiRagChatController
    participant IG as InputGuardrail
    participant RET as RagRetrievalService
    participant PG as PostgreSQL (pgvector 768d)
    participant OL as Ollama (nomic-embed + gemma3)
    participant CV as CitationVerifier
    participant OG as OutputGuardrail

    U->>API: POST /api/v1/ai/chat/sessions/{id}/messages
    API->>IG: validateAndSanitize (3..2000 chars, injection, out-of-domain, PII)
    IG-->>API: sanitized question
    API->>RET: retrieve(question, topK)
    RET->>OL: embed(question) -> 768d
    RET->>PG: ANN Cosine Top-20 chunks
    RET->>RET: MMR Rerank (lambda = 0.7)
    alt Top similarity < 0.65
        RET-->>API: Abstain = true (từ chối bịa đặt)
    else Top similarity >= 0.65
        API->>OL: Chat prompt + Top-K chunks + max 6 history msgs (JSON schema)
        OL-->>API: Raw answer + citations[]
        API->>CV: Levenshtein >= 0.85 so với chunk gốc (loại citation ảo)
        API->>OG: Kiểm tra leak system prompt + gắn cảnh báo hóa chất
    end
    API-->>U: SendAiChatMessageResponse
```

---

## 5. Idempotency 2 Tầng & Transactional Outbox

```mermaid
sequenceDiagram
    participant C as Client
    participant ID as IdempotencyAspect
    participant RD as Redis
    participant DB as PostgreSQL
    participant SVC as Business Service
    participant OUT as OutboxRetryScheduler
    participant LST as @ApplicationModuleListener

    C->>ID: POST (Idempotency-Key: K)
    ID->>RD: SET idemp:lock:K NX EX 60
    ID->>DB: Kiểm tra sys_idempotency_keys(K)
    alt Chưa tồn tại
        ID->>DB: INSERT IN_PROGRESS
        ID->>SVC: Thực thi @Transactional
        SVC->>DB: Ghi bảng nghiệp vụ + INSERT event_publication (cùng TX)
        ID->>DB: UPDATE COMPLETED + response JSON
        ID->>RD: DEL idemp:lock:K
        ID-->>C: Response
        Note over DB,LST: Sau commit TX
        DB-)LST: Chạy listener async trong TX mới
        opt Listener lỗi / sập
            OUT->>DB: Mỗi 60s tìm event > 30s & attempts < 5 -> phát lại
        end
    else Đã COMPLETED cùng hash
        ID-->>C: Replay response JSON đã lưu
    end
```
