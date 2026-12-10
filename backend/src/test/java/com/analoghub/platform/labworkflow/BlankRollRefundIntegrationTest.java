package com.analoghub.platform.labworkflow;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.domain.LabOrderItem;
import com.analoghub.platform.booking.repository.LabOrderItemRepository;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.labworkflow.domain.FilmRoll;
import com.analoghub.platform.labworkflow.dto.FilmRollResponse;
import com.analoghub.platform.labworkflow.dto.ReportBlankRollRequest;
import com.analoghub.platform.labworkflow.repository.FilmRollRepository;
import com.analoghub.platform.labworkflow.service.BlankRollPolicyService;
import com.analoghub.platform.payment.domain.Wallet;
import com.analoghub.platform.payment.domain.WalletType;
import com.analoghub.platform.payment.repository.WalletRepository;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
class BlankRollRefundIntegrationTest {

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
    private BlankRollPolicyService blankRollPolicyService;

    @Autowired
    private LabOrderRepository labOrderRepository;

    @Autowired
    private LabOrderItemRepository labOrderItemRepository;

    @Autowired
    private FilmRollRepository filmRollRepository;

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void reportBlankRoll_shouldMarkRollBlank_andRefundScanFeeToCustomerWallet() {
        UUID ownerId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID labId = UUID.randomUUID();
        UUID packageId = UUID.randomUUID();
        BigDecimal scanFeeVnd = new BigDecimal("50000.00");

        // 1. Seed user, lab, gói dịch vụ và ví khách hàng trong Testcontainers PostgreSQL
        insertUser(ownerId, "lab-owner-" + ownerId + "@analoghub.test");
        insertUser(customerId, "customer-" + customerId + "@analoghub.test");
        insertLab(labId, ownerId, "lab-blank-" + labId, "Blank Test Lab");
        insertServicePackage(packageId, labId, scanFeeVnd);

        Wallet customerWallet = walletRepository.findByOwnerUserId(customerId)
                .orElseGet(() -> walletRepository.save(Wallet.builder()
                        .ownerUserId(customerId)
                        .walletType(WalletType.USER_WALLET)
                        .availableBalanceVnd(BigDecimal.ZERO)
                        .build()));
        BigDecimal initialBalance = customerWallet.getAvailableBalanceVnd();

        // 2. Tạo đơn hàng, escrow, item và cuộn film đang tráng
        LabOrder order = labOrderRepository.save(LabOrder.builder()
                .orderCode("ORD-BLANK-" + UUID.randomUUID().toString().substring(0, 8))
                .labId(labId)
                .customerId(customerId)
                .status("IN_LAB_PROCESSING")
                .fulfillmentIn("SELF_DROP_OFF")
                .totalRolls(1)
                .subtotalVnd(scanFeeVnd)
                .totalAmountVnd(scanFeeVnd)
                .build());

        insertEscrowHold(UUID.randomUUID(), order.getId(), customerId, ownerId, scanFeeVnd);
        ensureSystemEscrowBalance(ownerId, scanFeeVnd);

        LabOrderItem item = labOrderItemRepository.save(LabOrderItem.builder()
                .orderId(order.getId())
                .servicePackageId(packageId)
                .packageNameSnapshot("C41 Dev + Scan Standard")
                .filmFormat("FMT_135")
                .processType("C41")
                .scanResolution("STD_2000")
                .rollQuantity(1)
                .unitPriceSnapshotVnd(scanFeeVnd)
                .build());

        FilmRoll roll = new FilmRoll();
        roll.setOrderId(order.getId());
        roll.setOrderItemId(item.getId());
        roll.setLabId(labId);
        roll.setCustomerId(customerId);
        roll.setRollCode("ROLL-BLANK-" + UUID.randomUUID().toString().substring(0, 8));
        roll.setQrCheckinTokenHash("hash-" + UUID.randomUUID());
        roll.setFilmFormat("FMT_135");
        roll.setProcessType("C41");
        roll.setScanResolution("STD_2000");
        roll.setPushPullStops(0);
        roll.setStatus("DEVELOPING");
        roll.setIsBlankRoll(false);
        roll = filmRollRepository.save(roll);

        // 3. Kỹ thuật viên báo cuộn film trắng
        FilmRollResponse response = blankRollPolicyService.reportBlankRoll(
                labId,
                roll.getId(),
                ownerId,
                new ReportBlankRollRequest("Cuộn film trắng hoàn toàn, không có hình ảnh")
        );

        // 4. Kiểm tra trạng thái cuộn film, đơn hàng và số dư ví khách hàng
        assertThat(response.status()).isEqualTo("BLANK_ROLL_DETECTED");
        assertThat(response.isBlankRoll()).isTrue();

        FilmRoll updatedRoll = filmRollRepository.findById(roll.getId()).orElseThrow();
        assertThat(updatedRoll.getStatus()).isEqualTo("BLANK_ROLL_DETECTED");
        assertThat(updatedRoll.getIsBlankRoll()).isTrue();

        LabOrder updatedOrder = labOrderRepository.findById(order.getId()).orElseThrow();
        assertThat(updatedOrder.getStatus()).isEqualTo("SCAN_DELIVERED");

        Wallet updatedWallet = walletRepository.findByOwnerUserId(customerId).orElseThrow();
        assertThat(updatedWallet.getAvailableBalanceVnd())
                .isEqualByComparingTo(initialBalance.add(scanFeeVnd));
    }

