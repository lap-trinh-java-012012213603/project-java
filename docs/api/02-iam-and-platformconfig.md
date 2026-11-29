# 02 — IAM & Platform Config API

## 1. Xác thực & Phiên (`AuthController` — `/api/v1/auth`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Optional (24h) | 5 / 300s (IP) | Đăng ký tài khoản mới (`CUSTOMER`), trả token pair |
| `POST` | `/api/v1/auth/login` | Public | — | 10 / 60s (IP) | Đăng nhập email/mật khẩu |
| `POST` | `/api/v1/auth/oauth2/google` | Public | — | 10 / 60s (IP) | Đăng nhập bằng Google `idToken` |
| `POST` | `/api/v1/auth/refresh` | Public | **Required** (1h) | 20 / 60s (IP) | Xoay vòng refresh token (single-use family) |
| `POST` | `/api/v1/auth/logout` | Authenticated | — | 30 / 60s (USER) | Thu hồi access token (blacklist Redis) + refresh token |
| `POST` | `/api/v1/auth/change-password` | Authenticated | **Required** (1h) | 5 / 300s (USER) | Đổi mật khẩu và thu hồi toàn bộ phiên cũ |

### Request Payloads chính

- **`POST /register` (`RegisterUserRequest`):**
  - `email` (`@NotBlank @Email`, max 150)
  - `phoneNumber` (`@NotBlank @Pattern`)
  - `password` (`@NotBlank @Size(8..72) @Pattern`)
  - `fullName` (`@NotBlank @Size(2..120)`)
  - `stylePreferences` (tùy chọn `StylePreferencesDto`: `favoriteFormats[]`, `favoriteProcesses[]`, `preferredColorTones[]`, `favoriteCameras[]`, `shootingLevel`)
- **`POST /login` (`LoginRequest`):** `email`, `password`, `deviceInfo?` (max 255).
- **`POST /oauth2/google` (`GoogleOAuth2LoginRequest`):** `idToken` (`@NotBlank`, max 4096), `deviceInfo?`.
- **`POST /refresh` (`RefreshTokenRequest`):** `refreshToken` (`@NotBlank`, max 256).
- **`POST /logout` (`LogoutRequest`, body tùy chọn):** `refreshToken?`.
- **`POST /change-password` (`ChangePasswordRequest`):** `currentPassword`, `newPassword` (`8..72`, pattern), `confirmNewPassword`.

### Response (`AuthTokenResponse`, 201 cho register / 200 cho còn lại)

```json
{
  "accessToken": "eyJ...",
  "refreshToken": "rft_...",
  "tokenType": "Bearer",
  "expiresInSeconds": 900,
  "refreshExpiresInSeconds": 604800,
  "isNewUser": true,
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "phoneNumber": "090...",
    "fullName": "Nguyen Van A",
    "avatarUrl": "https://...",
    "accountStatus": "ACTIVE",
    "authProvider": "LOCAL",
    "roles": ["CUSTOMER"],
    "labMemberships": [],
    "stylePreferences": { ... },
    "createdAt": "2026-11-29T13:00:00Z"
  }
}
```

> Lưu ý: `SecurityConfig` cũng cho `permitAll` hai đường dẫn legacy `/api/users/registration` và `/api/auth/login`, nhưng không có controller nào map vào chúng.

---

## 2. Hồ sơ & Ảnh đại diện (`UserProfileController` — `/api/v1/users/me`)

Tất cả endpoint yêu cầu `@PreAuthorize("isAuthenticated()")`.

| Method | Path | Rate limit | Request | Response (`ApiResponse<...>`) |
|---|---|---|---|---|
| `GET` | `/api/v1/users/me` | 60 / 60s (USER) | — | `UserProfileDto` |
| `PUT` | `/api/v1/users/me` | 20 / 60s (USER) | `UpdateUserProfileRequest` (`fullName`, `phoneNumber`, `avatarKey?`, `stylePreferences?`) | `UserProfileDto` |
| `POST` | `/api/v1/users/me/avatar` | 15 / 60s (USER) | `multipart/form-data`, part `file` | `UserProfileDto` |
| `POST` | `/api/v1/users/me/avatar/presign` | 20 / 60s (USER) | `PresignAvatarRequest` (`fileName`, `contentType`, `fileSizeBytes` 1..2MB) | `PresignedAvatarUpload` |
| `PUT` | `/api/v1/users/me/avatar` | 20 / 60s (USER) | `UpdateAvatarKeyRequest` (`avatarKey` khớp `^public/avatars/.*\.(jpg|jpeg|png|webp)$`) | `UserProfileDto` |

