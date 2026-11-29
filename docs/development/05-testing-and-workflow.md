# 05 — Kiểm thử, Git Workflow & Debug

## 1. Kiểm thử Backend (`backend/`)

Backend có **37 file test** trong `backend/src/test/java/com/analoghub/platform/`:

| Nhóm | Số file | Cách chạy | Ghi chú thực tế |
|---|---|---|---|
| **Kiến trúc (`ModuleBoundaryTests`)** | 1 (6 test) | `.\mvnw.cmd test "-Dtest=ModuleBoundaryTests"` | Chạy Spring Modulith `verify()` + 5 ArchUnit rules. **Đã xác minh 6/6 pass** |
| **Unit / Service / WebMvc Mockito** | 35 | `.\mvnw.cmd test "-Dtest=!AnaloghubBackendApplicationTests"` | Dùng Mockito + MockMvc, **không cần Docker/Testcontainers** dù `pom.xml` có khai báo dependency Testcontainers |
| **Full context (`AnaloghubBackendApplicationTests`)** | 1 (`@SpringBootTest`) | `.\mvnw.cmd test "-Dtest=AnaloghubBackendApplicationTests"` | Khởi động toàn bộ app kết nối DB/Redis/ES/Ollama thật trên localhost — chạy rất chậm và dễ treo nếu hạ tầng hoặc Ollama phản hồi chậm |

### Trạng thái chạy thực tế (29/11/2026)

- `ModuleBoundaryTests`: **6/6 pass** (1m25s).
- 18 test class thuộc `common`, `community`, `delivery`, `filmlab`, `iam`, `marketplace`, `messaging`, `payment`, `platformconfig`, `search`, `security`: **79/79 pass**.
- `admin` (4 class, 23 test) & 12/13 class của `aiassistant` (44 test): **pass**.
- **1 test đang fail:** `RblRetrievalAndRagEvaluatorTest.evaluateRetrieval_hybridRrfOutperformsBm25BaselineAcrossAll150QueriesWithStatisticalSignificance` — assertion `isStatisticallySignificant == true` trả về `false`.
- `AnaloghubBackendApplicationTests`: bị treo quá 300 giây khi khởi tạo full context (HikariPool báo thread starvation) nên cần cô lập khỏi vòng lặp unit test nhanh.

> **Mẹo cho dev:** Khi phát triển hàng ngày, nên chạy nhanh unit + architecture test bằng cách loại trừ `AnaloghubBackendApplicationTests` (và sửa hoặc loại tạm `RblRetrievalAndRagEvaluatorTest` nếu cần build xanh).

---

## 2. Kiểm thử Frontend (`frontend/`)

| Lệnh | Công cụ | Phạm vi & trạng thái thực tế |
|---|---|---|
| `npm run typecheck` | `react-router typegen && tsc --noEmit` | Sinh type route + kiểm tra TypeScript. **Pass** *(cảnh báo nếu Node `< 22.22.0`)* |
| `npm test` | Vitest 5.1 + `jsdom` + Testing Library | 13 file test (56 test cases) trong `app/**/__tests__/*.test.{ts,tsx}` |
| `npm run test:e2e` | Playwright (`@playwright/test` 1.65) | Script đã khai báo trong `package.json`, nhưng **chưa có file test E2E hay `playwright.config.*`** trong `frontend/` |

### Trạng thái chạy `npm test` (29/11/2026)

- **11/13 file pass (54/56 tests)**.
- **2 test timeout (5000ms):**
  - `app/features/aiassistant/__tests__/part6AiCommunityWallet.test.tsx` (`sanitizes Ollama RAG chat response...`) — báo `AggregateError` (XHR thất bại khi gọi endpoint chưa được mock hết hoặc quá hạn jsdom) + timeout 5000ms.
  - `app/__tests__/part7AcceptanceAndPrivacy.test.tsx` (`never displays userId... inside ProfilePage tabs`) — vượt 5000ms khi render & chuyển qua 4 tab Profile dưới chế độ mặc định.

---

## 3. Git Workflow & CI

### 3.1. Nhánh & Commit (theo lịch sử Git thật)
- Nhánh chính: `main` (tích hợp) và `dev` (phát triển).
- Quy ước đặt tên nhánh từ lịch sử repo: `feat/<ten-tinh-nang>`, `feature/<ten>`, `fix/<ten>`, hoặc theo mã commit (`C21_...`).
- Quy ước commit message theo **Conventional Commits**:
  - `feat(<scope>): ...` (ví dụ `feat(admin): ...`, `feat(frontend-ai): ...`, `feat(ai-rbl): ...`)
  - `test(<scope>): ...`
  - `fix(<scope>): ...`
- Làm việc qua Pull Request vào `dev` rồi merge `dev` → `main`.

### 3.2. Trạng thái CI/CD trong repo
- GitHub Actions workflow [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) kích hoạt khi `push` hoặc `pull_request` vào `main` / `dev`, gồm 4 job:
  - `backend-architecture`: JDK 21 (Temurin) chạy `./mvnw -B test -Dtest=ModuleBoundaryTests`.
  - `backend-unit-and-build`: chạy `./mvnw -B test "-Dtest=!AnaloghubBackendApplicationTests"` và `./mvnw -B package -DskipTests` *(lưu ý: sẽ fail ở test `RblRetrievalAndRagEvaluatorTest` cho tới khi bug retrieval score được sửa)*.
  - `frontend-ci`: Node 24 chạy `npm ci`, `npm run typecheck`, `npx vitest run --testTimeout=15000`, `npm run build`.
  - `docker-build`: build kiểm tra cả `./backend/Dockerfile` và `./frontend/Dockerfile` (`push: false`).
- Thư mục `.github/modernize/java-upgrade/` chứa script phụ trợ nâng cấp Java.

---

## 4. Mẹo Debug nhanh

| Tình huống | Nơi kiểm tra đầu tiên |
|---|---|
| Lỗi `500` hoặc `BusinessException` | Log backend có `[BusinessException] code=... path=... msg=...`; kiểm tra bảng `ErrorCode` trong [docs/api/01-conventions-and-errors.md](../api/01-conventions-and-errors.md) |
| Event bất đồng bộ không chạy (chưa có thông báo / chưa index ES) | Query `SELECT id, listener_id, publication_date, completion_date, completion_attempts FROM event_publication WHERE completion_date IS NULL;` trong PostgreSQL |
| Scheduler không chạy | Kiểm tra bảng `shedlock` trong PostgreSQL xem instance nào đang giữ lock |
| Upload ảnh S3 từ trình duyệt bị CORS hoặc `403 SignatureDoesNotMatch` | Kiểm tra `MINIO_CORS_ALLOW_ORIGIN` trong `.env` và đảm bảo upload dùng `fetch` thuần (`presignedUpload.ts`), **không** dùng `httpClient` |
| `401` vòng lặp hoặc bị văng login ở FE | Xóa key `analoghub_auth_session` trong `localStorage` và kiểm tra `JWT_SECRET` / đồng hồ hệ thống |
