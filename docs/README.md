# AnalogHub — Bộ Tài liệu Kỹ thuật (`docs/`)

> Toàn bộ tài liệu trong `docs/` được xây dựng **trực tiếp từ mã nguồn thực tế** của dự án (Backend Spring Boot 4 Modular Monolith, Frontend React Router 8 SSR, Mobile Flutter `mobile/`, Flyway SQL V1–V9, `docker-compose.yml`, seed scripts và test suite).

## Các phần tài liệu

| Thư mục | Chủ đề | Điểm nổi bật |
|---|---|---|
| [`docs/architecture/`](./architecture/README.md) | Kiến trúc hệ thống | 17 module Spring Modulith, đồ thị DAG, Event/Outbox + 8 ShedLock schedulers, bảo mật JWT/Tenant/STOMP, Data/pgvector/ES/MinIO, AI pipeline, Frontend SSR & [danh sách lệch/lỗi trong code](./architecture/10-known-gaps.md) |
| [`docs/api/`](./api/README.md) | Đặc tả API | 43 REST controller + 1 STOMP controller (`ChatStompController`), `ApiResponse` / `ErrorResponse` / `PageResponse.item`, `@Idempotent`, `@RateLimit`, mã lỗi `ErrorCode` |
| [`docs/development/`](./development/README.md) | Hướng dẫn phát triển | Setup local, Flyway migrations & `scripts/seed/seed_all.mjs`, quy ước Backend & Frontend, kết quả chạy test thực tế |
| [`docs/deployment/`](./deployment/README.md) | Đóng gói & Triển khai | Build Backend JAR, Docker Frontend (`node:24-alpine`), profile `prod`, R2/S3, Actuator/Prometheus gaps, giới hạn khi scale ngang |
| [`docs/diagrams/`](./diagrams/README.md) | Sơ đồ Mermaid | Ngữ cảnh, DAG module, ERD 71 bảng, 5 sequence flows, 6 state machines, kiến trúc Frontend & WebSocket STOMP |
| [`docs/team-task-assignment.md`](./team-task-assignment.md) | Phân công nhiệm vụ nhóm | Ma trận phân công 4 thành viên toàn dự án: Đợt 1 (`C01`–`C76` + Consumer Web v1) và Đợt 2 (`UI-01`–`UI-12`, `BE-01`–`BE-12`, `MOB-01`–`MOB-12`) |
