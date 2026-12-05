# 🎞️ AnalogHub

**AnalogHub** là nền tảng cho hệ sinh thái nhiếp ảnh phim tại Việt Nam: khám phá & đặt dịch vụ tráng/scan film tại các Lab, theo dõi quy trình buồng tối theo thời gian thực, lưu trữ kho ảnh số, chợ máy ảnh/film C2C có ký quỹ Escrow, cộng đồng chuyên gia và trợ lý AI tư vấn phòng tối.

Hệ thống gồm **Backend Modular Monolith** (Spring Boot 4 / Spring Modulith) và **Frontend Feature-Driven** (React Router v8 SSR).

> **Trạng thái hiện tại:** Backend đã triển khai đủ **15 module nghiệp vụ + 2 module hạ tầng** (44 controller, 71 bảng PostgreSQL). Frontend (`frontend/`) hiện triển khai **cổng Khách hàng (Auth & Consumer)**; các cổng giao diện cho Lab Owner, Shipper và Admin chưa có trong repo (đã có API backend).

---

## 👥 Nhóm thực hiện & Phân công Module

| Họ và tên | MSSV | Vai trò | Module / Phân hệ phụ trách |
|---|---|---|---|
| **Phan Gia Huy** | `051206009318` | **Nhóm trưởng** | **Backend:** `common` (Outbox, Idempotency, RateLimit, ShedLock), `security`, `platformconfig`, `iam`, `payment`, `admin`, `aiassistant` (Thực nghiệm RBL Benchmark & kiểm thử tích hợp AI/kiến trúc)<br>**Frontend:** Toàn bộ phân hệ `frontend/` |
| **Nguyễn Quốc Huy** | `089205020847` | Thành viên | **Backend:** `common.storage` (Imaging), `filmlab`, `booking`, `labworkflow`, `digitalarchive` |
| **Tô Nguyễn Khải** | `080206006982` | Thành viên | **Backend:** `delivery`, `marketplace`, `messaging`, `community`, `notification` |
| **Phan Quang Huy** | `051206013587` | Thành viên | **Backend:** `search` (Elasticsearch), `aiassistant` (Model Router, RAG Pipeline & Guardrails, Hybrid Search RRF, RecSys, Scan QC 2 tầng), Flyway `V4`/`V5` & `ModuleBoundaryTests` |

---

## ✨ Tính năng chính

| Phân hệ | Tính năng tiêu biểu |
|---|---|
| **Khám phá Lab** | Tìm Lab theo tọa độ GPS, autocomplete tiếng Việt (`icu_folding` + `edge_ngram`), bảng giá & công suất |
| **Đặt đơn tráng/scan** | Booking wizard 3 bước, snapshot giá theo SLA, tự hủy đơn quá hạn thanh toán 15 phút |
| **Lab Workflow** | Kanban buồng tối, quét QR check-in, báo cuộn film trắng hoàn tiền scan, upload batch ảnh gốc lên S3/MinIO |
| **Digital Archive** | Kho ảnh số, lightbox Exif, ghép contact sheet tự động, presigned URL tải ảnh gốc |
| **Thanh toán & Ví** | Sổ cái kép, VNPay (checkout + IPN), thanh toán ví nội bộ, ký quỹ Escrow, hoàn tiền, rút tiền |
| **Giao nhận** | Quản lý vận đơn, webhook Ahamove / Lalamove (HMAC-SHA256), theo dõi GPS thời gian thực |
| **Marketplace C2C** | Đăng tin thiết bị/film, trả giá / đề nghị đổi máy bù tiền (`OFFER_CARD` trong chat), Escrow 72h, đánh giá |
| **Cộng đồng** | Bài viết chuyên gia (đồng bộ vào RAG), diễn đàn Q&A buồng tối, bình luận/reaction/report, Workshop vé QR |
| **Nhắn tin & Thông báo** | Chat & thông báo realtime qua WebSocket STOMP, email SMTP (tùy chọn) |
| **Trợ lý AI (Ollama)** | RAG buồng tối có trích dẫn & guardrails an toàn hóa chất, gợi ý Lab 4 tín hiệu + tư vấn cuộn film, Hybrid Search RRF ($k=60$), kiểm tra chất lượng scan CV 2 tầng, khung đánh giá RBL |
| **Quản trị Admin** | Duyệt nâng role (`LAB_OWNER`, `EXPERT`, `DELIVERY_PARTNER`), duyệt mở Lab, phân xử tranh chấp Escrow, kiểm duyệt nội dung, đối soát sổ cái & audit log |

