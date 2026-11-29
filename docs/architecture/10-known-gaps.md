# 10 — Known Gaps, Technical Debt & Architectural Drift

> Trang này ghi nhận **các điểm lệch thực tế trong code**, vấn đề bảo mật/vận hành cần sửa và khác biệt so với bộ tài liệu thiết kế cũ (`analoghub-architecture-docs/`). Mọi mục đều có vị trí file cụ thể đã kiểm chứng.

## 1. Lỗi/lỗ hổng cần xử lý ưu tiên

| Mức độ | Vấn đề | Vị trí trong code | Ảnh hưởng |
|---|---|---|---|
| **Cao** | **`LabIds` không được nạp vào JWT** — `AuthService.issueJwtAccessToken` truyền `List.of()` thay vì truy vấn `lab_members` | `iam/.../AuthService.java` (`issueJwtAccessToken`, `buildAuthTokenResponse`) | `@securityExpressions.isLabMember(#labId)`, `isLabOwner(#labId)` và STOMP `/topic/labs/{labId}/kanban` luôn từ chối vì `AuthenticatedUser.labIds` rỗng |
| **Cao** | **Sai tên bean/method trong SpEL** — dùng `@labTenantGuard.isLabOwner(authentication, #labId)` nhưng `LabTenantGuard` chỉ có `requireLabAccess`, `hasLabAccess`, `getCurrentUserLabIds` (hàm `isLabOwner` nằm ở `SecurityExpressions`) | `filmlab/.../LabOwnerController.java` | Lỗi SpEL runtime khi gọi 3 API của Lab Owner (`PUT /profile`, `POST /packages`, `PUT /capacity-rules`) |
| **Cao** | **`DigitalArchiveController` tin header `X-User-Id`** do client gửi (và `POST /rolls/{rollId}/contact-sheet` không nhận `userId` lẫn kiểm quyền sở hữu) | `digitalarchive/.../DigitalArchiveController.java` | Bất kỳ user đã đăng nhập nào gửi header `X-User-Id` của người khác có thể đọc/sửa album/frame của người đó (IDOR) |
| **Cao** | **`GoogleIdTokenVerifier` không verify chữ ký** — chỉ decode Base64 payload và kiểm `iss`, `aud`, `exp`, `email_verified`, không kiểm chữ ký JWKS của Google | `iam/.../GoogleIdTokenVerifier.java` | Token giả mạo có payload hợp lệ có thể vượt qua bước kiểm tra nếu không dùng proxy xác thực phía trước |
| **Trung bình** | **`auth:user_revoked_after:{userId}` không được đọc** — `RefreshTokenFamilyService` ghi vào Redis khi phát hiện replay token, nhưng `JwtAuthenticationFilter` chỉ kiểm `auth:blacklist:{jti}` | `security/JwtAuthenticationFilter.java`, `iam/.../RefreshTokenFamilyService.java` | Sau khi phát hiện trộm refresh token, các access token cũ còn hạn (< 15 phút) vẫn dùng được |
| **Trung bình** | **Secret webhook mặc định hardcode fallback** (`ahamove-dev-webhook-secret`, `lalamove-dev-webhook-secret`) | `delivery/.../LogisticsWebhookService.java` | Nếu lên production quên cấu hình `cfg_system_configurations`, kẻ xấu có thể tự ký webhook |

## 2. Chưa nối dây hoặc triển khai dạng Stub

