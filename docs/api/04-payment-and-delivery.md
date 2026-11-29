# 04 — Payment, Delivery & Webhooks API

## 1. Thanh toán Checkout (`PaymentController` — `/api/v1/payments`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/v1/payments/checkout-url` | Authenticated | **Required** (24h) | 10 / 60s (USER) | Tạo giao dịch `VNPAY` (trả `checkoutUrl`) hoặc trừ `INTERNAL_WALLET` ngay (201) |
| `GET` | `/api/v1/payments/transactions/{txnCode}` | Authenticated | — | 60 / 60s (USER) | Tra cứu trạng thái giao dịch & tóm tắt Escrow |

**`CreateCheckoutRequest`:**
- `paymentPurpose`: `LAB_ORDER | MARKETPLACE_ORDER | MARKETPLACE_SWAP_DEPOSIT | WORKSHOP_TICKET`
- `referenceId` (`UUID`), `referenceCode` (`^[A-Z0-9\-_]+$`, max 40)
- `payeeUserId` (`UUID`)
- `amountVnd` (`10,000.00` .. `500,000,000.00`)
- `gatewayProvider`: `VNPAY | INTERNAL_WALLET`
- `bankCode?` (max 20), `returnUrlOverride?` (max 500), `locale?` (`vn | en`)

`CheckoutResponse` gồm: `transactionId`, `txnCode`, `paymentPurpose`, `referenceId`, `gatewayProvider`, `amountVnd`, `status` (`INITIATED | SUCCEEDED | FAILED | EXPIRED`), `checkoutUrl`, `escrowHoldId`, `expiresAt`, `paidAt`.

---

## 2. Ví điện tử & Rút tiền (`WalletController` & `PayoutController`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `GET` | `/api/v1/wallets/me` | Authenticated | — | 60 / 60s (USER) | Xem số dư (`availableBalanceVnd`, `lockedBalanceVnd`, `pendingEscrowReceivableVnd`) |
| `GET` | `/api/v1/wallets/me/ledger` | Authenticated | — | 60 / 60s (USER) | Lịch sử bút toán phân trang. Query: `entryDirection?` (`DEBIT\|CREDIT`), `entryType?` (`ESCROW_IN\|ESCROW_RELEASE\|PLATFORM_FEE\|BLANK_ROLL_REFUND\|FULL_REFUND\|PAYOUT_LOCK\|PAYOUT_SETTLE`), `fromDate?` (`YYYY-MM-DD`), `toDate?`, `page`, `size` |
| `POST` | `/api/v1/payouts` | `LAB_OWNER \| CUSTOMER \| EXPERT` | **Required** (24h) | 5 / 300s (USER) | Tạo yêu cầu rút tiền (201), khóa số dư khả dụng sang `lockedBalance` |
| `GET` | `/api/v1/payouts/me` | Authenticated | — | 60 / 60s (USER) | Danh sách yêu cầu rút tiền của tôi; Query: `status?` (`PENDING_APPROVAL\|PROCESSING\|COMPLETED\|REJECTED`), `page`, `size` |

**`CreatePayoutRequest`:** `amountVnd` (`100,000.00` .. `200,000,000.00`), `bankCode` (`^[A-Z0-9_]+$`, 2..32), `bankAccountNo` (`^[0-9]{6,25}$`), `bankAccountName` (`^[A-Z ]+$`, 3..120 — chữ hoa không dấu).

---

## 3. Giao nhận Shipper (`delivery`)

### Dành cho đối tác giao hàng (`DeliveryPartnerController` — `/api/v1/delivery/tasks`, `@PreAuthorize("hasRole('DELIVERY_PARTNER')")`)

| Method | Path | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|
| `GET` | `/api/v1/delivery/tasks/available` | — | 60 / 60s (USER) | Vận đơn đang chờ nhận. Query: `lat?`, `lon?`, `radiusKm` (default `10.0`), `direction?` (`PICKUP_TO_LAB\|RETURN_TO_CUSTOMER\|C2C_SHIPPING`), `provinceCode?`, `page`, `size` |
| `POST` | `/api/v1/delivery/tasks/{taskId}/accept` | **Required** (24h) | 15 / 60s (USER) | Shipper nhận đơn. Body: `currentLatitude`, `currentLongitude`, `estimatedArrivalMinutes?` (1..180) |
| `PATCH` | `/api/v1/delivery/tasks/{taskId}/status` | **Required** (24h) | 30 / 60s (USER) | Cập nhật trạng thái (`targetStatus`, `latitude`, `longitude`, `proofOfDeliveryS3Key?`, `note?`) |
| `POST` | `/api/v1/delivery/tasks/{taskId}/location` | — | 30 / 60s (USER) | Gửi tọa độ GPS hiện tại (`latitude`, `longitude`, `headingDegrees?` 0..360, `speedKmh?` 0..150) — phát lên STOMP `/topic/delivery/{taskId}/location` |

### Chi tiết vận đơn (`DeliveryTaskController`)

| Method | Path | Auth | Rate limit | Mô tả |
|---|---|---|---|---|
| `GET` | `/api/v1/delivery/tasks/{taskId}` | Authenticated | 60 / 60s (USER) | Xem chi tiết vận đơn, shipper phụ trách, tọa độ mới nhất, lịch sử tracking (`DeliveryTaskDetailResponse`) |

---

## 4. Webhooks (`/api/v1/webhooks/**`)

Tất cả endpoint webhook đều `permitAll()` ở HTTP filter, xác thực bằng chữ ký HMAC và bị giới hạn theo IP.

| Method | Path | Rate limit (IP) | Cơ chế xác thực | Payload / Response |
|---|---|---|---|---|
| `GET` hoặc `POST` | `/api/v1/webhooks/payment/vnpay-ipn` | 300 / 60s | `vnp_SecureHash` HMAC-SHA512 (`VNPAY_HASH_SECRET`) | Query params của VNPay. Trả JSON trần chuẩn VNPay: `{"RspCode":"00","Message":"Confirm Success"}` (các mã: `00`, `01`, `02`, `04`, `97`, `99`) |
| `POST` | `/api/v1/webhooks/logistics/ahamove` | 300 / 60s | Header `X-Aha-Signature` (HMAC-SHA256 hex raw body) | Body JSON `AhamoveWebhookPayload` (`_id`, `status`, `lat`, `lng`...) → `ApiResponse<WebhookProcessedResponse>` |
| `POST` | `/api/v1/webhooks/logistics/lalamove` | 300 / 60s | Header `Authorization: hmac ...` (HMAC-SHA256) | Body JSON `LalamoveWebhookPayload` → `ApiResponse<WebhookProcessedResponse>` |
| `POST` | `/api/v1/webhooks/logistics/mock` *(chỉ `@Profile("!prod")`)_* | 120 / 60s | Header `X-Mock-Secret` | Body: `{ "eventId", "taskId", "simulatedStatus", "latitude?", "longitude?", "proofOfDeliveryS3Key?", "note?" }` → `ApiResponse<MockWebhookSimulatedResponse>` |
