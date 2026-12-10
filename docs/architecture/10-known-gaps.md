# 10 — Known Gaps, Technical Debt & Final Remediated Stack

> Tài liệu này tổng hợp trạng thái khắc phục toàn bộ các lỗ hổng bảo mật, điểm nối nghiệp vụ, Event/Outbox, AI/RBL và vận hành Backup/Recovery sau đợt hoàn thiện Backend (`BE-01` → `BE-12`) & Frontend (`UI-01` → `UI-12`), đồng thời chốt cấu hình kiến trúc cuối cùng phục vụ báo cáo Capstone.

## 1. Lỗi/lỗ hổng bảo mật ưu tiên (Đã khắc phục 100%)

| Mức độ | Vấn đề trước đây | Vị trí trong code | Trạng thái sau khắc phục |
|---|---|---|---|
| ~~**Cao**~~ | ~~**`LabIds` không được nạp vào JWT** — `AuthService.issueJwtAccessToken` truyền `List.of()`~~ | `iam/.../AuthService.java`, `filmlab/.../FilmLabFacade.java` | **Đã khắc phục (`BE-01`):** Nạp danh sách `labIds` thực tế của user vào JWT ở cả 4 luồng đăng ký, đăng nhập, Google OAuth2 và refresh token. |
| ~~**Cao**~~ | ~~**Sai tên bean/method trong SpEL** (`@labTenantGuard.isLabOwner(...)`)~~ | `filmlab/.../LabOwnerController.java` | **Đã khắc phục (`BE-01`):** Chuẩn hóa toàn bộ `@PreAuthorize` về `@securityExpressions.isLabOwner(#labId)`. |
| ~~**Cao**~~ | ~~**`DigitalArchiveController` tin header `X-User-Id`** gây lỗi IDOR~~ | `digitalarchive/.../DigitalArchiveController.java` | **Đã khắc phục (`BE-01`):** Loại bỏ hoàn toàn `@RequestHeader("X-User-Id")`, lấy `AuthenticatedUser` từ `SecurityContext` và kiểm tra quyền sở hữu cuộn film khi tạo contact-sheet. |
| ~~**Cao**~~ | ~~**`GoogleIdTokenVerifier` không verify chữ ký RSA JWKS**~~ | `iam/.../GoogleIdTokenVerifier.java` | **Đã khắc phục (`BE-02`):** Tải và cache Google JWKS (TTL 6 giờ, tự làm mới khi xoay `kid`), dựng `RSAPublicKey` và xác thực chữ ký `SHA256withRSA` trước khi đọc claims. |
| ~~**Trung bình**~~ | ~~**`auth:user_revoked_after:{userId}` không được đọc ở Filter**~~ | `security/JwtAuthenticationFilter.java`, `TokenBlacklistRedis.java` | **Đã khắc phục (`BE-02`, `BE-05`):** Từ chối `401` mọi JWT có `iat < revokedAfter` ngay sau bước kiểm `auth:blacklist:{jti}` (áp dụng choทั้ง replay detection, khóa tài khoản Admin và đặt lại mật khẩu). |
| ~~**Trung bình**~~ | ~~**Secret webhook mặc định hardcode fallback ở production**~~ | `delivery/.../LogisticsWebhookService.java`, `application-prod.yml` | **Đã khắc phục (`BE-02`):** Tách rõ `dev` vs `prod`; bổ sung `ApplicationRunner` kiểm tra fail-fast khi khởi động `prod` nếu thiếu hoặc dùng secret mặc định. |

## 2. Các hạng mục Stub & Nối dây nghiệp vụ (Đã hoàn thiện)

| Hạng mục | Trạng thái sau khắc phục |
|---|---|
| ~~**Giao nhận `LabOrder` (`booking` → `delivery`) & In ảnh (`V7`)**~~ | **Đã khắc phục (`BE-04`):** Bổ sung tùy chọn in ảnh (`print_options`, `print_fee_vnd`) và tự động tạo `DeliveryTask` chiều đi (`PICKUP_TO_LAB`) & chiều về (`RETURN_TO_CUSTOMER`) qua `DeliveryFacade`. |
| ~~**Quên mật khẩu, Nạp tiền Ví & Presign ảnh Chat**~~ | **Đã khắc phục (`BE-05`):** Bổ sung `/api/v1/auth/forgot-password` & `/reset-password` (Redis TTL 15m), mục đích thanh toán `WALLET_TOPUP` qua VNPay ghi sổ cái kép cân bằng, và `/api/v1/conversations/{id}/attachments/presign`. |
| ~~**API Quản trị Admin & Review/Analytics Phòng Lab**~~ | **Đã khắc phục (`BE-03`, `BE-06`):** Mở đầy đủ `LabReviewController`, quản lý gói/khách/analytics Lab Owner và 4 controller quản trị Admin (`fee-rules`, `service-categories`, `users`, `marketplace`, `dashboard/summary`) kèm `@AdminAudited`. |
| ~~**Logistics 3PL & FCM Push**~~ | **Đã khắc phục (`BE-08`):** Tích hợp nhánh HTTP `RestClient` thật dạng conditional cho Ahamove/Lalamove (`app.delivery.live-provider-enabled=true`) và FCM HTTP v1 (`FIREBASE_CREDENTIALS_PATH`, tự khóa token `UNREGISTERED`), giữ chế độ giả lập không tốn phí ở `dev`. |
| ~~**RateLimit phân tán & Chuẩn hóa `ApiResponse`**~~ | **Đã khắc phục (`BE-07`):** Nâng cấp `RateLimitAspect` lên Redis `Bucket4j-Lettuce` (kèm local fallback an toàn cho test) và đồng bộ 100% envelope `ApiResponse<T>`. |
| ~~**Frontend Portals & Warm Editorial Light Redesign**~~ | **Đã khắc phục (`UI-01` → `UI-12`):** Hoàn thiện trọn bộ giao diện Warm Editorial Light cho cả 4 cổng: Consumer Web, Lab Owner Portal, Shipper PWA và Admin Backoffice. |

