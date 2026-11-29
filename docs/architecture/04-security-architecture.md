# 04 — Security Architecture

## 1. Lớp lọc HTTP (`SecurityConfig` + `JwtAuthenticationFilter`)

- **Stateless REST:** `SessionCreationPolicy.STATELESS`, tắt CSRF, formLogin, httpBasic, logout mặc định; bật CORS từ `CorsConfig` (`app.cors.*`).
- `JwtAuthenticationFilter` (`OncePerRequestFilter`) gắn trước `UsernamePasswordAuthenticationFilter`:
  1. Đọc header `Authorization: Bearer <token>`.
  2. Parse + kiểm chữ ký **HS256** (`JwtTokenProvider` — secret đọc từ `JWT_SECRET`, nếu ngắn hơn 32 byte thì băm SHA-256).
  3. Kiểm tra `jti` trong Redis blacklist (`auth:blacklist:{jti}`). Nếu có → xoá `SecurityContext`.
  4. Tạo `AuthenticatedUser` (principal) kèm `authorities = ROLE_<role>`.
- Lỗi xác thực/phân quyền đi qua `RestSecurityErrorHandler` trả JSON chuẩn `ErrorResponse`.

### Endpoint công khai vs yêu cầu đăng nhập

| Nhóm | Đường dẫn | Quyền |
|---|---|---|
| Công khai (mọi method) | `/api/v1/auth/{register,login,oauth2/**,refresh}`, `/api/v1/webhooks/**`, `/ws/**`, `/swagger-ui/**`, `/v3/api-docs/**`, `/actuator/{health,info,prometheus}` *(và path legacy `/api/users/registration`, `/api/auth/login`)* | `permitAll()` |
| Công khai (`GET`) | `/api/v1/search/**`, `/api/v1/labs/**`, `/api/v1/film-stocks/**`, `/api/v1/marketplace/listings/**`, `/api/v1/community/{articles,discussions,workshops}/**` | `permitAll()` |
| Quản trị | `/api/v1/admin/**`, `/api/admin/**` | `hasRole("ADMIN")` |
| Còn lại | Mọi endpoint khác (kể cả `/api/v1/auth/logout`, `change-password`) | `authenticated()` + `@PreAuthorize` ở method |

## 2. JWT Claims & Refresh Token Family Rotation

### Access Token (HS256, mặc định `JWT_ACCESS_EXPIRATION_MS = 900000` = 15 phút)

| Claim | Kiểu | Nguồn |
|---|---|---|
| `sub` | `UUID` | `userId` |
| `jti` | `UUID` | dùng để blacklist khi logout / đổi mật khẩu |
| `roles` | `String[]` | `CUSTOMER`, `LAB_OWNER`, `EXPERT`, `DELIVERY_PARTNER`, `ADMIN` |
| `labIds` | `UUID[]` | danh sách Lab thành viên *(lưu ý: `AuthService` hiện đang truyền `List.of()` — xem mục 7)* |

### Refresh Token (`RefreshTokenFamilyService`, mặc định `JWT_REFRESH_EXPIRATION_MS = 604800000` = 7 ngày)

- Token thô dạng `rft_<random>`, chỉ lưu **SHA-256 hash** trong bảng `iam_refresh_tokens` kèm `token_family_id`, `device_info`, `revoked_at`, `expires_at`.
- **Single-use rotation (`POST /api/v1/auth/refresh`):**
  - Khoá bi quan dòng token (`findByTokenHashForUpdate`), kiểm tra hết hạn.
  - Đổi thành công → đánh dấu `revoked_at` cho token cũ và phát token mới **cùng `token_family_id`**.
  - **Phát hiện dùng lại (Reuse Detection):** nếu nhận được một refresh token đã `isRevoked()` → lập tức thu hồi **toàn bộ token** cùng `token_family_id`, ghi key Redis `auth:user_revoked_after:{userId}` (TTL 15 phút), và ném `AUTH_404`.
- **Logout / Đổi mật khẩu:** đưa `jti` hiện tại vào Redis `auth:blacklist:{jti}` theo thời gian sống còn lại; đổi mật khẩu thu hồi toàn bộ refresh token của user.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as AuthController / RefreshTokenFamilyService
    participant DB as iam_refresh_tokens
    participant RD as Redis

    C->>A: POST /api/v1/auth/refresh (R1)
    A->>DB: SELECT ... FOR UPDATE (hash(R1))
    alt R1 còn hiệu lực
        A->>DB: UPDATE R1.revoked_at = now
        A->>DB: INSERT R2 (cùng token_family_id)
        A-->>C: Access Token mới + R2
    else R1 đã bị revoked (nghi bị đánh cắp & replay)
        A->>DB: REVOKE tất cả token cùng token_family_id
        A->>RD: SET auth:user_revoked_after:{userId} (TTL 15m)
        A-->>C: 401 AUTH_404
    end
