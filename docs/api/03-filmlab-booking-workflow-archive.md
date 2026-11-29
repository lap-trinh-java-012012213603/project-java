# 03 — FilmLab, Booking, Lab Workflow & Digital Archive API

## 1. Film Lab & Danh mục Film (`filmlab`)

> Lưu ý: Các controller trong `filmlab` trả **payload trần** (không bọc `ApiResponse`).

| Controller | Method | Path | Auth | Mô tả |
|---|---|---|---|---|
| `FilmLabPublicController` | `GET` | `/api/v1/labs/{slugOrId}` | Public | Chi tiết Lab (`LabDetailResponse`: `lab`, `packages[]`, `capacities[]`). Phát `LabViewedEvent` |
| `FilmStockCatalogController` | `GET` | `/api/v1/film-stocks` | Public | Toàn bộ danh mục `FilmStockCatalog` |
| `LabOwnerController` | `PUT` | `/api/v1/labs/{labId}/owner/profile` | **⚠ SpEL lỗi** | Cập nhật hồ sơ Lab (`UpdateLabProfileRequest`: `name`, `bio`, `phone`, `fullAddress`, `districtCode`, `provinceCode`) → `Lab` |
| `LabOwnerController` | `POST` | `/api/v1/labs/{labId}/owner/packages` | **⚠ SpEL lỗi** | Thêm gói dịch vụ (`ServicePackageRequest`: `categoryCode`, `name`, `filmFormat`, `processType`, `scanResolution`, `devFeeVnd`, `scanFeeVnd`, `estimatedHours`) → `ServicePackage` |
| `LabOwnerController` | `PUT` | `/api/v1/labs/{labId}/owner/capacity-rules` | **⚠ SpEL lỗi** | Cập nhật công suất (`UpdateCapacityRuleRequest`: `processType`, `maxDailyRolls`, `baseTurnaroundHours`, `penaltyHoursPerBatch`, `isAcceptingOrders`) → `LabCapacityRule` |

> **⚠ Bug SpEL:** `LabOwnerController` dùng `@PreAuthorize("@labTenantGuard.isLabOwner(authentication, #labId)")` nhưng `LabTenantGuard` không có method `isLabOwner` (nên gọi sẽ lỗi). Ngoài ra `LabReviewService.postReview` chưa có endpoint REST.

---

## 2. Đặt đơn tráng/scan (`booking`)

Tất cả endpoint dưới đây đều yêu cầu đăng nhập (theo `SecurityConfig`) và bọc `ApiResponse<T>`.

### Khách hàng (`BookingCustomerController` — `/api/v1/bookings/orders`)

| Method | Path | Idemp | Mô tả |
|---|---|---|---|
| `POST` | `/api/v1/bookings/orders` | Optional | Tạo đơn đặt lịch (201), tự giữ công suất Lab |
| `GET` | `/api/v1/bookings/orders/me` | — | Danh sách đơn của tôi (`List<LabOrderResponse>`) |
| `GET` | `/api/v1/bookings/orders/{orderId}` | — | Chi tiết một đơn (`LabOrderResponse`) |
| `POST` | `/api/v1/bookings/orders/{orderId}/cancel` | — | Hủy đơn (`CancelOrderRequest`: `{ "reason": "..." }`) |

**`CreateLabOrderRequest`:**
```json
{
  "labId": "uuid",
  "fulfillmentIn": "SELF_DROP_OFF | PICKUP_DELIVERY",
  "fulfillmentOut": "DIGITAL_ONLY | SELF_PICKUP_NEGATIVE | RETURN_DELIVERY_NEGATIVE",
  "negativeHandlingPolicy": "HOLD_30_DAYS",
  "items": [
    {
      "servicePackageId": "uuid",
      "filmStockId": "uuid-optional",
      "rollQuantity": 2,
      "pushPullStops": 0
    }
  ]
}
```
(`rollQuantity >= 1`; phí ship tự cộng `30,000 VND` nếu `PICKUP_DELIVERY` hoặc `RETURN_DELIVERY_NEGATIVE`.)

### Chủ Lab (`BookingLabOwnerController` — `/api/v1/my-labs/{labId}/orders`)

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| `POST` | `/api/v1/my-labs/{labId}/orders/{orderId}/reject` | `@securityExpressions.isLabOwner(#labId)` | Lab từ chối đơn (`CancelOrderRequest`), hoàn công suất & hoàn tiền nếu đã trả |

---

## 3. Quy trình Buồng tối & Upload Scan (`labworkflow`)

Tất cả các controller dưới đây yêu cầu `@PreAuthorize("@securityExpressions.isLabMember(#labId)")`.

### Kanban & Cuộn trắng (`LabKanbanController` — `/api/v1/my-labs/{labId}/rolls`)

| Method | Path | Wrapper | Request / Response |
|---|---|---|---|
| `GET` | `/api/v1/my-labs/{labId}/rolls/kanban` | `ApiResponse` | `List<FilmRollResponse>` |
| `PATCH` | `/api/v1/my-labs/{labId}/rolls/{rollId}/status` | `ApiResponse` | Body: `{ "targetStatus": "..." }` → `FilmRollResponse` (đồng thời đẩy STOMP) |
| `POST` | `/api/v1/my-labs/{labId}/rolls/{rollId}/blank-roll` | `ApiResponse` | Body: `{ "note": "..." }` → chuyển `BLANK_ROLL_DETECTED`, hoàn phí scan vào ví khách |

