# 🎞️ AnalogHub

**AnalogHub** là nền tảng cho hệ sinh thái nhiếp ảnh phim tại Việt Nam: khám phá & đặt dịch vụ tráng/scan film tại các Lab, theo dõi quy trình buồng tối theo thời gian thực, lưu trữ kho ảnh số, chợ máy ảnh/film C2C có ký quỹ Escrow, cộng đồng chuyên gia và trợ lý AI tư vấn phòng tối.

Hệ thống gồm **Backend Modular Monolith** (Spring Boot 4 / Spring Modulith), **Frontend Web Feature-Driven** (React Router v8 SSR) và **Mobile App Flutter** (`mobile/` — Android & iOS).

> **Trạng thái hiện tại:** Backend đã triển khai đủ **15 module nghiệp vụ + 2 module hạ tầng** (`50` controller, `74` bảng PostgreSQL qua Flyway `V1`–`V9`, kèm hệ thống Backup & Recovery tự động cho PostgreSQL và MinIO). Frontend Web (`frontend/`) đã hoàn thiện đủ **5 cổng giao diện** (*Auth & Consumer Web, Film Lab Owner Portal, Expert Studio, Delivery Partner PWA, Admin Backoffice*). Ứng dụng di động Flutter (`mobile/`) triển khai đầy đủ **2 chế độ** (*Photographer & Shipper* — xem [`mobile/README.md`](./mobile/README.md)).

---

## 👥 Nhóm thực hiện & Phân công Nhiệm vụ

