# 04 — Hướng dẫn Vận hành Backup & Recovery (PostgreSQL 16 + MinIO Scan Archive)

Tài liệu này mô tả cơ chế sao lưu tự động, bảo vệ kho ảnh scan âm bản và quy trình diễn tập khôi phục dữ liệu (Disaster Recovery Drill) của nền tảng **AnalogHub** trên stack PostgreSQL 16 (`pgvector`) + MinIO/S3-compatible.

---

## 1. Kiến trúc bảo vệ dữ liệu 3 lớp

1. **Lớp 1 — MinIO Bucket Versioning & ILM Lifecycle (`minio-init`):**
   - Bucket lưu ảnh scan khách hàng (`analoghub-media`) được bật **Bucket Versioning (`Status=Enabled`)** trong cả `docker-compose.yml` và `docker-compose.prod.yml`.
   - Khi có thao tác xóa hoặc ghi đè nhầm tệp ảnh gốc, phiên bản cũ vẫn được giữ an toàn; chính sách **ILM Lifecycle** tự động dọn phiên bản cũ (`NoncurrentVersionExpiration`) sau **60 ngày** và hủy các multipart upload dang dở sau **7 ngày**.
   - Bucket dự phòng `analoghub-backups` được khởi tạo sẵn cùng Versioning.

2. **Lớp 2 — Sao lưu tự động hằng ngày (`backup-scheduler` & `scripts/ops/backup-all.sh`):**
   - Chạy cron mặc định lúc **02:00 UTC hằng ngày** (`BACKUP_CRON=0 2 * * *`).
   - **PostgreSQL:** `pg_dump --format=custom --compress=9 --no-owner --no-privileges` (bảo toàn toàn bộ extension `pgvector`, bảng nghiệp vụ và `flyway_schema_history`) + tạo chữ ký toàn vẹn `.sha256`, lưu tại `analoghub-backups/postgres/YYYY-MM-DD/`.
   - **MinIO Media:** Đồng bộ gia tăng `mc mirror --preserve --overwrite` từ `analoghub-media` sang `analoghub-backups/media/`.
   - **Off-site S3 / Cloudflare R2 (tùy chọn):** Khi khai báo `REMOTE_BACKUP_ENDPOINT`, `REMOTE_BACKUP_ACCESS_KEY`, `REMOTE_BACKUP_SECRET_KEY`, `REMOTE_BACKUP_BUCKET`, script tự động đẩy cả dump DB lẫn ảnh scan ra ngoài vùng địa lý.
   - **Xoay vòng GFS (Grandfather-Father-Son):** Giữ **7 bản ngày gần nhất** (`postgres/`) và **4 bản Chủ nhật gần nhất** (`postgres-weekly/`), tự động xóa bản quá hạn.
   - **Metadata giám sát:** Xuất tệp `analoghub-backups/meta/last-backup.json` chứa `timestamp`, `status`, `dumpFile`, `dumpSizeBytes`, `sha256`, `mediaSynced`, `remoteSynced`, `durationSeconds`.

3. **Lớp 3 — Giám sát tự động qua Spring Boot Actuator (`BackupHealthIndicator`):**
   - Bean `@Component("backup")` đọc `analoghub-backups/meta/last-backup.json` (cache 15 phút để tránh tốn I/O S3).
   - Trả **`UP`** khi bản backup gần nhất có `status = SUCCESS` và tuổi **< 36 giờ**.
   - Trả **`DOWN`** kèm lý do chi tiết (`reason`, `ageHours`, `lastBackupAt`) khi thiếu metadata, trạng thái lỗi hoặc quá hạn 36 giờ.
   - Tắt mặc định ở profile `dev` (`ACTUATOR_HEALTH_BACKUP_ENABLED=false`), bật mặc định ở profile `prod` (`ACTUATOR_HEALTH_BACKUP_ENABLED=true`).

---

## 2. Biến môi trường cấu hình