Các bước chuyển `targetStatus` hợp lệ (`RollKanbanService`): `CHECKED_IN` → `DEVELOPING | CANCELLED`; `DEVELOPING` → `WASHING_DRYING | BLANK_ROLL_DETECTED`; `WASHING_DRYING` → `SCANNING | BLANK_ROLL_DETECTED | COMPLETED`; `SCANNING` → `POST_PROCESSING_QC | BLANK_ROLL_DETECTED`; `POST_PROCESSING_QC` → `COMPLETED`; `COMPLETED` → `NEGATIVE_RETURNED`; `BLANK_ROLL_DETECTED` → `NEGATIVE_RETURNED | COMPLETED`.

### Check-in QR (`RollQrCheckInLabOwnerController` — `/api/v1/my-labs/{labId}/rolls`)

| Method | Path | Wrapper | Request / Response |
|---|---|---|---|
| `POST` | `/api/v1/my-labs/{labId}/rolls/qr-checkin` | `ApiResponse` | Body: `{ "qrTokenOrRollCode": "..." }` → `FilmRollResponse` (`CHECKED_IN`, tính `slaDeadlineAt`) |

### Upload Batch Scan (`ScanBatchUploadController` — `/api/v1/labs/{labId}/rolls/{rollId}/scan-batches`)

> Lưu ý: Controller này trả **payload trần** (không bọc `ApiResponse`).

| Method | Path | Request / Response |
|---|---|---|
| `POST` | `.../scan-batches/presign` | Body: `InitiateScanBatchRequest` (`frames`: 1..45 phần tử `{ frameNumber (1..45), fileName, contentType, fileSizeBytes }`) → `InitiateScanBatchResponse` (gồm `batchId`, `s3Prefix`, danh sách `uploadPutUrl` ký sẵn PUT thẳng lên MinIO/S3) |
| `POST` | `.../scan-batches/{batchId}/confirm` | Body (tùy chọn): `ConfirmScanBatchRequest` (`frames[]` gồm `frameNumber`, `s3KeyOriginal`, `widthPx`, `heightPx`, `sizeBytes`, `sha256Checksum`). Trả `200 OK` rỗng; sinh thumbnail/web WebP, tạo Digital Archive + Contact Sheet + chạy AI QC |

---

## 4. Kho ảnh số (`DigitalArchiveController` — `/api/v1/archive`)

> **⚠ Lưu ý:**
> 1. Toàn bộ controller trả **payload trần** (không bọc `ApiResponse`).
> 2. 9/10 endpoint yêu cầu header `X-User-Id: <uuid>` (không đọc từ JWT — xem [docs/architecture/10-known-gaps.md](../architecture/10-known-gaps.md)).
> 3. `POST /rolls/{rollId}/contact-sheet` không nhận `X-User-Id` và không kiểm quyền sở hữu.

| Method | Path | Header / Query / Body | Response |
|---|---|---|---|
| `POST` | `/api/v1/archive/albums` | `X-User-Id`, Body: `SaveAlbumRequest` (`title`, `description?`, `visibility?`) | `ArchiveAlbumDto` |
| `GET` | `/api/v1/archive/albums` | `X-User-Id` | `List<ArchiveAlbumDto>` |
| `DELETE` | `/api/v1/archive/albums/{albumId}` | `X-User-Id` | `204 No Content` |
| `GET` | `/api/v1/archive/rolls` | `X-User-Id` | `List<ArchiveRollDetailResponse>` |
| `GET` | `/api/v1/archive/rolls/{rollId}` | `X-User-Id` | `ArchiveRollDetailResponse` (kèm `frames[]`, `contactSheetUrl`) |
| `PATCH` | `/api/v1/archive/rolls/{rollId}/metadata` | `X-User-Id`, Body: `UpdateRollMetadataRequest` (`albumId?`, `rollTitle?`, `cameraModel?`, `lensModel?`, `shotIso?`, `shotDate?`, `scanScannerModel?`) | `ArchiveRollDetailResponse` |
| `POST` | `/api/v1/archive/rolls/{rollId}/contact-sheet` | *(không có `X-User-Id`)* | `{ "contactSheetS3Key": "..." }` |
| `PATCH` | `/api/v1/archive/frames/{frameId}` | `X-User-Id`, Query: `isFavorite?` (Boolean), Body?: `Map<String, Object>` (`exifMetadata`) | `ArchiveRollDetailResponse.FrameDto` |
| `GET` | `/api/v1/archive/frames/{frameId}/download-url` | `X-User-Id` | `{ "downloadUrl": "https://..." }` (Presigned GET bản gốc) |
| `GET` | `/api/v1/archive/rolls/{rollId}/download-links` | `X-User-Id` | `List<FrameDownloadLinkDto>` (danh sách link tải cả cuộn) |
