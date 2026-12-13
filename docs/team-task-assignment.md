# Bảng Phân công Nhiệm vụ Toàn Dự án AnalogHub (4 Thành viên)

> Tài liệu tổng hợp phân công công việc chính thức của nhóm cho cả **Đợt 1 (Backend `C01`–`C76` & Consumer Web v1)** và **Đợt 2 (Web UI Refactor & 4 Portal mới `UI-01`–`UI-12`, Khắc phục Backend & Backup `BE-01`–`BE-12`, Mobile App Flutter `MOB-01`–`MOB-12`)**, làm cơ sở theo dõi tiến độ và đưa vào báo cáo Capstone. Toàn bộ hạng mục Đợt 1 và Đợt 2 đã được triển khai và hợp nhất lên nhánh `main` (Flyway `V1`–`V9`, `74` bảng PostgreSQL, `50` REST/STOMP controllers, `5` cổng Web và ứng dụng Flutter `mobile/`).
>
> **Điểm điều chỉnh chính thức so với bản thiết kế gốc (`analoghub-architecture-docs/05-backend-commit-roadmap.md`):**
> 1. **Backend Chặng 4 của Thành viên 4 (`C73`–`C76` — RBL Benchmark & AI/Architecture Integration Tests)** do **Thành viên 1 — Phan Gia Huy** trực tiếp đảm nhận và hoàn thiện.
> 2. **Toàn bộ Frontend Web ban đầu (`frontend/` giai đoạn đầu — cổng Auth & Consumer Web)** do **Thành viên 1 — Phan Gia Huy** xây dựng từ khởi tạo đến hoàn thiện Consumer Web v1.

---

## 1. Danh sách Thành viên & Ma trận Tổng hợp Toàn Dự án

| Mã TV | Họ và tên | MSSV | Vai trò | Đợt 1 — Backend (`C01`–`C76`) | Đợt 1 — Frontend Web ban đầu | Đợt 2 — Web UI Refactor (`UI`) | Đợt 2 — Backend Fix & Backup (`BE`) | Đợt 2 — Mobile Flutter (`MOB`) | Tổng khối lượng |
| :-: | :--- | :---: | :---: | :-: | :--- | :-: | :-: | :-: | :--- |
| **TV1** | **Phan Gia Huy** | `051206009318` | **Nhóm trưởng** | **23 commits** *(gồm cả `C73`–`C76`)* | **Toàn bộ `frontend/` v1** *(10 features, 19 routes)* | — | — | **4 commits** (`MOB-01, 02, 05, 12`) | **27 commits roadmap + toàn bộ Consumer Web v1** |
| **TV2** | **Nguyễn Quốc Huy** | `089205020847` | Thành viên | **19 commits** | — | **6 commits** (`UI-01, 03, 04, 07, 08, 09`) | **6 commits** (`BE-01, 03, 04, 07, 09, 11`) | **4 commits** (`MOB-03, 04, 06, 09`) | **35 commits roadmap** |
| **TV3** | **Tô Nguyễn Khải** | `080206006982` | Thành viên | **19 commits** | — | **6 commits** (`UI-02, 05, 06, 10, 11, 12`) | **6 commits** (`BE-02, 05, 06, 08, 10, 12`) | **4 commits** (`MOB-07, 08, 10, 11`) | **35 commits roadmap** |
| **TV4** | **Phan Quang Huy** | `051206013587` | Thành viên | **15 commits** *(Chặng 0 → Chặng 3)* | — | — | — | — | **15 commits roadmap** |
| **Tổng** | **4 thành viên** | — | — | **76 commits** | **100% Consumer Web v1** | **12 commits** | **12 commits** | **12 commits** | **112 commits roadmap + Consumer Web v1** |

---

## 2. Đợt 1 — Phân công Backend Ban đầu (`C01`–`C76`, đã điều chỉnh Chặng 4)

Tham chiếu tài liệu chi tiết từng commit tại `analoghub-architecture-docs/05-backend-commit-roadmap.md` *(tài liệu đặc tả nội bộ cục bộ)*.

### 2.1. Tổng hợp 5 Chặng Backend theo Thành viên

| Chặng | TV1 — Phan Gia Huy | TV2 — Nguyễn Quốc Huy | TV3 — Tô Nguyễn Khải | TV4 — Phan Quang Huy | Tổng / Chặng |
| :--- | :---: | :---: | :---: | :---: | :-: |
| **Chặng 0**: Hạ tầng & Contract-First | `C01`–`C03` (3) | `C04`–`C06` (3) | `C07`–`C09` (3) | `C10`–`C12` (3) | **12** |
| **Chặng 1**: Tier 1 & Nền tảng Tầng dưới | `C13`–`C16` (4) | `C17`–`C20` (4) | `C21`–`C24` (4) | `C25`–`C28` (4) | **16** |
| **Chặng 2**: Giao dịch Escrow, Kanban, Chợ & RAG | `C29`–`C32` (4) | `C33`–`C36` (4) | `C37`–`C40` (4) | `C41`–`C44` (4) | **16** |
| **Chặng 3**: Archive, Cộng đồng, AI RecSys/CV & Admin | `C45`–`C48` (4) | `C49`–`C52` (4) | `C53`–`C56` (4) | `C57`–`C60` (4) | **16** |
| **Chặng 4**: 33 Events, RBL Benchmark & Kiểm thử | `C61`–`C64` (4) **+ `C73`–`C76` (4)** | `C65`–`C68` (4) | `C69`–`C72` (4) | *Đã chuyển TV1* (0) | **16** |
| **Tổng Backend Đợt 1** | **23 commits** | **19 commits** | **19 commits** | **15 commits** | **76 commits** |

> **Lưu ý cập nhật thực tế trên codebase:**
> - **AI cục bộ 0đ:** Chuyển từ OpenAI/Gemini trả phí sang **Ollama cục bộ** (`gemma3:4b` chat/vision, `nomic-embed-text` 768 chiều, Flyway `V6`); tầng CV cổ điển (`ClassicalCvAnalyzer`) cài đặt thuần Java thay OpenCV.
> - **Cơ sở dữ liệu:** Đạt **71 bảng** qua Flyway `V1`–`V6` ở Đợt 1, và mở rộng lên **74 bảng PostgreSQL** qua Flyway `V1`–`V9` sau khi hoàn tất Đợt 2 (`V7` printing + delivery wiring, `V8` Outbox DLQ, `V9` Knowledge Graph).

