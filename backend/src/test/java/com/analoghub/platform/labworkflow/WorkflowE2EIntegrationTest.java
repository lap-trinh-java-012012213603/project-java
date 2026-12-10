package com.analoghub.platform.labworkflow;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.dto.CreateLabOrderRequest;
import com.analoghub.platform.booking.dto.LabOrderResponse;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.booking.service.LabOrderService;
import com.analoghub.platform.digitalarchive.domain.ArchiveFrame;
import com.analoghub.platform.digitalarchive.domain.ArchiveRoll;
import com.analoghub.platform.digitalarchive.repository.ArchiveFrameRepository;
import com.analoghub.platform.digitalarchive.repository.ArchiveRollRepository;
import com.analoghub.platform.labworkflow.domain.FilmRoll;
import com.analoghub.platform.labworkflow.dto.ConfirmScanBatchRequest;
import com.analoghub.platform.labworkflow.dto.FilmRollResponse;
import com.analoghub.platform.labworkflow.dto.InitiateScanBatchRequest;
import com.analoghub.platform.labworkflow.dto.InitiateScanBatchResponse;
import com.analoghub.platform.labworkflow.dto.QrCheckInRequest;
import com.analoghub.platform.labworkflow.dto.UpdateRollStatusRequest;
import com.analoghub.platform.labworkflow.repository.FilmRollRepository;
import com.analoghub.platform.labworkflow.service.RollKanbanService;
import com.analoghub.platform.labworkflow.service.RollQrCheckInService;
import com.analoghub.platform.labworkflow.service.ScanBatchUploadService;
import com.analoghub.platform.payment.domain.EscrowHold;
import com.analoghub.platform.payment.domain.EscrowStatus;
import com.analoghub.platform.payment.domain.GatewayProvider;
import com.analoghub.platform.payment.domain.PaymentPurpose;
import com.analoghub.platform.payment.domain.PaymentTransactionStatus;
import com.analoghub.platform.payment.domain.Wallet;
import com.analoghub.platform.payment.domain.WalletType;
import com.analoghub.platform.payment.dto.CheckoutResponse;
import com.analoghub.platform.payment.dto.CreateCheckoutRequest;
import com.analoghub.platform.payment.repository.EscrowHoldRepository;
import com.analoghub.platform.payment.repository.WalletRepository;
import com.analoghub.platform.payment.service.PaymentCheckoutService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
class WorkflowE2EIntegrationTest {

    @Container
    static final PostgreSQLContainer postgres = new PostgreSQLContainer(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres")
    );

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired
    private LabOrderService labOrderService;

    @Autowired
    private PaymentCheckoutService paymentCheckoutService;

    @Autowired
    private RollQrCheckInService rollQrCheckInService;

    @Autowired
    private RollKanbanService rollKanbanService;

    @Autowired
    private ScanBatchUploadService scanBatchUploadService;

    @Autowired
    private LabOrderRepository labOrderRepository;

    @Autowired
    private FilmRollRepository filmRollRepository;

    @Autowired
    private EscrowHoldRepository escrowHoldRepository;

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private ArchiveRollRepository archiveRollRepository;

