# 07 — AI Assistant & Notifications API

## 1. Chat RAG Tư vấn Buồng tối (`AiRagChatController` — `/api/v1/ai/chat/sessions`)

Mọi endpoint yêu cầu `@PreAuthorize("isAuthenticated()")`.

| Method | Path | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|
| `POST` | `/api/v1/ai/chat/sessions` | — | 15 / 60s | Tạo phiên chat mới (201). Body tùy chọn: `title?`, `preferredProvider?` (`OLLAMA`), `contextFilmStockCode?` (`^[A-Z0-9_\-]+$`) |
| `GET` | `/api/v1/ai/chat/sessions` | — | 60 / 60s | Danh sách phiên của tôi. Query: `page` (`0`), `size` (`20`, max 50), `provider?`, `keyword?` |
| `GET` | `/api/v1/ai/chat/sessions/{sessionId}/messages` | — | 60 / 60s | Lịch sử tin nhắn dạng cursor. Query: `cursor?` (UUID), `limit` (`30`, 1..100) |
| `POST` | `/api/v1/ai/chat/sessions/{sessionId}/messages` | **Required** (24h) | 10 / 60s **(+ daily quota)** | Gửi câu hỏi RAG, nhận câu trả lời kèm `citations[]`, `abstained`, `safetyWarningAttached`, `retrievalTelemetry`, `usage` |

**`SendAiChatMessageRequest`:** `question` (3..2000 ký tự), `overrideProvider?`, `filterCategory?`, `topK?` (3..8).

---

## 2. Gợi ý thông minh (`AiRecommendationController` — `/api/v1/ai/recommendations`)

| Method | Path | Auth | Rate limit (USER) | Query / Body → Response |
|---|---|---|---|---|
| `GET` | `/api/v1/ai/recommendations/labs` | Authenticated | 30 / 60s | Query: `lat?`, `lon?`, `processType?`, `filmFormat?`, `limit` (`5`, 1..20) → `LabRecommendationResponse` (kèm `coldStartMode`, `weightsApplied`, `scoreBreakdown`) |
| `POST` | `/api/v1/ai/recommendations/film-stocks` | Authenticated | 15 / 60s | Body (`FilmStockAdvisorRequest`): `shootingScenario` (5..500), `lightingCondition` (`BRIGHT_SUNLIGHT\|OVERCAST_SHADE\|GOLDEN_HOUR\|INDOOR_WARM\|NIGHT_NEON\|MIXED_LIGHTING`), `filmFormat` (`FMT_135\|FMT_120\|FMT_SHEET`), `preferredColorTone?`, `maxBudgetPerRollVnd?` (50k..2M), `maxShutterSpeed?` → `FilmStockAdvisorResponse` (top 3 cuộn film) |

---

## 3. Tìm kiếm ngữ nghĩa lai (`AiSemanticSearchController` — `/api/v1/ai/search`)

| Method | Path | Auth | Rate limit (IP) | Query → Response |
|---|---|---|---|---|
| `GET` | `/api/v1/ai/search/hybrid` | Public (`permitAll()`) | 45 / 60s | `q` (`@NotBlank`, 2..300), `scope` (`ALL\|LABS\|LISTINGS\|KNOWLEDGE`, default `ALL`), `provinceCode?`, `lat?`, `lon?`, `rrfK` (`60`, 10..120), `limit` (`10`, 1..30) → `HybridSearchResponse` |

---

## 4. Chẩn đoán chất lượng ảnh Scan (`AiScanDiagnosticsController` — `/api/v1/ai/scan-diagnostics`)

| Method | Path | Auth | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/v1/ai/scan-diagnostics/{frameId}` | Authenticated (chủ ảnh / thành viên Lab nguồn / Admin) | **Required** (24h) | 10 / 60s | Chẩn đoán 2 tầng (Stage 1 Classical CV + Stage 2 Vision LLM). Body tùy chọn: `runVisionLlmStage2?` (`true`), `preferredProvider?`, `forceReanalyze?`, `symptomNote?` |

---

## 5. Đánh giá thực nghiệm RBL (`AiRblEvaluationController` — `/api/v1/ai/rbl/evaluations`)

Tất cả yêu cầu `@PreAuthorize("hasRole('ADMIN')")`.

| Method | Path | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|
| `POST` | `/api/v1/ai/rbl/evaluations/run` | **Required** (24h) | 5 / 300s | Chạy benchmark RBL (201). Body: `experimentType` (`RETRIEVAL\|RAG_QA\|LAB_RECSYS\|SCAN_QC`), `candidateModelName`, `datasetVersion`, `sampleLimit?` (5..500) |
| `GET` | `/api/v1/ai/rbl/evaluations` | — | 60 / 60s | Danh sách lần chạy. Query: `experimentType?`, `candidateModelName?`, `page`, `size` (max 50) |
| `GET` | `/api/v1/ai/rbl/evaluations/{runId}` | — | 60 / 60s | Chi tiết chỉ số tổng hợp & từng mẫu (`samplePage`, `sampleSize` max 100) |

---

## 6. Thông báo & Thiết bị (`NotificationController` — `/api/v1/notifications`)

Tất cả yêu cầu `@PreAuthorize("isAuthenticated()")`.

| Method | Path | Rate limit (USER) | Query / Body → Response |
|---|---|---|---|
| `GET` | `/api/v1/notifications` | 60 / 60s | Query: `unreadOnly` (`false`), `notificationType?`, `page`, `size` → `NotificationPageResponse` (`unreadCount`, `items[]`) |
| `PATCH` | `/api/v1/notifications/{id}/read` | 120 / 60s | Đánh dấu 1 thông báo đã đọc → `MarkNotificationReadResponse` |
| `PATCH` | `/api/v1/notifications/read-all` | 20 / 60s | Đánh dấu tất cả đã đọc → `MarkAllNotificationsReadResponse` (`updatedCount`) |
| `GET` | `/api/v1/notifications/preferences` | 60 / 60s | Lấy cấu hình kênh nhận thông báo → `NotificationPreferenceResponse` |
| `PUT` | `/api/v1/notifications/preferences` | 30 / 3600s | Body: `{ "enableInApp": true, "enableEmail": true, "enablePush": true, "mutedCategories": [] }` |
| `POST` | `/api/v1/notifications/device-tokens` | 30 / 3600s | Đăng ký FCM token. Body: `devicePlatform` (`WEB\|ANDROID\|IOS`), `fcmToken` (32..512) |
| `DELETE` | `/api/v1/notifications/device-tokens` | 30 / 3600s | Hủy FCM token. Body: `{ "fcmToken": "..." }` (32..512) |
