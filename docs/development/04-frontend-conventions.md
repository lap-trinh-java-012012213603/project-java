# 04 — Quy ước lập trình Frontend

## 1. Cấu trúc Feature-Driven (`frontend/app/`)

- Path alias **`@/*`** trỏ tới `./app/*` (`tsconfig.json`, `vite-tsconfig` qua `tsconfigPaths: true`).
- **Tổ chức thư mục:**
  - `app/routes.ts` & `app/routes/**`: khai báo route React Router v8 (SSR bật mặc định ở `react-router.config.ts`).
  - `app/layouts/**`: `RootLayout` (cung cấp `QueryClientProvider`), `AuthLayout`, `ConsumerLayout`.
  - `app/features/<feature>/`: tách theo nghiệp vụ (`aiassistant`, `archive`, `booking`, `community`, `filmlab`, `iam`, `marketplace`, `messaging`, `notification`, `payment`). Mỗi feature gồm `api/`, `components/`, `types.ts`, tùy chọn `data/*Fallback.ts`, và `__tests__/`.
  - `app/shared/`: thành phần dùng chung (`api/`, `components/ui/`, `hooks/`, `stores/`, `utils/`).

---

## 2. Styling & Design System (`app/app.css`)

Dùng **Tailwind CSS v4** (CSS-first `@theme` trong `app/app.css`, bảng màu Warm Editorial Minimalism):
- Bề mặt: `--color-canvas` (`#ffffff`), `--color-surface` (`#fafafa`), `--color-pill` (`#f6f6f6`), `--color-border` (`#eaeaea`).
- Chữ: `--color-ink` (`#191919`), `--color-ink-secondary` (`#5c5c5c`), `--color-ink-muted` (`#8a8a8a`).
- Nhấn thương hiệu: `--color-terracotta` (`#d97757`), `--color-terracotta-cta` (`#c6613f`).
- Font: `Inter` (`font-sans`) và `Source Serif 4` (`font-serif`).
- Dùng helper `cn()` (`clsx` + `tailwind-merge`) trong `app/shared/utils/cn.ts` khi gộp class.

---

## 3. Giao tiếp API, Caching & Realtime

### 3.1. Axios & Unwrap Envelope
- Mọi request tới backend đi qua `httpClient` (`app/shared/api/httpClient.ts`):
  - Tự đính kèm `Authorization: Bearer <token>`.
  - Tự sinh header `Idempotency-Key` chuẩn **UUIDv7** (`generateUuidV7()`) cho mọi `POST`/`PUT`/`PATCH`/`DELETE`.
  - Tự nâng timeout lên **120 giây** cho đường dẫn `/api/v1/ai/`.
  - Tự xử lý `401` bằng Single-Flight Refresh Mutex (hàng đợi `failedQueue` gọi `/api/v1/auth/refresh` 1 lần duy nhất).
- Đọc payload qua `unwrapApiData(data)` (`app/shared/api/apiEnvelope.ts`) để xử lý đồng nhất cả API có `ApiResponse<T>` lẫn API trả DTO trần.
- Chuyển lỗi sang tiếng Việt qua `parseApiError(error)` (`handleApiError.ts`). *(Lưu ý: `ERROR_MESSAGE_MAP` trong file này đang dùng vài mã cũ chưa khớp hết `ErrorCode` backend, nên ưu tiên đọc `data.message` hoặc cập nhật map mã lỗi khi đụng tới.)*

### 3.2. TanStack Query v5
- Khai báo query key tập trung trong `app/shared/api/queryKeys.ts` (không hardcode mảng key rải rác trong component).
- Cấu hình mặc định (`queryClient.ts`): `staleTime = 60s`, `gcTime = 10m`, không retry `401/403/404`, `retry: 0` cho mutation.

### 3.3. Zustand & An toàn SSR (React Router `ssr: true`)
- **Không** truy cập thẳng `window.localStorage` trong store persistence hay lúc khởi tạo render trên server.
- Bắt buộc dùng `ssrSafeLocalStorage` (`app/shared/utils/storage.ts`) với `createJSONStorage(() => ssrSafeLocalStorage)` như `useAuthStore.ts` và `useBookingDraftStore.ts`.
- Tương tự, các thư viện phụ thuộc DOM (ví dụ `leaflet` trong `ClientLightMap.tsx`) cần guard `typeof window !== "undefined"` hoặc render phía client.

### 3.4. WebSocket STOMP & Direct Upload S3
- Subscribe topic bằng hook `useStompTopic(destination, onMessage, enabled)` (`StompManager` singleton tự gắn JWT khi `CONNECT` và tự dọn subscription khi unmount).
- Upload ảnh qua Presigned PUT URL **bắt buộc dùng `uploadFileToPresignedUrl` (`fetch` thuần)** trong `app/shared/utils/presignedUpload.ts` — không dùng `httpClient` để tránh gửi header thừa làm hỏng chữ ký S3/MinIO.

---

## 4. Quy ước UX cho cổng Consumer

Dựa trên bộ test chấp nhận (`part7AcceptanceAndPrivacy.test.tsx`, `iamConsumerProfile.test.tsx`, v.v.):
- Không hiển thị raw UUID nội bộ, `accountStatus`, `authProvider`, tên role kỹ thuật (`ROLE_CUSTOMER`), hay mã số hành chính (`provinceCode`/`districtCode`) ra giao diện người dùng cuối.
- Chuyển đổi địa danh từ mã số sang tên tiếng Việt qua `app/shared/utils/vnLocations.ts`, tiền tệ/ngày tháng qua `app/shared/utils/formatters.ts`.