    @Autowired
    private ArchiveFrameRepository archiveFrameRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void fullWorkflow_fromOrderAndPayment_toQrCheckInDevelopingScanUploadAndArchiveUnlock() {
        UUID ownerId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID labId = UUID.randomUUID();
        UUID packageId = UUID.randomUUID();
        BigDecimal packagePriceVnd = new BigDecimal("85000.00");
        BigDecimal initialCustomerBalance = new BigDecimal("200000.00");

        // 1. Seed dữ liệu nền tảng: Chủ Lab, Khách hàng, Lab, Gói dịch vụ, Capacity Rule và Ví khách hàng
        insertUser(ownerId, "owner-e2e-" + ownerId + "@analoghub.test");
        insertUser(customerId, "customer-e2e-" + customerId + "@analoghub.test");
        insertLab(labId, ownerId, "e2e-lab-" + labId, "Saigon Analog Lab E2E");
        insertServicePackage(packageId, labId, packagePriceVnd);
        insertCapacityRule(labId, "C41", 20, 24);

        walletRepository.save(Wallet.builder()
                .ownerUserId(customerId)
                .walletType(WalletType.USER_WALLET)
                .availableBalanceVnd(initialCustomerBalance)
                .build());

        // 2. BƯỚC 1: Khách hàng đặt đơn tráng + scan (1 cuộn C41)
        CreateLabOrderRequest orderRequest = new CreateLabOrderRequest(
                labId,
                "SELF_DROP_OFF",
                "DIGITAL_ONLY",
                "HOLD_30_DAYS",
                List.of(new CreateLabOrderRequest.OrderItemRequest(
                        packageId,
                        null,
                        1,
                        0,
                        "Tráng chuẩn C41, giữ nguyên tông ấm"
                ))
        );
        LabOrderResponse createdOrder = labOrderService.createOrder(customerId, orderRequest);
        assertThat(createdOrder.status()).isEqualTo("PENDING_PAYMENT");
        assertThat(createdOrder.totalAmountVnd()).isEqualByComparingTo(packagePriceVnd);

        // 3. BƯỚC 2: Thanh toán bằng ví nội bộ -> Khóa tiền Escrow & Tự động sinh FilmRoll (AWAITING_CHECKIN)
        CreateCheckoutRequest checkoutRequest = new CreateCheckoutRequest(
                PaymentPurpose.LAB_ORDER,
                createdOrder.id(),
                createdOrder.orderCode(),
                ownerId,
                packagePriceVnd,
                GatewayProvider.INTERNAL_WALLET,
                null,
                null,
                "vn"
        );
        CheckoutResponse checkoutResponse = paymentCheckoutService.createCheckoutForUser(
                customerId,
                checkoutRequest,
                "127.0.0.1"
        );
        assertThat(checkoutResponse.status()).isEqualTo(PaymentTransactionStatus.SUCCEEDED);

        EscrowHold escrowHold = escrowHoldRepository.findByReferenceId(createdOrder.id()).orElseThrow();
        assertThat(escrowHold.getStatus()).isEqualTo(EscrowStatus.HELD);
        assertThat(escrowHold.getGrossAmountVnd()).isEqualByComparingTo(packagePriceVnd);

        LabOrder paidOrder = labOrderRepository.findById(createdOrder.id()).orElseThrow();
        assertThat(paidOrder.getStatus()).isEqualTo("PAID_WAITING_FILM");

        List<FilmRoll> rolls = filmRollRepository.findByOrderId(createdOrder.id());
        assertThat(rolls).hasSize(1);
        FilmRoll roll = rolls.getFirst();
        assertThat(roll.getStatus()).isEqualTo("AWAITING_CHECKIN");

        // 4. BƯỚC 3: Kỹ thuật viên quét mã QR Check-in cuộn film -> CHECKED_IN
        FilmRollResponse checkedInRoll = rollQrCheckInService.checkInRollByQr(
                labId,
                ownerId,
                new QrCheckInRequest(roll.getRollCode(), "Đã nhận cuộn film tại quầy")
        );
        assertThat(checkedInRoll.status()).isEqualTo("CHECKED_IN");
        assertThat(checkedInRoll.checkedInAt()).isNotNull();
        assertThat(checkedInRoll.slaDeadlineAt()).isNotNull();

        LabOrder processingOrder = labOrderRepository.findById(createdOrder.id()).orElseThrow();
        assertThat(processingOrder.getStatus()).isEqualTo("IN_LAB_PROCESSING");

        // 5. BƯỚC 4: Chuyển trạng thái Kanban: CHECKED_IN -> DEVELOPING -> WASHING_DRYING -> SCANNING
        FilmRollResponse developingRoll = rollKanbanService.transitionStatus(
                labId, roll.getId(), ownerId,
                new UpdateRollStatusRequest("DEVELOPING", "Bắt đầu tráng hóa chất C41")
        );
        assertThat(developingRoll.status()).isEqualTo("DEVELOPING");

        FilmRollResponse dryingRoll = rollKanbanService.transitionStatus(
                labId, roll.getId(), ownerId,
                new UpdateRollStatusRequest("WASHING_DRYING", "Rửa và sấy khô film")
        );
        assertThat(dryingRoll.status()).isEqualTo("WASHING_DRYING");

        FilmRollResponse scanningRoll = rollKanbanService.transitionStatus(
                labId, roll.getId(), ownerId,
                new UpdateRollStatusRequest("SCANNING", "Đưa vào máy scan Noritsu HS-1800")
        );
        assertThat(scanningRoll.status()).isEqualTo("SCANNING");

        // 6. BƯỚC 5: Khởi tạo và xác nhận Upload batch ảnh scan S3 (3 frames) -> Tự động mở khóa Archive & sinh Contact Sheet
        InitiateScanBatchRequest initiateBatchReq = new InitiateScanBatchRequest(List.of(
                new InitiateScanBatchRequest.FrameFileSpec(1, "01_original.jpg", "image/jpeg", 2_500_000L),
                new InitiateScanBatchRequest.FrameFileSpec(2, "02_original.jpg", "image/jpeg", 2_600_000L),
                new InitiateScanBatchRequest.FrameFileSpec(3, "03_original.jpg", "image/jpeg", 2_450_000L)
        ));
        InitiateScanBatchResponse batchResponse = scanBatchUploadService.initiateBatchUpload(
                labId,
                roll.getId(),
                initiateBatchReq
        );
        assertThat(batchResponse.expectedFrameCount()).isEqualTo(3);
        assertThat(batchResponse.frameUploadUrls()).hasSize(3);

        List<ConfirmScanBatchRequest.ConfirmedFrameMetadata> confirmedFrames = batchResponse.frameUploadUrls().stream()
                .map(f -> new ConfirmScanBatchRequest.ConfirmedFrameMetadata(
                        f.frameNumber(),
                        f.s3KeyOriginal(),
                        3000,
                        2000,
                        2_500_000L,
                        "sha256-frame-" + f.frameNumber()
                ))
                .toList();

        scanBatchUploadService.confirmBatchUpload(
                labId,
                roll.getId(),
                batchResponse.batchId(),
                new ConfirmScanBatchRequest(confirmedFrames)
        );

        // Kiểm tra Digital Archive đã mở khóa và Contact Sheet đã được sinh
        ArchiveRoll archiveRoll = archiveRollRepository.findBySourceFilmRollId(roll.getId()).orElseThrow();
        assertThat(archiveRoll.getOwnerUserId()).isEqualTo(customerId);
        assertThat(archiveRoll.getSourceOrderId()).isEqualTo(createdOrder.id());
        assertThat(archiveRoll.getFrameCount()).isEqualTo(3);
        assertThat(archiveRoll.getContactSheetS3Key())
                .isNotBlank()
                .endsWith("/contact_sheet.jpg");

        List<ArchiveFrame> archiveFrames = archiveFrameRepository.findByArchiveRollIdOrderByFrameNumberAsc(archiveRoll.getId());
        assertThat(archiveFrames).hasSize(3);
        assertThat(archiveFrames)
                .extracting(ArchiveFrame::getFrameNumber)
                .containsExactly((short) 1, (short) 2, (short) 3);

        // 7. BƯỚC 6: Sau confirmBatchUpload, cuộn film đã ở POST_PROCESSING_QC -> chuyển sang COMPLETED -> Đơn hàng tự động chuyển SCAN_DELIVERED
        FilmRoll qcRoll = filmRollRepository.findById(roll.getId()).orElseThrow();
        assertThat(qcRoll.getStatus()).isEqualTo("POST_PROCESSING_QC");

        FilmRollResponse finalRoll = rollKanbanService.transitionStatus(
                labId, roll.getId(), ownerId,
                new UpdateRollStatusRequest("COMPLETED", "Hoàn tất toàn bộ cuộn film")
        );
        assertThat(finalRoll.status()).isEqualTo("COMPLETED");
        assertThat(finalRoll.completedAt()).isNotNull();

        LabOrder deliveredOrder = labOrderRepository.findById(createdOrder.id()).orElseThrow();
        assertThat(deliveredOrder.getStatus()).isEqualTo("SCAN_DELIVERED");
    }

