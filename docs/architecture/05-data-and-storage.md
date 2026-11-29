# 05 — Data & Storage Architecture

## 1. PostgreSQL + Flyway (`db/migration`)

- **Schema migration:** Flyway chạy tự động khi khởi động (`FLYWAY_ENABLED=true`); Hibernate dùng `ddl-auto=validate`.
- **6 file migration:**
  - `V1__init_schema.sql` (13 bảng): extension `uuid-ossp`, `vector`; Outbox (`event_publication`, `event_publication_archive`), `shedlock`, `sys_idempotency_keys`, `cfg_*` (3), `iam_*` (6).
  - `V2__init_lab_booking_workflow_archive_schema.sql` (15 bảng): `lab_*` (7, gồm `lab_daily_analytics`), `bkg_*` (2), `wfl_*` (3), `arc_*` (3).
  - `V3__init_payment_delivery_market_community_schema.sql` (29 bảng): `pay_*` (7), `dlv_*` (3), `mkt_*` (6), `msg_*` (3), `com_*` (7), `ntf_*` (3).
  - `V4__init_ai_and_admin_schema.sql` (14 bảng): `ai_*` (10), `adm_*` (4).
  - `V5__seed_roles_configs_and_film_stocks.sql`: seed `iam_roles`, cấu hình `cfg_*`, danh mục `lab_film_stock_catalog`.
  - `V6__align_ai_vector_dimensions_to_768.sql`: chuyển các cột `embedding` từ `vector(1536)` về **`vector(768)`** (khớp `nomic-embed-text` của Ollama) và dựng lại index HNSW.
- **Tổng:** 71 bảng trong SQL (67 entity `@Table` + 4 bảng hạ tầng/analytics), 65 index, 128 `CHECK` constraint, 36 `REFERENCES` nội cụm.

### Quy ước bảng & thực thể

| Quy ước | Áp dụng trong code |
|---|---|
| Tiền tố theo module | `sys_`, `cfg_`, `iam_`, `lab_`, `bkg_`, `wfl_`, `arc_`, `pay_`, `dlv_`, `mkt_`, `msg_`, `com_`, `ntf_`, `ai_`, `adm_` |
| Base entity (`BaseAuditEntity`) | `id` (UUID), `created_at`, `updated_at`, `created_by`, `updated_by`, `version` (`@Version` optimistic lock) |
| Tham chiếu giữa module | Chỉ lưu cột `UUID` thô (cấm `@ManyToOne/@OneToMany` bởi ArchUnit) |
| Soft delete | 21 bảng có cột `deleted_at` (xử lý trong service/query; không dùng `@SQLRestriction`) |
| Bất biến (append-only) | `pay_wallet_ledger_entries`, `adm_audit_logs`, `wfl_film_roll_status_logs`, `dlv_tracking_logs`, webhook logs |

## 2. pgvector (HNSW)

Ba bảng lưu vector **768 chiều** với index `USING hnsw (embedding vector_cosine_ops)`:

| Bảng | Mục đích |
|---|---|
| `ai_knowledge_chunks` | Chunk kiến thức buồng tối cho RAG |
| `ai_lab_embeddings` | Vector mô tả Film Lab cho Hybrid Search & Recommender |
| `ai_listing_embeddings` | Vector mô tả máy ảnh/thiết bị cho Hybrid Search |

## 3. Elasticsearch (`search`)

Dùng cho tìm kiếm từ vựng, autocomplete, lọc facet và khoảng cách địa lý:

| Index | Mapping (`resources/elasticsearch/`) | Điểm đặc biệt |
|---|---|---|
| `LabSearchDocument` | `lab-index-mapping.json` | Analyzer tiếng Việt `icu_folding` (`vi_analyzer`, `vi_folded_analyzer`), `edge_ngram` cho autocomplete, trường `geo_point` cho lọc bán kính GPS |
| `ListingSearchDocument` | `listing-index-mapping.json` | Analyzer tiếng Việt `icu_folding`, lọc danh mục/giá/tình trạng |

- `ElasticsearchIndexInitializer` (`ApplicationRunner`) tự tạo index + mapping khi khởi động nếu `app.search.index-init-enabled=true`.
- Đồng bộ dữ liệu bất đồng bộ qua `@ApplicationModuleListener`: `LabIndexSyncListener` (khi tạo Lab) và `ListingIndexSyncListener` (khi đăng/sửa/ẩn tin).

## 4. Redis

Cấu hình trong `RedisConfig` (`Jackson` với `BasicPolymorphicTypeValidator` chỉ whitelist `com.analoghub.platform.*`, `java.util.*`, `java.time.*`, `java.math.*`, `java.lang.*`):

| Mục đích | Prefix key | TTL / ghi chú |
|---|---|---|
| Thu hồi Access Token (logout/đổi mật khẩu) | `auth:blacklist:{jti}` | Còn lại của Access Token |
| Đánh dấu replay refresh token | `auth:user_revoked_after:{userId}` | 15 phút |
| Khoá phân tán idempotency (tầng nhanh) | `idemp:lock:{key}` | Mặc định 60 giây (`SET NX EX`) |
| Cache quyền truy cập WebSocket STOMP | `sec:ws:order:{id}`, `sec:ws:dlv:{id}` | Giảm truy vấn cho SUBSCRIBE |
| Spring Cache (`@Cacheable`) | Mặc định | `app.redis.cache-ttl-minutes` (30 phút), bỏ qua giá trị null |

> Lưu ý: `RateLimitAspect` hiện dùng Bucket4j **cục bộ trong bộ nhớ (`ConcurrentHashMap`)**, chưa dùng Redis proxy manager (xem [06](./06-cross-cutting-concerns.md)).

## 5. MinIO / S3 (`common.storage`)

`StorageService` dùng AWS SDK v2 (`S3Client` + `S3Presigner`), hỗ trợ MinIO local hoặc Cloudflare R2 ở production:

| Nhóm | Prefix | Giới hạn kích thước (enum) | Content-Type | Cơ chế truy cập |
|---|---|---|---|---|
| `AVATAR`, `FILM_STOCK` | `public/avatars`, `public/film-stocks` | 2 MB | jpeg, png, webp | URL tĩnh qua `STORAGE_PUBLIC_BASE_URL` |
| `LAB_MEDIA`, `MARKETPLACE`, `COMMUNITY` | `public/{labs,marketplace,community}` | 5 MB | jpeg, png, webp | URL tĩnh |
| `ROLL_SCAN_THUMB` | `private/tenants/{labId}/orders/{orderId}/rolls/{rollId}/frames/` | 1 MB | jpeg, webp | Presigned GET URL |
| `ROLL_SCAN_PREVIEW` | nt | 5 MB | jpeg, webp | Presigned GET URL |
| `ROLL_SCAN_ORIGINAL` | nt | 25 MB | jpeg, png, webp, tiff | Presigned GET/PUT URL (kèm `Content-Disposition` khi tải) |

- Khi upload batch scan hoàn tất: backend tải ảnh gốc từ S3, dùng **Thumbnailator** sinh bản web/thumbnail WebP, và `ContactSheetGeneratorService` ghép contact sheet lưu tại `private/tenants/{labId}/orders/{orderId}/rolls/{rollId}/contact_sheet.jpg`.
- `RollScanUploadedArchiveListener` đặt `raw_expires_at = now + 30 ngày` cho bản gốc trên Archive.
