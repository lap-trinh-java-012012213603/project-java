# AnalogHub — Tài liệu Kiến trúc (Architecture)

> **Phạm vi:** Mô tả kiến trúc **thực tế của mã nguồn** trong repository này (backend `backend/`, frontend `frontend/`, hạ tầng `docker-compose.yml`, migration Flyway).
> Nội dung được rút ra bằng cách đọc code, **không** sao chép từ bộ tài liệu đặc tả cũ `analoghub-architecture-docs/`. Những chỗ code khác với tài liệu cũ được ghi riêng ở [10-known-gaps.md](./10-known-gaps.md).

## Mục lục

| # | Tài liệu | Nội dung |
|---|---|---|
| 01 | [System Context](./01-system-context.md) | Bức tranh tổng thể, thành phần, công nghệ, topology runtime |
| 02 | [Backend Modules](./02-backend-modules.md) | 17 package Spring Modulith, đồ thị phụ thuộc, luật ranh giới |
| 03 | [Event-Driven & Scheduling](./03-event-driven-and-scheduling.md) | Domain events, Transactional Outbox, listener, 8 scheduler |
| 04 | [Security](./04-security-architecture.md) | JWT, refresh token family, RBAC, multi-tenant, STOMP, webhook |
| 05 | [Data & Storage](./05-data-and-storage.md) | PostgreSQL/Flyway, pgvector, Elasticsearch, Redis, MinIO/S3 |
| 06 | [Cross-cutting Concerns](./06-cross-cutting-concerns.md) | Envelope, lỗi, idempotency, rate limit, ShedLock, WebSocket |
| 07 | [Domain Flows](./07-domain-flows.md) | Luồng nghiệp vụ end-to-end & các máy trạng thái |
| 08 | [AI Architecture](./08-ai-architecture.md) | Ollama gateway, RAG, recommender, hybrid search, scan QC, RBL |
| 09 | [Frontend Architecture](./09-frontend-architecture.md) | React Router SSR, state, HTTP, STOMP, upload |
| 10 | [Known Gaps](./10-known-gaps.md) | Lệch giữa code và tài liệu cũ, rủi ro, việc nên làm |

## Tóm tắt trong 30 giây

- **AnalogHub** là nền tảng cho cộng đồng nhiếp ảnh phim: đặt tráng/scan film tại Lab, theo dõi tiến độ realtime, kho ảnh số, chợ máy ảnh C2C có ký quỹ, cộng đồng, trợ lý AI.
- **Backend** là một **Modular Monolith** (Spring Boot 4.0.7, Java 21, Spring Modulith 2.1.1) gồm **15 module nghiệp vụ + 2 module hạ tầng** (`common`, `security`), 725 file Java.
- Các module **chỉ nói chuyện với nhau qua `facade` / `dto` / `event`** (được ép bằng Spring Modulith `verify()` + ArchUnit). Không có quan hệ JPA chéo module, chỉ tham chiếu bằng UUID.
- **Giao tiếp bất đồng bộ** bằng domain event; phần lớn listener là `@ApplicationModuleListener` (có Outbox bảng `event_publication`), có scheduler retry.
- **Dữ liệu:** PostgreSQL 71 bảng (Flyway V1–V6, `ddl-auto=validate`) + pgvector (768 chiều, HNSW) + Elasticsearch (tìm Lab/Listing) + Redis (blacklist JWT, idempotency lock, cache) + MinIO/S3 (ảnh, presigned URL).
- **AI** chạy cục bộ qua **Ollama** (chat/vision `gemma3:4b`, embedding `nomic-embed-text`).
- **Frontend** là React 19 + React Router 8 (SSR), hiện mới triển khai **cổng khách hàng (consumer)**.

## Bản đồ kiến trúc (mức cao)

```mermaid
flowchart LR
    subgraph Client["Client"]
        FE["Frontend<br/>React Router 8 SSR :3000"]
    end

    subgraph Backend["Backend — Spring Boot Modular Monolith :8080"]
        API["REST /api/v1/** + STOMP /ws"]
        MODS["15 business modules<br/>+ common + security"]
        OUTBOX[("Outbox<br/>event_publication")]
    end

    subgraph Infra["Infrastructure (docker-compose)"]
        PG[("PostgreSQL<br/>+ pgvector")]
        RD[("Redis")]
        ES[("Elasticsearch<br/>+ analysis-icu")]
        S3[("MinIO / S3")]
        OL["Ollama<br/>gemma3 + nomic-embed"]
    end

    subgraph External["External"]
        VNP["VNPay (checkout + IPN)"]
        LOG["Logistics webhook<br/>(provider hiện là stub)"]
        GG["Google (client lấy ID token,<br/>gửi lên backend)"]
    end

    FE -- "HTTPS JSON / WebSocket" --> API
    FE -. "PUT presigned URL" .-> S3
    API --> MODS
    MODS --> OUTBOX
    MODS --> PG
    MODS --> RD
    MODS --> ES
    MODS --> S3
    MODS --> OL
    MODS <--> VNP
    LOG --> MODS
    FE --> GG
```
