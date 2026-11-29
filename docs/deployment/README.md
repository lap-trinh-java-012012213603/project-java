# AnalogHub — Hướng dẫn Triển khai (`docs/deployment`)

> **Phạm vi:** Mô tả cách đóng gói, cấu hình môi trường, hạ tầng dịch vụ và vận hành thực tế dựa trên mã nguồn hiện có (`backend/pom.xml`, `frontend/Dockerfile`, `docker-compose.yml`, `application.yml`).

## Mục lục

| # | Tài liệu | Nội dung |
|---|---|---|
| 01 | [Build & Containers](./01-build-and-containers.md) | Đóng gói Backend JAR, build Docker Frontend SSR (`frontend/Dockerfile`), các dịch vụ & volume trong `docker-compose.yml` |
| 02 | [Production Configuration](./02-environment-and-production-config.md) | Profile `prod`, biến môi trường bắt buộc, Storage MinIO/R2, VNPay, Logistics secrets, CORS/WebSocket, SMTP |
| 03 | [Operations, Scaling & Observability](./03-operations-scaling-and-observability.md) | Actuator/Health/Metrics, giám sát Outbox & ShedLock, sao lưu volume, giới hạn khi scale nhiều replica |

## Kiến trúc triển khai tham chiếu

```mermaid
flowchart LR
    Internet((Users / Webhooks)) --> RP["Reverse Proxy / TLS<br/>(Nginx / Caddy / Cloud LB)"]
    RP -- "/ , /labs , /assets" --> FE["Frontend SSR Container<br/>react-router-serve :3000"]
    RP -- "/api/** , /ws/**" --> BE["Backend Fat JAR<br/>Spring Boot :8080<br/>SPRING_PROFILES_ACTIVE=prod"]
    BE --> PG[("PostgreSQL 16<br/>+ pgvector")]
    BE --> RD[("Redis 7 (AOF)")]
    BE --> ES[("Elasticsearch 9.2.8<br/>+ analysis-icu")]
    BE --> S3[("MinIO / Cloudflare R2")]
    BE --> OL["Ollama<br/>gemma3:4b + nomic-embed"]
    FE -. "Browser Presigned PUT/GET" .-> S3
```

## Tóm tắt những thứ đã có vs chưa có cho Production

| Thành phần | Trạng thái trong repo |
|---|---|
| Backend Docker (`backend/Dockerfile`) | **Đã có** (multi-stage `maven:3.9.11-eclipse-temurin-21-alpine` → `eclipse-temurin:21-jre-alpine`, user non-root `appuser`, healthcheck `/actuator/health`) |
| Frontend Docker (`frontend/Dockerfile`) | **Đã có** (multi-stage `node:24-alpine`, tách `deps-dev` / `deps-prod`, user non-root `node`, chạy `react-router-serve`, healthcheck `/`) |
| Infrastructure Compose (`docker-compose.yml`) | **Đã có** cho 5 dịch vụ nền (`postgres`, `redis`, `elasticsearch`, `minio`, `ollama`) + 2 init containers |
| Backend fat JAR (`backend/pom.xml`) | **Đã có** qua `spring-boot-maven-plugin` |
| GitHub Actions CI (`.github/workflows/ci.yml`) | **Đã có** (chạy `ModuleBoundaryTests`, backend unit tests & JAR build, `frontend` typecheck/Vitest/build, và build thử 2 Docker image) |
| Compose app services / K8s / CD deploy | **Chưa có** trong repo — cần tự bổ sung khi triển khai container hóa toàn stack |
| Actuator Prometheus metrics | `SecurityConfig` đã mở `/actuator/prometheus`, nhưng **chưa có** `micrometer-registry-prometheus` trong `pom.xml` và chưa bật `management.endpoints.web.exposure.include` |
| Profile `prod` tắt Mock Logistics | **Đã có** `@Profile("!prod")` trên `MockLogisticsProvider` & `MockLogisticsWebhookController` |