| Họ và tên | MSSV | Vai trò | Phạm vi công việc toàn dự án (Đợt 1 + Đợt 2) |
|---|---|---|---|
| **Phan Gia Huy** | `051206009318` | **Nhóm trưởng (`TV1`)** | **Backend Đợt 1 (`23 commits`: `C01`–`C03`, `C13`–`C16`, `C29`–`C32`, `C45`–`C48`, `C61`–`C64` và tiếp nhận `C73`–`C76` từ `TV4`):** `common` (Outbox, Idempotency, RateLimit, ShedLock, OpenAPI, Actuator), `security` (JWT, Redis blacklist, `LabTenantGuard`, STOMP interceptor), `platformconfig`, `iam`, `payment` (sổ cái kép, VNPay, Escrow), `admin`, `aiassistant` (bộ dữ liệu chuẩn vàng & thực nghiệm RBL Benchmark + kiểm thử tích hợp AI/kiến trúc DAG).<br>**Frontend Web Đợt 1 (`100%` Consumer Web v1):** Toàn bộ cổng Auth & Consumer Web (`frontend/`, 10 feature modules, 19 routes, SSR React Router v8, Axios single-flight refresh mutex, STOMP, S3 presigned upload, MapTiler, Ollama RAG chat, seed pipeline, Docker & CI).<br>**Mobile Flutter Đợt 2 (`4 commits`: `MOB-01, 02, 05, 12`):** Khung lõi Flutter/Theme/Dio/STOMP/GoRouter, Auth/Hồ sơ/Sổ địa chỉ/Chuyển chế độ Shipper, Đơn hàng + Tracking 6 bước QR + Ví AnalogHub, tích hợp FCM Push, bộ widget/integration tests, build `.apk` & CI `mobile/`. |
| **Nguyễn Quốc Huy** | `089205020847` | Thành viên (`TV2`) | **Backend Đợt 1 (`19 commits`):** `common.storage` (S3/Imaging WebP), `filmlab`, `booking`, `labworkflow` (Kanban, QR check-in, cuộn trắng, batch scan), `digitalarchive` (kho ảnh số, contact sheet, tải ZIP).<br>**Web UI Refactor Đợt 2 (`6 commits`: `UI-01, 03, 04, 07, 08, 09`):** `RoleGuard`/Portal Switcher, nâng cấp Khám phá/Chi tiết Lab, Booking 3 bước, Kho ảnh số & AI UX, và **xây mới toàn bộ Film Lab Owner Portal** (Dashboard KPI, QR Check-in, Kanban buồng tối, Batch Scan AI QC 2 tầng, Gói/Công suất/Doanh thu).<br>**Backend Fix & Backup Đợt 2 (`6 commits`: `BE-01, 03, 04, 07, 09, 11`):** Vá JWT `labIds`/SpEL/Archive IDOR, mở API Lab Review/Owner/Analytics, Flyway `V7` tùy chọn In ảnh & nối `Booking` → `Delivery`, Redis Bucket4j RateLimit & chuẩn hóa `ApiResponse`, Flyway `V9` Knowledge Graph RAG + Ollama Bulkhead/Cache + listener `ScanQualityAnalyzedEvent`, **Backup & Recovery tự động PostgreSQL + MinIO**.<br>**Mobile Flutter Đợt 2 (`4 commits`: `MOB-03, 04, 06, 09`):** Trang chủ & Khám phá/So sánh Lab trên bản đồ, Chi tiết Lab + Booking 3 bước + VNPay, Kho ảnh số Digital Archive & AI Scan QC, Trợ lý Nhiếp ảnh AI (Film Advisor, Scan Critique, RAG). |
| **Tô Nguyễn Khải** | `080206006982` | Thành viên (`TV3`) | **Backend Đợt 1 (`19 commits`):** `delivery` (3PL/webhook HMAC/GPS), `marketplace` (C2C/Offer/Escrow 72h), `messaging` (STOMP chat & `OFFER_CARD`), `community` (bài viết chuyên gia, Q&A, Workshop QR), `notification` (In-App/Email/STOMP cho 33 domain events).<br>**Web UI Refactor Đợt 2 (`6 commits`: `UI-02, 05, 06, 10, 11, 12`):** Shared UI Primitives, nâng cấp Đơn hàng/Ví/Tracking & Chợ/Chat mobile, và **xây mới 3 cổng: Expert Studio, Delivery Partner PWA, Admin Backoffice**.<br>**Backend Fix & Backup Đợt 2 (`6 commits`: `BE-02, 05, 06, 08, 10, 12`):** Vá Google JWKS/Redis `user_revoked_after`/Webhook Secrets, Forgot Password/`WALLET_TOPUP`/Chat Image Presign, Admin Write APIs, dọn duplicate/dead listeners + Flyway `V8` Outbox DLQ + conditional 3PL/FCM, Community-based RecSys + RBL Ablation, ổn định Backend Test Suite & CD deploy workflow.<br>**Mobile Flutter Đợt 2 (`4 commits`: `MOB-07, 08, 10, 11`):** Chợ máy ảnh C2C & Escrow 72h, Hộp thư/Chat STOMP & `OFFER_CARD`, Cộng đồng & Vé Workshop QR, **Chế độ Delivery Partner (Shipper)**. |
| **Phan Quang Huy** | `051206013587` | Thành viên (`TV4`) | **Backend Đợt 1 (`15 commits` — Chặng 0 → Chặng 3: `C10`–`C12`, `C25`–`C28`, `C41`–`C44`, `C57`–`C60`):** Flyway `V4`/`V5`, mapping Elasticsearch & `ModuleBoundaryTests`, phân hệ `search` (Elasticsearch geo/filter/tiếng Việt) và các phân hệ cốt lõi `aiassistant` (Model Router, RAG Pipeline & Guardrails hóa chất, Hybrid Search RRF `k=60`, Hybrid Lab Recommender & Film Stock Advisor, Scan QC 2 tầng CV + Vision LLM). *(Chặng 4 `C73`–`C76` chuyển giao cho Phan Gia Huy hoàn thiện; Đợt 2 không phát sinh commit mới.)* |

> Xem bảng phân công chi tiết toàn bộ **112 commits roadmap + 100% Consumer Web v1** tại [`docs/team-task-assignment.md`](./docs/team-task-assignment.md).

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