### 2.2. Danh mục Chi tiết 76 Commits Backend (`C01`–`C76`)

#### Chặng 0 — Chuẩn hóa Hạ tầng v2.0, Flyway Migrations & Contract-First Stubs (`C01`–`C12`)

| Commit | Phụ trách | Phạm vi / Package | Nội dung công việc |
| :-: | :--- | :--- | :--- |
| `C01` | **TV1 — Phan Gia Huy** | `pom.xml`, `application.yml` | Bổ sung dependencies Spring Modulith, ArchUnit, ShedLock, ZXing, Mail; cấu hình outbox & logging. |
| `C02` | **TV1 — Phan Gia Huy** | `common` | Nâng cấp `BaseAuditEntity` (UUIDv7, `@Version`), khôi phục `QrCodeGenerator`, `@Idempotent`, `@RateLimit`, `ShedLockConfig`. |
| `C03` | **TV1 — Phan Gia Huy** | `db/V1`, `platformconfig`, `iam` | Migration `V1` (12 bảng hạ tầng, config, IAM); khai báo `IamFacade`, `PlatformConfigFacade` & events. |
| `C04` | **TV2 — Nguyễn Quốc Huy** | `db/V2` | Migration `V2` (15 bảng `lab_*`, `bkg_*`, `wfl_*`, `arc_*`) kèm composite/partial indexes theo `lab_id`. |
| `C05` | **TV2 — Nguyễn Quốc Huy** | `common.storage` | Chuẩn hóa `StorageService` theo multi-tenant S3 prefix và khôi phục `ImageThumbnailProcessor` (WebP). |
| `C06` | **TV2 — Nguyễn Quốc Huy** | `filmlab`, `booking`, `labworkflow`, `digitalarchive` | Khai báo Facade interfaces (`FilmLabFacade`, `BookingOrderFacade`, `LabWorkflowFacade`, `DigitalArchiveFacade`) & Domain Events. |
| `C07` | **TV3 — Tô Nguyễn Khải** | `db/V3` | Migration `V3` (29 bảng `pay_*`, `dlv_*`, `mkt_*`, `msg_*`, `com_*`, `ntf_*`). |
| `C08` | **TV3 — Tô Nguyễn Khải** | `payment`, `delivery` | Khai báo `PaymentFacade`, `DeliveryFacade` và Domain Events thanh toán & vận chuyển. |
| `C09` | **TV3 — Tô Nguyễn Khải** | `marketplace`, `messaging`, `community`, `notification` | Khai báo `MarketplaceFacade`, `MessagingFacade`, `CommunityContentFacade`, `NotificationFacade` & Domain Events. |
| `C10` | **TV4 — Phan Quang Huy** | `db/V4`, `db/V5` | Migration `V4` (bảng `ai_*` với HNSW `vector_cosine_ops` + `adm_*`) và `V5` (seed roles, fees, ví hệ thống, catalog film). |
| `C11` | **TV4 — Phan Quang Huy** | `search`, `aiassistant` | File mapping Elasticsearch (`icu_folding`, `edge_ngram`, `geo_point`), khai báo `SearchFacade`, `AiFacade` & `ScanQualityAnalyzedEvent`. |
| `C12` | **TV4 — Phan Quang Huy** | `architecture` | Viết `ModuleBoundaryTests` (Spring Modulith + ArchUnit) khóa 17-package DAG không chu trình, không phụ thuộc ngược vào `admin`. |

#### Chặng 1 — Tier 1 (Security, Config, IAM) & Nền tảng Domain (`C13`–`C28`)

| Commit | Phụ trách | Phạm vi / Package | Nội dung công việc |
| :-: | :--- | :--- | :--- |
| `C13` | **TV1 — Phan Gia Huy** | `security` | Cài đặt `JwtTokenProvider`, `JwtAuthenticationFilter` + Redis blacklist, `LabTenantGuard`, `SecurityExpressions`. |
| `C14` | **TV1 — Phan Gia Huy** | `platformconfig` | Cài đặt `SystemConfiguration`, `FeeConfiguration`, cache Redis `cfg:fee:*`, `PlatformConfigFacadeImpl`. |
| `C15` | **TV1 — Phan Gia Huy** | `iam` | Cài đặt `AuthController` (register, login, Google OAuth2, refresh, logout, change-password) và `RefreshTokenFamily` rotation + reuse detection. |
| `C16` | **TV1 — Phan Gia Huy** | `iam` | Cài đặt `UserProfile`, `UserAddress`, `RoleApplication` APIs và `IamFacadeImpl`. |
| `C17` | **TV2 — Nguyễn Quốc Huy** | `filmlab` | Entities/Repos `lab_*`, API public chi tiết Lab (kèm `LabViewedEvent` debounce Redis) và `FilmStockCatalogController`. |
| `C18` | **TV2 — Nguyễn Quốc Huy** | `filmlab` | API chủ Lab cập nhật hồ sơ, gói dịch vụ tách `devFeeVnd`/`scanFeeVnd`, công suất `LabCapacityRule`. |
| `C19` | **TV2 — Nguyễn Quốc Huy** | `filmlab` | `LabReviewService`, `LabDailyAnalytics`, `FilmLabFacadeImpl` (`reserveCapacity`, `releaseCapacity`, `recordOrderMetrics`). |
| `C20` | **TV2 — Nguyễn Quốc Huy** | `booking` | Entities `bkg_lab_orders`/`items` và `BookingQuoteService` (`POST /api/v1/bookings/quote` snapshot giá + SLA + phí ship). |
| `C21` | **TV3 — Tô Nguyễn Khải** | `delivery` | Entities `dlv_*`, Strategy Pattern `LogisticsProvider`, `InternalDriverProvider` & `MockLogisticsProvider`. |
| `C22` | **TV3 — Tô Nguyễn Khải** | `delivery` | Adapter Ahamove/Lalamove và `LogisticsWebhookController` xác thực chữ ký HMAC-SHA256 + `dlv_webhook_logs`. |
| `C23` | **TV3 — Tô Nguyễn Khải** | `delivery` | `DeliveryPartnerController`, STOMP GPS tracking, `DeliveryTimeoutScheduler`, `DeliveryFacadeImpl`. |
| `C24` | **TV3 — Tô Nguyễn Khải** | `messaging` | Hội thoại theo ngữ cảnh (`MARKET_LISTING`, `MARKET_ORDER`, `LAB_ORDER`), cursor pagination và `MessagingFacadeImpl`. |
| `C25` | **TV4 — Phan Quang Huy** | `search` | `ElasticsearchIndexInitializer` tự tạo index `analoghub_labs_v1` & `analoghub_listings_v1`, document mappings. |
| `C26` | **TV4 — Phan Quang Huy** | `search` | `LabSearchService`: tìm Lab theo `geo_distance`, lọc đa chiều và `edge_ngram` autocomplete. |
| `C27` | **TV4 — Phan Quang Huy** | `search` | `ListingSearchService` tiếng Việt không/có dấu, `@ApplicationModuleListener` đồng bộ index, `SearchFacadeImpl`. |
| `C28` | **TV4 — Phan Quang Huy** | `aiassistant` | Port interfaces `LlmClient`, `EmbeddingClient`, `VisionLlmClient`, `AiModelRouter` và `AiUsageLogger` *(hiện dùng adapter Ollama cục bộ)*. |