| Hạng mục | Thực trạng trong code |
|---|---|
| **Giao nhận cho `LabOrder` (`booking` → `delivery`)** | `LabOrderService` tính phí ship 30.000đ và `BookingPaymentAndDeliveryListener` lắng nghe event của `delivery`, nhưng `booking` **chưa từng gọi `DeliveryFacade.createDeliveryTask`** (chỉ `marketplace` mới gọi). |
| **Logistics providers** | `AhamoveLogisticsProvider`, `LalamoveLogisticsProvider`, `InternalDriverProvider` chỉ tính phí theo công thức khoảng cách và tự sinh mã tracking giả trong bộ nhớ — **chưa gọi HTTP API** ra đối tác thật. |
| **FCM Push** | `FcmPushNotificationChannel` chỉ chạy virtual thread và ghi `log.debug`, chưa kết nối Firebase Admin SDK. |
| **RateLimit phân tán** | `RateLimitAspect` dùng `ConcurrentHashMap<String, Bucket>` trong bộ nhớ JVM thay vì Redis (`bucket4j_jdk17-lettuce` đã có trong `pom.xml` nhưng chưa nối). |
| **Frontend portals thiếu** | `frontend/` mới có cổng Customer/Consumer; **chưa có giao diện** cho Lab Owner Portal (Kanban, QR check-in, batch scan upload), Shipper PWA và Admin Backoffice. |

## 3. Sai sót wiring Event / Listener

| Hiện tượng | Chi tiết |
|---|---|
| **Listener bị gọi trùng 2 lần** | Module `marketplace` có 2 listener cùng gắn `@ApplicationModuleListener` cho `PaymentSucceededEvent` và đều gọi `MarketplaceOrderService.handlePaymentSucceeded`: `MarketplaceOrderPaymentListener` và `MarketplacePaymentAndDeliveryListener`. (Hàm xử lý có kiểm `status == PENDING_PAYMENT` nên may mắn tránh sửa dữ liệu 2 lần trong giao dịch nối tiếp, nhưng vẫn dư thừa.) |
| **Event không có nơi phát ("dead listeners")** | `BookingCreatedEvent` và `LabWorkflowEvent` được `SystemEventNotificationListener` lắng nghe nhưng không thấy nơi nào tạo/phát; `DigitalArchiveEvent` tồn tại nhưng không ai phát/nghe; `ScanQualityAnalyzedEvent` được phát nhưng chưa có listener nào tiêu thụ. |
| **Thiếu cơ chế Dead-Letter Queue** | Event trong `event_publication` vượt `app.outbox.max-retry-attempts` (5 lần) sẽ bị `OutboxRetryScheduler` bỏ qua mà chưa có alert hay API/UI xử lý lại. |

## 4. Lệch so với tài liệu cũ (`analoghub-architecture-docs/`)

| Chủ đề | Tài liệu cũ ghi | Code thực tế |
|---|---|---|
| **Số bảng DB** | 60 bảng | **71 bảng** trong Flyway V1–V4 (67 entity `@Table` + 4 bảng hạ tầng/analytics) |
| **Số chiều vector** | 1536 chiều (OpenAI) | Đổi sang **768 chiều** ở `V6__align_ai_vector_dimensions_to_768.sql` cho Ollama `nomic-embed-text` |
| **AI Model Gateway** | Đa nhà cung cấp (OpenAI/Gemini + Ollama) | Chỉ triển khai **Ollama** (`ModelProvider.OLLAMA`, mặc định `gemma3:4b`) |
| **CV Stage 1** | "OpenCV" | Viết thuần Java `ImageIO` / `BufferedImage` trong `ClassicalCvAnalyzer` |
| **Auth Refresh Token** | HttpOnly Cookie | Trả `refreshToken` trong JSON `AuthTokenResponse`, FE lưu `localStorage` (`useAuthStore`) |
| **Chuẩn Envelope** | 100% API dùng `ApiResponse` | 37/44 controller dùng `ApiResponse`; `DigitalArchiveController` và vài controller khác trả DTO trực tiếp |
| **Ranh giới `common` & `admin`** | Strict module | `common`, `security`, `admin` đánh dấu `ApplicationModule.Type.OPEN`; `admin` vẫn giao tiếp qua Facade nhưng `OPEN` tắt kiểm tra đóng gói cho 3 package này |
| **Trạng thái `LabOrder` & `FilmRoll`** | Enum máy trạng thái | Lưu dạng `String` trong entity (riêng `FilmRoll` dùng `RollKanbanService.ALLOWED_TRANSITIONS` kiểm chuyển bước) |
