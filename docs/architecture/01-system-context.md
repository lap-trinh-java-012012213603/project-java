# 01 — System Context

## 1. Mục tiêu hệ thống

AnalogHub phục vụ hệ sinh thái nhiếp ảnh phim (film photography) tại Việt Nam với các vai trò (enum `RoleCode`):

| Role | Mô tả |
|---|---|
| `CUSTOMER` | Người dùng mặc định: đặt tráng/scan, mua bán, cộng đồng |
| `LAB_OWNER` | Chủ Film Lab — vận hành Kanban, bảng giá, công suất (nâng cấp qua `RoleApplication`) |
| `EXPERT` | Chuyên gia viết bài, mở Workshop (nâng cấp qua `RoleApplication`) |
| `DELIVERY_PARTNER` | Shipper nội bộ nhận vận đơn |
| `ADMIN` | Quản trị: duyệt role/Lab, phân xử tranh chấp, kiểm duyệt, audit |

Ngoài ra JWT/STOMP còn nhận diện `LAB_STAFF` (xem [04](./04-security-architecture.md)).

## 2. Thành phần & công nghệ

| Tầng | Thành phần | Phiên bản / ghi chú (theo `pom.xml`, `package.json`) |
|---|---|---|
| Backend | Java 21 + **Spring Boot 4.0.7** | Virtual Threads bật qua `spring.threads.virtual.enabled` |
| | **Spring Modulith 2.1.1** | module boundary + event publication registry (JPA) |
| | Spring Security + **jjwt 0.13.0** | JWT HS256, method security |
| | Spring Data JPA, **Hibernate Vector**, **Flyway** | `open-in-view=false`, `ddl-auto=validate` |
| | Spring Data Redis, **Bucket4j 8.20.0** | cache + rate limit |
| | Spring Data Elasticsearch | index Lab / Listing |
| | **ShedLock 7.10.1** (JDBC) | khóa scheduler phân tán |
| | AWS SDK v2 `s3` 2.42.23 | MinIO/R2 presigned URL |
| | Thumbnailator 0.4.20, ZXing 3.5.3 | thumbnail ảnh, QR |
| | MapStruct 1.6.3, Lombok | mapping/boilerplate |
| | springdoc-openapi 3.0.3 | Swagger UI |
| | ArchUnit 1.5.1, Testcontainers | kiểm thử kiến trúc & tích hợp |
| Frontend | **React 19.2**, **React Router 8.5** (SSR), Vite 8, TypeScript 5.9 | Tailwind CSS 4 |
| | TanStack Query 5, Zustand 5, React Hook Form + Zod, Axios | state/data |
| | `@stomp/stompjs` + SockJS | realtime |
| | Leaflet, `@dnd-kit`, `html5-qrcode`, `yet-another-react-lightbox` | bản đồ, kéo thả, QR, xem ảnh |
| Hạ tầng | PostgreSQL (+`vector`, `uuid-ossp`), Redis (AOF), Elasticsearch (+`analysis-icu`), MinIO, Ollama | `docker-compose.yml` |
| Bên ngoài | VNPay (sandbox), Google ID token, SMTP (tùy chọn) | VNPay: tạo URL checkout + nhận IPN có kiểm chữ ký |
| Giả lập (stub) | Ahamove, Lalamove, Internal driver, FCM | **Chưa gọi API thật**: chỉ tính phí theo cấu hình, sinh mã tracking giả (`dispatch`), FCM chỉ ghi log. Xem [10](./10-known-gaps.md) |

## 3. Sơ đồ ngữ cảnh

```mermaid
flowchart TB
    Customer([Customer])
    LabOwner([Lab Owner / Staff])
    Expert([Expert])
    Shipper([Delivery Partner])
    Admin([Admin])

    subgraph AH["AnalogHub"]
        FE["Frontend (SSR)"]
        BE["Backend API"]
    end

    VNPay["VNPay<br/>(checkout + IPN)"]
    Ahamove["Logistics provider<br/>(hiện là stub + webhook HMAC)"]
    Google["Google<br/>(ID token từ client)"]
    Mail["SMTP (tùy chọn)"]

    Customer --> FE
    LabOwner --> FE
    Expert --> FE
    Shipper --> FE
    Admin --> FE
    FE --> BE
    BE <--> VNPay
    BE <--> Ahamove
    BE --> Google
    BE --> Mail
```