#### Chặng 2 — Giao dịch Escrow, Booking, Lab Kanban, Chợ C2C & RAG Pipeline (`C29`–`C44`)

| Commit | Phụ trách | Phạm vi / Package | Nội dung công việc |
| :-: | :--- | :--- | :--- |
| `C29` | **TV1 — Phan Gia Huy** | `payment` | Entities `pay_*` và `WalletLedgerService` sổ cái kép bất biến (`DEBIT == CREDIT` theo `journal_group_id`). |
| `C30` | **TV1 — Phan Gia Huy** | `payment` | `VnpayGatewayService`, API `checkout-url` (`@Idempotent`), webhook `vnpay-ipn` xác thực HMAC-SHA512, nạp Escrow & phát `PaymentSucceededEvent`. |
| `C31` | **TV1 — Phan Gia Huy** | `payment` | `EscrowHoldService` & `PaymentFacadeImpl` (`processBlankRollPartialRefund`, `releaseEscrow`, `refundEscrow`). |
| `C32` | **TV1 — Phan Gia Huy** | `payment` | `WalletController`, `PayoutController` và 2 schedulers (`PaymentExpirationScheduler`, `EscrowAutoReleaseScheduler`). |
| `C33` | **TV2 — Nguyễn Quốc Huy** | `booking` | Tạo đơn Lab (`@Idempotent`, giữ chỗ công suất, hạn thanh toán 15p), hủy/từ chối đơn hoàn Escrow, `BookingOrderFacadeImpl`. |
| `C34` | **TV2 — Nguyễn Quốc Huy** | `booking` | `BookingPaymentAndDeliveryListener` (khởi tạo cuộn phim sau thanh toán) và `UnpaidOrderAutoCancelScheduler`. |
| `C35` | **TV2 — Nguyễn Quốc Huy** | `labworkflow` | Khởi tạo `FilmRoll` sinh `roll_code` + QR check-in, API `qr-checkin` kích hoạt SLA, `LabWorkflowFacadeImpl`. |
| `C36` | **TV2 — Nguyễn Quốc Huy** | `labworkflow` | Kanban State Machine + STOMP realtime, `BlankRollPolicyService` hoàn phí scan tự động, `RollSlaMonitorScheduler`. |
| `C37` | **TV3 — Tô Nguyễn Khải** | `messaging` | `ChatStompController` (`@MessageMapping("/chat.send")`), broadcast `/user/queue/messages` và thẻ `OFFER_CARD`. |
| `C38` | **TV3 — Tô Nguyễn Khải** | `marketplace` | CRUD tin đăng thiết bị/film (`@Idempotent`), đồng bộ Elasticsearch & `ListingExpirationScheduler`. |
| `C39` | **TV3 — Tô Nguyễn Khải** | `marketplace` | `ListingOfferService`: thương lượng `PRICE`, `SWAP`, `SWAP_WITH_CASH` (`ACCEPT`/`REJECT`/`COUNTER`) đồng bộ vào chat. |
| `C40` | **TV3 — Tô Nguyễn Khải** | `marketplace` | Đơn hàng C2C `MarketplaceOrderService` với Escrow 72h, xác nhận nhận hàng giải ngân, `SellerReview` & `MarketplaceFacadeImpl`. |
| `C41` | **TV4 — Phan Quang Huy** | `aiassistant` | `MarkdownHeadingChunker` (400–512 tokens, overlap 64, SHA-256) và `KnowledgeSeedLoader` (tài liệu buồng tối). |
| `C42` | **TV4 — Phan Quang Huy** | `aiassistant` | `RagIngestionService` (batch embedding + UPSERT `ai_knowledge_chunks`) và listener đồng bộ bài viết chuyên gia. |
| `C43` | **TV4 — Phan Quang Huy** | `aiassistant` | `RagRetrievalService`: ANN `pgvector` HNSW Top-20 + MMR Reranking Top-5 + ngưỡng từ chối bịa đặt (Abstention). |
| `C44` | **TV4 — Phan Quang Huy** | `aiassistant` | `RagChatService`, `InputGuardrail` (chặn Prompt Injection/PII), `OutputGuardrail` (cảnh báo hóa chất) & Chat Session APIs. |

#### Chặng 3 — Digital Archive, Cộng đồng, AI RecSys, Scan QC & Admin Orchestrator (`C45`–`C60`)

