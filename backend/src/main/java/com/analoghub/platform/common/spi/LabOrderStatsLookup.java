package com.analoghub.platform.common.spi;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Read-only SPI in the shared {@code common} kernel enabling {@code filmlab} (reviews, customer directory,
 * analytics) to query order aggregates from {@code booking} without introducing a module cycle
 * ({@code booking -> filmlab -> booking}).
 */
public interface LabOrderStatsLookup {

    record OrderReviewEligibility(
            UUID orderId,
            UUID labId,
            UUID customerId,
            String status
    ) {}

    record LabCustomerSummary(
            UUID customerId,
            long totalOrders,
            long totalRolls,
            BigDecimal totalSpentVnd,
            Instant lastOrderAt
    ) {}

    record LabDailyOrderMetric(
            LocalDate date,
            long ordersReceived,
            long ordersCompleted,
            long rollsBooked,
            long rollsCompleted,
            long ordersCompletedOnTime,
            BigDecimal grossRevenueVnd
    ) {}

    Optional<OrderReviewEligibility> findOrderForReview(UUID orderId);

    List<LabCustomerSummary> findLabCustomerSummaries(UUID labId);

    List<LabDailyOrderMetric> findLabDailyOrderMetrics(UUID labId, LocalDate fromDate, LocalDate toDate);
}
