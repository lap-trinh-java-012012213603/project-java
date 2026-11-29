# 05 — Sơ đồ Frontend SSR & Realtime WebSocket STOMP

## 1. Kiến trúc Route Tree & Tầng Dữ liệu Frontend (`frontend/app/`)

```mermaid
flowchart TB
    ROOT["RootLayout (QueryClientProvider)"]
    AUTH["AuthLayout"]
    CONS["ConsumerLayout (Navbar + NotificationBellPopover)"]

    ROOT --> AUTH
    ROOT --> CONS

    AUTH --> R_AUTH["/auth/login\n/auth/register\n/auth/google/callback"]
    CONS --> R_LAB["/\n/labs\n/labs/:slugOrId\n/bookings/new\n/orders/payment-callback"]
    CONS --> R_ARC["/archive\n/archive/rolls/:rollId"]
    CONS --> R_MKT["/marketplace\n/marketplace/:slugOrId\n/messages"]
    CONS --> R_COM["/community\n/community/articles/:slugOrId\n/community/discussions/:id"]
    CONS --> R_USR["/ai-assistant\n/orders-wallet\n/profile\n* (not-found)"]

    subgraph DataLayer["Tầng State & Mạng"]
        TQ["TanStack Query v5 (queryKeys.ts)"]
        ZS["Zustand v5 (ssrSafeLocalStorage)"]
        AX["httpClient (Bearer + UUIDv7 Idempotency-Key + Refresh Mutex)"]
        ST["StompManager Singleton (useStompTopic)"]
        S3UP["presignedUpload (fetch PUT thuần -> S3/MinIO)"]
    end

    R_LAB & R_ARC & R_MKT & R_COM & R_USR --> TQ & ZS
    TQ --> AX
    R_MKT & CONS --> ST
    R_USR & R_MKT --> S3UP
```

---

## 2. Luồng WebSocket STOMP (`/ws`)

```mermaid
sequenceDiagram
    actor C as Client Browser
    participant SM as StompManager
    participant INT as StompAuthChannelInterceptor
    participant RD as Redis (Blacklist & Access Cache)
    participant LT as LabTenantGuard
    participant CTRL as ChatStompController / Services

    C->>SM: Khởi tạo kết nối /ws (WebSocket hoặc SockJS)
    SM->>INT: CONNECT (Authorization: Bearer JWT)
    INT->>INT: Verify JWT HS256
    INT->>RD: Kiểm tra auth:blacklist:{jti}
    alt Hợp lệ
        INT-->>SM: CONNECTED (Principal = AuthenticatedUser)
    else Thiếu/sai token
        INT-->>SM: Từ chối CONNECT
    end

    SM->>INT: SUBSCRIBE /user/queue/notifications | /user/queue/messages
    INT-->>SM: OK

    SM->>INT: SUBSCRIBE /topic/labs/{labId}/kanban
    INT->>LT: requireLabAccess(labId)
    LT-->>INT: Kiểm tra labIds trong JWT

    SM->>INT: SUBSCRIBE /topic/orders/{orderId}/rolls
    INT->>RD: Kiểm tra role + sec:ws:order:{orderId}

    SM->>INT: SUBSCRIBE /topic/delivery/{taskId}/location
    INT->>RD: Kiểm tra role + sec:ws:dlv:{taskId}

    C->>INT: SEND /app/chat.send (SendChatMessagePayload)
    INT->>CTRL: Forward tới ChatStompController
    CTRL-->>SM: Broadcast NEW_MESSAGE tới /user/queue/messages của các thành viên
```