| Commit | Phụ trách | Phạm vi / Package | Nội dung công việc |
| :-: | :--- | :--- | :--- |
| `C45` | **TV1 — Phan Gia Huy** | `common` | `OutboxRetryScheduler` (republish `event_publication`) và `IdempotencyAndArchiveCleanupScheduler`. |
| `C46` | **TV1 — Phan Gia Huy** | `security` | `StompAuthChannelInterceptor` xác thực JWT khi `CONNECT` và kiểm quyền `SUBSCRIBE` từng topic STOMP. |
| `C47` | **TV1 — Phan Gia Huy** | `admin` | Luồng duyệt nâng role (`LAB_OWNER`, `EXPERT`, `DELIVERY_PARTNER`) và duyệt mở Lab mới qua `IamFacade`/`FilmLabFacade`. |
| `C48` | **TV1 — Phan Gia Huy** | `admin` | Mở tranh chấp (đóng băng Escrow), nộp bằng chứng và `DisputeResolutionService` (`REFUND_BUYER`, `RELEASE_SELLER`, `SPLIT`). |
| `C49` | **TV2 — Nguyễn Quốc Huy** | `labworkflow` | Presigned PUT batch upload tối đa 45 frames và API `confirm` nén preview/thumb, phát `RollScanUploadedEvent`. |
| `C50` | **TV2 — Nguyễn Quốc Huy** | `digitalarchive` | Entities `arc_albums`/`rolls`/`frames` và `RollScanUploadedArchiveListener` tự mở khóa kho ảnh số sau khi Lab upload. |
| `C51` | **TV2 — Nguyễn Quốc Huy** | `digitalarchive` | `ContactSheetGeneratorService` ghép lưới contact sheet lên S3 và `DigitalArchiveFacadeImpl` (`updateFrameQuality`). |
| `C52` | **TV2 — Nguyễn Quốc Huy** | `digitalarchive` | CRUD Album, gắn metadata máy/lens/film stock cho cuộn phim số và API tải ảnh gốc dạng ZIP streaming. |
| `C53` | **TV3 — Tô Nguyễn Khải** | `community` | `ExpertArticleService`: CRUD bài viết chuyên môn và phát `ArticleApprovedForRagEvent` / `ArticleRetractedEvent`. |
| `C54` | **TV3 — Tô Nguyễn Khải** | `community` | Diễn đàn thảo luận/Q&A (chọn câu trả lời đúng), showcase ảnh, bình luận đa cấp, reaction, report & `CommunityContentFacadeImpl`. |
| `C55` | **TV3 — Tô Nguyễn Khải** | `community` | Tổ chức Workshop/Photowalk, lắng nghe thanh toán sinh vé QR `checkin_code` và API quét QR check-in sự kiện. |
| `C56` | **TV3 — Tô Nguyễn Khải** | `notification` | Thông báo In-App, Email (`JavaMailSender`), đẩy STOMP `/user/queue/notifications`, tùy chọn nhận tin & `NotificationFacadeImpl`. |
| `C57` | **TV4 — Phan Quang Huy** | `aiassistant` | Đồng bộ vector Lab/Listing và `SemanticSearchService` chạy song song ES BM25 + `pgvector` hợp nhất bằng RRF (`k=60`). |
| `C58` | **TV4 — Phan Quang Huy** | `aiassistant` | `InteractionLogger`, `HybridLabRecommender` (4 thành phần + xử lý Cold-Start) và `FilmStockAdvisor`. |
| `C59` | **TV4 — Phan Quang Huy** | `aiassistant` | Tầng 1 `ClassicalCvAnalyzer`: phân tích độ nét, phơi sáng, bụi/xước, ám màu và vệt hở sáng trên CPU. |
| `C60` | **TV4 — Phan Quang Huy** | `aiassistant` | Tầng 2 Vision LLM (`ScanQualityCvService`), tổng hợp bất thường phân định lỗi Lab vs người chụp và `AiScanDiagnosticsController`. |

#### Chặng 4 — Kết nối 33 Domain Events, RBL Benchmark & Kiểm thử Toàn diện (`C61`–`C76`)

> [!IMPORTANT]
> **Điều chỉnh nhân sự thực tế tại Chặng 4:** Toàn bộ cụm **`C73`–`C76`** (ban đầu phân bổ cho TV4 trên roadmap gốc) do **TV1 — Phan Gia Huy** tiếp nhận và hoàn thiện.

