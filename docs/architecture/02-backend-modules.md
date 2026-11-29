# 02 — Backend Modules

Mọi package nằm dưới `com.analoghub.platform`. Spring Modulith dùng `detection-strategy: direct-sub-packages`, nên **mỗi sub-package trực tiếp là một module**: 15 module nghiệp vụ + `common` + `security`.

## 1. Quy ước cấu trúc bên trong một module

```text
<module>/
├── controller/    REST (và STOMP @MessageMapping nếu có)
├── service/       logic nghiệp vụ  — NỘI BỘ
├── domain/        entity JPA + enum — NỘI BỘ
├── repository/    Spring Data JPA   — NỘI BỘ
├── facade/        giao diện công khai cho module khác  (@NamedInterface("facade"))
├── dto/           kiểu dữ liệu công khai              (@NamedInterface("dto"))
├── event/         domain event công khai              (@NamedInterface("event"))
├── listener/      lắng nghe event của module khác
├── scheduler/     job định kỳ (ShedLock)
└── (provider|gateway|client|channel)/   adapter ra bên ngoài
```

`facade`, `dto`, `event` được gắn `@NamedInterface` trong `package-info.java` — đây là **API công khai** duy nhất của module. `service`, `domain`, `repository` là nội bộ.

## 2. Danh mục module

| Module | Trách nhiệm | Bảng (prefix) | Base path REST | Facade |
|---|---|---|---|---|
| `common` *(OPEN)* | Kernel: `BaseAuditEntity`, `ApiResponse`, exception, idempotency, rate limit, storage (S3), WebSocket config, schedulers hạ tầng | `sys_idempotency_keys` | — | — |
| `security` *(OPEN)* | JWT, filter chain, `LabTenantGuard`, STOMP interceptor, blacklist Redis | — | — | — |
| `platformconfig` | Cấu hình hệ thống, quy tắc phí/hoa hồng, danh mục dịch vụ | `cfg_*` (3) | `/api/v1/platform-configs` | `PlatformConfigFacade` |
| `iam` | Đăng ký/đăng nhập, Google, refresh token family, hồ sơ, địa chỉ, đơn nâng role | `iam_*` (6) | `/api/v1/auth`, `/users/me`, `/users/me/addresses`, `/role-applications` | `IamFacade` |
| `filmlab` | Lab, gói dịch vụ, công suất, thành viên, review, catalog film stock | `lab_*` (6) | `/api/v1/labs`, `/film-stocks`, `/labs/{labId}/owner` | `FilmLabFacade` |
| `labworkflow` | Cuộn film (`FilmRoll`), Kanban, QR check-in, cuộn trắng, upload batch scan, SLA | `wfl_*` (3) | `/api/v1/my-labs/{labId}/rolls`, `/labs/{labId}/rolls/{rollId}/scan-batches` | `LabWorkflowFacade` |
| `booking` | Đơn tráng/scan (`LabOrder`), báo giá snapshot, huỷ đơn | `bkg_*` (2) | `/api/v1/bookings/orders`, `/my-labs/{labId}/orders` | `BookingOrderFacade` |
| `payment` | Ví, sổ cái, VNPay checkout + IPN, Escrow, hoàn tiền, rút tiền | `pay_*` (7) | `/api/v1/payments`, `/wallets`, `/payouts`, `/webhooks/payment/vnpay-ipn` | `PaymentFacade` |
| `delivery` | Vận đơn, state machine, provider logistics, webhook, timeout | `dlv_*` (3) | `/api/v1/delivery/tasks`, `/webhooks/logistics` | `DeliveryFacade` |
| `digitalarchive` | Cuộn/khung ảnh số, album, contact sheet, tải xuống | `arc_*` (3) | `/api/v1/archive` | `DigitalArchiveFacade` |
| `marketplace` | Tin đăng, offer (giá/đổi/đổi bù tiền), đơn mua ký quỹ, review người bán | `mkt_*` (6) | `/api/v1/marketplace/**` | `MarketplaceFacade` |
| `messaging` | Hội thoại theo ngữ cảnh, tin nhắn, thẻ `OFFER_CARD`, STOMP chat | `msg_*` (3) | `/api/v1/conversations` + STOMP `/app/chat.send` | `MessagingFacade` |
| `community` | Bài chuyên gia, thảo luận/Q&A, comment, reaction, report, Workshop + vé | `com_*` (7) | `/api/v1/community/**` | `CommunityContentFacade` |
| `search` | Elasticsearch: tìm Lab theo GPS/từ khoá/autocomplete, tìm Listing | *(ES index)* | `/api/v1/search` | `SearchFacade` |
| `notification` | In-app, email, push (stub), STOMP; tuỳ chọn thông báo, device token | `ntf_*` (3) | `/api/v1/notifications` | `NotificationFacade` |
| `aiassistant` | RAG chat, recommender, semantic search, scan QC, đánh giá RBL | `ai_*` (10) | `/api/v1/ai/**` | `AiFacade` |
| `admin` *(OPEN)* | Duyệt role/Lab, tranh chấp, kiểm duyệt, giám sát thanh toán, audit log | `adm_*` (4) | `/api/v1/admin/**`, `/api/v1/disputes` | — |

