package com.analoghub.platform.payment.facade;

import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.payment.domain.PaymentTransaction;
import com.analoghub.platform.payment.domain.PaymentTransactionStatus;
import com.analoghub.platform.payment.dto.AdminLedgerEntryDto;
import com.analoghub.platform.payment.dto.EscrowHoldRequest;
import com.analoghub.platform.payment.dto.EscrowSnapshotDto;
import com.analoghub.platform.payment.dto.LedgerReconciliationReportDto;
import com.analoghub.platform.payment.dto.PayoutAdminItemDto;
import com.analoghub.platform.payment.dto.PayoutSettlementDto;
import com.analoghub.platform.payment.repository.PaymentTransactionRepository;
import com.analoghub.platform.payment.service.EscrowHoldService;
import com.analoghub.platform.payment.service.WalletAndPayoutService;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Concrete implementation of {@link PaymentFacade} delegating Escrow operations to {@link EscrowHoldService}
 * and Admin payout/ledger reconciliation operations to {@link WalletAndPayoutService}.
 */
@Service
public class PaymentFacadeImpl implements PaymentFacade {

    private final EscrowHoldService escrowHoldService;
    private final @Nullable WalletAndPayoutService walletAndPayoutService;
    private final @Nullable PaymentTransactionRepository paymentTransactionRepository;

    public PaymentFacadeImpl(EscrowHoldService escrowHoldService) {
        this(escrowHoldService, null, null);
    }

    public PaymentFacadeImpl(
            EscrowHoldService escrowHoldService,
            @Nullable WalletAndPayoutService walletAndPayoutService
    ) {
        this(escrowHoldService, walletAndPayoutService, null);
    }

    @Autowired
    public PaymentFacadeImpl(
            EscrowHoldService escrowHoldService,
            @Nullable WalletAndPayoutService walletAndPayoutService,
            @Nullable PaymentTransactionRepository paymentTransactionRepository
    ) {
        this.escrowHoldService = escrowHoldService;
        this.walletAndPayoutService = walletAndPayoutService;
        this.paymentTransactionRepository = paymentTransactionRepository;
    }

    @Override
    @Transactional
    public UUID hold(EscrowHoldRequest request) {
        return escrowHoldService.hold(request);
    }

    @Override
    @Transactional
    public void release(UUID referenceId, String referenceType) {
        escrowHoldService.release(referenceId, referenceType);
    }

    @Override
    @Transactional
    public void partialRefundBlankRoll(
            UUID orderId,
            UUID rollId,
            UUID customerId,
            BigDecimal refundScanFeeVnd,
            String reason
    ) {
        escrowHoldService.partialRefundBlankRoll(orderId, rollId, customerId, refundScanFeeVnd, reason);
    }

    @Override
    @Transactional
    public void fullRefund(UUID referenceId, String referenceType, String reason) {
        escrowHoldService.fullRefund(referenceId, referenceType, reason);
    }

    @Override
    @Transactional
    public void freezeForDispute(UUID referenceId, String referenceType, UUID disputeId) {
        escrowHoldService.freezeForDispute(referenceId, referenceType, disputeId);
    }

    @Override
    @Transactional
    public void resolveDisputeSplit(
            UUID referenceId,
            String referenceType,
            BigDecimal refundToBuyerVnd,
            BigDecimal releaseToSellerVnd
    ) {
        escrowHoldService.resolveDisputeSplit(referenceId, referenceType, refundToBuyerVnd, releaseToSellerVnd);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<EscrowSnapshotDto> getEscrowSnapshot(UUID referenceId, String referenceType) {
        return escrowHoldService.getEscrowSnapshot(referenceId, referenceType);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<PayoutAdminItemDto> queryPayoutRequests(
            String status,
            UUID requesterUserId,
            int page,
            int size
    ) {
        return requireWalletAndPayoutService().queryPayoutRequests(status, requesterUserId, page, size);
    }

    @Override
    @Transactional
    public PayoutSettlementDto completePayoutRequest(
            UUID payoutId,
            UUID adminUserId,
            String bankTransferRef,
            String reviewNote
    ) {
        return requireWalletAndPayoutService().completePayoutRequest(payoutId, adminUserId, bankTransferRef, reviewNote);
    }

    @Override
    @Transactional
    public PayoutSettlementDto rejectPayoutRequest(
            UUID payoutId,
            UUID adminUserId,
            String reviewNote
    ) {
        return requireWalletAndPayoutService().rejectPayoutRequest(payoutId, adminUserId, reviewNote);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminLedgerEntryDto> queryLedgerEntries(
            UUID walletId,
            UUID ownerUserId,
            UUID journalGroupId,
            String entryDirection,
            String entryType,
            Instant fromTime,
            Instant toTime,
            int page,
            int size
    ) {
        return requireWalletAndPayoutService().queryLedgerEntries(
                walletId,
                ownerUserId,
                journalGroupId,
                entryDirection,
                entryType,
                fromTime,
                toTime,
                page,
                size
        );
    }

    @Override
    @Transactional(readOnly = true)
    public LedgerReconciliationReportDto reconcileLedger() {
        return requireWalletAndPayoutService().reconcileLedger();
    }

    @Override
    @Transactional(readOnly = true)
    public BigDecimal calculateSucceededGmvBetween(Instant fromInclusive, Instant toExclusive) {
        if (paymentTransactionRepository == null) {
            return BigDecimal.ZERO;
        }
        return paymentTransactionRepository.findAll().stream()
                .filter(t -> t.getStatus() == PaymentTransactionStatus.SUCCEEDED)
                .filter(t -> t.getPaymentPurpose() != null && !"WALLET_TOPUP".equals(t.getPaymentPurpose().name()))
                .filter(t -> {
                    Instant ts = t.getPaidAt() != null ? t.getPaidAt() : t.getCreatedAt();
                    if (ts == null) {
                        return false;
                    }
                    boolean afterStart = fromInclusive == null || !ts.isBefore(fromInclusive);
                    boolean beforeEnd = toExclusive == null || ts.isBefore(toExclusive);
                    return afterStart && beforeEnd;
                })
                .map(PaymentTransaction::getAmountVnd)
                .filter(java.util.Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private WalletAndPayoutService requireWalletAndPayoutService() {
        if (walletAndPayoutService == null) {
            throw new IllegalStateException("WalletAndPayoutService is required for payout and ledger operations");
        }
        return walletAndPayoutService;
    }
}
