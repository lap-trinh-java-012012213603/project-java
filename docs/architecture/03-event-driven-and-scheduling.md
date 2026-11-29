# 03 — Event-Driven Architecture & Scheduling

## 1. Hai cơ chế phát/nhận event

Mọi module phát event bằng `ApplicationEventPublisher.publishEvent(...)` (bên trong `@Transactional`). Có **hai kiểu listener** cùng tồn tại:

| Kiểu listener | Số lượng | Hành vi | Dùng ở |
|---|---|---|---|
| `@ApplicationModuleListener` | **60** method | Chạy **bất đồng bộ**, trong **transaction riêng**, sau khi transaction phát event commit. Spring Modulith ghi bản ghi vào bảng `event_publication` (Transactional Outbox) và đánh dấu hoàn thành khi listener chạy xong | `notification`, `aiassistant`, `search`, `admin`, `community`, `marketplace` |
| `@EventListener` + `@Transactional` | **6** method nghiệp vụ | Chạy **đồng bộ, cùng thread** với bên phát; nếu lỗi thì lỗi lan ngược về luồng phát | `booking` (5 listener), `digitalarchive` (1) |

> Hệ quả: phần cập nhật trạng thái `LabOrder` khi thanh toán xong (`booking`) đi **đồng bộ** trong transaction thanh toán; còn thông báo/index/embedding đi **bất đồng bộ & có thể retry**.

### Cấu hình Outbox (từ `application.yml` + `.env`)

| Thuộc tính | Giá trị | Ý nghĩa |
|---|---|---|
| `spring.modulith.events.republish-outstanding-events-on-restart` | `true` | Khởi động lại sẽ phát lại event chưa hoàn thành |
| `spring.modulith.events.completion-mode` | `update` | Giữ bản ghi, set `completion_date` (không xoá ngay) |
| `spring.modulith.events.staleness.check-interval` / `published` | `1m` / `30s` | Phát hiện event treo |
| `app.outbox.stale-threshold-seconds` | `30` | Ngưỡng coi là "treo" cho scheduler retry |
| `app.outbox.max-retry-attempts` | `5` | Quá số lần này thì **bỏ qua**, không tự retry nữa |
| `app.outbox.completed-retention-days` | `7` (mặc định code) | Dọn event đã hoàn thành |

Bảng liên quan (Flyway V1): `event_publication`, `event_publication_archive`, có index theo `publication_date` và `(listener_id, status)`.

```mermaid
sequenceDiagram
    participant S as Service (module A)
    participant DB as PostgreSQL
    participant R as Modulith Event Registry
    participant L as Listener (module B)
    participant J as OutboxRetryScheduler

    S->>DB: ghi dữ liệu nghiệp vụ (TX1)
    S->>R: publishEvent(E)
    R->>DB: INSERT event_publication (cùng TX1)
    Note over S,DB: TX1 commit
    R-)L: gọi @ApplicationModuleListener (async, TX2)
    alt listener thành công
        L->>DB: commit TX2
        R->>DB: UPDATE completion_date
    else listener lỗi / tiến trình chết
        Note over DB: bản ghi vẫn completion_date = NULL
        J->>R: mỗi 60s: resubmitIncompletePublications(filter)
        R-)L: gọi lại (nếu quá 30s và < 5 lần thử)
    end
```

## 2. Danh mục domain event

Bảng tổng hợp **được tính từ code** (class `event/`, nơi `new XxxEvent(...)` được tạo và các method listener).