> **Lưu ý:** `frontend/` hiện chỉ có route cho **cổng Customer/Consumer** (xem [09](./09-frontend-architecture.md)). Các vai trò Lab Owner, Shipper, Admin đã có đầy đủ **API backend** nhưng chưa có giao diện trong repo.

## 4. Topology runtime (môi trường dev)

```mermaid
flowchart LR
    subgraph Host["Máy dev"]
        FE["npm run dev<br/>:3000"]
        BE["mvnw spring-boot:run<br/>:8080"]
    end
    subgraph DC["docker compose"]
        PG["postgres :5432"]
        RD["redis :6379"]
        ES["elasticsearch :9200"]
        MI["minio :9000 / console :9001"]
        MII["minio-init<br/>(tạo bucket + policy public/*)"]
        OL["ollama :11434"]
        OLI["ollama-init<br/>(pull model)"]
    end
    FE --> BE
    BE --> PG & RD & ES & MI & OL
    MII -.-> MI
    OLI -.-> OL
```

Chi tiết cấu hình hạ tầng:

| Service | Điểm đáng chú ý |
|---|---|
| `postgres` | Volume `postgres_data`, healthcheck `pg_isready` |
| `redis` | `redis-server --appendonly yes` (bền vững AOF) |
| `elasticsearch` | Tự cài plugin `analysis-icu` khi khởi động (cần cho `icu_folding` tiếng Việt) |
| `minio` + `minio-init` | `minio-init` tạo bucket, đặt bucket policy cho phép **GET ẩn danh chỉ với prefix `public/*`** |
| `ollama` + `ollama-init` | `ollama-init` pull model embedding và chat; backend gọi qua `OLLAMA_BASE_URL` |

Cổng bind theo biến `BIND_IP` trong `.env` (dùng chung cho Compose, backend và script seed).

## 5. Cấu hình ứng dụng

- `backend/src/main/resources/application.yml` **chỉ chứa placeholder** `${...}`; giá trị thật lấy từ `.env` thông qua `spring.config.import: optional:file:.env[.properties]` và `optional:file:../.env[.properties]`.
- Nhóm cấu hình tùy biến `app.*`: `app.outbox`, `app.websocket`, `app.openapi`, `app.cors`, `app.redis`, `app.jwt`, `app.storage`, `app.ai.ollama`, `app.ai.rate-limit`, `app.vnpay`.
- Các khóa có mặc định trong code: `analoghub.payment.*-scan-ms`, `analoghub.delivery.timeout-scan-ms`, `app.marketplace.expiration-scan-ms`, `app.cleanup.cron`, `app.search.index-init-enabled`.
- `MockLogisticsProvider` chỉ active ở profile `!prod`.

## 6. Cấu trúc repository

```text
project-java/
├── backend/                 # Spring Boot (Maven wrapper)
│   ├── src/main/java/com/analoghub/platform/   # 17 package: 15 module + common + security
│   ├── src/main/resources/
│   │   ├── application.yml
│   │   ├── db/migration/V1..V6
│   │   ├── elasticsearch/{lab,listing}-index-mapping.json
│   │   ├── knowledge-seed/*.md        # 8 tài liệu RAG phòng tối
│   │   ├── prompts/{advisor,cv,rag}   # prompt template
│   │   └── rbl-benchmarks/*.json      # dataset đánh giá AI
│   └── src/test/java/…      # 37 file test
├── frontend/                # React Router SSR (app/features, app/routes, app/shared)
├── scripts/seed/            # seed dữ liệu demo (Node + SQL + ảnh sinh sẵn)
├── analoghub-architecture-docs/   # bộ đặc tả thiết kế ban đầu (không phải nguồn sự thật)
├── docs/                    # tài liệu này (rút ra từ code)
├── docker-compose.yml
└── .env                     # biến môi trường (git-ignored)
```