| Commit | Phụ trách | Phạm vi / Package | Nội dung công việc |
| :-: | :--- | :--- | :--- |
| `C61` | **TV1 — Phan Gia Huy** | `admin` | `ContentModerationService` xử lý ticket vi phạm (ẩn bài/listing, khóa tài khoản) và `AdminAuditLogService` bất biến. |
| `C62` | **TV1 — Phan Gia Huy** | `admin` | `AdminPaymentMonitorController` đối soát sổ cái ví và duyệt yêu cầu rút tiền (`PayoutCompletedEvent`). |
| `C63` | **TV1 — Phan Gia Huy** | `iam`, `payment` (tests) | Integration tests cho RefreshToken rotation/reuse, Idempotency đồng thời và bất biến sổ cái kép `DEBIT == CREDIT`. |
| `C64` | **TV1 — Phan Gia Huy** | `common`, `ops` | Hoàn thiện Actuator health checks, chia 17 nhóm SpringDoc OpenAPI và security hardening. |
| `C65` | **TV2 — Nguyễn Quốc Huy** | `booking`, `labworkflow` | `BookingRollWorkflowListener`: hoàn tất 100% cuộn phim → `SCAN_DELIVERED`, tự kích hoạt vận đơn trả âm bản & ghi nhận metrics Lab. |
| `C66` | **TV2 — Nguyễn Quốc Huy** | `filmlab` | `LabEscrowAnalyticsListener`: lắng nghe `EscrowReleasedEvent` idempotent cộng dồn doanh thu gộp/ròng vào `lab_daily_analytics`. |
| `C67` | **TV2 — Nguyễn Quốc Huy** | `filmlab`, `labworkflow` (tests) | Integration tests cô lập đa thuê bao `LabTenantGuard` (chặn 403 chéo Lab) và hoàn phí scan cho cuộn phim trắng. |
| `C68` | **TV2 — Nguyễn Quốc Huy** | `labworkflow`, `digitalarchive` (tests) | E2E integration test luồng Tạo đơn → Thanh toán → QR Check-in → Upload S3 → Mở khóa kho ảnh số & Contact Sheet. |
| `C69` | **TV3 — Tô Nguyễn Khải** | `notification` | `SystemEventNotificationListener`: lắng nghe đầy đủ các Domain Events toàn hệ thống, chống gửi trùng theo `eventId`, đẩy In-App + Email. |
| `C70` | **TV3 — Tô Nguyễn Khải** | `marketplace`, `delivery` | `MarketplacePaymentAndDeliveryListener`: nối vận chuyển C2C với `DeliveryFacade`, đặt đồng hồ kiểm tra 72h khi giao hàng xong. |
| `C71` | **TV3 — Tô Nguyễn Khải** | `marketplace`, `messaging` (tests) | Integration tests luồng đàm phán Offer → Escrow và kiểm thử chặn truy cập trái phép phòng chat STOMP. |
| `C72` | **TV3 — Tô Nguyễn Khải** | `delivery`, `community` (tests) | Integration tests xác thực webhook 3PL, đăng ký Workshop sinh mã QR và kiểm tra Outbox `event_publication`. |
| `C73` | **TV1 — Phan Gia Huy** *(tiếp nhận từ TV4)* | `aiassistant` (RBL) | Bộ dữ liệu chuẩn vàng RBL (`retrieval-gold-150.json`, `qa-gold-120.json`, `scan-qc-benchmark-300.json`). |
| `C74` | **TV1 — Phan Gia Huy** *(tiếp nhận từ TV4)* | `aiassistant` (RBL) | `RblRetrievalAndRagEvaluator`: chấm tự động Recall, MRR, NDCG (BM25 vs Dense vs RRF) và Faithfulness, Relevance, Citation, Abstention. |
| `C75` | **TV1 — Phan Gia Huy** *(tiếp nhận từ TV4)* | `aiassistant` (RBL) | `RblRecSysAndScanQcEvaluator`, `RblEvaluationRunnerService` và `AiRblEvaluationAdminController` lưu kết quả vào `ai_rbl_evaluation_runs`. |
| `C76` | **TV1 — Phan Gia Huy** *(tiếp nhận từ TV4)* | `aiassistant`, `architecture` (tests) | Integration tests AI (Hybrid Search, RAG, Scan QC) và xác nhận `ModuleBoundaryTests` pass 100% Zero Dependency Cycles. |

---

## 3. Đợt 1 — Phân công Frontend Web Ban đầu (`frontend/` v1)

Toàn bộ phân hệ Web Frontend giai đoạn ban đầu (`frontend/` Consumer Web v1) do **TV1 — Phan Gia Huy (`051206009318`)** phụ trách thiết kế, triển khai và đưa vào CI.

### 3.1. Phạm vi kỹ thuật đã hoàn thiện

- **Kiến trúc & Công nghệ:** React 19.2, TypeScript 5.9, React Router v8.5 (SSR), Vite 8, Tailwind CSS v4 (`Warm Editorial Minimalism`), TanStack Query v5, Zustand v5 (SSR-safe `localStorage`), React Hook Form + Zod.
- **Hạ tầng Client dùng chung (`frontend/app/shared/`):**
  - `httpClient.ts`: Axios với **Single-Flight Refresh Token Mutex**, tự động sinh `Idempotency-Key` chuẩn **UUIDv7** cho mọi mutation, nâng timeout 120s cho `/api/v1/ai/`.
  - `stompManager.ts` + `useStompTopic`: kết nối WebSocket STOMP realtime (tự reconnect, resubscribe).
  - `presignedUpload.ts` + `useS3BatchUpload`: upload trực tiếp lên MinIO/S3 bằng presigned PUT (bỏ qua header auth làm hỏng chữ ký SigV4).
  - Bộ UI primitives (`Button`, `Input`, `Modal`, `Drawer`, `Select`, `Tabs`, `Badge`, `StarRating`, `ClientLightMap` dùng Leaflet/MapTiler, avatar crop).
- **10 Feature Modules & 19 Routes (Cổng Auth & Consumer Web):**
  - **Auth (`AuthLayout`):** `/auth/login`, `/auth/register`, `/auth/google/callback`.
  - **Khám phá & Đặt Lab (`ConsumerLayout`):** `/`, `/labs`, `/labs/:slugOrId`, `/bookings/new`, `/orders/payment-callback` *(alias `/payment/vnpay-return`)*.
  - **Kho ảnh số & Cộng đồng:** `/archive`, `/archive/rolls/:rollId`, `/community`, `/community/articles/:slugOrId`, `/community/discussions/:id`.
  - **Chợ C2C & Nhắn tin:** `/marketplace`, `/marketplace/:slugOrId`, `/messages`.
  - **Cá nhân, Ví & Trợ lý AI:** `/ai-assistant` (đã đấu nối Ollama RAG chat sessions), `/orders-wallet`, `/profile`, `*` (`not-found`).
- **Đóng gói & Kiểm thử:** `frontend/Dockerfile`, GitHub Actions CI, bộ test Vitest + Testing Library và bộ script seed dữ liệu/ảnh mẫu (`scripts/seed/`).

### 3.2. Các mốc Commit Frontend thực tế trên Git (Phan Gia Huy)

