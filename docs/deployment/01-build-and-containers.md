# 01 — Đóng gói Build & Containers

## 1. Build Backend (Spring Boot Executable JAR & `backend/Dockerfile`)

Có thể build JAR trực tiếp bằng Maven Wrapper hoặc đóng gói Docker image qua `backend/Dockerfile`:

```bash
cd backend
./mvnw clean package -DskipTests      # Windows: .\mvnw.cmd clean package -DskipTests
```

- Tạo ra file **`backend/target/filmlab-0.0.1-SNAPSHOT.jar`** (cấu hình trong `backend/pom.xml`, loại trừ `lombok` khỏi fat JAR).
- Yêu cầu runtime tối thiểu: **JRE/JDK 21+** (`<java.version>21</java.version>`).

`backend/Dockerfile` sử dụng multi-stage build:
1. `build` (`maven:3.9.11-eclipse-temurin-21-alpine`): copy `pom.xml`, chạy `mvn -B dependency:go-offline`, sau đó compile và đóng gói `/app/app.jar`.
2. `runtime` (`eclipse-temurin:21-jre-alpine`): chạy dưới user non-root `appuser`, mở port `8080`, cấu hình `HEALTHCHECK` vào `/actuator/health`.

Build và chạy thử container Backend (cần truyền biến môi trường hoặc `.env`):

```bash
cd backend
docker build -t analoghub-backend:latest .
docker run -d -p 8080:8080 --env-file ../.env -e SPRING_PROFILES_ACTIVE=prod --name analoghub-be analoghub-backend:latest
```

Hoặc chạy JAR trực tiếp với profile `prod`:

```bash
java -jar backend/target/filmlab-0.0.1-SNAPSHOT.jar --spring.profiles.active=prod
```

*(Lưu ý: nếu chạy bằng `java -jar` ở môi trường không có file `.env` cạnh thư mục chạy, truyền toàn bộ biến cấu hình qua biến môi trường hệ điều hành hoặc `--spring.config.additional-location=...`.)*

---

## 2. Build & Container Frontend (`frontend/Dockerfile`)

`frontend/Dockerfile` dùng multi-stage build trên **`node:24-alpine`**:
1. `deps-dev`: `npm ci` toàn bộ deps.
2. `deps-prod`: `npm ci --omit=dev`.
3. `build`: `npm run build` (chạy `react-router build` tạo `build/client` và `build/server/index.js`).
4. `runtime`: copy `build/`, `package.json` và `node_modules` prod, chạy dưới user non-root `node`, kèm `HEALTHCHECK` và lệnh `npm run start` (`react-router-serve ./build/server/index.js`).

> **Quan trọng về biến `VITE_*`:** Vite nhúng các biến `import.meta.env.VITE_*` (`VITE_API_BASE_URL`, `VITE_WS_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_REDIRECT_URI`, `VITE_MAPTILER_API_KEY`, `VITE_STORAGE_PUBLIC_BASE_URL`) vào bundle **tại thời điểm `npm run build`**, không phải lúc container khởi động. Nếu build Docker cho môi trường staging/production, truyền các biến này qua `--build-arg`.

Build và chạy thử container Frontend:

```bash
cd frontend
docker build -t analoghub-frontend:latest .
docker run -d -p 3000:3000 --name analoghub-fe analoghub-frontend:latest
```

---

## 3. Dịch vụ hạ tầng (`docker-compose.yml`)

`docker-compose.yml` quản lý 5 service chạy nền + 2 init service một lần (`restart: "no"`):

| Service | Image mặc định (`.env`) | Port nội bộ / host | Volume bền vững | Ghi chú triển khai |
|---|---|---|---|---|
| `postgres` | `pgvector/pgvector:pg16` | `5432` | `postgres_data` | Bắt buộc bản PostgreSQL có sẵn extension `pgvector`; healthcheck `pg_isready` |
| `redis` | `redis:7-alpine` | `6379` | `redis_data` | Bật `--appendonly yes` (AOF persistence) |
| `elasticsearch` | `docker.elastic.co/elasticsearch/elasticsearch:9.2.8` | `9200` | `es_data` | Tự cài plugin **`analysis-icu`** trước khi chạy (bắt buộc cho analyzer tiếng Việt); heap dev `-Xms512m -Xmx512m` |
| `minio` + `minio-init` | `cgr.dev/chainguard/minio:latest` + `amazon/aws-cli:latest` | `9000` (API), `9001` (Console) | `minio_data` | `minio-init` tạo bucket và gán quyền `s3:GetObject` công khai cho prefix `public/*`; bật `MINIO_CORS_ALLOW_ORIGIN` |
| `ollama` + `ollama-init` | `ollama/ollama:latest` | `11434` | `ollama_data` | `ollama-init` pull `OLLAMA_EMBEDDING_MODEL` (`nomic-embed-text`) & `OLLAMA_CHAT_MODEL` (`gemma3:4b`) |

> **Bảo mật bind IP:** Compose bind toàn bộ port ra `${BIND_IP}` (mặc định `127.0.0.1`). Khi chạy trên server, giữ `BIND_IP=127.0.0.1` (hoặc mạng nội bộ riêng) và chỉ đưa HTTP/HTTPS qua Reverse Proxy (`80`/`443`).
