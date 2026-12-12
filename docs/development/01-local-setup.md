# 01 — Thiết lập Môi trường Local

## 1. Công cụ yêu cầu

| Công cụ | Yêu cầu thực tế trong code | Ghi chú |
|---|---|---|
| **JDK** | **21+** (`pom.xml` khai báo `<java.version>21</java.version>`) | Backend dùng Maven Wrapper (`mvnw` / `mvnw.cmd`, Maven 3.10.0) nên không cần cài Maven rời |
| **Node.js & npm** | **Node >= 22.22.0** *(khuyến nghị **24 LTS**)* | `react-router` v8.5 cảnh báo khi chạy trên Node `< 22.22.0` (`Oops, Node v22.17.1 detected. react-router requires a Node version greater than 22.22.0`); `frontend/Dockerfile` dùng `node:24-alpine` |
| **Docker & Compose** | Docker Desktop / Engine | Chạy 5 dịch vụ nền + 2 init container |
| **Tài nguyên máy** | Nên **>= 16 GB RAM** | Riêng Elasticsearch (`-Xms512m -Xmx512m`) và Ollama (`gemma3:4b` + `nomic-embed-text`) tiêu tốn đáng kể RAM |

---

## 2. Biến môi trường

### 2.1. File `.env` ở thư mục gốc (`project-java/.env`)

File `.env` gốc được **dùng chung** bởi:
- `docker-compose.yml`
- Backend (`application.yml` đọc qua `spring.config.import: optional:file:.env[.properties]` và `optional:file:../.env[.properties]`)
- Script seed `scripts/seed/seed_all.mjs`

> File `.env` đã nằm trong `.gitignore`, **không** commit lên Git. Hiện repo chưa có `.env.example` ở thư mục gốc — khi onboarding máy mới cần sao chép file `.env` mẫu nội bộ.

Các nhóm biến chính trong `.env`:

| Nhóm | Biến tiêu biểu | Giá trị dev mặc định / ghi chú |
|---|---|---|
| Docker Compose | `COMPOSE_PROJECT_NAME`, `BIND_IP`, `*_IMAGE`, `*_CONTAINER_NAME` | `COMPOSE_PROJECT_NAME=analoghub`, `BIND_IP=127.0.0.1` |
| App & Modulith | `APP_NAME`, `SERVER_PORT`, `VIRTUAL_THREADS_ENABLED`, `MULTIPART_MAX_*`, `MODULITH_*`, `OUTBOX_*` | `SERVER_PORT=8080`, `VIRTUAL_THREADS_ENABLED=true`, `MULTIPART_MAX_FILE_SIZE=25MB` |
| OpenAPI / CORS | `SWAGGER_*`, `OPENAPI_*`, `CORS_ALLOWED_ORIGINS` | `CORS_ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000` |
| PostgreSQL / Flyway | `POSTGRES_{HOST,PORT,DB,USER,PASSWORD}`, `DB_POOL_*`, `JPA_DDL_AUTO`, `FLYWAY_*` | `POSTGRES_PORT=5432`, `POSTGRES_DB=analoghub`, `JPA_DDL_AUTO=validate`, `FLYWAY_ENABLED=true` |
| Redis | `REDIS_{HOST,PORT,PASSWORD,TIMEOUT,CACHE_TTL_MINUTES,TRUSTED_PACKAGE}` | `REDIS_PORT=6379`, `REDIS_CACHE_TTL_MINUTES=30` |
| Elasticsearch | `ES_IMAGE`, `ES_PORT`, `ES_URIS`, `ES_DISCOVERY_TYPE`, `ES_SECURITY_ENABLED`, `ES_SSL_ENABLED`, `ES_JAVA_OPTS` | `ES_PORT=9200`, `ES_URIS=http://localhost:9200`, tắt security ở dev |
| MinIO / S3 | `STORAGE_{ENDPOINT,REGION,ACCESS_KEY,SECRET_KEY,BUCKET_NAME,PUBLIC_BASE_URL}`, `STORAGE_MAX_*_BYTES` | `MINIO_API_PORT=9000`, `MINIO_CONSOLE_PORT=9001`, bucket `analoghub-media` |
| Security | `JWT_SECRET`, `JWT_ACCESS_EXPIRATION_MS`, `JWT_REFRESH_EXPIRATION_MS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Access 15p (`900000`), Refresh 7 ngày (`604800000`) |
| Ollama AI | `OLLAMA_ENABLED`, `OLLAMA_BASE_URL`, `OLLAMA_{CHAT,PRO,VISION,EMBEDDING}_MODEL`, `OLLAMA_EMBEDDING_DIMENSIONS`, `AI_RATE_LIMIT_*` | `gemma3:4b`, `nomic-embed-text` (`768` chiều), `OLLAMA_PORT=11434` |
| VNPay (sandbox) | `VNPAY_{TMN_CODE,HASH_SECRET,PAY_URL,RETURN_URL}` | **Lưu ý:** mặc định trong `.env` đang là `http://localhost:5173/orders/payment-callback` — sửa thành cổng `3000` nếu dùng dev server mặc định của `frontend/` |
| WebSocket | `WS_ENDPOINT`, `WS_ALLOWED_ORIGINS`, `WS_{APP,BROKER_TOPIC,BROKER_QUEUE,USER}_*` | `WS_ENDPOINT=/ws`, origins `5173,3000` |