| Event | Module sở hữu | Phát bởi | Module tiêu thụ |
|---|---|---|---|
| `UserRegisteredEvent` | iam | `AuthService` | notification |
| `RoleApplicationSubmittedEvent` | iam | `RoleApplicationService` | admin, notification |
| `RoleApplicationApprovedEvent` | iam | `IamFacadeImpl` | notification |
| `SystemConfigChangedEvent` | platformconfig | `FeeConfigurationService`, `SystemConfigurationService` | notification |
| `FilmLabCreatedEvent` | filmlab | `FilmLabFacadeImpl` | aiassistant, notification, search |
| `LabViewedEvent` | filmlab | `FilmLabPublicService` | aiassistant |
| `LabReviewPostedEvent` | filmlab | `LabReviewService` | aiassistant |
| `LabOrderCreatedEvent` | booking | `LabOrderService` | aiassistant |
| `BookingCreatedEvent` | booking | *(không có nơi nào phát)* | notification ⚠ |
| `FilmRollStatusChangedEvent` | labworkflow | `RollKanbanService`, `RollQrCheckInService`, `BlankRollPolicyService` | booking |
| `BlankRollDetectedEvent` | labworkflow | `BlankRollPolicyService` | booking |
| `RollScanUploadedEvent` | labworkflow | `ScanBatchUploadService` | digitalarchive |
| `RollSlaBreachedEvent` | labworkflow | `RollSlaMonitorScheduler` | notification |
| `LabWorkflowEvent` | labworkflow | *(không có nơi nào phát)* | notification ⚠ |
| `ArchiveRollCreatedEvent` | digitalarchive | `RollScanUploadedArchiveListener` | aiassistant |
| `DigitalArchiveEvent` | digitalarchive | *(không dùng)* | — ⚠ |
| `ScanQualityAnalyzedEvent` | aiassistant | `ScanQualityCvService` | *(chưa có listener)* |
| `PaymentSucceededEvent` | payment | `PaymentCheckoutService` | **booking, community, marketplace, notification** |
| `PaymentFailedEvent` | payment | `PaymentCheckoutService` | notification |
| `EscrowReleasedEvent` | payment | `EscrowHoldService` | notification |
| `RefundProcessedEvent` | payment | `EscrowHoldService` | notification |
| `BlankRollRefundProcessedEvent` | payment | `EscrowHoldService` | notification |
| `PayoutCompletedEvent` | payment | `WalletAndPayoutService` | notification |
| `FilmBagPickedUpEvent` | delivery | `DeliveryEventPublisher` | booking, notification |
| `FilmBagDeliveredToLabEvent` | delivery | `DeliveryEventPublisher` | booking, notification |
| `NegativeReturnedToCustomerEvent` | delivery | `DeliveryEventPublisher` | notification |
| `MarketParcelDeliveredEvent` | delivery | `DeliveryEventPublisher` | marketplace, notification |
| `DeliveryFailedEvent` | delivery | `DeliveryEventPublisher` | marketplace, notification |
| `ListingPublishedEvent` | marketplace | `MarketplaceListingService` | aiassistant, notification, search |
| `ListingUpdatedEvent` | marketplace | `MarketplaceListingService`, `MarketplaceOrderService` | aiassistant, notification, search |
| `ListingArchivedEvent` | marketplace | `MarketplaceListingService`, `MarketplaceOrderService` | aiassistant, notification, search |
| `OfferSubmittedEvent` / `OfferAcceptedEvent` | marketplace | `ListingOfferService` | notification |
| `MessageSentEvent` | messaging | `ChatMessageService`, `ConversationService` | notification |
| `ArticleApprovedForRagEvent` / `ArticleRetractedEvent` | community | `ExpertArticleService` | aiassistant, notification |
| `ContentReportedEvent` | community | `CommunityInteractionService` | admin, notification |
| `WorkshopRegisteredEvent` | community | `WorkshopService` | notification |

⚠ = event được khai báo/được lắng nghe nhưng **không tìm thấy nơi phát** trong code (listener "chết"). Xem [10](./10-known-gaps.md).

### Bản đồ luồng event chính

```mermaid
flowchart LR
    PAY[payment] -- PaymentSucceeded --> BKG[booking]
    PAY -- PaymentSucceeded --> MKT[marketplace]
    PAY -- PaymentSucceeded --> COM[community]
    BKG -- "initializeRollsForOrder (facade)" --> WFL[labworkflow]
    WFL -- FilmRollStatusChanged / BlankRollDetected --> BKG
    BKG -- "partialRefundBlankRoll (facade)" --> PAY
    WFL -- RollScanUploaded --> ARC[digitalarchive]
    ARC -- ArchiveRollCreated --> AI[aiassistant]
    DLV[delivery] -- "FilmBagPickedUp / DeliveredToLab" --> BKG
    DLV -- "MarketParcelDelivered / DeliveryFailed" --> MKT
    FL[filmlab] -- FilmLabCreated --> SRCH[search]
    FL -- "FilmLabCreated / LabReviewPosted / LabViewed" --> AI
    MKT -- "Listing Published/Updated/Archived" --> SRCH
    MKT -- "Listing Published/Updated/Archived" --> AI
    COM -- "ArticleApprovedForRag / Retracted" --> AI
    IAM[iam] -- RoleApplicationSubmitted --> ADM[admin]
    COM -- ContentReported --> ADM
    PAY & BKG & DLV & WFL & MKT & MSG[messaging] & COM & IAM & FL & CFG[platformconfig] -. "~38 listener" .-> NTF[notification]
```