> Số liệu: 67 bảng gắn `@Table` + 4 bảng hạ tầng (`event_publication`, `event_publication_archive`, `shedlock`, `lab_daily_analytics`) = **71** `CREATE TABLE` trong Flyway V1–V4.

## 3. Đồ thị phụ thuộc thực tế

Được tính từ các câu lệnh `import com.analoghub.platform.<module>...` trong code (đã lược cạnh `→ common` và `→ security` để dễ đọc; mọi module đều dùng `common`).
Nét liền = gọi `facade`/`dto`; nét đứt = chỉ phụ thuộc `event`.

```mermaid
flowchart BT
    common[["common (kernel)"]]
    security[["security"]]

    platformconfig
    filmlab
    iam
    labworkflow
    messaging
    delivery
    payment
    digitalarchive
    booking
    community
    marketplace
    search
    notification
    aiassistant
    admin

    security --> common
    iam --> security
    payment --> security

    messaging --> iam
    delivery --> iam
    delivery --> platformconfig
    payment --> iam
    payment --> platformconfig

    labworkflow --> filmlab
    digitalarchive -.-> labworkflow

    booking --> filmlab
    booking --> labworkflow
    booking --> payment
    booking -.-> delivery

    community --> iam
    community -.-> payment

    marketplace --> iam
    marketplace --> payment
    marketplace --> delivery
    marketplace --> messaging
    marketplace --> platformconfig

    search -.-> filmlab
    search --> marketplace

    notification -.-> booking
    notification -.-> community
    notification -.-> delivery
    notification -.-> filmlab
    notification -.-> labworkflow
    notification -.-> marketplace
    notification -.-> messaging
    notification -.-> payment
    notification -.-> platformconfig
    notification --> iam

    aiassistant -.-> booking
    aiassistant -.-> community
    aiassistant -.-> filmlab
    aiassistant --> digitalarchive
    aiassistant --> marketplace
    aiassistant --> search

    admin --> booking
    admin --> community
    admin --> filmlab
    admin --> iam
    admin --> marketplace
    admin --> notification
    admin --> payment
```

### Phân tầng suy ra từ đồ thị (độ sâu phụ thuộc dài nhất)

| Tầng | Module |
|---|---|
| 0 | `common` |
| 1 | `security`, `platformconfig`, `filmlab` |
| 2 | `iam`, `labworkflow` |
| 3 | `messaging`, `delivery`, `payment`, `digitalarchive` |
| 4 | `booking`, `community`, `marketplace` |
| 5 | `search`, `notification` |
| 6 | `aiassistant`, `admin` *(không module nào phụ thuộc ngược vào hai module này)* |

Đồ thị là **DAG, không có chu trình** — được `ApplicationModules.verify()` kiểm tra tự động.

## 4. Cơ chế ép ranh giới (architecture fitness tests)

