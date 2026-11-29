# 09 — Frontend Architecture

Mã nguồn nằm trong `frontend/app/`, xây dựng theo kiến trúc **Feature-Driven** trên **React 19.2 + React Router v8.5 (SSR) + Vite 8 + TypeScript 5.9 + Tailwind CSS v4**.

## 1. Phạm vi hiện có

Kiểm tra `app/routes.ts` cho thấy frontend **hiện chỉ triển khai cổng Customer/Consumer** (và Auth):

| Nhóm route | Đường dẫn thực tế |
|---|---|
| Auth (`AuthLayout`) | `/auth/login`, `/auth/register`, `/auth/google/callback` |
| Khám phá & Đặt Lab (`ConsumerLayout`) | `/`, `/labs`, `/labs/:slugOrId`, `/bookings/new`, `/orders/payment-callback` *(alias `/payment/vnpay-return`)* |
| Kho ảnh & Cộng đồng | `/archive`, `/archive/rolls/:rollId`, `/community`, `/community/articles/:slugOrId`, `/community/discussions/:id` |
| Chợ & Nhắn tin | `/marketplace`, `/marketplace/:slugOrId`, `/messages` |
| Cá nhân & AI | `/ai-assistant`, `/orders-wallet`, `/profile`, `*` (`not-found`) |

> **Chưa có UI trong repo cho:** Lab Owner Portal (Kanban, QR check-in, upload batch), Shipper PWA, và Admin Backoffice (dù backend đã có API cho các phân hệ này).

## 2. Cấu trúc thư mục `app/`

```text
app/
├── app.css                 # Tailwind v4 @theme (Warm Editorial Minimalism: nền trắng, nhấn terracotta #d97757, Inter + Source Serif 4)
├── root.tsx                # HTML shell, Google Fonts, Leaflet CSS, RootLayout
├── routes.ts               # Khai báo route React Router v8
├── layouts/
│   ├── RootLayout.tsx      # QueryClientProvider (+ Devtools ở dev)
│   ├── AuthLayout.tsx
│   └── ConsumerLayout.tsx  # Navbar, menu user, NotificationBellPopover
├── routes/                 # Page components gắn vào routes.ts
├── features/               # 10 feature module: aiassistant, archive, booking, community, filmlab, iam, marketplace, messaging, notification, payment
│   └── <feature>/          # api/, components/, data/ (fallback mẫu), types.ts, __tests__/
└── shared/
    ├── api/                # httpClient, apiEnvelope, queryClient, queryKeys, stompManager, handleApiError
    ├── components/ui/      # Button, Input, Modal, Drawer, Select, Tabs, Badge, StarRating, ClientLightMap...
    ├── hooks/              # useStompTopic
    ├── stores/             # Zustand: useAuthStore, useBookingDraftStore, useLabOrderHistoryStore, useToastStore
    └── utils/              # presignedUpload, storage (SSR-safe), uuid (v7), formatters, vnLocations
```

## 3. Luồng dữ liệu & Quản lý State

- **Server State (TanStack Query v5):** `staleTime = 60s`, `gcTime = 10m`; không tự retry lỗi `401/403/404`, `retry: 0` cho mutation. Dùng key factory tập trung tại `shared/api/queryKeys.ts`.
- **Client / Session State (Zustand v5):**
  - `useAuthStore`: lưu `accessToken`, `refreshToken`, `user`, `isAuthenticated` xuống `localStorage` (`analoghub_auth_session`) qua wrapper `ssrSafeLocalStorage` (an toàn khi render SSR trên Node).
  - `useBookingDraftStore`: giữ giỏ cuộn film & hình thức giao nhận giữa các bước Wizard.
  - `useToastStore`, `useLabOrderHistoryStore`.

## 4. Tầng mạng (`httpClient` & `StompManager`)

### HTTP Client (`shared/api/httpClient.ts`)
1. **Request interceptor:**
   - Gắn `Authorization: Bearer <accessToken>`.
   - Tự gắn `X-User-Id` cho các request đi vào `/archive` (khớp với `DigitalArchiveController` phía backend).
   - Tự sinh `Idempotency-Key` chuẩn **UUIDv7** cho mọi `POST`/`PUT`/`PATCH`/`DELETE` nếu chưa có.
   - Nâng timeout từ `20s` lên `120s` cho mọi URL `/api/v1/ai/`.
2. **Response interceptor (Single-Flight Refresh Mutex):**
   - Gặp `401` (trừ endpoint auth): giữ hàng đợi `failedQueue` và chỉ gọi `POST /api/v1/auth/refresh` **một lần duy nhất** (kèm `withCredentials: true` và `refreshToken` trong body).
   - Refresh thành công → cập nhật token vào `useAuthStore` và replay toàn bộ request đang đợi.
   - Refresh thất bại → `logout()` và điều hướng về `/auth/login?redirect=...`.
3. **Unwrap dữ liệu (`apiEnvelope.ts`):** tự đọc `data.data` khi backend trả `ApiResponse<T>` hoặc đọc thẳng payload nếu backend trả DTO trần (ví dụ `archive`, `confirmVnpayIpn`).

### Realtime WebSocket (`shared/api/stompManager.ts` + `useStompTopic`)
- Singleton `StompManager` dùng `@stomp/stompjs`: tự chọn WebSocket thuần (`ws://`/`wss://`) hoặc SockJS fallback (`http://`).
- Đính kèm `Authorization: Bearer <token>` trong `beforeConnect`; tự đăng ký lại các `pendingSubscriptions` mỗi lần `onConnect` (reconnect mỗi 5s, heartbeat 10s).

### Direct S3 Upload (`shared/utils/presignedUpload.ts`)
- Upload trực tiếp lên MinIO/S3 bằng `fetch(uploadUrl, { method: "PUT", body: file })` — **không đi qua `httpClient`** để tránh gửi kèm `Authorization` / `Idempotency-Key` làm hỏng chữ ký AWS SigV4.

## 5. Graceful Fallback ở một số màn hình

5 feature (`filmlab`, `marketplace`, `archive`, `community`, `messaging`) có file `curated*Fallback.ts`: khi backend/Elasticsearch chưa có dữ liệu hoặc lỗi mạng, API layer có thể trả về dữ liệu mẫu minh hoạ cho giao diện khám phá/demo.
