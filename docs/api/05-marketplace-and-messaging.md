# 05 — Marketplace & Messaging (REST) API

## 1. Tin đăng máy ảnh & thiết bị (`MarketplaceListingController` — `/api/v1/marketplace/listings`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/v1/marketplace/listings/images/presign` | `CUSTOMER \| EXPERT \| LAB_OWNER` | — | 30 / 60s (USER) | Lấy `uploadPutUrl` ký sẵn upload ảnh lên S3/MinIO (`PresignedImageUploadResponse`) |
| `POST` | `/api/v1/marketplace/listings` | `CUSTOMER \| EXPERT \| LAB_OWNER` | **Required** (24h) | 10 / 3600s (USER) | Tạo tin đăng mới (201), trả `ListingDetailResponse` |
| `PUT` | `/api/v1/marketplace/listings/{id}` | Authenticated | — | 30 / 3600s (USER) | Cập nhật tin đăng (`UpdateListingRequest`, có `version` optimistic lock) |
| `DELETE` | `/api/v1/marketplace/listings/{id}` | Authenticated | — | 20 / 3600s (USER) | Xóa mềm tin đăng (`DeleteListingResponse`: `id`, `deletedAt`) |
| `GET` | `/api/v1/marketplace/listings/me` | Authenticated | — | 60 / 60s (USER) | Danh sách tin đăng của tôi (`PageResponse<MarketplaceListingDto>`, query `page`, `size`) |
| `GET` | `/api/v1/marketplace/listings/{slugOrId}` | Public | — | 120 / 60s (IP) | Chi tiết tin đăng (`ListingDetailResponse`, kèm `sellerProfile`, `viewerActiveOffer`) |

### `CreateListingRequest` / `UpdateListingRequest`

- `title` (10..200), `description` (30..5000)
- `category`: `CAMERA_BODY | LENS | FILM_ROLL | FLASH_ACCESSORY | DARKROOM_GEAR`
- `brand` (max 64), `modelName` (max 120)
- `conditionGrade`: `MINT | NEAR_MINT | EXCELLENT | USER_GOOD | FOR_PARTS`
- `technicalSpecs`: `{ shutterSpeedAccuracy?, lightMeterStatus?, opticsCondition?, lightSealCondition?, mountType?, serialNumber? }`
- `priceVnd` (`10,000.00` .. `500,000,000.00`), `allowPriceOffer` (`Boolean`), `allowSwap` (`Boolean`), `preferredSwapItems?` (max 500)
- `provinceCode` (`^[0-9]{2}$`), `districtCode` (`^[0-9]{3}$`), `imageS3Keys` (`1..10` khóa S3)
- `UpdateListingRequest` bổ sung: `status` (`DRAFT | PUBLISHED | RESERVED | SOLD | EXPIRED | HIDDEN_BY_ADMIN`), `version` (`>= 0`).

---

## 2. Trả giá & Giao lưu đổi máy (`ListingOfferController` — `/api/v1/marketplace`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/v1/marketplace/listings/{id}/offers` | `CUSTOMER \| EXPERT \| LAB_OWNER` | **Required** (24h) | 15 / 3600s (USER) | Gửi đề nghị trả giá / đổi máy (201). Tự mở hội thoại & đẩy thẻ `OFFER_CARD` |
| `GET` | `/api/v1/marketplace/listings/{id}/offers` | Authenticated | — | 60 / 60s (USER) | Xem danh sách offer của tin đăng; query `status?`, `page`, `size` |
| `PATCH` | `/api/v1/marketplace/offers/{offerId}` | Authenticated | **Required** (24h) | 30 / 3600s (USER) | Phản hồi offer (`OfferUpdatedResponse`) |

- **`CreateOfferRequest`:** `offerType` (`PRICE | SWAP | SWAP_WITH_CASH`), `offeredPriceVnd?`, `swapOfferedListingId?`, `swapItemDescription?` (max 1000), `cashTopupVnd?`, `messageToSeller?` (max 500).
- **`RespondOfferRequest`:** `action` (`ACCEPT | REJECT | COUNTER | CANCEL`), `counterAmountVnd?`, `responseNote?` (max 500).

