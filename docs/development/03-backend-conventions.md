# 03 — Quy ước lập trình Backend

## 1. Cấu trúc Module & Ranh giới Spring Modulith

- Mỗi package cấp 1 dưới `com.analoghub.platform.*` là một **module** (`detection-strategy: direct-sub-packages`).
- **Thứ tự gói bên trong module:**
  - Giao tiếp công khai (gắn `@NamedInterface` trong `package-info.java`): `facade/`, `dto/`, `event/`
  - Nội bộ (cấm module khác import trực tiếp): `domain/`, `repository/`, `service/`, `controller/`, `listener/`, `scheduler/`, adapter (`provider/`, `gateway/`, `client/`, `channel/`)
- **Luật bắt buộc được test tự động bởi `ModuleBoundaryTests`:**
  1. Đồ thị phụ thuộc giữa các module **không được có chu trình** (`ApplicationModules.verify()`).
  2. Không module nào được phụ thuộc ngược vào `admin`.
  3. Không truy cập trực tiếp `domain`, `repository`, `service` của module khác (ngoại trừ `common`, `security`, `admin` đang mở `Type.OPEN`).
  4. Chỉ package `..payment..` được chạm vào `payment.repository` và `payment.domain` (mọi thay đổi tiền/ví đi qua `PaymentFacade`).
  5. Mọi controller phạm vi Lab phải có `@PreAuthorize` kiểm soát tenant.
  6. **Cấm `@ManyToOne`, `@OneToMany`, `@OneToOne`, `@ManyToMany`** trên entity; tham chiếu giữa bảng/module dùng cột `UUID`.

---

## 2. Entity, Mapper & Lombok + MapStruct

- Entity kế thừa `BaseAuditEntity` (`id`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`, `version` với `@Version`).
- Thứ tự annotation processor trong `backend/pom.xml` là cố định:
  **`lombok` → `lombok-mapstruct-binding` → `mapstruct-processor`**
  kèm compiler args `-Amapstruct.defaultComponentModel=spring` và `-Amapstruct.unmappedTargetPolicy=WARN`.
  > Khi viết `@Mapper`, không cần `componentModel = "spring"` thủ công, nhưng tránh để sót field đích gây warning biên dịch.

---

## 3. Quy ước Controller, Auth & Cross-cutting

### 3.1. Xác thực & Phân quyền
- Luôn lấy user hiện tại qua `SecurityContextUtils.getRequiredCurrentUserId()` / `getRequiredCurrentUser()` *(hoặc `Authentication` đã xác thực)* — **tránh tin header tự truyền từ client** như `X-User-Id`.
- Với endpoint của Lab Owner / Lab Member, dùng `@PreAuthorize("@securityExpressions.isLabMember(#labId)")` hoặc `@securityExpressions.isLabOwner(#labId)` *(lưu ý bug hiện tại đã ghi ở [10-known-gaps.md](../architecture/10-known-gaps.md): `LabOwnerController` đang gọi nhầm `@labTenantGuard.isLabOwner(...)`, và `AuthService` chưa nạp `labIds` vào JWT).*

### 3.2. Response & Xử lý lỗi
- Bọc kết quả trong `ApiResponse.success(...)` (hoặc `ApiResponse` + `PageResponse.from(...)` với field `item`).
- Ném `BusinessException(ErrorCode.XXX, "thông điệp tiếng Việt rõ ràng")` hoặc subclass (`AuthException`, `OrderException`, `LabException`, `MarketplaceException`, `CommunityException`, `ArchiveStorageException`, `AiServiceException`, `ResourceNotFoundException`, `DuplicateResourceException`, `TenantAccessDeniedException`).
- Thêm mã lỗi mới vào `ErrorCode` kèm HTTP status chuẩn; không catch `Exception` chung chung rồi nuốt lỗi trong controller vì `GlobalExceptionHandler` đã xử lý tập trung.

### 3.3. Idempotency & Rate Limiting
- Mọi endpoint tạo đơn, thanh toán, rút tiền, đổi mật khẩu, refresh, duyệt admin hoặc gửi hành động lặp nguy hiểm phải gắn `@Idempotent(required = true, ...)`.
- Gắn `@RateLimit(keyPrefix = "<module>:<action>", capacity = ..., windowSeconds = ..., scope = RateLimitScope.USER | IP)` cho endpoint công khai, AI, auth, thanh toán và thao tác ghi.

### 3.4. Admin Audit
- Mọi thao tác quản trị làm thay đổi dữ liệu nên gắn `@AdminAudited(...)` và trả DTO triển khai `AuditableResult<?>` để `AdminAuditLogAspect` ghi `old_values` / `new_values` vào `adm_audit_logs`.

---

## 4. Event, Listener & Scheduler

- **Phát event:** dùng `ApplicationEventPublisher.publishEvent(...)` **bên trong `@Transactional`** để Spring Modulith ghi đồng thời vào bảng Outbox `event_publication`.
- **Nhận event:**
  - Dùng **`@ApplicationModuleListener`** cho các phản ứng bất đồng bộ xuyên module (gửi thông báo, index Elasticsearch, tạo embedding AI, cập nhật marketplace/community sau thanh toán). Listener **bắt buộc phải idempotent** vì Outbox có thể retry (tối đa 5 lần).
  - Chỉ dùng `@EventListener` + `@Transactional` khi cần chạy đồng bộ trong cùng transaction nguồn.
- **Scheduler:** Mọi `@Scheduled` phải đi kèm `@SchedulerLock(name = "...", lockAtLeastFor = "...", lockAtMostFor = "...")` với `lockAtMostFor` nhỏ hơn chu kỳ chạy để tránh chồng chéo.
