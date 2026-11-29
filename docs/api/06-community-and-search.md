# 06 — Community & Search API

## 1. Bài viết chuyên gia (`ExpertArticleController` — `/api/v1/community/articles`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `GET` | `/api/v1/community/articles` | Public | — | 120 / 60s (IP) | Danh sách bài viết (`PageResponse<ExpertArticleSummaryResponse>`). Query: `category?`, `authorExpertId?`, `keyword?`, `page`, `size` (`12`) |
| `GET` | `/api/v1/community/articles/{slugOrId}` | Public | — | 120 / 60s (IP) | Chi tiết bài viết (`ExpertArticleDetailResponse` kèm thống kê like/bookmark/comment) |
| `POST` | `/api/v1/community/articles` | `hasRole('EXPERT')` | **Required** (24h) | 10 / 3600s (USER) | Đăng bài chuyên gia (201) + đưa vào hàng đợi đồng bộ RAG |
| `PUT` | `/api/v1/community/articles/{id}` | `hasRole('EXPERT')` | — | 30 / 3600s (USER) | Cập nhật bài viết (có `version` optimistic lock) |
| `DELETE` | `/api/v1/community/articles/{id}` | `EXPERT \| ADMIN` | — | 20 / 3600s (USER) | Gỡ bài (`RETRACTED`) và rút khỏi kho tri thức RAG |

- `category`: `FILM_REVIEW | DARKROOM_TECHNIQUE | CAMERA_REPAIR | BEGINNER_GUIDE`.
- `CreateExpertArticleRequest`: `title` (15..200), `contentMarkdown` (300..50000), `category`, `coverImageKey?` (max 255).
- `UpdateExpertArticleRequest`: bổ sung `status` (`DRAFT | PUBLISHED | RETRACTED`), `version` (`>= 0`).

---

## 2. Diễn đàn & Hỏi đáp (`DiscussionPostController` — `/api/v1/community/discussions`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `GET` | `/api/v1/community/discussions` | Public | — | 120 / 60s (IP) | Danh sách bài thảo luận. Query: `postType?` (`DISCUSSION\|QUESTION_QA\|PHOTO_SHOWCASE`), `unansweredOnly` (`false`), `sortBy` (`NEWEST`), `page`, `size` (`20`) |
| `GET` | `/api/v1/community/discussions/{id}` | Public | — | 120 / 60s (IP) | Chi tiết bài thảo luận (`DiscussionPostDetailResponse`, kèm ảnh đính kèm nếu có) |
| `POST` | `/api/v1/community/discussions` | Authenticated | **Required** (24h) | 15 / 3600s (USER) | Đăng bài thảo luận/Q&A mới (201). Body: `postType`, `title` (10..200), `bodyMarkdown` (20..15000), `attachedArchiveFrameId?` |
| `PATCH` | `/api/v1/community/discussions/{id}/accept-answer` | Authenticated | — | 20 / 3600s (USER) | Chủ câu hỏi Q&A chọn câu trả lời đúng (`{ "commentId": "uuid" }`) |

---

## 3. Bình luận, Tương tác & Báo cáo (`CommunityInteractionController` — `/api/v1/community`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `GET` | `/api/v1/community/comments` | Public | — | 120 / 60s (IP) | Danh sách bình luận. Query: `targetType` (`EXPERT_ARTICLE\|DISCUSSION_POST\|WORKSHOP`), `targetId` (`UUID`), `page`, `size` |
| `POST` | `/api/v1/community/comments` | Authenticated | Optional (24h) | 30 / 3600s (USER) | Đăng bình luận/trả lời (201). Body: `targetType`, `targetId`, `parentCommentId?`, `content` (2..3000) |
| `POST` | `/api/v1/community/reactions` | Authenticated | — | 60 / 60s (USER) | Bật/tắt reaction. Body: `targetType` (`EXPERT_ARTICLE\|DISCUSSION_POST\|COMMENT\|WORKSHOP`), `targetId`, `reactionType` (`LIKE\|BOOKMARK\|HELPFUL`), `active` (`Boolean`) |
| `POST` | `/api/v1/community/reports` | Authenticated | **Required** (24h) | 10 / 3600s (USER) | Báo cáo vi phạm (201). Body: `targetType` (`EXPERT_ARTICLE\|DISCUSSION_POST\|COMMENT\|MARKETPLACE_LISTING\|LAB_REVIEW`), `targetId`, `reasonCode`, `details` (15..1000) |