| Commit Hash | Commit Message | Nội dung chính |
| :---: | :--- | :--- |
| `9db5253` | `chore(setup): configure vite 8, tailwindcss v4 theme and root layout` | Khởi tạo Vite 8, hệ theme Tailwind v4, fonts và `RootLayout`. |
| `c275c67` | `feat(core-api): implement httpClient with single-flight refresh mutex and useAuthStore` | Tầng mạng Axios, refresh mutex chống race condition, `useAuthStore` SSR-safe. |
| `c56051c` | `feat(ui-primitives): create shared button, input, badge, modal and drawer components` | Bộ thành phần UI dùng chung toàn app. |
| `9276c20` | `feat(network): implement StompManager singleton and useS3BatchUpload hook` | Singleton WebSocket STOMP realtime và hook upload thẳng S3/MinIO. |
| `c140582` | `feat(frontend): implement full consumer web app, avatar crop, MapTiler map and seed data` | Hoàn thiện toàn bộ 10 features / 19 routes Consumer Web, bản đồ MapTiler, cắt ảnh đại diện và seed data. |
| `0d9c308` | `feat(frontend-ai): connect /ai-assistant to Ollama RAG chat sessions and remove legacy mocks` | Nối thật trang Trợ lý AI sang API Ollama RAG sessions, gỡ mock cũ. |
| `76aa287` | `feat(seed & storage): add large-scale seed pool pipeline, fix MinIO policy and multipart upload` | Pipeline seed quy mô lớn, cấu hình policy MinIO và sửa lỗi multipart upload. |
| `cef0b54` | `ci(docker): add backend Dockerfile, optimize frontend Dockerfile, and add GitHub Actions CI` | Docker hóa Backend/Frontend và thiết lập CI tự động trên GitHub Actions. |
| `b0dfe3d` | `fix(frontend-test): stub VITE_GOOGLE_CLIENT_ID in iamConsumerProfile test for CI` | Cố định biến môi trường cho bộ test Frontend chạy xanh ổn định trên CI. |

---

## 4. Đợt 2 — Phân công Hoàn thiện & Mở rộng Sản phẩm (36 Commits mới)

Các nhiệm vụ Đợt 2 đã hoàn thiện 100% yêu cầu đề cương Capstone: nâng cấp UX Consumer + xây đủ 4 cổng Web còn thiếu, vá các lỗ hổng/thiếu sót Backend + bổ sung Backup & Recovery tự động, và xây dựng Mobile App Flutter hoàn chỉnh.

### 4.1. Web UI Refactor & 4 Cổng mới (`UI-01`–`UI-12`)

> Chi tiết kỹ thuật, danh sách file và checklist kiểm thử xem tại `analoghub-architecture-docs/06-ui-refactor-commit-plan.md` *(tài liệu nội bộ cục bộ)*.
> **Nhân sự (2 thành viên — 6 / 6):** Nguyễn Quốc Huy & Tô Nguyễn Khải.

| Commit | Phụ trách | Phạm vi / Nội dung chính |
| :-: | :--- | :--- |
| `UI-01` | **TV2 — Nguyễn Quốc Huy** | `RoleGuard`, Portal Switcher, giữ `?redirect=` sau Auth, gỡ silent error fallbacks. |
| `UI-02` | **TV3 — Tô Nguyễn Khải** | Shared UI primitives: Markdown GFM, Interactive StarRating, Pagination, QRCode, InlineAddressForm. |
| `UI-03` | **TV2 — Nguyễn Quốc Huy** | Nâng cấp Khám phá & So sánh Lab (phân trang, bộ lọc) và thiết kế lại trang Chi tiết Lab theo Stitch. |
| `UI-04` | **TV2 — Nguyễn Quốc Huy** | Nâng cấp Booking Wizard 3 bước có validation chặt, tùy chọn In ảnh, địa chỉ inline và số dư ví. |
| `UI-05` | **TV3 — Tô Nguyễn Khải** | Thiết kế lại trang Đơn hàng & Ví và xây mới trang Chi tiết Đơn tráng phim (6 bước tracking + mã QR). |
| `UI-06` | **TV3 — Tô Nguyễn Khải** | Nâng cấp Chợ C2C (lọc giá, phí bảo vệ Escrow 72h minh bạch) và Tin nhắn Master-Detail tối ưu mobile. |
| `UI-07` | **TV2 — Nguyễn Quốc Huy** | Nâng cấp Kho ảnh số (giữ nguyên tỉ lệ ảnh gốc, chia sẻ album) và UX Markdown cho Trợ lý AI. |
| `UI-08` | **TV2 — Nguyễn Quốc Huy** | **Xây mới Film Lab Owner Portal (Phần 1):** Layout riêng, Dashboard KPI, Quét QR Check-in và Kanban Buồng tối. |
| `UI-09` | **TV2 — Nguyễn Quốc Huy** | **Xây mới Film Lab Owner Portal (Phần 2):** Upload batch ảnh scan kèm AI QC 2 tầng, Gói dịch vụ/Công suất & Doanh thu. |
| `UI-10` | **TV3 — Tô Nguyễn Khải** | Nâng cấp Cộng đồng (Markdown, báo cáo) và **xây mới Expert Studio** (bài viết chuyên môn & Workshop check-in QR). |
| `UI-11` | **TV3 — Tô Nguyễn Khải** | **Xây mới Delivery Partner PWA:** giao diện mobile-first nhận/trả cuộn phim, quét QR, ảnh bàn giao, GPS. |
| `UI-12` | **TV3 — Tô Nguyễn Khải** | **Xây mới Admin Backoffice:** duyệt nâng role/Lab, phân xử tranh chấp Escrow, kiểm duyệt, đối soát sổ cái & cấu hình sàn. |

### 4.2. Khắc phục Backend & Backup/Recovery Tự động (`BE-01`–`BE-12`)

> Chi tiết kỹ thuật, Flyway `V7`–`V9` và trạng thái khắc phục xem tại `analoghub-architecture-docs/07-backend-remediation-commit-plan.md` *(tài liệu nội bộ cục bộ)*, [`docs/architecture/10-known-gaps.md`](./architecture/10-known-gaps.md) và [`docs/deployment/04-backup-and-recovery.md`](./deployment/04-backup-and-recovery.md).
> **Nhân sự (2 thành viên — 6 / 6):** Nguyễn Quốc Huy & Tô Nguyễn Khải.

