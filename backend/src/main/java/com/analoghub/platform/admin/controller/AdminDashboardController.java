package com.analoghub.platform.admin.controller;

import com.analoghub.platform.admin.dto.AdminDashboardSummaryDto;
import com.analoghub.platform.admin.dto.DisputeStatus;
import com.analoghub.platform.admin.repository.DisputeRepository;
import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.iam.dto.RoleApplicationStatus;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.payment.dto.LedgerReconciliationReportDto;
import com.analoghub.platform.payment.facade.PaymentFacade;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;

@RestController
@RequestMapping("/api/v1/admin/dashboard")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminDashboardController {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final PaymentFacade paymentFacade;
    private final FilmLabFacade filmLabFacade;
    private final IamFacade iamFacade;
    private final DisputeRepository disputeRepository;

    @GetMapping("/summary")
    @RateLimit(keyPrefix = "adm:dashboard:summary", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<AdminDashboardSummaryDto>> getDashboardSummary() {
        YearMonth currentMonth = YearMonth.now(VN_ZONE);
        YearMonth previousMonth = currentMonth.minusMonths(1);

        Instant currentMonthStart = currentMonth.atDay(1).atStartOfDay(VN_ZONE).toInstant();
        Instant nextMonthStart = currentMonth.plusMonths(1).atDay(1).atStartOfDay(VN_ZONE).toInstant();
        Instant prevMonthStart = previousMonth.atDay(1).atStartOfDay(VN_ZONE).toInstant();

        BigDecimal monthlyGmv = paymentFacade.calculateSucceededGmvBetween(currentMonthStart, nextMonthStart);
        BigDecimal previousGmv = paymentFacade.calculateSucceededGmvBetween(prevMonthStart, currentMonthStart);

        BigDecimal growthPercent = BigDecimal.ZERO;
        if (previousGmv != null && previousGmv.compareTo(BigDecimal.ZERO) > 0) {
            growthPercent = monthlyGmv.subtract(previousGmv)
                    .multiply(BigDecimal.valueOf(100))
                    .divide(previousGmv, 1, RoundingMode.HALF_UP);
        } else if (monthlyGmv != null && monthlyGmv.compareTo(BigDecimal.ZERO) > 0) {
            growthPercent = new BigDecimal("100.0");
        }

        int activeLabs = filmLabFacade.getLabsByStatus("ACTIVE").size();
        int pendingLabs = filmLabFacade.getLabsByStatus("PENDING_APPROVAL").size();
        int pendingRoleApps = iamFacade.getRoleApplicationsByStatus(RoleApplicationStatus.PENDING).size();

        BigDecimal escrowHeldVnd = BigDecimal.ZERO;
        try {
            LedgerReconciliationReportDto reconcile = paymentFacade.reconcileLedger();
            if (reconcile != null && reconcile.systemEscrowBalanceVnd() != null) {
                escrowHeldVnd = reconcile.systemEscrowBalanceVnd();
            }
        } catch (UnsupportedOperationException ignored) {
        }

        int openDisputes = (int) disputeRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(d -> !DisputeStatus.isResolvedStatus(d.getStatus()))
                .count();

        int urgentPending = pendingRoleApps + pendingLabs + openDisputes;

        AdminDashboardSummaryDto summary = new AdminDashboardSummaryDto(
                monthlyGmv != null ? monthlyGmv : BigDecimal.ZERO,
                growthPercent,
                activeLabs,
                escrowHeldVnd,
                pendingRoleApps,
                pendingLabs,
                openDisputes,
                urgentPending,
                Instant.now()
        );

        return ResponseEntity.ok(ApiResponse.success("Tổng hợp chỉ số điều hành hệ sinh thái thành công.", summary));
    }
}
