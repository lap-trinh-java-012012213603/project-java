# AnalogHub — Hướng dẫn Phát triển (`docs/development`)

> **Phạm vi:** Hướng dẫn thiết lập môi trường local, quản lý migration/seed, quy ước lập trình Backend & Frontend, và quy trình kiểm thử **rút ra trực tiếp từ cấu hình và mã nguồn thật**.

## Mục lục

| # | Tài liệu | Nội dung |
|---|---|---|
| 01 | [Local Environment Setup](./01-local-setup.md) | Công cụ cần cài, biến môi trường `.env`, khởi động Docker Compose, chạy Backend/Frontend & các lưu ý cổng |
| 02 | [Database & Seeding](./02-database-and-seeding.md) | Flyway V1–V6 (`ddl-auto=validate`), quy ước tạo migration mới, chạy `seed_all.mjs`, tài khoản demo, RAG knowledge seed |
| 03 | [Backend Conventions](./03-backend-conventions.md) | Quy ước Modular Monolith, Lombok + MapStruct, `BaseAuditEntity`, `ErrorCode`, `@Idempotent`, `@RateLimit`, `@PreAuthorize`, `@AdminAudited` |
| 04 | [Frontend Conventions](./04-frontend-conventions.md) | Feature-Driven `app/`, Tailwind v4 `@theme`, `httpClient` + `Idempotency-Key` UUIDv7, `queryKeys`, Zustand SSR-safe, STOMP, Direct S3 upload |
| 05 | [Testing & Git Workflow](./05-testing-and-workflow.md) | Chạy test Backend (ArchUnit/Modulith, Mockito, `@SpringBootTest`), Frontend (`typecheck`, Vitest, Playwright), quy ước commit & debug nhanh |

## Checklist khởi chạy lần đầu (TL;DR)

1. Cài **JDK 21+**, **Node.js >= 22.22.0** *(khuyến nghị Node 24 LTS theo `frontend/Dockerfile`)*, và **Docker + Docker Compose**.
2. Đảm bảo file `.env` ở thư mục gốc và `frontend/.env` (copy từ `frontend/.env.example`) đã được cấu hình đầy đủ.
3. Chạy hạ tầng: `docker compose up -d` (chờ `ollama-init` pull xong `nomic-embed-text` và `gemma3:4b`).
4. Khởi động Backend trong `backend/`: `.\mvnw.cmd spring-boot:run` (hoặc `./mvnw spring-boot:run`) — Flyway tự tạo schema 71 bảng và `KnowledgeSeedLoader` nạp 8 file Markdown RAG.
5. *(Tùy chọn)* Nạp dữ liệu demo lớn vào PostgreSQL + MinIO + Elasticsearch: `node scripts/seed/seed_all.mjs`.
6. Khởi động Frontend trong `frontend/`: `npm install && npm run dev` → mở `http://localhost:3000`.