| Commit | Phụ trách | Phạm vi / Nội dung chính |
| :-: | :--- | :--- |
| `BE-01` | **TV2 — Nguyễn Quốc Huy** | Bổ sung `labIds` vào JWT, sửa SpEL `LabOwnerController`, xóa `X-User-Id` bịt lỗ hổng IDOR ở `DigitalArchiveController`. |
| `BE-02` | **TV3 — Tô Nguyễn Khải** | Xác thực chữ ký JWKS Google ID Token, khóa token theo `user_revoked_after` trên Redis, bắt buộc webhook secrets ở prod. |
| `BE-03` | **TV2 — Nguyễn Quốc Huy** | Mở REST API `LabReview`, quản lý gói/khách hàng/thống kê cho chủ Lab và danh sách/xác nhận đơn Lab. |
| `BE-04` | **TV2 — Nguyễn Quốc Huy** | Flyway `V7` thêm tùy chọn In ảnh (`printOptions`) cho `LabOrder` và đấu nối thật `Booking` → `DeliveryFacade`. |
| `BE-05` | **TV3 — Tô Nguyễn Khải** | Luồng Quên/Đặt lại mật khẩu, nạp tiền ví (`WALLET_TOPUP`) qua VNPay và presigned URL gửi ảnh trong Chat. |
| `BE-06` | **TV3 — Tô Nguyễn Khải** | Bổ sung Admin Write APIs: cấu hình phí/danh mục, quản lý người dùng, quản trị Marketplace và Dashboard KPIs. |
| `BE-07` | **TV2 — Nguyễn Quốc Huy** | Chuyển `RateLimitAspect` sang Redis phân tán (Bucket4j-Lettuce) và chuẩn hóa thống nhất `ApiResponse<T>`. |
| `BE-08` | **TV3 — Tô Nguyễn Khải** | Gỡ duplicate/dead event listeners, thêm Flyway `V8` Outbox DLQ/replay và cấu hình conditional clients 3PL/FCM. |
| `BE-09` | **TV2 — Nguyễn Quốc Huy** | Flyway `V9` bổ sung Knowledge Graph trên PostgreSQL cho RAG, bulkhead/cache Ollama và listener `ScanQualityAnalyzedEvent`. |
| `BE-10` | **TV3 — Tô Nguyễn Khải** | Tín hiệu gợi ý dựa trên cộng đồng (Community-based RecSys) và benchmark đối chứng Ablation (Graph-RAG / Community) trong RBL. |
| `BE-11` | **TV2 — Nguyễn Quốc Huy** | **Backup & Recovery tự động** cho PostgreSQL (`pg_dump` định kỳ, retention) và kho ảnh scan MinIO (versioning/mirror) + health check. |
| `BE-12` | **TV3 — Tô Nguyễn Khải** | Ổn định toàn bộ Backend Test Suite, bổ sung regression tests và hoàn thiện CD deploy workflow trên GitHub Actions. |

### 4.3. Mobile App Flutter Hoàn chỉnh (`MOB-01`–`MOB-12`)

> Chi tiết kiến trúc `mobile/` và hướng dẫn chạy/build xem tại [`../mobile/README.md`](../mobile/README.md) và `analoghub-architecture-docs/08-mobile-flutter-commit-plan.md` *(tài liệu nội bộ cục bộ)*.
> **Nhân sự (3 thành viên — 4 / 4 / 4):** Phan Gia Huy, Nguyễn Quốc Huy & Tô Nguyễn Khải.

| Commit | Phụ trách | Phạm vi / Nội dung chính |
| :-: | :--- | :--- |
| `MOB-01` | **TV1 — Phan Gia Huy** | Khởi tạo dự án Flutter (`mobile/`), Warm Editorial theme, Dio refresh mutex + S3 PUT, `StompClientManager` và GoRouter Shells. |
| `MOB-02` | **TV1 — Phan Gia Huy** | Đăng nhập, đăng ký, Google Sign-In, quên mật khẩu, Hồ sơ cá nhân, sổ địa chỉ, thông báo và chuyển chế độ Shipper. |
| `MOB-03` | **TV2 — Nguyễn Quốc Huy** | Trang chủ, Khám phá Phòng Lab trên bản đồ (`flutter_map`), bộ lọc đa chiều và so sánh Lab. |
| `MOB-04` | **TV2 — Nguyễn Quốc Huy** | Chi tiết Phòng Lab kèm đánh giá, Booking Wizard 3 bước + tùy chọn In ảnh và thanh toán VNPay WebView/Deep-link. |
| `MOB-05` | **TV1 — Phan Gia Huy** | Danh sách Đơn hàng, Chi tiết đơn theo dõi 6 bước realtime STOMP, Mã QR gửi phim và Ví AnalogHub (nạp/rút/sổ cái). |
| `MOB-06` | **TV2 — Nguyễn Quốc Huy** | Kho ảnh số Digital Archive: lưới giữ tỉ lệ gốc, Contact Sheet, Lightbox zoom, Exif, AI Scan QC và lưu ảnh về máy. |
| `MOB-07` | **TV3 — Tô Nguyễn Khải** | Chợ máy ảnh C2C: duyệt tin, chi tiết, đăng/sửa tin kèm ảnh S3, gửi Offer và Mua ngay bảo vệ Escrow 72h. |
| `MOB-08` | **TV3 — Tô Nguyễn Khải** | Hộp thư & Chat realtime STOMP theo ngữ cảnh, thẻ đàm phán `OFFER_CARD` tương tác và gửi ảnh đính kèm. |
| `MOB-09` | **TV2 — Nguyễn Quốc Huy** | Trợ lý Nhiếp ảnh AI: tư vấn chọn cuộn phim, đánh giá ảnh scan (chọn từ kho ảnh) và Chat RAG buồng tối có trích dẫn. |
| `MOB-10` | **TV3 — Tô Nguyễn Khải** | Cộng đồng: bài viết chuyên gia Markdown, diễn đàn Q&A & showcase ảnh, đăng ký Workshop và vé QR check-in. |
| `MOB-11` | **TV3 — Tô Nguyễn Khải** | **Chế độ Delivery Partner (Shipper):** nhận đơn lấy/trả phim, bản đồ tuyến đường, quét QR túi phim, ảnh bàn giao, phát GPS. |
| `MOB-12` | **TV1 — Phan Gia Huy** | Tích hợp FCM Push Notification, bộ widget/integration tests, đóng gói `.apk` release và GitHub Actions CI cho `mobile/`. |