**Các vai trò hệ thống:** `CUSTOMER` · `LAB_OWNER` · `EXPERT` · `DELIVERY_PARTNER` · `ADMIN`

---

## 🧱 Công nghệ sử dụng

### Backend (`backend/`)
- **Java 21**, **Spring Boot 4.0.7**, Maven Wrapper (`mvnw`)
- **Spring Modulith 2.1.1** (Transactional Outbox `event_publication`) + **ArchUnit 1.5.1** kiểm tra ranh giới module DAG
- **Spring Security** + JWT HS256 (`jjwt 0.13.0`), Google ID token, `LabTenantGuard`, STOMP interceptor
- **PostgreSQL 16 + pgvector** (`hibernate-vector`, vector 768 chiều HNSW), **Flyway** (`V1`–`V6`, `ddl-auto=validate`)
- **Redis 7** (blacklist JWT, khóa idempotency, cache), **ShedLock 7.10.1** (8 scheduler phân tán)
- **Elasticsearch 9.2.8** + plugin `analysis-icu`
- **MinIO / S3** (`AWS SDK v2`, presigned PUT/GET), **Thumbnailator** (WebP), **ZXing** (QR)
- **Ollama** cục bộ (`gemma3:4b` chat/vision, `nomic-embed-text` 768d)
- **Bucket4j 8.20.0**, **MapStruct 1.6.3**, **Lombok**, **SpringDoc OpenAPI 3.0.3**, **WebSocket (STOMP)**
- Test: JUnit 5, Mockito, MockMvc, Spring Modulith Test, ArchUnit

### Frontend (`frontend/`)
- **React 19.2**, **TypeScript 5.9**, **React Router 8.5** (SSR), **Vite 8**
- **Tailwind CSS v4** (`@theme` trong `app.css`)
- **TanStack Query v5**, **Zustand v5** (persistence SSR-safe), **React Hook Form + Zod**, **Axios** (single-flight refresh mutex + auto `Idempotency-Key` UUIDv7)
- **@stomp/stompjs** + SockJS, **Leaflet**, **@dnd-kit**, `html5-qrcode`, `yet-another-react-lightbox`
- Test: Vitest 5.1, Testing Library (`@playwright/test` đã cài sẵn trong `devDependencies`)

### Hạ tầng (`docker-compose.yml`)
`postgres` (`pgvector/pgvector:pg16`) · `redis` (`redis:7-alpine`) · `elasticsearch` (`9.2.8` + `analysis-icu`) · `minio` (+ `minio-init`) · `ollama` (+ `ollama-init`)

---

## 📁 Cấu trúc thư mục

```text
project-java/
├── docs/                          # Bộ tài liệu kỹ thuật viết từ mã nguồn thực tế
│   ├── architecture/              # Kiến trúc module, event/outbox, bảo mật, AI, known gaps
│   ├── api/                       # Đặc tả 44 controller (REST, Webhooks, WebSocket STOMP)
│   ├── development/               # Hướng dẫn setup, DB migration, seed, quy ước code & test
│   ├── deployment/                # Đóng gói JAR/Docker, cấu hình prod, vận hành & scale
│   └── diagrams/                  # Hệ thống sơ đồ Mermaid (DAG, ERD 71 bảng, Sequence, State)
├── backend/                       # Spring Boot Modular Monolith (17 packages)
│   └── src/main/java/com/analoghub/platform/
├── frontend/                      # React Router SSR app (cổng Auth & Consumer)
├── scripts/seed/                  # Script sinh ảnh, nạp PostgreSQL, MinIO & Elasticsearch
├── docker-compose.yml             # 5 dịch vụ hạ tầng dev + 2 init container
└── .env                           # Biến môi trường dùng chung (git-ignored)
```