    private void ensureSystemEscrowBalance(UUID ownerUserId, BigDecimal amountVnd) {
        int updated = jdbcTemplate.update(
                """
                UPDATE pay_wallets
                SET available_balance_vnd = available_balance_vnd + ?, updated_at = now()
                WHERE wallet_type = 'SYSTEM_ESCROW'
                """,
                amountVnd
        );
        if (updated == 0) {
            jdbcTemplate.update(
                    """
                    INSERT INTO pay_wallets (id, owner_user_id, wallet_type, available_balance_vnd, locked_balance_vnd, created_at, updated_at, version)
                    VALUES (?, ?, 'SYSTEM_ESCROW', ?, 0, now(), now(), 0)
                    """,
                    UUID.randomUUID(), ownerUserId, amountVnd
            );
        }
    }

    private void insertUser(UUID userId, String email) {
        jdbcTemplate.update(
                """
                INSERT INTO iam_users (id, email, password_hash, full_name, account_status, created_at, updated_at, version)
                VALUES (?, ?, 'hashed-password', 'Test User', 'ACTIVE', now(), now(), 0)
                """,
                userId, email
        );
    }

    private void insertLab(UUID labId, UUID ownerUserId, String slug, String name) {
        jdbcTemplate.update(
                """
                INSERT INTO lab_film_labs (id, owner_user_id, slug, name, full_address, district_code, province_code, status, created_at, updated_at, version)
                VALUES (?, ?, ?, ?, '123 Le Loi, Q1', '760', '79', 'ACTIVE', now(), now(), 0)
                """,
                labId, ownerUserId, slug, name
        );
    }

    private void insertEscrowHold(
            UUID paymentTxnId,
            UUID orderId,
            UUID payerUserId,
            UUID payeeUserId,
            BigDecimal amountVnd
    ) {
        String txnCode = "TXN-" + paymentTxnId.toString().substring(0, 8);
        jdbcTemplate.update(
                """
                INSERT INTO pay_transactions (
                    id, txn_code, payer_user_id, payment_purpose, reference_id,
                    gateway_provider, amount_vnd, status, expires_at, paid_at,
                    created_at, updated_at, version
                )
                VALUES (?, ?, ?, 'LAB_ORDER', ?, 'INTERNAL_WALLET', ?, 'SUCCEEDED', now() + interval '1 hour', now(), now(), now(), 0)
                """,
                paymentTxnId, txnCode, payerUserId, orderId, amountVnd
        );

        jdbcTemplate.update(
                """
                INSERT INTO pay_escrow_holds (
                    id, payment_txn_id, reference_type, reference_id,
                    payer_user_id, payee_user_id, gross_amount_vnd,
                    refunded_amount_vnd, commission_fee_vnd, net_payout_amount_vnd,
                    status, created_at, updated_at, version
                )
                VALUES (?, ?, 'LAB_ORDER', ?, ?, ?, ?, 0, 0, ?, 'HELD', now(), now(), 0)
                """,
                UUID.randomUUID(), paymentTxnId, orderId, payerUserId, payeeUserId, amountVnd, amountVnd
        );
    }

    private void insertServicePackage(UUID packageId, UUID labId, BigDecimal priceVnd) {
        jdbcTemplate.update(
                """
                INSERT INTO lab_service_packages (
                    id, lab_id, category_code, name, film_format, process_type,
                    scan_resolution, unit_price_vnd, is_active, created_at, updated_at, version
                )
                VALUES (?, ?, 'DEV_SCAN', 'C41 Dev + Scan', 'FMT_135', 'C41', 'STD_2000', ?, true, now(), now(), 0)
                """,
                packageId, labId, priceVnd
        );
    }
}