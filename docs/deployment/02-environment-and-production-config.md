# 02 — Cấu hình Production & Bảo mật Biến môi trường

Repo hiện chỉ có một file `backend/src/main/resources/application.yml` đọc toàn bộ tham số qua placeholder `${...}` (không có `application-prod.yml`). Việc chuyển sang môi trường thật dựa vào **biến môi trường** và **Spring Profile `prod`**.

## 1. Bắt buộc kích hoạt Profile `prod`

```bash
SPRING_PROFILES_ACTIVE=prod
```

Lý do bắt buộc: hai thành phần giả lập trong module `delivery` gắn `@Profile("!prod")`:
- `MockLogisticsProvider`
- `MockLogisticsWebhookController` (`POST /api/v1/webhooks/logistics/mock`)

Nếu thiếu profile `prod`, endpoint giả lập trạng thái giao hàng không xác thực mạnh sẽ bị lộ ra ngoài.

---

## 2. Danh sách biến bắt buộc rà soát trước khi Go-Live

| Nhóm | Biến / Cấu hình | Yêu cầu trên Production |
|---|---|---|
| **Database & JPA** | `POSTGRES_HOST/PORT/DB/USER/PASSWORD`, `JPA_DDL_AUTO=validate`, `JPA_SHOW_SQL=false`, `FLYWAY_ENABLED=true` | Đặt mật khẩu mạnh; **luôn giữ** `validate` (không dùng `update`/`create`) |
| **JWT** | `JWT_SECRET`, `JWT_ACCESS_EXPIRATION_MS`, `JWT_REFRESH_EXPIRATION_MS` | Chuỗi ngẫu nhiên `>= 32` byte (256 bit) bảo mật; không dùng secret dev |
| **CORS & WebSocket** | `CORS_ALLOWED_ORIGINS`, `WS_ALLOWED_ORIGINS` | Chỉ liệt kê domain HTTPS thật của Frontend (ví dụ `https://analoghub.vn`), xóa `localhost:3000` / `localhost:5173` |
| **Redis** | `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | Bật `requirepass` và cấu hình `REDIS_PASSWORD` tương ứng (lưu ý `docker-compose.yml` dev chưa đặt `--requirepass`) |
| **Elasticsearch** | `ES_URIS`, `ES_SECURITY_ENABLED`, `ES_SSL_ENABLED`, `ES_JAVA_OPTS` | Nếu deploy ES tự host, bật TLS/Auth và tăng heap phù hợp dữ liệu |
| **Object Storage** | `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_BUCKET_NAME`, `STORAGE_PUBLIC_BASE_URL` | Xem mục 3 bên dưới |
| **VNPay** | `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_PAY_URL`, `VNPAY_RETURN_URL` | Chuyển từ URL sandbox sang cổng production; `VNPAY_RETURN_URL` trỏ về domain FE thật `/orders/payment-callback` |
| **Google OAuth2** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Client ID thật (lưu ý: cũng rà soát mục JWKS trong [10-known-gaps.md](../architecture/10-known-gaps.md)) |
| **Logistics Webhooks** | Bảng `cfg_system_configurations` (`ahamove.webhook_secret`, `lalamove.webhook_secret`) | **Bắt buộc** cập nhật secret thật qua SQL hoặc cấu hình, vì code có chuỗi fallback dev (`ahamove-dev-webhook-secret`, `lalamove-dev-webhook-secret`) |
| **Email (SMTP)** | `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE` | `EmailNotificationChannel` dùng `ObjectProvider<JavaMailSender>` — chỉ gửi được mail nếu Spring Boot tự cấu hình được `JavaMailSender` từ các biến `SPRING_MAIL_*` |
| **Ollama AI** | `OLLAMA_ENABLED`, `OLLAMA_BASE_URL`, `OLLAMA_CHAT_MODEL`, `OLLAMA_EMBEDDING_MODEL`, `OLLAMA_EMBEDDING_DIMENSIONS=768` | Giữ `768` chiều khớp schema Flyway V6 (`vector(768)`). Nếu server không đủ tài nguyên chạy LLM, đặt `OLLAMA_ENABLED=false` |
| **Swagger / OpenAPI** | `SPRINGDOC_API_DOCS_ENABLED`, `SPRINGDOC_SWAGGER_UI_ENABLED` | Cân nhắc đặt `false` trên production công khai nếu không muốn mở tài liệu API |

---

## 3. Lưu ý đặc thù khi dùng Cloudflare R2 / AWS S3 (`S3Config` & `StorageService`)

1. **`pathStyleAccessEnabled(true)` (`S3Config.java`):** Cả `S3Client` và `S3Presigner` đều bật path-style access. Phù hợp với MinIO và Cloudflare R2 (`https://<account-id>.r2.cloudflarestorage.com`).
2. **`StorageService.ensurePublicPrefixReadPolicy()`:** Chạy mỗi khi backend khởi động (`ApplicationReadyEvent`), tự kiểm tra bucket và gọi `putBucketPolicy` mở quyền đọc cho `public/*`.
   - Nếu IAM key ở production không có quyền `s3:PutBucketPolicy` hoặc `s3:CreateBucket`, hàm sẽ ghi log warning và tiếp tục khởi động bình thường — khi đó cần cấu hình public custom domain (`STORAGE_PUBLIC_BASE_URL`) trực tiếp trên Cloudflare R2/CDN.
3. **CORS trên Bucket Storage:** Trình duyệt upload ảnh trực tiếp lên Object Storage bằng **Presigned PUT URL** (`presignedUpload.ts`). Vì vậy trên R2 / MinIO / S3 production bắt buộc khai báo CORS cho phép origin của Frontend gọi method `PUT`, `GET`, `HEAD` với header `Content-Type`.
4. **Reverse Proxy Upload Size:** Đồng bộ cấu hình `client_max_body_size` trên Nginx/proxy ít nhất `>= 25M` (khớp `MULTIPART_MAX_FILE_SIZE=25MB`, `MULTIPART_MAX_REQUEST_SIZE=100MB`).