---

## ✅ Yêu cầu môi trường

- [JDK 21+](https://adoptium.net/)
- [Node.js](https://nodejs.org/) **>= 22.22.0** *(khuyến nghị **24 LTS** theo `frontend/Dockerfile`; `react-router` cảnh báo nếu dưới `22.22.0`)*
- [Docker](https://www.docker.com/) + Docker Compose
- RAM khuyến nghị **>= 16 GB** khi chạy cả Elasticsearch và Ollama cục bộ

---

## 🚀 Chạy dự án ở Local

> Hướng dẫn chi tiết từng biến môi trường và cách xử lý lỗi nằm ở [docs/development/01-local-setup.md](./docs/development/01-local-setup.md).

### 1. Clone & chuẩn bị `.env`

```bash
git clone https://github.com/lap-trinh-java-012012213603/project-java.git
cd project-java
```

- Tạo/cấu hình `.env` ở thư mục gốc (dùng chung cho `docker compose`, backend `application.yml` và script seed — xem danh sách biến tại [docs/development/01-local-setup.md](./docs/development/01-local-setup.md)).
- Tạo `frontend/.env` từ mẫu:

```bash
cd frontend
cp .env.example .env    # Windows CMD: copy .env.example .env
```

> [!WARNING]
> Không bao giờ commit `.env`, `JWT_SECRET`, `VNPAY_HASH_SECRET`, `GOOGLE_CLIENT_SECRET` hay mật khẩu DB lên Git.
> Lưu ý ở `.env` dev: `VNPAY_RETURN_URL` nếu để cổng `5173` cần đổi sang `http://localhost:3000/orders/payment-callback` để khớp với cổng chạy của Vite (`3000`).

### 2. Khởi động hạ tầng

```bash
docker compose up -d
```

Cổng mặc định bind trên `127.0.0.1`: PostgreSQL (`5432`), Redis (`6379`), Elasticsearch (`9200`), MinIO API/Console (`9000` / `9001`), Ollama (`11434`). Lần đầu chạy, `ollama-init` tự tải `nomic-embed-text` và `gemma3:4b`.

### 3. Chạy Backend

```bash
cd backend
./mvnw spring-boot:run      # Windows: .\mvnw.cmd spring-boot:run
```

- API Base: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- Flyway tự áp dụng migration `V1`–`V6`; `KnowledgeSeedLoader` tự nạp 8 tài liệu RAG buồng tối vào `ai_knowledge_chunks`.

### 4. Seed dữ liệu thật (tùy chọn)

Chạy từ thư mục gốc sau khi hạ tầng và Backend đã khởi động xong (chỉ cần Node.js, không cần Java):

```bash
node scripts/seed/seed_all.mjs
# Tùy chọn hay dùng: --fresh (làm sạch dữ liệu seed cũ trước khi nạp), --reset-minio, --force-upload, --skip-es, --embed-ollama, --sql-only
```

- Nạp bộ dữ liệu thật (`94` lab/minilab tại Việt Nam, `270` địa chỉ thật chuẩn GSO, `116` cuộn film, `194` mẫu thiết bị chợ C2C, `132` scan film thật + `22` contact sheet, `1.001` ảnh JPEG `61.02 MB`, `65` bảng PostgreSQL với `36.424` dòng và `94` lab + `650` listing Elasticsearch).
- Mặc định kiểm tra `HEAD` trước khi `PUT` lên MinIO nên giữ nguyên ảnh đã tồn tại khi chạy lại. Xem chi tiết và bản quyền ảnh tại [02-database-and-seeding.md](docs/development/02-database-and-seeding.md) và [scripts/seed/ATTRIBUTIONS.md](scripts/seed/ATTRIBUTIONS.md).

Tài khoản demo (mật khẩu chung dev: `Analog@123`):

| Vai trò | Email |
|---|---|
| Customer | `khachhang@analoghub.vn` |
| Seller | `nguoiban@analoghub.vn` |
| Lab Owner | `labowner@analoghub.vn` |
| Expert | `chuyengia@analoghub.vn` |
| Admin | `admin@analoghub.vn` |
| Shipper (`DELIVERY_PARTNER`) | `shipper@analoghub.vn` |

### 5. Chạy Frontend

```bash
cd frontend
npm install
npm run dev
```

Truy cập `http://localhost:3000`.

---

## 🧪 Kiểm thử & Build

```bash
# Kiểm tra ranh giới kiến trúc Spring Modulith + ArchUnit
cd backend
.\mvnw.cmd test "-Dtest=ModuleBoundaryTests"

# Chạy unit test nhanh (tách riêng @SpringBootTest full context)
.\mvnw.cmd test "-Dtest=!AnaloghubBackendApplicationTests"

# Frontend
cd frontend
npm run typecheck     # react-router typegen && tsc --noEmit
npm test              # Vitest
```

### Build Production

```bash
# Backend -> backend/target/filmlab-0.0.1-SNAPSHOT.jar (hoặc dùng backend/Dockerfile)
cd backend && ./mvnw clean package -DskipTests

# Frontend (hoặc dùng frontend/Dockerfile)
cd frontend && npm run build && npm start
```

> Khi triển khai production, bắt buộc bật `SPRING_PROFILES_ACTIVE=prod` để vô hiệu hóa mock logistics. Xem hướng dẫn đầy đủ tại [docs/deployment/](./docs/deployment/README.md).

---

## 📚 Tài liệu hệ thống (`docs/`)

Toàn bộ bộ tài liệu kỹ thuật được biên soạn trực tiếp từ mã nguồn nằm tại **[docs/README.md](./docs/README.md)**:

1. **[Kiến trúc hệ thống (`docs/architecture/`)](./docs/architecture/README.md)** — Modular Monolith 17 packages, DAG, Outbox/Schedulers, bảo mật, dữ liệu, AI, Frontend & [các lỗi/khoảng trống cần lưu ý trong code](./docs/architecture/10-known-gaps.md)
2. **[Đặc tả API (`docs/api/`)](./docs/api/README.md)** — 43 REST controller + WebSocket STOMP `/ws`, chuẩn envelope, `ErrorCode`, `@Idempotent`, `@RateLimit`
3. **[Hướng dẫn phát triển (`docs/development/`)](./docs/development/README.md)** — Setup local, Flyway & seed, quy ước Backend/Frontend, trạng thái test
4. **[Triển khai & Vận hành (`docs/deployment/`)](./docs/deployment/README.md)** — Build JAR/Docker, biến môi trường prod, S3/R2, Actuator/Outbox & giới hạn scale
5. **[Hệ thống Sơ đồ (`docs/diagrams/`)](./docs/diagrams/README.md)** — Ngữ cảnh, DAG, ERD 71 bảng, sequence flows, state machines

---

## 🤝 Đóng góp

1. Tạo nhánh tính năng từ `dev`: `git checkout -b feat/ten-tinh-nang`
2. Tuân thủ Conventional Commits (`feat(<scope>): ...`, `fix(<scope>): ...`, `test(<scope>): ...`)
3. Đảm bảo `ModuleBoundaryTests`, unit tests và `npm run typecheck` / `npx vitest run --testTimeout=15000` chạy ổn trước khi mở PR (workflow [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) tự động chạy kiểm tra trên nhánh `main` và `dev`)

## 📄 Giấy phép

Chưa khai báo giấy phép. Vui lòng bổ sung file `LICENSE` nếu cần công khai dự án.
