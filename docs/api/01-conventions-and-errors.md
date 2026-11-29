# 01 — Quy ước API, Envelope, Idempotency & Mã lỗi

## 1. Response Envelope

### Thành công (`ApiResponse<T>`)

Áp dụng ở đa số controller (37/44):

```json
{
  "success": true,
  "code": "SUCCESS",
  "message": "Success",
  "data": { ... },
  "timestamp": "2026-11-29T13:30:00Z"
}
```

> Một số controller thuộc `payment` tự đặt `code` riêng (ví dụ `PAYMENT_CHECKOUT_CREATED`, `WALLET_RETRIEVED`). Các controller `digitalarchive`, `filmlab`, `ScanBatchUploadController`, `VnpayWebhookController` trả thẳng JSON object/array không bọc `ApiResponse`.

### Phân trang chuẩn (`PageResponse<T>`)

```json
{
  "item": [ ... ],
  "page": 0,
  "size": 20,
  "totalElements": 42,
  "totalPages": 3
}
```

> Lưu ý tên trường là **`item`** (số ít), khác với `items` ở một số DTO phân trang chuyên biệt của `aiassistant`, `messaging`, `notification`, `search`.

### Lỗi (`ErrorResponse`, sinh bởi `GlobalExceptionHandler`)

```json
{
  "success": false,
  "code": "VAL_400",
  "message": "Invalid request payload or parameters",
  "path": "/api/v1/bookings/orders",
  "fieldErrors": [
    {
      "field": "labId",
      "rejectedValue": null,
      "message": "must not be null"
    }
  ],
  "timestamp": "2026-11-29T13:30:00Z"
}
```

(`fieldErrors` được ẩn qua `@JsonInclude(NON_NULL)` khi không phải lỗi validation.)

## 2. Xác thực & Headers

| Header | Bắt buộc khi | Mô tả |
|---|---|---|
| `Authorization` | Các endpoint không thuộc `permitAll()` | `Bearer <jwt_access_token>` |
| `Idempotency-Key` | Các endpoint gắn `@Idempotent(required = true)` | Khóa chống trùng giao dịch (hệ thống chấp nhận fallback `X-Idempotency-Key`). Với endpoint `required = false`, có thể bỏ qua nhưng nếu gửi lên sẽ áp dụng khóa |
| `X-User-Id` | Các endpoint `DigitalArchiveController` (trừ `contact-sheet`) | UUID user (tạm thời controller đọc từ header này thay vì JWT) |

## 3. Idempotency (`IdempotencyAspect`)

- Khi có `Idempotency-Key`: tính `SHA-256(userScope:method:path:args)`.
- Trùng key + cùng payload đã xong (`COMPLETED`) → trả lại nguyên response cũ (không chạy lại nghiệp vụ).
- Trùng key đang xử lý (`IN_PROGRESS` hoặc Redis lock còn hiệu lực) → `409 IDEMP_409`.
- Trùng key nhưng khác payload → `422 IDEMP_422`.

## 4. Rate Limiting (`RateLimitAspect`)

- Gắn ở hầu hết endpoint qua `@RateLimit(keyPrefix, capacity, windowSeconds, scope)`.
- Khi vượt ngưỡng → HTTP **`429 Too Many Requests`**, mã `SYS_429` (hoặc `AI_429` nếu từ service AI) kèm header HTTP **`Retry-After`** (số giây).
- Giá trị `(capacity / windowSeconds, scope)` cụ thể được ghi trong từng endpoint ở các file tiếp theo.

## 5. Danh mục mã lỗi (`ErrorCode`)