### Mobile App (`mobile/`)
- **Flutter** (`>= 3.24`, phát triển trên `3.50.x`, **Dart `^3.14.2`**) — Android (`minSdk 24`, `compileSdk 37`) & iOS
- **State & Routing**: `flutter_riverpod ^3.5.0`, `go_router ^18.1.5` (`RoleGuard` + 2 chế độ shell trong cùng một app: **Photographer 5 tab** *Khám phá, Chợ, Kho ảnh, Trợ lý AI, Cá nhân* & **Shipper 4 tab** *Đơn quanh đây, Đang giao, Thu nhập, Tài khoản*)
- **Network & Realtime**: `dio ^5.11.1` (single-flight refresh mutex + auto `Idempotency-Key` UUIDv7 + S3 presigned PUT), `stomp_dart_client ^3.0.1` (`/ws`), `flutter_secure_storage ^11.2.0`, `google_sign_in ^7.2.0`
- **Native, Media & Push**: `flutter_map` + `geolocator` (bản đồ & GPS), `qr_flutter` + `mobile_scanner` (QR gửi phim / Workshop / Shipper), `photo_view` + `cached_network_image` + `gal` + `image_picker` (Kho ảnh số & chụp POD), `webview_flutter` + `app_links` (VNPay deep-link `analoghub://payment-callback`), `firebase_messaging` + `flutter_local_notifications` (FCM Push chế độ conditional), `google_fonts` + `lucide_icons_flutter` + `flutter_markdown`
- **Test**: `flutter_test` (Unit & Widget tests), `integration_test` (`app_flow_integration_test.dart`)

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
├── frontend/                      # React Router SSR app (5 cổng Web: Consumer, Lab Owner, Expert, Shipper, Admin)
├── mobile/                        # Ứng dụng di động Flutter (Photographer & Shipper)
│   ├── lib/core/                  # AppEnv, Dio/STOMP, FCM conditional, GoRouter & Shells, Theme
│   ├── lib/features/              # 11 feature modules (auth_profile, filmlab, booking, archive, marketplace, delivery...)
│   └── test/ & integration_test/  # Unit, widget & end-to-end flow tests
├── scripts/
│   ├── ops/                       # Script Backup & Recovery tự động PostgreSQL + MinIO
│   └── seed/                      # Script sinh ảnh, nạp PostgreSQL, MinIO & Elasticsearch
├── docker-compose.yml             # 5 dịch vụ hạ tầng dev + 2 init container
└── .env                           # Biến môi trường dùng chung (git-ignored)
```

---

## ✅ Yêu cầu môi trường

- [JDK 21+](https://adoptium.net/)
- [Node.js](https://nodejs.org/) **>= 22.22.0** *(khuyến nghị **24 LTS** theo `frontend/Dockerfile`; `react-router` cảnh báo nếu dưới `22.22.0`)*
- [Docker](https://www.docker.com/) + Docker Compose
- [Flutter SDK](https://docs.flutter.dev/get-started/install) **>= 3.24** *(Dart `^3.14.2`)* + Android SDK (`compileSdk 37`, `minSdk 24`, Command-line Tools) *(chỉ cần khi chạy/build `mobile/`; thêm Xcode 16+ trên macOS nếu build iOS)*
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

### 6. Chạy Mobile App (Flutter)

```bash
cd mobile
flutter pub get

# Android Emulator (10.0.2.2 trỏ về localhost máy host)
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8080

# Điện thoại Android thật qua cáp USB (chuyển tiếp Backend 8080 & MinIO 9000)
adb reverse tcp:8080 tcp:8080
adb reverse tcp:9000 tcp:9000
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8080

# Thiết bị thật qua Wi-Fi LAN hoặc iOS Simulator (macOS)
flutter run --dart-define=API_BASE_URL=http://<LAN_IP>:8080   # iOS Simulator: http://localhost:8080
```

> Hỗ trợ chuyển chế độ **Photographer ↔ Shipper** ngay tại trang Hồ sơ (dùng tài khoản `shipper@analoghub.vn`). FCM Push chạy chế độ conditional (không crash khi chưa có cấu hình Firebase). Xem hướng dẫn đầy đủ tại [`mobile/README.md`](./mobile/README.md).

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

# Mobile Flutter
cd mobile
flutter analyze
flutter test
flutter test -d flutter-tester integration_test/app_flow_integration_test.dart
```

