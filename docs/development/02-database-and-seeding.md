# 02 — Database Migrations & Seeding

## 1. Quản lý Schema bằng Flyway

- Hibernate cấu hình `ddl-auto: validate` (`JPA_DDL_AUTO=validate`): Hibernate **không tự tạo hay sửa bảng** — mọi thay đổi schema bắt buộc viết qua SQL migration trong `backend/src/main/resources/db/migration/`.
- Flyway bật `baseline-on-migrate: true`.

| Version | File | Nội dung |
|---|---|---|
| `V1` | `V1__init_schema.sql` | Extension `uuid-ossp`, `vector`; Outbox (`event_publication`, `event_publication_archive`), `shedlock`, `sys_idempotency_keys`, `cfg_*` (3), `iam_*` (6) |
| `V2` | `V2__init_lab_booking_workflow_archive_schema.sql` | `lab_*` (7, gồm `lab_daily_analytics`), `bkg_*` (2), `wfl_*` (3), `arc_*` (3) |
| `V3` | `V3__init_payment_delivery_market_community_schema.sql` | `pay_*` (7), `dlv_*` (3), `mkt_*` (6), `msg_*` (3), `com_*` (7), `ntf_*` (3) |
| `V4` | `V4__init_ai_and_admin_schema.sql` | `ai_*` (10), `adm_*` (4) với vector ban đầu `1536` chiều |
| `V5` | `V5__seed_roles_configs_and_film_stocks.sql` | Seed `iam_roles`, `cfg_fee_configurations`, `pay_wallets` hệ thống (`SYSTEM_ESCROW`, `SYSTEM_REVENUE`), 12 cuộn film chuẩn trong `lab_film_stock_catalog` |
| `V6` | `V6__align_ai_vector_dimensions_to_768.sql` | Đổi cột `embedding` sang `vector(768)` và dựng lại HNSW index cho `ai_knowledge_chunks`, `ai_lab_embeddings`, `ai_listing_embeddings` |

### Quy ước khi viết Migration mới (`V7__...sql`)

1. Đặt tên chuẩn Flyway: `V<số tiếp theo>__<mo_ta_snake_case>.sql`.
2. Tiền tố tên bảng theo module (`iam_`, `lab_`, `bkg_`, `wfl_`, `arc_`, `pay_`, `dlv_`, `mkt_`, `msg_`, `com_`, `ntf_`, `ai_`, `adm_`, `cfg_`, `sys_`).
3. Bắt buộc có các cột audit khớp `BaseAuditEntity`: `id UUID PRIMARY KEY`, `created_at`, `updated_at`, `created_by`, `updated_by`, `version BIGINT NOT NULL DEFAULT 0`.
4. **Không** đặt `FOREIGN KEY` chéo giữa các module khác nhau; chỉ dùng cột `UUID` thô.
5. Nếu thêm bảng cần soft delete, thêm `deleted_at TIMESTAMPTZ`.

### Reset DB sạch hoàn toàn ở local

```bash
docker compose down -v   # Xóa toàn bộ volume postgres, redis, es, minio, ollama!
```

Nếu chỉ muốn reset PostgreSQL:

```bash
docker exec -it analoghub-postgres psql -U analoghub -d analoghub -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
```

Sau đó chạy lại Backend để Flyway áp V1–V6 từ đầu.

---

## 2. Nạp dữ liệu thật quy mô lớn (`scripts/seed/seed_all.mjs`)

### Cấu trúc bộ dữ liệu (`scripts/seed/`)

- `collectors/part1..part7_*.py`: Các script Python thu thập & chuẩn hóa dữ liệu thật theo từng phần (tùy chọn khi muốn làm mới dữ liệu; chỉ chạy `seed_all.mjs` không cần Python hay Java).
- `data/` (`01_geo_addresses.json` .. `07_media_manifest.json`): Bộ dữ liệu JSON đã chuẩn hóa sẵn gồm `270` địa chỉ thật chuẩn GSO, `94` lab/minilab tại Việt Nam, `116` cuộn film, `194` mẫu máy ảnh/ống kính/phụ kiện buồng tối, `132` bộ ảnh scan film thật (`orig`/`preview`/`thumb`) + `22` contact sheet ghép thật.
- `assets/`: `1.001` file ảnh JPEG CC/PD hợp lệ (`61.02 MB`, mỗi ảnh `<= 250 KB`). Bản quyền và nguồn ảnh được ghi đầy đủ tại `scripts/seed/ATTRIBUTIONS.md`.
- `lib/` (`s3_client.mjs`, `sql_builder.mjs`) & `validate_seed.mjs`: Sinh SQL/ES NDJSON, ký AWS Signature V4 cho MinIO và kiểm tra toàn vẹn offline.

