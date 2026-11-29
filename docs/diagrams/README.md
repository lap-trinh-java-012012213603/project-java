# AnalogHub — Bộ Sơ đồ Hệ thống (`docs/diagrams`)

> **Phạm vi:** Tổng hợp toàn bộ sơ đồ trực quan bằng **Mermaid** dựa trực tiếp trên mã nguồn Java, Flyway SQL (`V1`–`V6`), `docker-compose.yml` và React Router Frontend.

## Mục lục

| # | Tài liệu | Nội dung sơ đồ |
|---|---|---|
| 01 | [System & Module Architecture](./01-system-and-module-architecture.md) | System Context, Runtime Topology (`docker-compose`) và đồ thị phụ thuộc DAG 17 module |
| 02 | [Database ERD (71 Bảng)](./02-database-erd.md) | 4 sơ đồ ERD chi tiết cho 15 module nghiệp vụ + bảng hạ tầng từ Flyway `V1`–`V4` |
| 03 | [Core Sequence Flows](./03-core-sequence-flows.md) | Auth & Refresh Rotation, Booking → Lab → Archive → AI QC, Marketplace Escrow & Dispute, RAG Pipeline, Outbox & Idempotency |
| 04 | [Domain State Machines](./04-state-machines.md) | Máy trạng thái cho `LabOrder`, `FilmRoll`, `MarketOrderStatus`, `DeliveryTaskStatus`, `EscrowStatus`, `DisputeStatus` |
| 05 | [Frontend & Realtime STOMP](./05-frontend-and-realtime.md) | Cây route SSR + tầng dữ liệu Frontend, và luồng xác thực/phân quyền WebSocket STOMP |

## Quy ước ký hiệu trong bộ sơ đồ

- **Phụ thuộc module:** nét liền (`-->`) = gọi đồng bộ qua `Facade`/`Dto`; nét đứt (`-.->`) = chỉ giao tiếp bất đồng bộ qua `Event`.
- **Quan hệ ERD:** chỉ vẽ khóa ngoại (`||--o{`) cho các cặp bảng **có `REFERENCES` thật trong SQL** (luôn nằm trong cùng một module). Tham chiếu giữa các module chỉ là cột `UUID` thô.
