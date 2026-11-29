# 03 — Vận hành, Giám sát & Scale

## 1. Healthcheck & Observability

### Thực trạng Actuator trong mã nguồn
- `pom.xml` đã có `spring-boot-starter-actuator` và `SecurityConfig` đã `permitAll()` 3 đường dẫn:
  - `/actuator/health`
  - `/actuator/info`
  - `/actuator/prometheus`
- **Điểm thiếu cần bổ sung nếu muốn monitor bằng Prometheus/Grafana:**
  - `application.yml` chưa khai báo `management.endpoints.web.exposure.include=health,info,prometheus` (mặc định Spring Boot chỉ mở `health`).
  - `backend/pom.xml` **chưa** khai báo dependency `io.micrometer:micrometer-registry-prometheus`, nên `/actuator/prometheus` sẽ chưa trả metric nếu không thêm thư viện này.

---

## 2. Giám sát các thành phần Bất đồng bộ & Lịch định kỳ

### 2.1. Transactional Outbox (`event_publication`)
- Theo dõi sự kiện bị lỗi/kẹt chưa hoàn tất:
  ```sql
  SELECT id, event_type, listener_id, publication_date, completion_attempts
  FROM event_publication
  WHERE completion_date IS NULL
  ORDER BY publication_date ASC;
  ```
- Lưu ý: `OutboxRetryScheduler` chỉ thử lại khi `completion_attempts < 5` (`OUTBOX_MAX_RETRY_ATTEMPTS=5`). Sự kiện vượt 5 lần thử sẽ nằm lại vĩnh viễn và cần cảnh báo vận hành.

### 2.2. ShedLock (`shedlock`)
- 8 scheduler dùng `JdbcTemplateLockProvider` (`usingDbTime()`). Nếu một node bị crash đột ngột giữa job, lock tự hết hạn sau `lockAtMostFor` (từ `PT50S` đến `PT30M` tùy job).

---

## 3. Reverse Proxy & WebSocket (`/ws`)

Khi đặt Nginx/Load Balancer trước Backend (`:8080`) và Frontend (`:3000`):
- Chuyển tiếp `/`, `/labs`, `/marketplace`, ... tới **Frontend `:3000`**.
- Chuyển tiếp `/api/**`, `/ws/**`, `/swagger-ui/**`, `/v3/api-docs/**`, `/actuator/**` tới **Backend `:8080`**.
- Trên đường dẫn `/ws/**`, bắt buộc bật HTTP/1.1 upgrade headers (`Upgrade`, `Connection "upgrade"`) và tăng `proxy_read_timeout` (vì heartbeat STOMP là 10 giây).
- Truyền `X-Forwarded-For` để `RateLimitAspect` (scope `IP`) và `PaymentController.extractClientIp` lấy đúng IP thật của người dùng thay vì IP proxy.

---

## 4. Sao lưu Dữ liệu (Backup)

| Dữ liệu | Nguồn gốc sự thật? | Chiến lược sao lưu |
|---|---|---|
| PostgreSQL (`postgres_data`) | **Có** (chính, gồm sổ cái kép & Outbox) | `pg_dump` định kỳ hoặc WAL archiving; đặc biệt quan trọng vì `pay_wallet_ledger_entries` & `adm_audit_logs` là dữ liệu tài chính/kiểm toán bất biến |
| Object Storage (`minio_data` / R2) | **Có** (ảnh scan gốc, avatar, listing, contact sheet) | Snapshot / bucket replication; lưu ý bản scan gốc có vòng đời `raw_expires_at = +30 ngày` |
| Elasticsearch (`es_data`) | Thứ cấp (cache tìm kiếm) | Có thể re-index lại từ PostgreSQL qua `SearchFacade` nếu mất index |
| Redis (`redis_data`) | Tạm thời (blacklist JTI, lock, cache) | Đang bật AOF; mất dữ liệu làm mất trạng thái blacklist JWT ngắn hạn (< 15 phút) |
| Ollama (`ollama_data`) | Model binary | Pull lại được bằng `ollama pull` |

---

## 5. Giới hạn khi Scale ngang (> 1 Backend Replica)

| Thành phần | Sẵn sàng Multi-node? | Ghi chú kỹ thuật trong code |
|---|---|---|
| PostgreSQL + Optimistic/Pessimistic Lock | **Có** | `BaseAuditEntity.@Version`, `lockWalletsInOrder`, `findByTokenHashForUpdate` |
| ShedLock Schedulers | **Có** | Khóa JDBC trên PostgreSQL (`usingDbTime()`) |
| Spring Modulith Outbox | **Có** | Khóa/cập nhật trong PostgreSQL |
| Idempotency | **Có** | Redis `SET NX` + bảng `sys_idempotency_keys` |
| **Rate Limit (`RateLimitAspect`)** | **Chưa** | Đang giữ Bucket4j trong `ConcurrentHashMap` nội bộ JVM (`bucket4j_jdk17-lettuce` đã có trong `pom.xml` nhưng chưa nối). Mỗi replica sẽ đếm quota độc lập |
| **WebSocket STOMP (`WebSocketConfig`)** | **Chưa** | Dùng `enableSimpleBroker` trong bộ nhớ JVM — client nối vào node A sẽ không nhận được message broadcast từ node B nếu không dùng external STOMP broker relay (RabbitMQ/ActiveMQ) hoặc Redis Pub/Sub |
| **Hybrid Lab Recommender** | **Chưa** | Giữ bản đồ `candidateLabsRegistry` trong bộ nhớ JVM (`ConcurrentHashMap`) |
| **AI Ollama** | **Tách riêng** | Khuyến nghị chạy Ollama trên node có GPU riêng và trỏ `OLLAMA_BASE_URL` qua mạng nội bộ |
