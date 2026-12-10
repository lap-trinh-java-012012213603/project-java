package com.analoghub.platform.admin.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record AdminDashboardSummaryDto(
        BigDecimal monthlyGmvVnd,
        BigDecimal gmvGrowthPercent,
        int activeLabsCount,
        BigDecimal escrowHeldVnd,
        int pendingRoleApplicationsCount,
        int pendingLabsCount,
        int openDisputesCount,
        int urgentPendingCount,
        Instant generatedAt
) {
}