File: `backend/src/test/java/com/analoghub/platform/architecture/ModuleBoundaryTests.java`

| Luật | Cách kiểm |
|---|---|
| Cấu trúc module hợp lệ, không chu trình | `ApplicationModules.of(AnaloghubBackendApplication.class).verify()` |
| Không ai phụ thuộc vào `admin` | ArchUnit `noClasses()…dependOnClassesThat().resideInAPackage("..admin..")` |
| `repository` / `domain` / `service` của module A không bị module B truy cập | custom `ArchCondition` (chỉ cho phép trong module sở hữu hoặc `common`) |
| Chỉ package `..payment..` được truy cập `payment.repository` và `payment.domain` (ví & sổ cái) | ArchUnit `onlyBeAccessed().byClassesThat().resideInAPackage("..payment..")` |
| Controller theo phạm vi Lab phải có `@PreAuthorize` (ở method hoặc class) | ArchUnit `methods().that().arePublic().and().areDeclaredInClassesThat(isLabScopedController())` |
| Không dùng `@ManyToOne/@OneToMany/@OneToOne/@ManyToMany` (chỉ tham chiếu UUID thô giữa các module) | ArchUnit `noFields().should().beAnnotatedWith(...)` |

Ba module `common`, `security`, `admin` khai báo `Type.OPEN` (cho phép truy cập nội bộ), phần còn lại là module đóng.

## 5. Cách các module cộng tác

Có **hai** kênh duy nhất:

1. **Gọi đồng bộ qua `Facade`** — khi cần kết quả ngay (ví dụ `booking → payment.refundEscrow`, `booking → filmlab.reserveCapacity`, `marketplace → delivery.createDeliveryTask`).
2. **Domain event** — khi chỉ cần thông báo "đã xảy ra" (ví dụ `PaymentSucceededEvent` → `booking`, `marketplace`, `community`, `notification`). Xem [03](./03-event-driven-and-scheduling.md).

Bảng các lời gọi facade thực tế (nguồn → đích):

| Gọi từ | Facade.method |
|---|---|
| `booking` | `FilmLabFacade.reserveCapacity/releaseCapacity/getEstimatedTurnaroundHours/getServicePackageInfo`, `LabWorkflowFacade.initializeRollsForOrder/areAllRollsCompletedForOrder`, `PaymentFacade.refundEscrow/partialRefundBlankRoll` |
| `labworkflow` | `FilmLabFacade.releaseCapacity/getEstimatedTurnaroundHours` |
| `marketplace` | `DeliveryFacade.createDeliveryTask/estimateShippingFee`, `PaymentFacade.releaseEscrow`, `MessagingFacade.getOrCreateConversation/sendOfferCardMessage/sendSystemNotice`, `PlatformConfigFacade`, `IamFacade` |
| `search` | `MarketplaceFacade.getListingById` |
| `aiassistant` | `DigitalArchiveFacade.getArchiveRollSummary/getArchiveFrameSummary/updateFrameQuality`, `MarketplaceFacade.getListingById`, `SearchFacade.searchLabsLexical/searchListingsLexical` |
| `admin` | `IamFacade` (duyệt role, khoá tài khoản), `FilmLabFacade` (duyệt Lab, ẩn review), `PaymentFacade` (đóng băng/hoàn/chia tiền, đối soát, rút tiền), `BookingOrderFacade`, `MarketplaceFacade`, `CommunityContentFacade`, `NotificationFacade` |

## 6. Mô hình dữ liệu liên module

- Entity kế thừa `BaseAuditEntity` (`id UUID`, `created_at`, `updated_at`, `created_by`, `updated_by`, `version` — optimistic locking).
- **Không có quan hệ JPA** (`@ManyToOne/@OneToMany`) giữa entity; khoá ngoại giữa module chỉ là cột `UUID`. DB vẫn có ~36 ràng buộc `REFERENCES` (chủ yếu trong cùng cụm schema).
- Trạng thái của `LabOrder` và `FilmRoll` được lưu bằng `String` (không phải enum Java) — xem [07](./07-domain-flows.md).