    private void insertUser(UUID userId, String email) {
        jdbcTemplate.update(
                """
                INSERT INTO iam_users (id, email, password_hash, full_name, account_status, created_at, updated_at, version)
                VALUES (?, ?, 'hashed-password', 'E2E Test User', 'ACTIVE', now(), now(), 0)
                """,
                userId, email
        );
    }

    private void insertLab(UUID labId, UUID ownerUserId, String slug, String name) {
        jdbcTemplate.update(
                """
                INSERT INTO lab_film_labs (id, owner_user_id, slug, name, full_address, district_code, province_code, status, created_at, updated_at, version)
                VALUES (?, ?, ?, ?, '45 Nguyen Hue, Q1', '760', '79', 'ACTIVE', now(), now(), 0)
                """,
                labId, ownerUserId, slug, name
        );
    }

    private void insertServicePackage(UUID packageId, UUID labId, BigDecimal priceVnd) {
        jdbcTemplate.update(
                """
                INSERT INTO lab_service_packages (
                    id, lab_id, category_code, name, film_format, process_type,
                    scan_resolution, unit_price_vnd, is_active, created_at, updated_at, version
                )
                VALUES (?, ?, 'DEV_SCAN', 'C41 Dev + Scan Standard', 'FMT_135', 'C41', 'STD_2000', ?, true, now(), now(), 0)
                """,
                packageId, labId, priceVnd
        );
    }

    private void insertCapacityRule(UUID labId, String processType, int maxDailyRolls, int turnaroundHours) {
        jdbcTemplate.update(
                """
                INSERT INTO lab_capacity_rules (
                    id, lab_id, process_type, max_daily_rolls, current_queued_rolls,
                    base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders,
                    created_at, updated_at, version
                )
                VALUES (?, ?, ?, ?, 0, ?, 0, true, now(), now(), 0)
                """,
                UUID.randomUUID(), labId, processType, maxDailyRolls, turnaroundHours
        );
    }
}