---

## 3. Sổ địa chỉ (`UserAddressController` — `/api/v1/users/me/addresses`)

Tất cả yêu cầu `@PreAuthorize("isAuthenticated()")`.

| Method | Path | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|
| `GET` | `/api/v1/users/me/addresses` | — | 60 / 60s (USER) | Danh sách địa chỉ của tôi (`List<UserAddressDto>`) |
| `POST` | `/api/v1/users/me/addresses` | **Required** (24h) | 15 / 60s (USER) | Thêm địa chỉ mới (201) |
| `PUT` | `/api/v1/users/me/addresses/{id}` | — | 20 / 60s (USER) | Cập nhật địa chỉ |
| `DELETE` | `/api/v1/users/me/addresses/{id}` | — | 20 / 60s (USER) | Xóa địa chỉ, trả `DeleteUserAddressResponse` (`deletedAddressId`, `newDefaultAddressId`) |

**`UpsertUserAddressRequest`:** `recipientName` (2..120), `recipientPhone` (pattern), `fullAddress` (10..300), `wardCode`, `districtCode`, `provinceCode`, `latitude?` (-90..90), `longitude?` (-180..180), `isDefault` (`@NotNull`).

---

## 4. Đơn nâng cấp vai trò (`RoleApplicationController` — `/api/v1/role-applications`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/v1/role-applications` | `hasRole('CUSTOMER')` | **Required** (24h) | 5 / 3600s (USER) | Nộp hồ sơ lên `LAB_OWNER`, `EXPERT`, hoặc `DELIVERY_PARTNER` (201) |
| `GET` | `/api/v1/role-applications/me` | Authenticated | — | 60 / 60s (USER) | Xem hồ sơ của tôi; query `status?`: `PENDING \| APPROVED \| REJECTED` |

**`SubmitRoleApplicationRequest`:** `{ "requestedRole": "LAB_OWNER | EXPERT | DELIVERY_PARTNER", "portfolioPayload": { ... } }`
Ràng buộc `portfolioPayload` theo từng role (`RoleApplicationPayloadValidator`):
- `LAB_OWNER`: bắt buộc `proposedLabName`, `labAddress`, `equipmentList` (collection không rỗng), `supportedProcesses` (collection không rỗng).
- `EXPERT`: bắt buộc `specialtyAreas` (collection không rỗng).
- `DELIVERY_PARTNER`: bắt buộc `vehicleType`, `licensePlate`.
- Các khóa ảnh/tài liệu (`evidenceDocumentKeys`, `idCardImageKeys`, `labPhotoS3Keys`) nếu có phải thuộc user nộp đơn.

---

## 5. Cấu hình nền tảng (`PlatformConfigController` — `/api/v1/platform-configs`)

| Method | Path | Auth | Rate limit | Query / Response (`ApiResponse<...>`) |
|---|---|---|---|---|
| `GET` | `/api/v1/platform-configs/service-categories` | Public | 120 / 60s (IP) | `categoryGroup?` (`DEVELOPING \| SCANNING \| PRINTING`), `activeOnly?` (default `true`) → `List<ServiceCategoryDto>` |
| `GET` | `/api/v1/platform-configs/fee-rules` | Authenticated | 60 / 60s (USER) | `feeScope?` (`LAB_ORDER \| MARKETPLACE_SALE \| MARKETPLACE_SWAP \| WORKSHOP_TICKET`) → `List<FeeConfigDto>` |
| `GET` | `/api/v1/platform-configs/public-settings` | Public | 120 / 60s (IP) | Map các cấu hình công khai an toàn (`Map<String, Object>`) |
