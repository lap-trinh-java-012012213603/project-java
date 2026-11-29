# 01 — Sơ đồ Ngữ cảnh Hệ thống & Phụ thuộc Module

## 1. System Context & Hạ tầng Runtime

```mermaid
flowchart TB
    subgraph Users["Người dùng"]
        C(["Customer"])
        LO(["Lab Owner / Staff"])
        EX(["Expert"])
        DP(["Delivery Partner"])
        AD(["Admin"])
    end

    subgraph Runtime["AnalogHub Runtime"]
        FE["Frontend SSR - React Router 8 (:3000)"]
        BE["Backend Modular Monolith - Spring Boot 4 (:8080)"]
    end

    subgraph Infra["Docker Compose Infrastructure"]
        PG[("PostgreSQL 16 + pgvector (:5432)")]
        RD[("Redis 7 AOF (:6379)")]
        ES[("Elasticsearch 9.2.8 + analysis-icu (:9200)")]
        S3[("MinIO / S3 (:9000)")]
        OL["Ollama - gemma3:4b & nomic-embed (:11434)"]
    end

    subgraph Ext["Bên ngoài"]
        VNP["VNPay Gateway"]
        LOG["Logistics Webhook (Ahamove / Lalamove)"]
        GG["Google ID Token"]
        SMTP["SMTP Server (tùy chọn)"]
    end

    C --> FE
    LO & EX & DP & AD -. "API đã sẵn, UI chưa có trong repo" .-> BE
    FE -- "HTTPS REST + STOMP /ws" --> BE
    FE -. "Presigned PUT / GET" .-> S3
    BE --> PG & RD & ES & S3 & OL
    BE <--> VNP
    LOG --> BE
    FE --> GG
    BE -.-> SMTP
```

## 2. Đồ thị Phụ thuộc 17 Packages (DAG Zero Cycles)

Lược bỏ cạnh phụ thuộc tới `common` để dễ quan sát (`common` được mọi module sử dụng). Nét liền = gọi `facade`/`dto`, nét đứt = chỉ nghe `event`.

```mermaid
flowchart BT
    subgraph T0["Tier 0 — Kernel"]
        common["common (OPEN)"]
    end

    subgraph T1["Tier 1"]
        security["security (OPEN)"]
        platformconfig
        filmlab
    end

    subgraph T2["Tier 2"]
        iam
        labworkflow
    end

    subgraph T3["Tier 3"]
        messaging
        delivery
        payment
        digitalarchive
    end

    subgraph T4["Tier 4"]
        booking
        community
        marketplace
    end

    subgraph T5["Tier 5"]
        search
        notification
    end

    subgraph T6["Tier 6 — Top Orchestrators"]
        aiassistant
        admin["admin (OPEN)"]
    end

    security --> common
    iam --> security
    payment --> security

    messaging --> iam
    delivery --> iam & platformconfig
    payment --> iam & platformconfig
    labworkflow --> filmlab
    digitalarchive -.-> labworkflow

    booking --> filmlab & labworkflow & payment
    booking -.-> delivery
    community --> iam
    community -.-> payment

    marketplace --> iam & payment & delivery & messaging & platformconfig

    search --> marketplace
    search -.-> filmlab

    notification --> iam
    notification -.-> booking & community & delivery & filmlab & labworkflow & marketplace & messaging & payment & platformconfig

    aiassistant --> digitalarchive & marketplace & search
    aiassistant -.-> booking & community & filmlab

    admin --> booking & community & filmlab & iam & marketplace & notification & payment
```
