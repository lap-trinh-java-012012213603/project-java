package com.analoghub.platform.booking.facade;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.common.spi.LabOrderStatsLookup;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Pure read-only leaf service implementing {@link LabOrderStatsLookup} directly over
 * {@link LabOrderRepository} (with zero dependency on {@code LabOrderService} or {@code FilmLabFacade})
 * to prevent Spring runtime circular bean references.
 */
@Service
@RequiredArgsConstructor
public class LabOrderStatsLookupImpl implements LabOrderStatsLookup {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> EXCLUDED_REVENUE_STATUSES = Set.of("CANCELLED", "REFUNDED");
    private static final Set<String> COMPLETED_STATUSES = Set.of("SCAN_DELIVERED", "RETURNING_NEGATIVE", "COMPLETED");

    private final LabOrderRepository labOrderRepository;

    @Override
    @Transactional(readOnly = true)
    public Optional<OrderReviewEligibility> findOrderForReview(UUID orderId) {
        if (orderId == null) {
            return Optional.empty();
        }
        return labOrderRepository.findById(orderId)
                .map(o -> new OrderReviewEligibility(o.getId(), o.getLabId(), o.getCustomerId(), o.getStatus()));
    }

    @Override
    @Transactional(readOnly = true)
    public List<LabCustomerSummary> findLabCustomerSummaries(UUID labId) {
        if (labId == null) {
            return List.of();
        }
        List<LabOrder> orders = labOrderRepository.findByLabIdOrderByCreatedAtDesc(labId);
        if (orders == null || orders.isEmpty()) {
            return List.of();
        }

        Map<UUID, CustomerAccumulator> grouped = new LinkedHashMap<>();
        for (LabOrder order : orders) {
            if (order == null || order.getCustomerId() == null) {
                continue;
            }
            if (order.getStatus() != null && EXCLUDED_REVENUE_STATUSES.contains(order.getStatus().toUpperCase())) {
                continue;
            }
            CustomerAccumulator acc = grouped.computeIfAbsent(order.getCustomerId(), id -> new CustomerAccumulator());
            acc.totalOrders++;
            acc.totalRolls += Math.max(0, order.getTotalRolls());
            if (order.getTotalAmountVnd() != null) {
                acc.totalSpentVnd = acc.totalSpentVnd.add(order.getTotalAmountVnd());
            }
            Instant orderTime = order.getCreatedAt();
            if (orderTime != null && (acc.lastOrderAt == null || orderTime.isAfter(acc.lastOrderAt))) {
                acc.lastOrderAt = orderTime;
            }
        }

        return grouped.entrySet().stream()
                .map(e -> new LabCustomerSummary(
                        e.getKey(),
                        e.getValue().totalOrders,
                        e.getValue().totalRolls,
                        e.getValue().totalSpentVnd,
                        e.getValue().lastOrderAt
                ))
                .sorted(Comparator.comparing(
                        LabCustomerSummary::lastOrderAt,
                        Comparator.nullsLast(Comparator.reverseOrder())
                ))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<LabDailyOrderMetric> findLabDailyOrderMetrics(UUID labId, LocalDate fromDate, LocalDate toDate) {
        if (labId == null || fromDate == null || toDate == null) {
            return List.of();
        }
        Instant fromInstant = fromDate.atStartOfDay(VN_ZONE).toInstant();
        Instant toInstant = toDate.plusDays(1).atStartOfDay(VN_ZONE).toInstant().minusNanos(1);

        List<LabOrder> orders = labOrderRepository.findByLabIdAndCreatedAtBetweenOrderByCreatedAtAsc(
                labId, fromInstant, toInstant
        );
        if (orders == null || orders.isEmpty()) {
            return List.of();
        }

        Map<LocalDate, DailyAccumulator> byDate = new LinkedHashMap<>();
        for (LabOrder order : orders) {
            if (order == null || order.getCreatedAt() == null) {
                continue;
            }
            String status = order.getStatus() != null ? order.getStatus().toUpperCase() : "";
            if (EXCLUDED_REVENUE_STATUSES.contains(status)) {
                continue;
            }

            LocalDate date = LocalDate.ofInstant(order.getCreatedAt(), VN_ZONE);
            DailyAccumulator acc = byDate.computeIfAbsent(date, d -> new DailyAccumulator());
            acc.ordersReceived++;
            acc.rollsBooked += Math.max(0, order.getTotalRolls());

            boolean paidOrCompleted = !"PENDING_PAYMENT".equals(status);
            if (paidOrCompleted && order.getTotalAmountVnd() != null) {
                acc.grossRevenueVnd = acc.grossRevenueVnd.add(order.getTotalAmountVnd());
            }

            if (COMPLETED_STATUSES.contains(status)) {
                acc.ordersCompleted++;
                acc.rollsCompleted += Math.max(0, order.getTotalRolls());
                Instant completedTime = order.getUpdatedAt() != null ? order.getUpdatedAt() : order.getCreatedAt();
                Instant slaDeadline = order.getEstimatedCompletionAt();
                if (slaDeadline == null || !completedTime.isAfter(slaDeadline)) {
                    acc.ordersCompletedOnTime++;
                }
            }
        }

        return byDate.entrySet().stream()
                .map(e -> new LabDailyOrderMetric(
                        e.getKey(),
                        e.getValue().ordersReceived,
                        e.getValue().ordersCompleted,
                        e.getValue().rollsBooked,
                        e.getValue().rollsCompleted,
                        e.getValue().ordersCompletedOnTime,
                        e.getValue().grossRevenueVnd
                ))
                .toList();
    }

    private static final class CustomerAccumulator {
        long totalOrders = 0;
        long totalRolls = 0;
        BigDecimal totalSpentVnd = BigDecimal.ZERO;
        Instant lastOrderAt = null;
    }

    private static final class DailyAccumulator {
        long ordersReceived = 0;
        long ordersCompleted = 0;
        long rollsBooked = 0;
        long rollsCompleted = 0;
        long ordersCompletedOnTime = 0;
        BigDecimal grossRevenueVnd = BigDecimal.ZERO;
    }
}
