# 09 — WebSocket STOMP API

## 1. Kết nối & Xác thực

- **Endpoint:** `/ws` (hỗ trợ cả WebSocket thuần `ws://localhost:8080/ws` và SockJS fallback `http://localhost:8080/ws`).
- **Broker prefixes:** `/topic`, `/queue` · **App prefix:** `/app` · **User prefix:** `/user`.
- **Xác thực `CONNECT` (`StompAuthChannelInterceptor`):**
  Client bắt buộc gửi header STOMP:
  ```text
  Authorization: Bearer <jwt_access_token>
  ```
  Interceptor xác minh chữ ký JWT và Redis blacklist (`auth:blacklist:{jti}`); nếu sai/thiếu sẽ từ chối frame `CONNECT`.

---

## 2. Kênh Client được phép `SUBSCRIBE` (Deny-by-default)

| Destination | Quyền yêu cầu | Dữ liệu server đẩy xuống |
|---|---|---|
| `/user/queue/messages` *(hoặc `/queue/messages`)* | Đã đăng nhập | Tin nhắn chat mới (`StompChatEventPayload`), thẻ `OFFER_CARD`, thông báo hệ thống trong hội thoại |
| `/user/queue/notifications` *(hoặc `/queue/notifications`)* | Đã đăng nhập | Thông báo realtime (`NotificationItemResponse` / sự kiện in-app) |
| `/topic/labs/{labId}/kanban` | `LabTenantGuard.requireLabAccess(labId)` (thành viên Lab) | `FilmRollResponse` khi đổi trạng thái / báo cuộn trắng; cảnh báo `SLA_BREACH_ALERT`; cảnh báo `SCANNER_SCRATCH_ANOMALY_ALERT` |
| `/topic/orders/{orderId}/rolls` *(hoặc `/topic/orders/{orderId}`)* | Role `CUSTOMER \| LAB_OWNER \| LAB_STAFF \| ADMIN` và khớp quyền order (cache `sec:ws:order:{orderId}` hoặc thành viên Lab) | `FilmRollResponse` cập nhật tiến độ cuộn film thuộc đơn |
| `/topic/delivery/{taskId}/location` | Role `CUSTOMER \| DELIVERY_PARTNER \| LAB_OWNER \| LAB_STAFF \| ADMIN` và khớp quyền task (cache `sec:ws:dlv:{taskId}`) | Cập nhật tọa độ GPS shipper (`latitude`, `longitude`, `headingDegrees`, `speedKmh`) |

> **⚠ Lưu ý bug trong code:** `ChatMessageService` gửi payload lỗi (`StompErrorPayload`) về `/queue/errors` (`/user/queue/errors`), nhưng `StompAuthChannelInterceptor.USER_QUEUE_DESTINATIONS` chỉ whitelist `/user/queue/messages` và `/user/queue/notifications` (và bản không có `/user`). Vì vậy client đăng ký `/user/queue/errors` sẽ bị interceptor chặn với `SEC_WS_DESTINATION_FORBIDDEN` nếu chưa bổ sung vào whitelist.

---

## 3. Gửi tin nhắn Chat từ Client (`SEND`)

- **Destination duy nhất được phép:** `/app/chat.send` *(hoặc `/chat.send`)* — handler tại `ChatStompController`.
- **Payload (`SendChatMessagePayload`):**

```json
{
  "clientMessageId": "uuid-client-sinh-de-dedup",
  "conversationId": "uuid",
  "messageType": "TEXT | IMAGE",
  "content": "Máy còn không bạn?",
  "attachmentS3Keys": []
}
```

- **Server đẩy lại về `/user/queue/messages` cho các thành viên (`StompChatEventPayload`):**

```json
{
  "eventType": "NEW_MESSAGE",
  "clientMessageId": "uuid",
  "message": {
    "messageId": "uuid",
    "conversationId": "uuid",
    "contextType": "MARKET_LISTING",
    "contextReferenceId": "uuid",
    "sender": { "userId": "uuid", "fullName": "Nguyen Van A" },
    "messageType": "TEXT",
    "content": "Máy còn không bạn?",
    "metadataPayload": {},
    "createdAt": "2026-11-29T13:45:00Z"
  }
}
```
