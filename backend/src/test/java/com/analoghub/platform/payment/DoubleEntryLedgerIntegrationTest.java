package com.analoghub.platform.payment;

import com.analoghub.platform.common.config.JpaAuditingConfig;
import com.analoghub.platform.payment.domain.GatewayProvider;
import com.analoghub.platform.payment.domain.LedgerEntryDirection;
import com.analoghub.platform.payment.domain.LedgerEntryType;
import com.analoghub.platform.payment.domain.PaymentPurpose;
import com.analoghub.platform.payment.domain.PaymentTransaction;
import com.analoghub.platform.payment.domain.PaymentTransactionStatus;
import com.analoghub.platform.payment.domain.Wallet;
import com.analoghub.platform.payment.domain.WalletLedgerEntry;
import com.analoghub.platform.payment.domain.WalletType;
import com.analoghub.platform.payment.repository.PaymentTransactionRepository;
import com.analoghub.platform.payment.repository.WalletLedgerEntryRepository;
import com.analoghub.platform.payment.repository.WalletRepository;
import com.analoghub.platform.payment.service.WalletLedgerService;
import com.analoghub.platform.payment.service.WalletLedgerService.JournalLeg;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.data.jpa.autoconfigure.DataJpaRepositoriesAutoConfiguration;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceTransactionManagerAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.JdbcTemplateAutoConfiguration;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.transaction.autoconfigure.TransactionAutoConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(
        classes = DoubleEntryLedgerIntegrationTest.TestConfig.class,
        webEnvironment = SpringBootTest.WebEnvironment.NONE,
        properties = "spring.config.location=classpath:/application-testcontainers.yml"
)
class DoubleEntryLedgerIntegrationTest {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres")
    );

    @DynamicPropertySource
    static void registerContainerProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired
    private WalletLedgerService walletLedgerService;

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private WalletLedgerEntryRepository walletLedgerEntryRepository;

    @Autowired
    private PaymentTransactionRepository paymentTransactionRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void fullEscrowDisputeAndPayoutLifecycleMaintainsStrictDebitEqualsCreditInPostgres() {
        Wallet systemEscrow = walletRepository.findByWalletType(WalletType.SYSTEM_ESCROW).orElseThrow();
        Wallet systemRevenue = walletRepository.findByWalletType(WalletType.SYSTEM_REVENUE).orElseThrow();
        assertThat(systemEscrow.getAvailableBalanceVnd()).isEqualByComparingTo("0.00");
        assertThat(systemRevenue.getAvailableBalanceVnd()).isEqualByComparingTo("0.00");

        UUID buyerUserId = UUID.randomUUID();
        UUID labOwnerUserId = UUID.randomUUID();
        UUID sellerUserId = UUID.randomUUID();

        UUID orderRef = UUID.randomUUID();
        PaymentTransaction txn1 = persistSucceededTxn(buyerUserId, PaymentPurpose.LAB_ORDER, orderRef, "300000.00");

        // 1. Lab booking gateway escrow-in 300,000 + blank roll partial scan refund 40,000 + release 260,000 (fee 13,000)
        walletLedgerService.recordGatewayEscrowIn(buyerUserId, new BigDecimal("300000.00"), txn1.getId(), "LAB_ORDER", orderRef);
        walletLedgerService.recordBlankRollRefund(buyerUserId, new BigDecimal("40000.00"), txn1.getId(), UUID.randomUUID());
        walletLedgerService.recordEscrowRelease(
                labOwnerUserId,
                WalletType.LAB_WALLET,
                new BigDecimal("260000.00"),
                new BigDecimal("13000.00"),
                txn1.getId(),
                "LAB_ORDER",
                orderRef
        );

        // 2. Marketplace C2C gateway escrow-in 500,000 + dispute split (200,000 buyer + 285,000 seller + 15,000 fee)
        UUID marketRef = UUID.randomUUID();
        PaymentTransaction txn2 = persistSucceededTxn(buyerUserId, PaymentPurpose.MARKETPLACE_ORDER, marketRef, "500000.00");
        walletLedgerService.recordGatewayEscrowIn(buyerUserId, new BigDecimal("500000.00"), txn2.getId(), "MARKETPLACE_ORDER", marketRef);
        walletLedgerService.recordDisputeSplit(
                buyerUserId,
                sellerUserId,
                WalletType.USER_WALLET,
                new BigDecimal("200000.00"),
                new BigDecimal("285000.00"),
                new BigDecimal("15000.00"),
                txn2.getId(),
                "MARKETPLACE_ORDER",
                marketRef
        );

        // 3. Payout lock + settle for Lab (100,000), and lock + reject unlock for Seller (50,000)
        Wallet labWallet = walletRepository.findByOwnerUserId(labOwnerUserId).orElseThrow();
        UUID payoutApproveId = UUID.randomUUID();
        walletLedgerService.recordPayoutLock(labWallet.getId(), new BigDecimal("100000.00"), payoutApproveId);
        walletLedgerService.recordPayoutSettle(labWallet.getId(), new BigDecimal("100000.00"), payoutApproveId);

        Wallet sellerWallet = walletRepository.findByOwnerUserId(sellerUserId).orElseThrow();
        UUID payoutRejectId = UUID.randomUUID();
        walletLedgerService.recordPayoutLock(sellerWallet.getId(), new BigDecimal("50000.00"), payoutRejectId);
        walletLedgerService.recordPayoutRejectUnlock(sellerWallet.getId(), new BigDecimal("50000.00"), payoutRejectId);

        Wallet buyerAfter = walletRepository.findByOwnerUserId(buyerUserId).orElseThrow();
        Wallet labAfter = walletRepository.findByOwnerUserId(labOwnerUserId).orElseThrow();
        Wallet sellerAfter = walletRepository.findByOwnerUserId(sellerUserId).orElseThrow();
        Wallet escrowAfter = walletRepository.findByWalletType(WalletType.SYSTEM_ESCROW).orElseThrow();
        Wallet revenueAfter = walletRepository.findByWalletType(WalletType.SYSTEM_REVENUE).orElseThrow();

        assertThat(buyerAfter.getAvailableBalanceVnd()).isEqualByComparingTo("240000.00");
        assertThat(labAfter.getAvailableBalanceVnd()).isEqualByComparingTo("147000.00");
        assertThat(labAfter.getLockedBalanceVnd()).isEqualByComparingTo("0.00");
        assertThat(sellerAfter.getAvailableBalanceVnd()).isEqualByComparingTo("285000.00");
        assertThat(sellerAfter.getLockedBalanceVnd()).isEqualByComparingTo("0.00");
        assertThat(escrowAfter.getAvailableBalanceVnd()).isEqualByComparingTo("0.00");
        assertThat(revenueAfter.getAvailableBalanceVnd()).isEqualByComparingTo("28000.00");

        assertZeroUnbalancedJournalGroupsAndGlobalInvariant();

        Set<UUID> groupIds = walletLedgerEntryRepository.findAll().stream()
                .map(WalletLedgerEntry::getJournalGroupId)
                .collect(Collectors.toSet());
        assertThat(groupIds).isNotEmpty();
        for (UUID groupId : groupIds) {
            assertThat(walletLedgerService.verifyJournalBalanced(groupId)).isTrue();
        }
    }

    @Test
    void concurrentBidirectionalTransfersPreventDeadlocksAndPreserveZeroSumInvariant() throws Exception {
        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();
        UUID seedRefA = UUID.randomUUID();
        UUID seedRefB = UUID.randomUUID();

        PaymentTransaction txnA = persistSucceededTxn(userA, PaymentPurpose.LAB_ORDER, seedRefA, "500000.00");
        PaymentTransaction txnB = persistSucceededTxn(userB, PaymentPurpose.LAB_ORDER, seedRefB, "500000.00");
        walletLedgerService.recordGatewayEscrowIn(userA, new BigDecimal("500000.00"), txnA.getId(), "LAB_ORDER", seedRefA);
        walletLedgerService.recordFullRefund(userA, new BigDecimal("500000.00"), txnA.getId(), "LAB_ORDER", seedRefA);
        walletLedgerService.recordGatewayEscrowIn(userB, new BigDecimal("500000.00"), txnB.getId(), "LAB_ORDER", seedRefB);
        walletLedgerService.recordFullRefund(userB, new BigDecimal("500000.00"), txnB.getId(), "LAB_ORDER", seedRefB);

        Wallet walletA = walletRepository.findByOwnerUserId(userA).orElseThrow();
        Wallet walletB = walletRepository.findByOwnerUserId(userB).orElseThrow();

        int threads = 10;
        CountDownLatch readyLatch = new CountDownLatch(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<List<WalletLedgerEntry>>> futures = new ArrayList<>(threads);

        try (ExecutorService executor = Executors.newFixedThreadPool(threads)) {
            for (int i = 0; i < threads; i++) {
                final boolean aToB = (i % 2 == 0);
                Callable<List<WalletLedgerEntry>> transferTask = () -> {
                    readyLatch.countDown();
                    assertThat(startLatch.await(10, TimeUnit.SECONDS)).isTrue();
                    return walletLedgerService.recordTransfer(
                            aToB ? walletA.getId() : walletB.getId(),
                            aToB ? walletB.getId() : walletA.getId(),
                            aToB ? new BigDecimal("20000.00") : new BigDecimal("15000.00"),
                            LedgerEntryType.ESCROW_RELEASE,
                            null,
                            "CONCURRENT_TRANSFER",
                            UUID.randomUUID()
                    );
                };
                futures.add(executor.submit(transferTask));
            }

            assertThat(readyLatch.await(10, TimeUnit.SECONDS)).isTrue();
            startLatch.countDown();

            for (Future<List<WalletLedgerEntry>> future : futures) {
                List<WalletLedgerEntry> entries = future.get(30, TimeUnit.SECONDS);
                assertThat(entries).hasSize(2);
            }
        }

        Wallet walletAAfter = walletRepository.findById(walletA.getId()).orElseThrow();
        Wallet walletBAfter = walletRepository.findById(walletB.getId()).orElseThrow();

        // Net change: 5 * (-20,000) + 5 * (+15,000) = -25,000 for A; +25,000 for B
        assertThat(walletAAfter.getAvailableBalanceVnd()).isEqualByComparingTo("475000.00");
        assertThat(walletBAfter.getAvailableBalanceVnd()).isEqualByComparingTo("525000.00");
        assertThat(walletAAfter.getAvailableBalanceVnd().add(walletBAfter.getAvailableBalanceVnd()))
                .isEqualByComparingTo("1000000.00");

        assertZeroUnbalancedJournalGroupsAndGlobalInvariant();
    }

    @Test
    void unbalancedJournalThrowsAndRollsBackWithoutPersistingEntries() {
        long countBefore = walletLedgerEntryRepository.count();
        Wallet systemEscrow = walletRepository.findByWalletType(WalletType.SYSTEM_ESCROW).orElseThrow();
        Wallet systemRevenue = walletRepository.findByWalletType(WalletType.SYSTEM_REVENUE).orElseThrow();

        List<JournalLeg> unbalancedLegs = List.of(
                new JournalLeg(
                        systemEscrow.getId(),
                        LedgerEntryDirection.DEBIT,
                        LedgerEntryType.ESCROW_RELEASE,
                        new BigDecimal("100000.00"),
                        new BigDecimal("0.00")
                ),
                new JournalLeg(
                        systemRevenue.getId(),
                        LedgerEntryDirection.CREDIT,
                        LedgerEntryType.PLATFORM_FEE,
                        new BigDecimal("90000.00"),
                        new BigDecimal("90000.00")
                )
        );

        assertThatThrownBy(() -> walletLedgerService.postBalancedJournal(
                unbalancedLegs, null, "UNBALANCED_TEST", UUID.randomUUID()
        ))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Double-entry invariant violation");

        assertThat(walletLedgerEntryRepository.count()).isEqualTo(countBefore);
    }

    private PaymentTransaction persistSucceededTxn(
            UUID payerUserId,
            PaymentPurpose purpose,
            UUID referenceId,
            String amountVnd
    ) {
        Instant now = Instant.now();
        return paymentTransactionRepository.saveAndFlush(PaymentTransaction.builder()
                .txnCode("TXN-" + UUID.randomUUID())
                .payerUserId(payerUserId)
                .paymentPurpose(purpose)
                .referenceId(referenceId)
                .gatewayProvider(GatewayProvider.VNPAY)
                .gatewayTxnNo("VNP-" + UUID.randomUUID())
                .amountVnd(new BigDecimal(amountVnd))
                .status(PaymentTransactionStatus.SUCCEEDED)
                .expiresAt(now.plus(15, ChronoUnit.MINUTES))
                .paidAt(now)
                .build());
    }

    private void assertZeroUnbalancedJournalGroupsAndGlobalInvariant() {
        Integer unbalancedGroupCount = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM (
                    SELECT journal_group_id
                    FROM pay_wallet_ledger_entries
                    GROUP BY journal_group_id
                    HAVING COALESCE(SUM(CASE WHEN entry_direction = 'DEBIT' THEN amount_vnd ELSE 0 END), 0)
                        <> COALESCE(SUM(CASE WHEN entry_direction = 'CREDIT' THEN amount_vnd ELSE 0 END), 0)
                ) unbalanced
                """, Integer.class);
        assertThat(unbalancedGroupCount).isZero();

        BigDecimal totalDebit = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(amount_vnd), 0) FROM pay_wallet_ledger_entries WHERE entry_direction = 'DEBIT'",
                BigDecimal.class
        );
        BigDecimal totalCredit = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(amount_vnd), 0) FROM pay_wallet_ledger_entries WHERE entry_direction = 'CREDIT'",
                BigDecimal.class
        );
        assertThat(totalDebit).isNotNull().isGreaterThan(BigDecimal.ZERO);
        assertThat(totalCredit).isNotNull();
        assertThat(totalDebit).isEqualByComparingTo(totalCredit);
    }

    @SpringBootConfiguration
    @EntityScan(basePackages = {"com.analoghub.platform.payment.domain"})
    @EnableJpaRepositories(basePackages = {"com.analoghub.platform.payment.repository"})
    @ImportAutoConfiguration({
            DataSourceAutoConfiguration.class,
            DataSourceTransactionManagerAutoConfiguration.class,
            JdbcTemplateAutoConfiguration.class,
            FlywayAutoConfiguration.class,
            HibernateJpaAutoConfiguration.class,
            DataJpaRepositoriesAutoConfiguration.class,
            TransactionAutoConfiguration.class
    })
    @Import({
            JpaAuditingConfig.class,
            WalletLedgerService.class
    })
    static class TestConfig {
    }
}