### Build Production

```bash
# Backend -> backend/target/filmlab-0.0.1-SNAPSHOT.jar (hoặc dùng backend/Dockerfile)
cd backend && ./mvnw clean package -DskipTests

# Frontend (hoặc dùng frontend/Dockerfile)
cd frontend && npm run build && npm start

# Mobile Android Release APK -> mobile/build/app/outputs/flutter-apk/app-release.apk
cd mobile && flutter build apk --release --dart-define=API_BASE_URL=https://api.analoghub.vn

# Mobile iOS IPA (yêu cầu macOS + Xcode)
cd mobile && flutter build ipa --release --dart-define=API_BASE_URL=https://api.analoghub.vn
```

> Khi triển khai production, bắt buộc bật `SPRING_PROFILES_ACTIVE=prod` để vô hiệu hóa mock logistics. Xem hướng dẫn đầy đủ tại [docs/deployment/](./docs/deployment/README.md). Job `mobile-ci` trong [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) cũng tự động chạy `flutter analyze`, `flutter test`, build release APK và tải lên artifact `analoghub-mobile-release-apk`.

---

## 📚 Tài liệu hệ thống (`docs/`)

Toàn bộ bộ tài liệu kỹ thuật được biên soạn trực tiếp từ mã nguồn nằm tại **[docs/README.md](./docs/README.md)**:

1. **[Kiến trúc hệ thống (`docs/architecture/`)](./docs/architecture/README.md)** — Modular Monolith 17 packages, DAG, Outbox/Schedulers, bảo mật, dữ liệu, AI, Frontend & [các lỗi/khoảng trống cần lưu ý trong code](./docs/architecture/10-known-gaps.md)
2. **[Đặc tả API (`docs/api/`)](./docs/api/README.md)** — 43 REST controller + WebSocket STOMP `/ws`, chuẩn envelope, `ErrorCode`, `@Idempotent`, `@RateLimit`
3. **[Hướng dẫn phát triển (`docs/development/`)](./docs/development/README.md)** — Setup local, Flyway & seed, quy ước Backend/Frontend, trạng thái test
4. **[Triển khai & Vận hành (`docs/deployment/`)](./docs/deployment/README.md)** — Build JAR/Docker, biến môi trường prod, S3/R2, Actuator/Outbox & giới hạn scale
5. **[Hệ thống Sơ đồ (`docs/diagrams/`)](./docs/diagrams/README.md)** — Ngữ cảnh, DAG, ERD 71 bảng, sequence flows, state machines
6. **[Phân công nhiệm vụ nhóm (`docs/team-task-assignment.md`)](./docs/team-task-assignment.md)** — Ma trận phân công 4 thành viên cho Đợt 1 (`C01`–`C76`, Consumer Web v1) và Đợt 2 (`UI-01`–`UI-12`, `BE-01`–`BE-12`, `MOB-01`–`MOB-12`)
7. **[Hướng dẫn Mobile App (`mobile/README.md`)](./mobile/README.md)** — Cài đặt Flutter/Android SDK, chạy thiết bị thật/`adb reverse`, FCM Push conditional, kiểm thử và đóng gói `.apk` / `.ipa`

---

## 🤝 Đóng góp

1. Tạo nhánh tính năng từ `dev`: `git checkout -b feat/ten-tinh-nang`
2. Tuân thủ Conventional Commits (`feat(<scope>): ...`, `fix(<scope>): ...`, `test(<scope>): ...`)
3. Đảm bảo `ModuleBoundaryTests`, unit tests, `npm run typecheck` / `npx vitest run --testTimeout=15000` (với `frontend/`) và `flutter analyze` / `flutter test` (khi sửa `mobile/`) chạy ổn trước khi mở PR (workflow [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) tự động chạy kiểm tra trên nhánh `main` và `dev`)

## 📄 Giấy phép

Chưa khai báo giấy phép. Vui lòng bổ sung file `LICENSE` nếu cần công khai dự án.