---

## 4. Workshop & Photowalk (`WorkshopController` — `/api/v1/community/workshops`)

| Method | Path | Auth | Idemp | Rate limit | Mô tả |
|---|---|---|---|---|---|
| `GET` | `/api/v1/community/workshops` | Public | — | 120 / 60s (IP) | Danh sách sự kiện. Query: `workshopType?` (`WORKSHOP\|PHOTOWALK`), `status` (`UPCOMING` / `ONGOING` map sang `OPEN`, hoặc `DRAFT\|OPEN\|FULL\|COMPLETED\|CANCELLED`), `freeOnly` (`false`), `page`, `size` (`12`) |
| `POST` | `/api/v1/community/workshops` | `EXPERT \| LAB_OWNER` | **Required** (24h) | 5 / 3600s (USER) | Tạo Workshop/Photowalk (201). Body: `workshopType`, `hostLabId?`, `title` (10..200), `descriptionMarkdown` (50..10000), `locationAddress` (10..300), `startTime`, `endTime`, `maxParticipants` (2..200), `ticketPriceVnd` (0..20tr) |
| `POST` | `/api/v1/community/workshops/{id}/register` | Authenticated | Optional (24h) | 10 / 3600s (USER) | Giữ chỗ sự kiện (201), trả `checkinCode` + `paymentPurpose` |
| `POST` | `/api/v1/community/workshops/{id}/checkin` | `EXPERT \| LAB_OWNER \| ADMIN` | — | 120 / 60s (USER) | Quét check-in người tham dự (`{ "checkinCode": "..." }`, 6..64 ký tự) |

---

## 5. Tìm kiếm Elasticsearch (`SearchController` — `/api/v1/search`)

Tất cả endpoint đều công khai (`permitAll()`).

| Method | Path | Rate limit (IP) | Query Params (`@ModelAttribute`) | Response (`ApiResponse<...>`) |
|---|---|---|---|---|
| `GET` | `/api/v1/search/labs` | 120 / 60s | `q?`, `lat?`, `lon?`, `radiusKm?` (0.5..200), `provinceCode?` (`^\d{2}$`), `districtCode?` (`^\d{3}$`), `formats[]?`, `processes[]?`, `scannerModels[]?`, `maxPriceVnd?` (10k..5M), `maxTurnaroundHours?` (1..720), `onlyAccepting?` (`true`), `sortBy?` (`DISTANCE\|RATING\|PRICE_ASC\|TURNAROUND_ASC`), `page` (`0`), `size` (`20`, max 50) | `LabSearchResponse` (`items[]`, `facets`, `page`, `size`, `totalElements`, `totalPages`) |
| `GET` | `/api/v1/search/labs/autocomplete` | 240 / 60s | `prefix` (`@NotBlank`, 2..60), `provinceCode?` (`^\d{2}$`), `limit` (`8`, 1..15) | `LabAutocompleteResponse` (`suggestions[]` với `highlightedName`) |
| `GET` | `/api/v1/search/listings` | 120 / 60s | `q?`, `category?`, `brand?`, `conditionGrades[]?`, `minPriceVnd?`, `maxPriceVnd?`, `allowSwap?`, `allowPriceOffer?`, `provinceCode?`, `sortBy?` (`RELEVANCE\|NEWEST\|PRICE_ASC\|PRICE_DESC`), `page` (`0`), `size` (`20`, max 50) | `ListingSearchResponse` (`items[]`, `facets`, `page`, `size`, `totalElements`, `totalPages`) |