---

## 3. Đơn hàng Chợ C2C (`MarketplaceOrderController` — `/api/v1/marketplace/orders`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/v1/marketplace/orders` | `CUSTOMER \| EXPERT \| LAB_OWNER` | **Required** (24h) | 10 / 3600s (USER) | Tạo đơn mua/đổi (201), giữ chỗ tin (`RESERVED`), hạn thanh toán 15 phút |
| `GET` | `/api/v1/marketplace/orders/me` | Authenticated | — | 60 / 60s (USER) | Danh sách đơn của tôi. Query: `role` (`BUYER \| SELLER`, **bắt buộc**), `status?`, `page`, `size` |
| `GET` | `/api/v1/marketplace/orders/{id}` | Authenticated | — | 60 / 60s (USER) | Chi tiết đơn (`MarketOrderDetailResponse`: `financials`, `escrowStatus`, `conversationId`, `inspectionDeadlineAt`) |
| `POST` | `/api/v1/marketplace/orders/{id}/ship` | Authenticated (Seller) | **Required** (24h) | 20 / 3600s (USER) | Đóng gói & tạo vận đơn giao hàng (`ShipMarketOrderResponse`) |
| `POST` | `/api/v1/marketplace/orders/{id}/confirm-received` | Authenticated (Buyer) | **Required** (24h) | 20 / 3600s (USER) | Xác nhận nhận hàng & giải ngân Escrow vào ví Seller (`ConfirmOrderReceivedResponse`) |
| `POST` | `/api/v1/marketplace/orders/{id}/reviews` | Authenticated (Buyer) | — | 15 / 3600s (USER) | Đánh giá người bán (`CreateSellerReviewRequest`: `rating` 1..5, `itemAsDescribed`, `comment` 10..1000) |

**Payloads:**
- `CreateMarketOrderRequest`: `listingId`, `acceptedOfferId?`, `shippingAddressId`, `deliveryProvider` (`AHAMOVE | LALAMOVE | INTERNAL_DRIVER | MOCK`), `buyerNote?` (max 500).
- `ShipMarketOrderRequest`: `pickupAddressId`, `packagingVideoOrPhotoKeys` (1..5 khóa S3), `sellerPickupNote?` (max 300).
- `ConfirmOrderReceivedRequest` (tùy chọn): `inspectionNote?` (max 500).

---

## 4. Hội thoại REST (`ConversationController` — `/api/v1/conversations`)

Mọi endpoint yêu cầu `@PreAuthorize("isAuthenticated()")`. Gửi tin nhắn realtime thực hiện qua STOMP (`/app/chat.send` — xem [09-websocket-stomp.md](./09-websocket-stomp.md)).

| Method | Path | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|
| `POST` | `/api/v1/conversations` | Optional | 30 / 60s (USER) | Mở hoặc lấy lại hội thoại theo ngữ cảnh (201 nếu mới, 200 nếu đã có) |
| `GET` | `/api/v1/conversations` | — | 120 / 60s (USER) | Hộp thư hội thoại (`ConversationInboxResponse`). Query: `contextType?`, `unreadOnly` (`false`), `page` (`0`), `size` (`20`) |
| `GET` | `/api/v1/conversations/{id}/messages` | — | 180 / 60s (USER) | Lịch sử tin nhắn dạng con trỏ (`CursorMessagePageResponse`). Query: `beforeCursor?`, `limit` (`30`) |
| `PATCH` | `/api/v1/conversations/{id}/read` | — | 120 / 60s (USER) | Đánh dấu đã đọc toàn bộ tin nhắn trong hội thoại |

**`OpenConversationRequest`:** `contextType` (`MARKET_LISTING | MARKET_ORDER | LAB_ORDER`), `contextReferenceId` (`UUID`), `recipientUserId` (`UUID`), `contextTitleSnapshot?` (max 200), `initialMessage?` (1..2000).