```

### Google OAuth2

`POST /api/v1/auth/oauth2/google` nhận `id_token` do frontend lấy từ Google. `GoogleIdTokenVerifier` tự decode payload JWT, kiểm `iss`, `aud` (nếu `GOOGLE_CLIENT_ID` đã cấu hình thật), `exp`, `email_verified=true`. *(Lưu ý: chỉ parse phần payload, không verify chữ ký JWKS của Google — xem [10](./10-known-gaps.md)).*

## 3. Phân quyền & Multi-tenant Film Lab

- **RBAC:** `RoleCode`: `CUSTOMER`, `LAB_OWNER`, `EXPERT`, `DELIVERY_PARTNER`, `ADMIN`. User mới mặc định nhận `CUSTOMER`; muốn lên `LAB_OWNER` / `EXPERT` / `DELIVERY_PARTNER` phải gửi `RoleApplication` để `ADMIN` duyệt.
- **Tenant Isolation cho Lab:**
  - `SecurityExpressions` (`@securityExpressions`): `isLabMember(#labId)`, `isLabOwner(#labId)`, `hasLabAccess(#labId)`, `isSelf(#userId)`, `isAdmin()`.
  - `LabTenantGuard`: kiểm tra `labIds` trong `AuthenticatedUser`, ném `TENANT_400` / `TENANT_403`.
  - ArchUnit kiểm tra mọi public method trên controller phạm vi Lab phải có `@PreAuthorize`.

## 4. Bảo mật WebSocket STOMP (`StompAuthChannelInterceptor`)

Kênh `/ws/**` cho phép handshake HTTP (`permitAll()`), sau đó chặn mọi frame ở **inbound channel**:

| Frame | Kiểm tra |
|---|---|
| `CONNECT` | Bắt buộc header `Authorization: Bearer <jwt>`, kiểm chữ ký + Redis blacklist; gán `Principal` vào phiên STOMP |
| `SUBSCRIBE` | **Deny-by-default**, chỉ cho phép: `/user/queue/{messages,notifications}` (và `/queue/...`), `/topic/labs/{labId}/kanban` (gọi `LabTenantGuard.requireLabAccess`), `/topic/orders/{orderId}[/rolls]` (role hợp lệ + cache `sec:ws:order:{orderId}` hoặc thành viên Lab), `/topic/delivery/{taskId}/location` (role hợp lệ + cache `sec:ws:dlv:{taskId}`) |
| `SEND` | Chỉ cho phép gửi tới `/app/chat.send` (hoặc `/chat.send`) |

## 5. Xác thực Webhook bên ngoài

Các endpoint `/api/v1/webhooks/**` là công khai ở tầng HTTP, nhưng xác thực bằng chữ ký HMAC và ghi log kiểm toán:

| Webhook | Header / Tham số chữ ký | Thuật toán & nguồn secret | Bảng log |
|---|---|---|---|
| VNPay IPN (`/vnpay-ipn`) | `vnp_SecureHash` | **HMAC-SHA512** (so sánh `MessageDigest.isEqual`), secret `VNPAY_HASH_SECRET` | `pay_webhook_logs` |
| Ahamove (`/logistics/ahamove`) | `X-Aha-Signature` | **HMAC-SHA256** hex trên raw body, config `ahamove.webhook_secret` | `dlv_webhook_logs` |
| Lalamove (`/logistics/lalamove`) | `Authorization: hmac ...` | **HMAC-SHA256** trên path + body, config `lalamove.webhook_secret` | `dlv_webhook_logs` |
| Mock (`/logistics/mock`) | — | Chỉ đăng ký bean ở profile **`!prod`** | `dlv_webhook_logs` |

## 6. S3 / MinIO Access Control

- `StorageCategory` tách rõ prefix:
  - `public/{avatars,labs,film-stocks,marketplace,community}` — `minio-init` mở quyền `s3:GetObject` công khai.
  - `private/tenants/{labId}/orders/{orderId}/rolls/{rollId}/frames/...` — **không public**, chỉ đọc/tải bằng **Presigned GET URL** và upload thẳng bằng **Presigned PUT URL** có thời hạn.

## 7. Lưu ý bảo mật phát hiện trong code hiện tại

> Chi tiết hơn xem [10-known-gaps.md](./10-known-gaps.md).

1. `AuthService.issueJwtAccessToken` hiện truyền `List.of()` vào `labIds`, nên claim `labIds` trong JWT rỗng — các endpoint dùng `isLabMember(#labId)` / `isLabOwner(#labId)` sẽ từ chối truy cập nếu không bổ sung truy vấn `lab_members`.
2. `LabOwnerController` dùng SpEL `@labTenantGuard.isLabOwner(authentication, #labId)`, nhưng class `LabTenantGuard` không có method `isLabOwner(...)` (method này nằm ở `SecurityExpressions`).
3. `DigitalArchiveController` đọc `@RequestHeader("X-User-Id")` trực tiếp thay vì lấy từ `SecurityContextHolder`; riêng `POST .../contact-sheet` không kiểm tra chủ sở hữu.
4. `GoogleIdTokenVerifier` decode payload base64url chứ chưa xác minh chữ ký JWKS của Google.
5. Key Redis `auth:user_revoked_after:{userId}` được ghi khi phát hiện replay refresh token nhưng `JwtAuthenticationFilter` chưa đọc key này để chặn access token cũ.
6. Webhook Ahamove/Lalamove có fallback secret mặc định (`ahamove-dev-webhook-secret`, `lalamove-dev-webhook-secret`) nếu chưa cấu hình trong `cfg_system_configurations`.
