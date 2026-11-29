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

## 2. Nạp dữ liệu mẫu quy mô lớn (`scripts/seed/seed_all.mjs`)

### Điều kiện trước khi chạy

- Các container `postgres`, `minio`, `elasticsearch` đang chạy (`docker compose up -d`).
- Backend đã khởi động ít nhất 1 lần để Flyway tạo xong bảng và `ElasticsearchIndexInitializer` tạo xong mapping (`analoghub_labs_v1`, `analoghub_listings_v1`).
- Có `java` trên `PATH` hoặc `JAVA_HOME` (script dùng `GenerateSeedJpegs.java` chạy trực tiếp bằng single-file source launcher của JDK; có fallback trỏ tới đường dẫn Windows cục bộ).

### Lệnh chạy (từ thư mục gốc repo)

```bash
node scripts/seed/seed_all.mjs
```

### Quy trình 4 bước của script

1. **Sinh ảnh JPEG hợp lệ (`GenerateSeedJpegs.java`):** Tạo ảnh bìa Lab, avatar, ảnh máy ảnh/film, ảnh cuộn film (`roll1`, `roll2` gồm original/preview/thumb/contact sheet) và pool ảnh mẫu vào `scripts/seed/.generated-assets/`.
2. **Upload lên MinIO (`http://127.0.0.1:9000`):** Tự ký AWS Signature V4, đảm bảo bucket `analoghub-media` và policy `public/*`, upload 52 ảnh demo + pool ảnh (concurrency 16).
3. **Seed PostgreSQL (`docker exec -i analoghub-postgres psql ...`):** Chạy `scripts/seed/seed_data.sql` và file sinh tự động `seed_bulk.sql` (idempotent bằng `ON CONFLICT`) gồm ~300 user, 100 Lab, ~500 đơn tráng film, ~200 album, ~450 listing chợ C2C, giao dịch ví/escrow, bài viết cộng đồng, thông báo, vector nhúng mẫu 768 chiều, tranh chấp và audit log.
4. **Đồng bộ Elasticsearch (`_bulk`):** Đẩy toàn bộ Lab và Listing vào `analoghub_labs_v1` và `analoghub_listings_v1` theo từng batch 200 documents, rồi gọi `_refresh`.

### Tài khoản Demo (mật khẩu chung dev: `Analog@123`)

| Vai trò | Email |
|---|---|
| Customer | `khachhang@analoghub.vn` |
| Seller *(gắn role `CUSTOMER`, có tin đăng chợ)* | `nguoiban@analoghub.vn` |
| Lab Owner | `labowner@analoghub.vn` |
| Expert | `chuyengia@analoghub.vn` |
| Admin | `admin@analoghub.vn` |

---

## 3. Nạp tri thức AI RAG (`KnowledgeSeedLoader`)

- Nằm ở `backend/src/main/resources/knowledge-seed/` gồm 8 file Markdown chuyên đề buồng tối (`01-c41-development-process.md` .. `08-darkroom-chemical-safety.md`).
- Khi backend khởi động (`ApplicationRunner`), `KnowledgeSeedLoader` tính SHA-256 của từng file; nếu chưa có hoặc nội dung thay đổi mới chunk (350–512 token) và gọi Ollama `nomic-embed-text` để ghi vào `ai_knowledge_chunks`.
- Bộ dataset benchmark RBL (chỉ dùng cho đánh giá AI qua Admin API) nằm tại `backend/src/main/resources/rbl-benchmarks/` (`retrieval-gold-150.json`, `qa-gold-120.json`, `scan-qc-benchmark-300.json`).
- Prompt template cho AI nằm tại `backend/src/main/resources/prompts/`: `advisor/film-stock-advisor-v1.0.st`, `cv/scan-qc-vision-critique-v1.2.st`, `rag/rag-system-prompt-v1.0.st` (các service đều có template fallback nội bộ nếu không đọc được file).