| Nhóm | Code | HTTP | Ý nghĩa mặc định |
|---|---|---|---|
| Hệ thống / Validation | `SYS_500` | 500 | Lỗi hệ thống không xác định |
| | `SYS_503` | 503 | Dịch vụ tạm thời không khả dụng |
| | `SYS_429` | 429 | Vượt giới hạn tần suất gọi |
| | `IDEMP_400` | 400 | Thiếu header `Idempotency-Key` bắt buộc |
| | `IDEMP_409` | 409 | Request cùng `Idempotency-Key` đang được xử lý |
| | `IDEMP_422` | 422 | `Idempotency-Key` bị dùng lại với payload khác |
| | `VAL_400` | 400 | Dữ liệu đầu vào không hợp lệ (kèm `fieldErrors`) |
| | `VAL_401` | 400 | JSON sai cú pháp hoặc sai kiểu Enum/Date/UUID |
| | `VAL_402` | 400 | Thiếu query/request param bắt buộc |
| | `RES_404` | 404 | Không tìm thấy tài nguyên |
| | `RES_409` | 409 | Tài nguyên bị trùng |
| Auth / Tenant | `AUTH_401` | 401 | Chưa đăng nhập / phiên không hợp lệ |
| | `AUTH_402` | 401 | Sai email hoặc mật khẩu |
| | `AUTH_403` | 401 | Access token hết hạn |
| | `AUTH_404` | 401 | Refresh token hết hạn hoặc bị thu hồi |
| | `AUTH_405` | 401 | Đăng nhập Google OAuth2 thất bại |
| | `AUTH_406` | 403 | Tài khoản bị khóa hoặc vô hiệu hóa |
| | `AUTH_409` | 409 | Email đã được đăng ký |
| | `AUTH_410` | 409 | Số điện thoại đã được sử dụng |
| | `USER_404` | 404 | Không tìm thấy người dùng |
| | `SEC_403` | 403 | Không đủ quyền RBAC |
| | `TENANT_400` | 400 | Thiếu `labId` tenant |
| | `TENANT_403` | 403 | Vi phạm cô lập multi-tenant Film Lab |
| Film Lab | `LAB_404` | 404 | Không tìm thấy Film Lab |
| | `LAB_409` | 409 | Trùng slug Film Lab |
| | `LAB_400` | 400 | Lab tạm ngừng nhận đơn |
| | `LAB_405` | 404 | Không tìm thấy gói dịch vụ Lab |
| | `LAB_406` | 400 | Lab không hỗ trợ quy trình/khổ film yêu cầu |
| | `FILM_404` | 404 | Không tìm thấy loại cuộn film |
| | `LAB_409_REV` | 409 | Đã đánh giá đơn này trước đó |
| Đơn / Thanh toán / Vận chuyển | `ORD_404` | 404 | Không tìm thấy đơn |
| | `ORD_400` | 400 | Đơn phải có ít nhất 1 cuộn film |
| | `ORD_401` | 400 | Không thể hủy đơn vì Lab đã xử lý |
| | `ORD_409` | 409 | Đơn đã được thanh toán |
| | `ROLL_404` | 404 | Không tìm thấy cuộn film |
| | `ROLL_400` | 400 | Chuyển trạng thái cuộn film không hợp lệ |
| | `ROLL_409` | 409 | Trùng mã cuộn trong Lab |
| | `PAY_400` | 400 | Chữ ký cổng thanh toán không hợp lệ |
| | `PAY_402` | 402 → 400 | Giao dịch thanh toán thất bại/bị hủy *(HTTP 400)* |
| | `SHIP_400` | 400 | Thiếu địa chỉ giao/nhận |
| | `SHIP_401` | 400 | Payload webhook vận chuyển không hợp lệ |
| Kho ảnh / Storage | `ARC_404` | 404 | Không tìm thấy ảnh scan |
| | `ARC_403` | 403 | Kho ảnh bị khóa tới khi hoàn tất QC/thanh toán |
| | `ARC_400` | 400 | Cuộn phải ở `SCANNING`/`RESCAN_REQUIRED` trước khi upload |
| | `ARC_401` | 400 | Batch upload vượt quá 45 frames |
| | `STORAGE_400` | 400 | Định dạng ảnh không hỗ trợ |
| | `STORAGE_413` | 413 | File vượt quá giới hạn kích thước |
| | `STORAGE_500` | 500 | Tạo presigned URL thất bại |
| | `STORAGE_404` | 400 | Không thấy file trên S3/MinIO *(HTTP 400)* |
| Chợ C2C | `MKT_404` | 404 | Không tìm thấy tin đăng |
| | `MKT_409` | 409 | Tin đăng đã được giữ hoặc đã bán |
| | `MKT_400` | 400 | Không thể trả giá cho tin của chính mình |
| | `MKT_405` | 404 | Không tìm thấy đề nghị (offer) |
| Cộng đồng | `COM_404` | 404 | Không tìm thấy bài viết |
| | `COM_405` | 404 | Không tìm thấy bình luận |
| | `COM_409` | 409 | Workshop/Photowalk đã hết chỗ |
| | `COM_410` | 409 | Đã đăng ký sự kiện này rồi |
| AI & RBL | `AI_429` | 429 | Vượt giới hạn AI |
| | `AI_400` | 400 | Prompt vượt giới hạn |
| | `AI_502` | 502 | Ollama cục bộ không phản hồi |
| | `AI_500` | 500 | Lỗi đọc pixel khi phân tích CV |
| | `UNSUPPORTED_CANDIDATE_MODEL` | 422 | Model không tương thích với bài test RBL |
| | `RBL_DATASET_NOT_FOUND` | 404 | Không thấy bộ dữ liệu RBL |
| | `RBL_EVALUATION_RUN_NOT_FOUND` | 404 | Không thấy phiên chạy RBL |