| Biến môi trường | Mặc định | Mô tả |
|---|---|---|
| `BACKUP_BUCKET_NAME` | `analoghub-backups` | Tên bucket chứa bản sao lưu PostgreSQL + Media |
| `BACKUP_CRON` | `0 2 * * *` | Lịch cron chạy `backup-all.sh` trong container `backup-scheduler` |
| `BACKUP_RETENTION_DAYS` | `7` | Số ngày lưu giữ bản dump hằng ngày |
| `BACKUP_WEEKLY_RETENTION` | `4` | Số tuần lưu giữ bản dump Chủ nhật |
| `ACTUATOR_HEALTH_BACKUP_ENABLED` | `false` (`dev`) / `true` (`prod`) | Bật/tắt `BackupHealthIndicator` trong `/actuator/health` |
| `REMOTE_BACKUP_ENDPOINT` | *(rỗng)* | Endpoint S3/Cloudflare R2 off-site (nếu để trống chỉ backup nội bộ) |
| `REMOTE_BACKUP_ACCESS_KEY` | *(rỗng)* | Access key của kho off-site |
| `REMOTE_BACKUP_SECRET_KEY` | *(rỗng)* | Secret key của kho off-site |
| `REMOTE_BACKUP_BUCKET` | `analoghub-backups` | Bucket đích trên kho off-site |

---

## 3. Chạy Backup thủ công

### Trong môi trường Docker Production
```bash
docker exec analoghub-backup-scheduler /bin/bash /scripts/ops/backup-all.sh
```

### Trên máy Linux / macOS / WSL
```bash
POSTGRES_HOST=localhost POSTGRES_DB=analoghub POSTGRES_USER=analoghub \
PGPASSWORD=analoghub_dev_pass MINIO_ENDPOINT=http://localhost:9000 \
./scripts/ops/backup-all.sh
```

---

## 4. Quy trình Khôi phục (Recovery)

### 4.1. Khôi phục PostgreSQL
Script sẽ tự tải file dump mới nhất từ `meta/last-backup.json` (hoặc đường dẫn chỉ định), **kiểm tra SHA-256**, chạy `pg_restore --clean --if-exists` và đối chiếu bảng `flyway_schema_history`:

- **Linux / macOS:**
  ```bash
  ./scripts/ops/restore-postgres.sh
  # Hoặc chỉ định bản dump cụ thể:
  ./scripts/ops/restore-postgres.sh postgres/2026-12-09/analoghub-2026-12-09_020000.dump
  ```
- **Windows PowerShell:**
  ```powershell
  .\scripts\ops\restore-postgres.ps1
  # Hoặc chỉ định bản dump cụ thể:
  .\scripts\ops\restore-postgres.ps1 -DumpObjectKey "postgres/2026-12-09/analoghub-2026-12-09_020000.dump"
  ```

### 4.2. Khôi phục kho ảnh Scan MinIO
- **Khôi phục toàn bộ bucket `analoghub-media`:**
  ```bash
  ./scripts/ops/restore-minio.sh
  ```
  ```powershell
  .\scripts\ops\restore-minio.ps1
  ```
- **Khôi phục riêng 1 cuộn phim theo `rollId` (`rolls/{rollId}/`):**
  ```bash
  ./scripts/ops/restore-minio.sh --roll-id 550e8400-e29b-41d4-a716-446655440000
  ```
  ```powershell
  .\scripts\ops\restore-minio.ps1 -RollId "550e8400-e29b-41d4-a716-446655440000"
  ```

---

## 5. Kịch bản Diễn tập Khôi phục (Disaster Recovery Drill)

Thực hiện định kỳ trước khi go-live / bảo vệ đồ án:

1. **Chạy sao lưu đầy đủ:**
   ```bash
   docker exec analoghub-backup-scheduler /bin/bash /scripts/ops/backup-all.sh
   ```
2. **Kiểm tra Actuator Health:**
   Gọi `GET /actuator/health` (với token `ADMIN`) và xác nhận thành phần `components.backup.status == "UP"`, `ageHours == 0`.
3. **Mô phỏng sự cố mất dữ liệu:**
   - Xóa thử 1 bản ghi trong bảng nghiệp vụ (ví dụ `lab_reviews` hoặc `arc_albums`).
   - Xóa thử 1 ảnh scan gốc trong bucket `analoghub-media` theo `rolls/{rollId}/`.
4. **Thực hiện khôi phục:**
   - Chạy `restore-postgres.sh` (hoặc `.ps1`) → xác nhận SHA-256 khớp và `flyway_schema_history` có `0` migration lỗi.
   - Chạy `restore-minio.sh --roll-id <rollId>` (hoặc `.ps1`) → xác nhận tệp ảnh scan được khôi phục nguyên vẹn.
5. **Đối chiếu hậu kiểm:**
   - Truy vấn lại bản ghi DB và tải lại ảnh scan từ ứng dụng -> toàn vẹn 100%, không lỗi `ddl-auto=validate`.