### 2.2. File `frontend/.env`

Copy từ `frontend/.env.example`:

```bash
cd frontend
cp .env.example .env    # Windows CMD: copy .env.example .env
```

| Biến | Mặc định trong `.env.example` | Dùng ở |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8080` | `httpClient.ts` |
| `VITE_WS_BASE_URL` | `http://localhost:8080/ws` | `stompManager.ts` (hoặc `VITE_WS_ENDPOINT`) |
| `VITE_GOOGLE_CLIENT_ID` | `your-google-client-id.apps.googleusercontent.com` | Nút đăng nhập Google (`GoogleAuthButton.tsx`) |
| `VITE_GOOGLE_REDIRECT_URI` | `http://localhost:3000/auth/google/callback` | Google OAuth redirect |
| `VITE_MAPTILER_API_KEY` | *(trống)* | Bản đồ `ClientLightMap` |
| `VITE_STORAGE_PUBLIC_BASE_URL` | *(tùy chọn, fallback trong code)* | Hiển thị ảnh công khai MinIO |

---

## 3. Khởi động từng thành phần

### Bước 1: Hạ tầng Docker Compose

```bash
docker compose up -d
```

Kiểm tra trạng thái:

```bash
docker compose ps
docker logs -f analoghub-ollama-init   # theo dõi quá trình pull model lần đầu
```

- `analoghub-minio-init` sẽ tự tạo bucket `analoghub-media` và gán policy public đọc cho `public/*`.
- `analoghub-elasticsearch` cài plugin `analysis-icu` khi khởi động container mới.
- `analoghub-ollama-init` pull `nomic-embed-text` và `gemma3:4b` (chỉ cần chạy xong 1 lần, dữ liệu lưu trong volume `ollama_data`).

### Bước 2: Backend (Spring Boot)

```bash
cd backend
.\mvnw.cmd spring-boot:run      # Windows
# ./mvnw spring-boot:run        # Linux / macOS
```

> **Lưu ý khi chạy từ IDE (IntelliJ / VS Code):** Working directory có thể là thư mục gốc `project-java/` hoặc `project-java/backend/`. `application.yml` đã khai báo cả `optional:file:.env[.properties]` và `optional:file:../.env[.properties]` nên chạy ở cả hai vị trí đều nạp được `.env`.

URL sau khi chạy:
- API Base: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- Actuator Health: `http://localhost:8080/actuator/health`
- MinIO Console: `http://localhost:9001`

### Bước 2.5 (tùy chọn): Nạp dữ liệu thật vào DB, MinIO & Elasticsearch

```bash
node scripts/seed/seed_all.mjs
```

Chỉ cần Node.js (không cần Java); mặc định kiểm tra `HEAD` trước khi `PUT` để giữ nguyên ảnh đã tồn tại trên MinIO. Xem chi tiết các cờ (`--fresh`, `--reset-minio`, `--force-upload`, `--skip-es`, `--embed-ollama`, `--sql-only`) và danh sách 6 tài khoản demo tại [`02-database-and-seeding.md`](./02-database-and-seeding.md).

### Bước 3: Frontend (React Router SSR)

```bash
cd frontend
npm install
npm run dev
```

Frontend lắng nghe ở **`http://localhost:3000`** (`vite.config.ts` cấu hình `port: 3000, host: true`).

---

## 4. Lưu ý & Lỗi thường gặp khi setup

1. **Lệch cổng `5173` vs `3000` ở `VNPAY_RETURN_URL`:** `vite.config.ts` dùng cổng `3000`, nhưng `VNPAY_RETURN_URL` trong `.env` đang trỏ `http://localhost:5173/orders/payment-callback`. Khi test thanh toán VNPay local, hãy đổi về `http://localhost:3000/orders/payment-callback` (hoặc truyền `returnUrlOverride` từ frontend).
2. **Backend chết lúc khởi động do `ddl-auto=validate`:** Thường do PostgreSQL chưa bật extension `vector` hoặc chưa chạy container `pgvector/pgvector:pg16`, hoặc bảng lệch schema chưa clean DB.
3. **Không dùng được AI Chat / Embedding:** Kiểm tra container `analoghub-ollama` đã healthy và `ollama list` có đủ `gemma3:4b` và `nomic-embed-text` chưa; hoặc tạm đặt `OLLAMA_ENABLED=false` nếu máy yếu và chỉ test phần CRUD khác.
4. **`KnowledgeSeedLoader` khi thiếu Ollama:** Nếu bật `OLLAMA_ENABLED=true` mà `ollama` chưa sẵn sàng lúc backend khởi động, việc embedding 8 file knowledge seed sẽ lỗi/thử gọi Ollama.