## 3. Kiến trúc Event, Transactional Outbox & AI/RBL (Đã hoàn thiện)

| Hiện tượng trước đây | Trạng thái sau khắc phục |
|---|---|
| ~~**Listener bị gọi trùng & rò rỉ `Set` trên RAM**~~ | **Đã khắc phục (`BE-08`):** Xóa `CoreNotificationEventListener` và `MarketplaceOrderPaymentListener` trùng lặp; bỏ `Set<String> processedEventKeys` trên RAM, dựa hoàn toàn vào DB dedup `(recipient_user_id, source_event_id)` và gửi thông báo Admin theo danh sách `ADMIN` thật từ `IamFacade`; khóa chống tái phát trong `ModuleBoundaryTests`. |
| ~~**Dead Listeners (`BookingCreatedEvent`, `LabWorkflowEvent`, `ScanQualityAnalyzedEvent`)**~~ | **Đã khắc phục (`BE-08`, `BE-09`):** Phát thật `BookingCreatedEvent` trong `LabOrderService`, `LabWorkflowEvent` trong `RollKanbanService`, tiêu thụ `ScanQualityAnalyzedEvent` cảnh báo lỗi máy scan cho Lab Owner và xóa `DigitalArchiveEvent` dư thừa. |
| ~~**Thiếu Dead-Letter Queue (DLQ) cho Outbox**~~ | **Đã khắc phục (`BE-08`):** Bổ sung Flyway `V8__add_outbox_dead_letters.sql`, tự chuyển event lỗi `>= 5` lần vào `outbox_dead_letters` kèm API Admin liệt kê & replay (`POST /api/v1/admin/outbox/dead-letters/{id}/replay`). |
| ~~**Knowledge Graph RAG, Tín hiệu Cộng đồng RecSys & RBL Ablation**~~ | **Đã khắc phục (`BE-09`, `BE-10`):** Bổ sung đồ thị tri thức miền buồng tối trên PostgreSQL (`V9`), bảo vệ Ollama bằng Bulkhead + Redis Cache, mở rộng `HybridLabRecommender` lên **5 tín hiệu** (`CF + CB + Geo + SLA + Community` qua `CommunityFacade`) và bổ sung 2 kịch bản RBL Ablation (*Vector vs Graph-RAG*, *4-Signal vs 5-Signal Community RecSys*). |

## 4. Cấu hình Stack cuối cùng & Vận hành (Khớp Báo cáo Capstone)

| Thành phần | Cấu hình chốt thực tế |
|---|---|
| **Core Backend** | **Java 21 LTS** + **Spring Boot 4.0.7** + **Spring Modulith 2.1.1** (17 modules DAG không chu trình, kiểm chứng tự động qua `ModuleBoundaryTests` + ArchUnit) |
| **Database & Vector Store** | **PostgreSQL 16 + `pgvector`** (768 chiều), quản lý schema bằng **Flyway `V1`–`V9`** (`ddl-auto: validate`), Transactional Outbox + DLQ (`outbox_dead_letters`) & ShedLock |
| **Local AI Stack (0đ chi phí API)** | **Ollama cục bộ** (`gemma3:4b` cho RAG Chat/Structured Output/Stage-2 Vision QC, `nomic-embed-text` 768-dim cho Dense Retrieval & RecSys) + Stage-1 Pure-Java `ClassicalCvAnalyzer` |
| **Cache, Search & Realtime** | **Redis 7** (JWT blacklist, `user_revoked_after`, password reset token, distributed Bucket4j rate-limit, cache cấu hình/AI) + **Elasticsearch 8** (Lab geo/filter & Marketplace tiếng Việt) + **WebSocket STOMP** |
| **Object Storage & Backup/Recovery** | **MinIO / S3-compatible** (bật Bucket Versioning & ILM Lifecycle cho `analoghub-media`, đồng bộ sang `analoghub-backups`, cron `pg_dump -Fc -Z9` + SHA-256 + `mc mirror`, script khôi phục PostgreSQL/MinIO và `BackupHealthIndicator` trên `/actuator/health`) |
| **CI/CD Pipeline** | **GitHub Actions (`.github/workflows/ci.yml`)**: 4 cổng kiểm tra tự động (Modulith/ArchUnit, Unit/Slice/Context Tests & JAR, Frontend Typecheck/Vitest/SSR Build, Docker Buildx) + job CD `deploy` đẩy image lên **GHCR** và triển khai qua SSH `docker compose -f docker-compose.prod.yml up -d` khi gắn tag `v*` hoặc kích hoạt `workflow_dispatch` |