`notification` là **consumer lớn nhất** (38 listener trong `CoreNotificationEventListener` và `SystemEventNotificationListener`): mỗi event nghiệp vụ → tạo thông báo in-app, đẩy STOMP `/user/queue/notifications`, email (nếu có `JavaMailSender`) và "push" (stub).

## 3. Scheduler (8 job, khoá bằng ShedLock)

`ShedLockConfig`: `@EnableScheduling` + `@EnableSchedulerLock(defaultLockAtMostFor = PT10M, defaultLockAtLeastFor = PT5S)`, `JdbcTemplateLockProvider` dùng **thời gian DB** (`usingDbTime()`), bảng `shedlock`. Nhờ vậy chạy nhiều instance backend vẫn chỉ một instance thực thi mỗi job.

| Job | Module | Chu kỳ | Việc làm |
|---|---|---|---|
| `OutboxRetryScheduler` | common | 60 s (`app.outbox.retry-scan-ms`) | Phát lại event treo > 30 s và < 5 lần thử |
| `IdempotencyAndArchiveCleanupScheduler` | common | cron `0 0 2 * * *` múi giờ `Asia/Ho_Chi_Minh` | Xoá `sys_idempotency_keys` hết hạn; dọn event đã hoàn thành quá 7 ngày |
| `UnpaidOrderAutoCancelScheduler` | booking | 60 s | Đơn `PENDING_PAYMENT` quá `payment_expires_at` → `CANCELLED`, nhả công suất Lab |
| `PaymentExpirationScheduler` | payment | 120 s | Giao dịch `INITIATED` quá hạn → `EXPIRED`, phát `PaymentFailedEvent` |
| `EscrowAutoReleaseScheduler` | payment | 900 s | Tự giải ngân các Escrow đến hạn (`autoReleaseDueEscrows`) |
| `DeliveryTimeoutScheduler` | delivery | 180 s | Task `CREATED/ASSIGNING_DRIVER` quá `pickup_deadline_at` → `TIMEOUT_FAILED` |
| `RollSlaMonitorScheduler` | labworkflow | 300 s | Cuộn quá SLA → đẩy STOMP `/topic/labs/{labId}/kanban` + phát `RollSlaBreachedEvent` |
| `ListingExpirationScheduler` | marketplace | 3 600 s | Tin đăng quá hạn → `EXPIRED` |

Các chu kỳ mặc định có thể ghi đè bằng thuộc tính `analoghub.payment.*`, `analoghub.delivery.timeout-scan-ms`, `app.marketplace.expiration-scan-ms`, `app.cleanup.*`.

## 4. Lưu ý thiết kế & vận hành

1. **At-least-once:** listener bất đồng bộ có thể bị gọi lại → listener phải **idempotent**. Ví dụ `BookingPaymentAndDeliveryListener.onPaymentSucceeded` chỉ xử lý khi đơn đang `PENDING_PAYMENT`.
2. **Listener đồng bộ không được retry bởi Outbox** vì `@EventListener` không đi qua registry; lỗi sẽ rollback transaction phát event.
3. **Lỗi phát event không luôn chặn nghiệp vụ:** một số nơi bọc `try/catch` (ví dụ `RollSlaMonitorScheduler`, `ScanQualityCvService`) và chỉ log cảnh báo.
4. **Quá 5 lần thử** → event nằm lại `event_publication` chưa hoàn thành; cần cơ chế giám sát/DLQ thủ công (chưa có trong code).
5. Dùng **virtual threads** (`Executors.newVirtualThreadPerTaskExecutor()`) cho các tác vụ song song trong `aiassistant` (semantic search, scan QC) và cho email/FCM.
