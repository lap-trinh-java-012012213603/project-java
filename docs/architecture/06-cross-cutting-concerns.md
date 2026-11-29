# 06 — Cross-Cutting Concerns

Tất cả các cơ chế dùng chung đều nằm ở package `common` (và `admin/audit` cho audit log).

## 1. Chuẩn phản hồi & xử lý lỗi toàn cục

- **Success envelope (`ApiResponse<T>`):** `{ success: true, code: "SUCCESS", message, data, timestamp }`.
  - **Lưu ý thực tế:** 37/44 controller bọc `ApiResponse<T>`; một số controller (ví dụ `DigitalArchiveController`, `VnpayWebhookController`, một số endpoint `filmlab`...) trả DTO trực tiếp. Frontend đã xử lý cả hai dạng qua `unwrapApiData`.
- **Phân trang (`PageResponse<T>`):** chuẩn hoá `item` *(tên trường thực tế ở backend là số ít `item`, không phải `items`)*, `page`, `size`, `totalElements`, `totalPages` (chat dùng cursor pagination riêng).
- **Error envelope (`ErrorResponse`)** do `GlobalExceptionHandler` (`@RestControllerAdvice`) sinh ra:
  - Chặn `BusinessException` (kèm `ErrorCode` ánh xạ HttpStatus), `RateLimitExceededException` (429 + header retry), Bean Validation (`MethodArgumentNotValidException`, `ConstraintViolationException`), `HttpMessageNotReadableException`, `AuthenticationException` / `AccessDeniedException`, `MaxUploadSizeExceededException`, và lỗi không xác định (500).
  - Nhóm mã lỗi trong `ErrorCode`: `SYS_*`, `IDEMP_*`, `VAL_*`, `RES_*`, `AUTH_*`, `USER_*`, `SEC_*`, `TENANT_*`, và mã nghiệp vụ theo domain (`LAB_*`, `ORDER_*`, `ROLL_*`, `PAYMENT_*`, `DELIVERY_*`, `ARCHIVE_*`, `LISTING_*`, `OFFER_*`, `AI_*`, `RBL_*`...).

## 2. Idempotency 2 tầng (`@Idempotent` + `IdempotencyAspect`)

Áp dụng cho **23 controller** trên các thao tác tạo đơn, thanh toán, rút tiền, đổi mật khẩu, refresh token, duyệt admin...

```mermaid
flowchart TD
    REQ[Request kèm header Idempotency-Key] --> H["hash = SHA-256(userId:method:path:args)"]
    H --> RD{"Redis SET NX EX 60s<br/>idemp:lock:{key}"}
    RD -- Đã có lock --> E409["409 IDEMP_409<br/>đang xử lý"]
    RD -- Lấy được lock --> DB{"Kiểm tra bảng<br/>sys_idempotency_keys"}
    DB -- "COMPLETED & chưa hết hạn" --> CHK{"hash khớp?"}
    CHK -- Khác payload --> E422["422 IDEMP_422<br/>payload mismatch"]
    CHK -- Khớp --> REPLAY["Trả lại response đã lưu"]
    DB -- "IN_PROGRESS" --> E409
    DB -- "Chưa có / hết hạn" --> INS["Insert IN_PROGRESS -> chạy method"]
    INS -- Thành công --> DONE["Lưu status + JSON body -> COMPLETED"]
    INS -- Exception --> FAIL["Xoá/đánh dấu fail để cho phép thử lại"]
    DONE & FAIL --> UNL["Finally: nhả Redis lock"]
```

- Nếu Redis gặp sự cố, aspect log cảnh báo và **fallback xuống kiểm tra DB** (`sys_idempotency_keys`).
- Header mặc định là `Idempotency-Key` (hoặc fallback `X-Idempotency-Key`). Frontend `httpClient` tự sinh UUIDv7 cho mọi request `POST`/`PUT`/`PATCH`/`DELETE`.

## 3. Rate Limiting (`@RateLimit` + `RateLimitAspect`)

- Gắn trên hầu hết các endpoint công khai và nhạy cảm (auth, search, AI, checkout, payout, webhook VNPay).
- Thuật toán **Token Bucket (Bucket4j)** theo scope `USER`, `IP` (ưu tiên `X-Forwarded-For`), hoặc `GLOBAL`; hỗ trợ thêm quota ngày (`enforceDailyQuota = true` dùng cho các endpoint AI).
- **Giới hạn hiện tại:** `RateLimitAspect` lưu `Bucket` trong `ConcurrentHashMap` **cục bộ trên từng JVM**, chưa chia sẻ qua Redis (dù `pom.xml` đã có dependency `bucket4j_jdk17-lettuce`). Khi scale nhiều instance backend, hạn mức sẽ tính riêng mỗi node.

## 4. Khóa lịch phân tán (`ShedLock`)

- Cấu hình tại `ShedLockConfig` dùng `JdbcTemplateLockProvider` với `usingDbTime()` trên bảng `shedlock`.
- Bảo đảm toàn bộ 8 scheduler chỉ chạy trên 1 instance tại một thời điểm.

## 5. WebSocket STOMP (`WebSocketConfig` + `StompNotificationPublisher`)

- Endpoint `/ws` hỗ trợ cả WebSocket thuần và SockJS fallback.
- Prefix: `/app` (client → server), `/topic` & `/queue` (broker), `/user` (gửi riêng user).
- Các topic chuẩn (`WebSocketTopicConstants`):
  - `/topic/labs/{labId}/kanban` — cập nhật thẻ Kanban & cảnh báo SLA
  - `/topic/orders/{orderId}/rolls` — tiến độ từng cuộn film
  - `/topic/delivery/{taskId}/location` — toạ độ GPS shipper
  - `/user/queue/messages` & `/user/queue/notifications` — chat & thông báo cá nhân

## 6. Audit Log quản trị (`@AdminAudited` + `AdminAuditLogAspect`)

- Intercept các thao tác Admin (duyệt Lab, duyệt Role, giải quyết tranh chấp, giải ngân, kiểm duyệt).
- Ghi bản ghi bất biến vào `adm_audit_logs` kèm `old_values`, `new_values` (nếu kết quả trả về triển khai `AuditableResult`) và tự che các trường nhạy cảm (`redactMap`). Chỉ ghi khi method thực thi thành công.