---

## 5. Tóm tắt Trách nhiệm Theo Từng Thành viên (Trích ngang Báo cáo)

### 1. Phan Gia Huy (`051206009318` — Nhóm trưởng / TV1)
- **Backend Đợt 1 (`23 commits`):**
  - Thiết lập nền tảng chung (`common`: Outbox, Idempotency, RateLimit, ShedLock, OpenAPI, Actuator), bảo mật (`security`: JWT, Redis blacklist, `LabTenantGuard`, STOMP interceptor), cấu hình sàn (`platformconfig`), định danh (`iam`), ví & sổ cái kép Escrow VNPay (`payment`), điều hành quản trị (`admin`).
  - Tiếp nhận hoàn thiện **Chặng 4 nhóm AI (`C73`–`C76`)**: xây bộ dữ liệu vàng RBL, cài đặt bộ chấm tự động Retrieval/RAG/RecSys/ScanQC và kiểm thử tích hợp AI + kiến trúc DAG.
- **Frontend Web Ban đầu (`100% frontend/` v1):** Xây dựng toàn bộ cổng Auth & Consumer Web (10 feature modules, 19 routes, SSR React Router v8, Axios refresh mutex, STOMP, S3 presigned upload, MapTiler, Ollama RAG chat, seed pipeline, Docker & CI).
- **Mobile App Flutter Đợt 2 (`4 commits` — `MOB-01, 02, 05, 12`):** Dựng khung lõi Flutter/Auth/Profile/Role Switcher, phân hệ Đơn hàng + Tracking QR + Ví, tích hợp FCM Push, kiểm thử và phát hành APK/CI.

### 2. Nguyễn Quốc Huy (`089205020847` — Thành viên / TV2)
- **Backend Đợt 1 (`19 commits`):** Phụ trách toàn bộ chuỗi nghiệp vụ Phòng Lab: lưu trữ & xử lý ảnh (`common.storage`), quản lý Lab/gói/công suất/đánh giá (`filmlab`), đặt lịch & vòng đời đơn (`booking`), Kanban buồng tối/QR/cuộn phim trắng/batch scan (`labworkflow`), và kho ảnh số/contact sheet/ZIP (`digitalarchive`).
- **Web UI Refactor Đợt 2 (`6 commits` — `UI-01, 03, 04, 07, 08, 09`):** Xây `RoleGuard`/Portal Switcher, nâng cấp Khám phá Lab, Booking 3 bước, Kho ảnh & AI UX, và **xây mới toàn bộ Film Lab Owner Portal**.
- **Khắc phục Backend Đợt 2 (`6 commits` — `BE-01, 03, 04, 07, 09, 11`):** Vá bảo mật JWT `labIds`/SpEL/Archive IDOR, mở API Lab Review/Analytics/Printing + nối Delivery, Redis RateLimit, Knowledge Graph RAG (PostgreSQL) & **Backup/Recovery tự động PostgreSQL + MinIO**.
- **Mobile App Flutter Đợt 2 (`4 commits` — `MOB-03, 04, 06, 09`):** Khám phá Lab/Bản đồ, Chi tiết Lab + Booking 3 bước + VNPay, Kho ảnh số Digital Archive và Trợ lý Nhiếp ảnh AI.

### 3. Tô Nguyễn Khải (`080206006982` — Thành viên / TV3)
- **Backend Đợt 1 (`19 commits`):** Phụ trách chuỗi giao nhận & hệ sinh thái cộng đồng: vận chuyển 3PL/webhook/GPS (`delivery`), chợ máy ảnh C2C/Offer/Escrow 72h (`marketplace`), nhắn tin STOMP realtime (`messaging`), cộng đồng/chuyên gia/Workshop QR (`community`), và hệ thống thông báo 33 domain events (`notification`).
- **Web UI Refactor Đợt 2 (`6 commits` — `UI-02, 05, 06, 10, 11, 12`):** Bộ Shared UI Primitives, nâng cấp Đơn hàng/Ví/Tracking & Chợ/Chat, và **xây mới 3 cổng: Expert Studio, Delivery Partner PWA, Admin Backoffice**.
- **Khắc phục Backend Đợt 2 (`6 commits` — `BE-02, 05, 06, 08, 10, 12`):** Vá Google JWKS/Redis Revoked/Webhook Secrets, thêm Forgot Password/`WALLET_TOPUP`/Chat Presign, Admin Write APIs, Outbox DLQ + dọn listener, Community RecSys/RBL Ablation và chốt Test Suite + CD.
- **Mobile App Flutter Đợt 2 (`4 commits` — `MOB-07, 08, 10, 11`):** Chợ máy ảnh C2C Escrow 72h, Chat STOMP & `OFFER_CARD`, Cộng đồng & Vé Workshop QR, và **Chế độ Delivery Partner (Shipper)**.

### 4. Phan Quang Huy (`051206013587` — Thành viên / TV4)
- **Backend Đợt 1 (`15 commits` — Chặng 0 → Chặng 3: `C10`–`C12`, `C25`–`C28`, `C41`–`C44`, `C57`–`C60`):**
  - Thiết kế migration `V4`/`V5` (`ai_*`, `adm_*`, seed), mapping Elasticsearch và bài kiểm thử kiến trúc `ModuleBoundaryTests`.
  - Triển khai tìm kiếm Elasticsearch (`search`: geo-search, lọc đa chiều, tiếng Việt không/có dấu, đồng bộ index).
  - Triển khai các phân hệ AI cốt lõi (`aiassistant`): tầng trừu tượng Model Router, RAG Pipeline (Chunking, Ingestion, `pgvector` HNSW + MMR, Guardrails an toàn hóa chất), Hybrid Search RRF (`k=60`), Hybrid Lab Recommender & Film Stock Advisor, và hệ thống chấm chất lượng ảnh scan 2 tầng (CV + Vision LLM).
  - *(Chặng 4 `C73`–`C76` đã chuyển giao cho TV1 — Phan Gia Huy hoàn thiện; Đợt 2 không phát sinh commit mới.)*
