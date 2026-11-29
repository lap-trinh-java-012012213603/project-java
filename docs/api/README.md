# AnalogHub — Tài liệu API (`docs/api`)

> **Phạm vi:** Tài liệu hóa **100% endpoint REST & WebSocket STOMP hiện có trong mã nguồn** (`backend/src/main/java/com/analoghub/platform/**/controller/*.java` và DTO liên quan).
> Không sao chép từ bộ đặc tả cũ `analoghub-architecture-docs/`.

## Mục lục

| # | Tài liệu | Phạm vi module | Số controller |
|---|---|---|---|
| 01 | [Conventions & Errors](./01-conventions-and-errors.md) | Envelope `ApiResponse`, `ErrorResponse`, `PageResponse`, `Idempotency-Key`, `RateLimit`, danh mục `ErrorCode` | — |
| 02 | [IAM & Platform Config](./02-iam-and-platformconfig.md) | `iam` (`/auth`, `/users/me`, `/role-applications`), `platformconfig` (`/platform-configs`) | 5 |
| 03 | [FilmLab, Booking, Workflow & Archive](./03-filmlab-booking-workflow-archive.md) | `filmlab`, `booking`, `labworkflow`, `digitalarchive` | 9 |
| 04 | [Payment, Delivery & Webhooks](./04-payment-and-delivery.md) | `payment`, `delivery`, `/webhooks/payment/vnpay-ipn`, `/webhooks/logistics/**` | 8 |
| 05 | [Marketplace & Messaging (REST)](./05-marketplace-and-messaging.md) | `marketplace` (`/listings`, `/offers`, `/orders`), `messaging` (`/conversations`) | 4 |
| 06 | [Community & Search](./06-community-and-search.md) | `community` (`/articles`, `/discussions`, `/comments`, `/reactions`, `/reports`, `/workshops`), `search` | 5 |
| 07 | [AI Assistant & Notifications](./07-ai-assistant-and-notifications.md) | `aiassistant` (`/ai/**`), `notification` (`/notifications/**`) | 6 |
| 08 | [Disputes & Admin Backoffice](./08-admin-backoffice.md) | `disputes` (`/disputes`), `admin` (`/admin/approvals`, `/admin/disputes`, `/admin/moderation`, `/admin/payments`, `/admin/audit-logs`) | 6 |
| 09 | [WebSocket STOMP API](./09-websocket-stomp.md) | `/ws` (CONNECT, SUBSCRIBE topics, SEND `/app/chat.send`, push payload & error queue) | 1 (`ChatStompController`) |

**Tổng cộng:** **44 controller** (43 REST + 1 STOMP).

## Thông tin kết nối nhanh

| Thành phần | Giá trị mặc định (local `.env`) |
|---|---|
| Base URL | `http://localhost:8080` |
| OpenAPI JSON | `GET /v3/api-docs` *(cấu hình `SWAGGER_API_DOCS_PATH`)* |
| Swagger UI | `GET /swagger-ui.html` *(cấu hình `SWAGGER_UI_PATH`)* |
| WebSocket STOMP | `ws://localhost:8080/ws` hoặc SockJS `http://localhost:8080/ws` |
| Auth Header | `Authorization: Bearer <accessToken>` (JWT HS256) |
| Idempotency Header | `Idempotency-Key: <uuid>` *(hoặc `X-Idempotency-Key`)* |

## Lưu ý thực tế & Bất nhất trong code API hiện tại

> Chi tiết thêm xem [docs/architecture/10-known-gaps.md](../architecture/10-known-gaps.md).

1. **Envelope không đồng nhất hoàn toàn:** 37/44 controller bọc dữ liệu trong `ApiResponse<T>`. Các ngoại lệ trả thẳng payload trần gồm: `DigitalArchiveController`, `FilmLabPublicController`, `FilmStockCatalogController`, `LabOwnerController`, `ScanBatchUploadController`, `VnpayWebhookController` (chuẩn IPN VNPay).
2. **`PageResponse.item` dùng số ít:** `common/dto/PageResponse` đặt tên field là `item`, trong khi một số response riêng (`AiChatSessionListResponse`, `ConversationInboxResponse`, `CursorMessagePageResponse`, `NotificationPageResponse`, `LabSearchResponse`, `ListingSearchResponse`, `RblEvaluationRunListResponse`) lại dùng `items` (hoặc `messages`).
3. **Lỗi SpEL ở `LabOwnerController`:** 3 endpoint `/api/v1/labs/{labId}/owner/**` gắn `@PreAuthorize("@labTenantGuard.isLabOwner(authentication, #labId)")`, nhưng `LabTenantGuard` không có method `isLabOwner` (method này ở `SecurityExpressions`).
4. **`labIds` rỗng trong JWT:** `AuthService` truyền `List.of()` vào claim `labIds` khi cấp token nên các endpoint dùng `@securityExpressions.isLabMember(#labId)` / `isLabOwner(#labId)` cần fix nạp `lab_members` trước khi dùng thật.
5. **IDOR ở `DigitalArchiveController`:** 9 endpoint tin thẳng header `X-User-Id` do client gửi thay vì lấy từ JWT `SecurityContext`; endpoint `POST /api/v1/archive/rolls/{rollId}/contact-sheet` không kiểm chủ sở hữu.
6. **Service chưa có endpoint:** `LabReviewService.postReview(...)` đã viết nhưng chưa có controller nào map đường dẫn.
7. **STOMP `/user/queue/errors`:** `ChatMessageService` đẩy lỗi về `/queue/errors`, nhưng `StompAuthChannelInterceptor` chưa đưa `/user/queue/errors` vào whitelist `SUBSCRIBE`.
