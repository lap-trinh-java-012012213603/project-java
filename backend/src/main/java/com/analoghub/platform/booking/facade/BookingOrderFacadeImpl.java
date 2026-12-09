package com.analoghub.platform.booking.facade;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.domain.LabOrderItem;
import com.analoghub.platform.booking.dto.LabOrderResponse;
import com.analoghub.platform.booking.repository.LabOrderItemRepository;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.booking.service.LabOrderService;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.analoghub.platform.common.spi.LabOrderStatsLookup;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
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

@Service
public class BookingOrderFacadeImpl implements BookingOrderFacade, LabOrderStatsLookup {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> EXCLUDED_REVENUE_STATUSES = Set.of("CANCELLED", "REFUNDED");
    private static final Set<String> COMPLETED_STATUSES = Set.of("SCAN_DELIVERED", "RETURNING_NEGATIVE", "COMPLETED");

    private final LabOrderService labOrderService;
    private final LabOrderItemRepository orderItemRepository;
    private final @Nullable LabOrderRepository labOrderRepository;

    public BookingOrderFacadeImpl(
            LabOrderService labOrderService,
            LabOrderItemRepository orderItemRepository
    ) {
        this(labOrderService, orderItemRepository, null);
    }

    @Autowired
    public BookingOrderFacadeImpl(
            LabOrderService labOrderService,
            LabOrderItemRepository orderItemRepository,
            @Nullable LabOrderRepository labOrderRepository
    ) {
        this.labOrderService = labOrderService;
        this.orderItemRepository = orderItemRepository;
        this.labOrderRepository = labOrderRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public LabOrderResponse getOrderDetails(UUID orderId) {
        return labOrderService.getOrderById(orderId);
    }

    @Override
    @Transactional(readOnly = true)
    public BigDecimal getUnitPriceForOrderItem(UUID orderItemId) {
        return orderItemRepository.findById(orderItemId)
                .map(LabOrderItem::getUnitPriceSnapshotVnd)
                .orElseThrow(() -> new ResourceNotFoundException("Order Item", orderItemId));
    }

    @Override
    @Transactional
    public void updateOrderStatus(UUID orderId, String newStatus) {
        labOrderService.transitionOrderStatus(orderId, newStatus);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<OrderReviewEligibility> findOrderForReview(UUID orderId) {
        if (orderId == null || labOrderRepository == null) {
            return Optional.empty();
        }
        return labOrderRepository.findById(orderId)
                .map(o -> new OrderReviewEligibility(o.getId(), o.getLabId(), o.getCustomerId(), o.getStatus()));
    }

    @Override
    @Transactional(readOnly = true)
    public List<LabCustomerSummary> findLabCustomerSummaries(UUID labId) {
        if (labId == null || labOrderRepository == null) {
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
        if (labId == null || labOrderRepository == null || fromDate == null || toDate == null) {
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
