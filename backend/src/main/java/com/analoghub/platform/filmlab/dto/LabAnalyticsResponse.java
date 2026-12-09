package com.analoghub.platform.filmlab.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record LabAnalyticsResponse(
        UUID labId,
        int days,
        LocalDate fromDate,
        LocalDate toDate,
        long totalOrdersReceived,
        long totalOrdersCompleted,
        long totalRollsProcessed,
        int maxDailyRolls,
        int currentQueuedRolls,
        double capacityUtilizationRate,
        double slaOnTimeRate,
        BigDecimal totalGrossRevenueVnd,
        BigDecimal totalNetRevenueVnd,
        List<DailyMetricPoint> dailySeries,
        List<MonthlyRevenuePoint> monthlyRevenue
) {
    public record DailyMetricPoint(
            LocalDate date,
            long ordersReceived,
            long ordersCompleted,
            long rollsBooked,
            long rollsProcessed,
            double capacityUtilizationRate,
            double slaOnTimeRate,
            BigDecimal grossRevenueVnd,
            BigDecimal netRevenueVnd
    ) {}

    public record MonthlyRevenuePoint(
            String month,
            long ordersCompleted,
            long rollsProcessed,
            BigDecimal grossRevenueVnd,
            BigDecimal netRevenueVnd
    ) {}
}