### Điều kiện trước khi chạy

- Các container `postgres`, `minio`, `elasticsearch` đang chạy (`docker compose up -d`).
- Backend đã khởi động ít nhất 1 lần để Flyway tạo xong bảng và `ElasticsearchIndexInitializer` tạo xong mapping (`analoghub_labs_v1`, `analoghub_listings_v1`).
- Chỉ cần Node.js (không cần Java/JDK để seed).

### Lệnh chạy (từ thư mục gốc repo)

```bash
node scripts/seed/seed_all.mjs
```

Các cờ hỗ trợ:

| Cờ | Tác dụng |
|---|---|
| `--fresh` | Truncate các bảng đã seed và tạo lại dữ liệu + recreate ES index trước khi nạp |
| `--reset-minio` | Xóa toàn bộ object trong bucket MinIO đích trước khi upload |
| `--force-upload` | Upload ghi đè lên MinIO kể cả khi `objectKey` đã tồn tại (mặc định giữ nguyên ảnh cũ) |
| `--skip-es` | Bỏ qua bước đánh chỉ mục Elasticsearch |
| `--embed-ollama` | Sinh embedding 768 chiều thật qua Ollama `nomic-embed-text` (chậm hơn vector chuẩn hóa mặc định) |
| `--sql-only` | Sinh `scripts/seed/.build/seed_all.sql` và ES NDJSON offline, không đụng Docker |

### Quy trình 4 bước của `seed_all.mjs`

1. **Build SQL & ES NDJSON (`lib/sql_builder.mjs`):** Sinh `scripts/seed/.build/seed_all.sql` (`65` bảng, `36.424` dòng) cùng `es_labs.ndjson` (`94` lab) và `es_listings.ndjson` (`650` listing).
2. **Đồng bộ ảnh lên MinIO (`http://127.0.0.1:9000`):** Tự ký AWS Signature V4, đảm bảo bucket `analoghub-media` và policy `public/*`. Mặc định kiểm tra `HEAD` trước khi `PUT` để **giữ nguyên ảnh đã có** trên MinIO nếu `objectKey` đã tồn tại (chỉ ghi đè khi truyền `--force-upload` hoặc `--reset-minio`).
3. **Seed PostgreSQL (`docker exec -i analoghub-postgres psql ...`):** Chạy `scripts/seed/.build/seed_all.sql` (idempotent bằng `ON CONFLICT`, hoặc làm sạch trước với `--fresh`).
4. **Đồng bộ Elasticsearch (`_bulk`):** Đẩy `94` lab và `650` listing vào `analoghub_labs_v1` và `analoghub_listings_v1`, rồi gọi `_refresh`.

Kiểm tra toàn vẹn dữ liệu & ảnh offline trước khi nạp:

```bash
node scripts/seed/validate_seed.mjs
```

### Tài khoản Demo (mật khẩu chung dev: `Analog@123`)

| Vai trò | Email |
|---|---|
| Customer | `khachhang@analoghub.vn` |
| Seller *(gắn role `CUSTOMER`, có tin đăng chợ)* | `nguoiban@analoghub.vn` |
| Lab Owner | `labowner@analoghub.vn` |
| Expert | `chuyengia@analoghub.vn` |
| Admin | `admin@analoghub.vn` |
| Shipper (`DELIVERY_PARTNER`) | `shipper@analoghub.vn` |

---

## 3. Nạp tri thức AI RAG (`KnowledgeSeedLoader`)

- Nằm ở `backend/src/main/resources/knowledge-seed/` gồm 8 file Markdown chuyên đề buồng tối (`01-c41-development-process.md` .. `08-darkroom-chemical-safety.md`).
- Khi backend khởi động (`ApplicationRunner`), `KnowledgeSeedLoader` tính SHA-256 của từng file; nếu chưa có hoặc nội dung thay đổi mới chunk (350–512 token) và gọi Ollama `nomic-embed-text` để ghi vào `ai_knowledge_chunks`.
- Bộ dataset benchmark RBL (chỉ dùng cho đánh giá AI qua Admin API) nằm tại `backend/src/main/resources/rbl-benchmarks/` (`retrieval-gold-150.json`, `qa-gold-120.json`, `scan-qc-benchmark-300.json`).
- Prompt template cho AI nằm tại `backend/src/main/resources/prompts/`: `advisor/film-stock-advisor-v1.0.st`, `cv/scan-qc-vision-critique-v1.2.st`, `rag/rag-system-prompt-v1.0.st` (các service đều có template fallback nội bộ nếu không đọc được file).
