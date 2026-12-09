package com.analoghub.platform.filmlab.service;

import com.analoghub.platform.common.spi.LabOrderStatsLookup;
import com.analoghub.platform.filmlab.domain.LabCapacityRule;
import com.analoghub.platform.filmlab.domain.LabDailyAnalytics;
import com.analoghub.platform.filmlab.dto.LabAnalyticsResponse;
import com.analoghub.platform.filmlab.repository.LabCapacityRuleRepository;
import com.analoghub.platform.filmlab.repository.LabDailyAnalyticsRepository;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class LabAnalyticsService {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter MONTH_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM");

    private final LabCapacityRuleRepository capacityRuleRepository;
    private final @Nullable LabDailyAnalyticsRepository dailyAnalyticsRepository;
    private final @Nullable LabOrderStatsLookup labOrderStatsLookup;

    @Autowired
    public LabAnalyticsService(
            LabCapacityRuleRepository capacityRuleRepository,
            @Nullable LabDailyAnalyticsRepository dailyAnalyticsRepository,
            @Nullable LabOrderStatsLookup labOrderStatsLookup
    ) {
        this.capacityRuleRepository = capacityRuleRepository;
        this.dailyAnalyticsRepository = dailyAnalyticsRepository;
        this.labOrderStatsLookup = labOrderStatsLookup;
    }

    public LabAnalyticsService(
            LabCapacityRuleRepository capacityRuleRepository,
            @Nullable LabDailyAnalyticsRepository dailyAnalyticsRepository
    ) {
        this(capacityRuleRepository, dailyAnalyticsRepository, null);
    }

    public LabAnalyticsService(LabCapacityRuleRepository capacityRuleRepository) {
        this(capacityRuleRepository, null, null);
    }

    /**
     * Báo cáo phân tích hoạt động tổng hợp của Lab trong khoảng {@code days} ngày gần nhất (7 hoặc 30 ngày).
     */
    @Transactional(readOnly = true)
    public LabAnalyticsResponse getAnalyticsReport(UUID labId, int days) {
        int safeDays = Math.min(365, Math.max(1, days));
        LocalDate toDate = LocalDate.now(VN_ZONE);
        LocalDate fromDate = toDate.minusDays(safeDays - 1L);

        List<LabCapacityRule> rules = capacityRuleRepository.findByLabId(labId);
        int maxDailyRolls = rules != null
                ? rules.stream().mapToInt(r -> Math.max(0, r.getMaxDailyRolls())).sum()
                : 0;
        int currentQueuedRolls = rules != null
                ? rules.stream().mapToInt(r -> Math.max(0, r.getCurrentQueuedRolls())).sum()
                : 0;

        Map<LocalDate, LabDailyAnalytics> storedByDate = new HashMap<>();
        if (dailyAnalyticsRepository != null) {
            List<LabDailyAnalytics> stored = dailyAnalyticsRepository
                    .findByLabIdAndMetricDateBetweenOrderByMetricDateAsc(labId, fromDate, toDate);
            if (stored != null) {
                for (LabDailyAnalytics row : stored) {
                    if (row != null && row.getMetricDate() != null) {
                        storedByDate.put(row.getMetricDate(), row);
                    }
                }
            }
        }

        Map<LocalDate, LabOrderStatsLookup.LabDailyOrderMetric> liveByDate = new HashMap<>();
        if (labOrderStatsLookup != null) {
            List<LabOrderStatsLookup.LabDailyOrderMetric> live =
                    labOrderStatsLookup.findLabDailyOrderMetrics(labId, fromDate, toDate);
            if (live != null) {
                for (LabOrderStatsLookup.LabDailyOrderMetric m : live) {
                    if (m != null && m.date() != null) {
                        liveByDate.put(m.date(), m);
                    }
                }
            }
        }

        long totalOrdersReceived = 0;
        long totalOrdersCompleted = 0;
        long totalRollsBooked = 0;
        long totalRollsProcessed = 0;
        long totalSlaEvaluated = 0;
        long totalSlaOnTime = 0;
        BigDecimal totalGrossRevenue = BigDecimal.ZERO;
        BigDecimal totalNetRevenue = BigDecimal.ZERO;

        List<LabAnalyticsResponse.DailyMetricPoint> dailySeries = new ArrayList<>(safeDays);
        Map<String, MonthlyAccumulator> monthlyMap = new LinkedHashMap<>();

        for (LocalDate d = fromDate; !d.isAfter(toDate); d = d.plusDays(1)) {
            LabDailyAnalytics stored = storedByDate.get(d);
            LabOrderStatsLookup.LabDailyOrderMetric live = liveByDate.get(d);

            long ordersReceived = Math.max(
                    stored != null ? stored.getOrdersReceived() : 0L,
                    live != null ? live.ordersReceived() : 0L
            );
            long ordersCompleted = Math.max(
                    stored != null ? stored.getOrdersCompleted() : 0L,
                    live != null ? live.ordersCompleted() : 0L
            );
            long rollsBooked = Math.max(
                    stored != null ? stored.getRollsProcessed() : 0L,
                    live != null ? live.rollsBooked() : 0L
            );
            long rollsProcessed = Math.max(
                    stored != null ? stored.getRollsProcessed() : 0L,
                    live != null ? live.rollsCompleted() : 0L
            );

            BigDecimal storedGross = stored != null && stored.getGrossRevenueVnd() != null
                    ? stored.getGrossRevenueVnd() : BigDecimal.ZERO;
            BigDecimal liveGross = live != null && live.grossRevenueVnd() != null
                    ? live.grossRevenueVnd() : BigDecimal.ZERO;
            BigDecimal grossRevenue = storedGross.max(liveGross);

            BigDecimal storedNet = stored != null && stored.getNetRevenueVnd() != null
                    ? stored.getNetRevenueVnd() : BigDecimal.ZERO;
            BigDecimal netRevenue = storedNet.compareTo(BigDecimal.ZERO) > 0 ? storedNet : grossRevenue;

            double dayUtilization = calculateRate(rollsBooked, maxDailyRolls);

            long daySlaTotal;
            long daySlaOnTime;
            if (live != null && live.ordersCompleted() > 0) {
                daySlaTotal = live.ordersCompleted();
                daySlaOnTime = live.ordersCompletedOnTime();
            } else if (stored != null && stored.getRollsProcessed() > 0) {
                daySlaTotal = stored.getRollsProcessed();
                daySlaOnTime = Math.max(0L, stored.getRollsProcessed() - stored.getRollsSlaBreached());
            } else {
                daySlaTotal = 0;
                daySlaOnTime = 0;
            }
            double daySlaRate = daySlaTotal > 0 ? calculateRate(daySlaOnTime, daySlaTotal) : 100.0;

            totalOrdersReceived += ordersReceived;
            totalOrdersCompleted += ordersCompleted;
            totalRollsBooked += rollsBooked;
            totalRollsProcessed += rollsProcessed;
            totalSlaEvaluated += daySlaTotal;
            totalSlaOnTime += daySlaOnTime;
            totalGrossRevenue = totalGrossRevenue.add(grossRevenue);
            totalNetRevenue = totalNetRevenue.add(netRevenue);

            dailySeries.add(new LabAnalyticsResponse.DailyMetricPoint(
                    d,
                    ordersReceived,
                    ordersCompleted,
                    rollsBooked,
                    rollsProcessed,
                    dayUtilization,
                    daySlaRate,
                    grossRevenue,
                    netRevenue
            ));

            String monthKey = d.format(MONTH_FORMAT);
            MonthlyAccumulator monthly = monthlyMap.computeIfAbsent(monthKey, k -> new MonthlyAccumulator());
            monthly.ordersCompleted += ordersCompleted;
            monthly.rollsProcessed += rollsProcessed;
            monthly.grossRevenueVnd = monthly.grossRevenueVnd.add(grossRevenue);
            monthly.netRevenueVnd = monthly.netRevenueVnd.add(netRevenue);
        }

        double overallUtilization = maxDailyRolls > 0
                ? calculateRate(
                        currentQueuedRolls > 0 ? currentQueuedRolls : Math.round((double) totalRollsBooked / safeDays),
                        maxDailyRolls
                )
                : 0.0;
        double overallSlaOnTimeRate = totalSlaEvaluated > 0
                ? calculateRate(totalSlaOnTime, totalSlaEvaluated)
                : 100.0;

        List<LabAnalyticsResponse.MonthlyRevenuePoint> monthlySeries = monthlyMap.entrySet().stream()
                .map(e -> new LabAnalyticsResponse.MonthlyRevenuePoint(
                        e.getKey(),
                        e.getValue().ordersCompleted,
                        e.getValue().rollsProcessed,
                        e.getValue().grossRevenueVnd,
                        e.getValue().netRevenueVnd
                ))
                .toList();

        return new LabAnalyticsResponse(
                labId,
                safeDays,
                fromDate,
                toDate,
                totalOrdersReceived,
                totalOrdersCompleted,
                totalRollsProcessed,
                maxDailyRolls,
                currentQueuedRolls,
                overallUtilization,
                overallSlaOnTimeRate,
                totalGrossRevenue,
                totalNetRevenue,
                dailySeries,
                monthlySeries
        );
    }

    /**
     * Lấy thống kê phân tích hoạt động hàng ngày của Lab.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> getDailyAnalytics(UUID labId, LocalDate targetDate) {
        LocalDate effectiveDate = targetDate != null ? targetDate : LocalDate.now(VN_ZONE);
        List<LabCapacityRule> rules = capacityRuleRepository.findByLabId(labId);
        int maxRolls = rules != null
                ? rules.stream().mapToInt(r -> Math.max(0, r.getMaxDailyRolls())).sum()
                : 0;
        int queuedRolls = rules != null
                ? rules.stream().mapToInt(r -> Math.max(0, r.getCurrentQueuedRolls())).sum()
                : 0;

        LabDailyAnalytics daily = dailyAnalyticsRepository != null
                ? dailyAnalyticsRepository.findByLabIdAndMetricDate(labId, effectiveDate).orElse(null)
                : null;

        LabOrderStatsLookup.LabDailyOrderMetric live = null;
        if (labOrderStatsLookup != null) {
            List<LabOrderStatsLookup.LabDailyOrderMetric> metrics =
                    labOrderStatsLookup.findLabDailyOrderMetrics(labId, effectiveDate, effectiveDate);
            if (metrics != null && !metrics.isEmpty()) {
                live = metrics.get(0);
            }
        }

        long ordersReceived = Math.max(daily != null ? daily.getOrdersReceived() : 0L, live != null ? live.ordersReceived() : 0L);
        long ordersCompleted = Math.max(daily != null ? daily.getOrdersCompleted() : 0L, live != null ? live.ordersCompleted() : 0L);
        long rollsProcessed = Math.max(daily != null ? daily.getRollsProcessed() : 0L, live != null ? live.rollsCompleted() : 0L);
        long bookedRolls = Math.max(queuedRolls, live != null ? live.rollsBooked() : rollsProcessed);

        BigDecimal grossRevenue = (daily != null && daily.getGrossRevenueVnd() != null ? daily.getGrossRevenueVnd() : BigDecimal.ZERO)
                .max(live != null && live.grossRevenueVnd() != null ? live.grossRevenueVnd() : BigDecimal.ZERO);
        BigDecimal netRevenue = (daily != null && daily.getNetRevenueVnd() != null && daily.getNetRevenueVnd().compareTo(BigDecimal.ZERO) > 0)
                ? daily.getNetRevenueVnd()
                : grossRevenue;

        Map<String, Object> metrics = new HashMap<>();
        metrics.put("labId", labId);
        metrics.put("targetDate", effectiveDate);
        metrics.put("maxDailyCapacity", maxRolls);
        metrics.put("bookedRolls", bookedRolls);
        metrics.put("capacityUtilizationRate", calculateRate(bookedRolls, maxRolls));
        metrics.put("ordersReceived", ordersReceived);
        metrics.put("ordersCompleted", ordersCompleted);
        metrics.put("rollsProcessed", rollsProcessed);
        metrics.put("grossRevenueVnd", grossRevenue);
        metrics.put("netRevenueVnd", netRevenue);
        return metrics;
    }

    /**
     * Thống kê tỷ lệ sử dụng công suất hiện tại của Lab ({@code bookedRolls / maxDailyRolls * 100}).
     */
    @Transactional(readOnly = true)
    public double calculateCapacityUtilization(UUID labId, int currentBookedRolls) {
        List<LabCapacityRule> rules = capacityRuleRepository.findByLabId(labId);
        if (rules == null || rules.isEmpty()) {
            throw new IllegalArgumentException("Lab capacity rule not found for labId: " + labId);
        }
        int totalMaxRolls = rules.stream().mapToInt(r -> Math.max(0, r.getMaxDailyRolls())).sum();
        if (totalMaxRolls <= 0) {
            return 0.0;
        }
        return calculateRate(currentBookedRolls, totalMaxRolls);
    }

    @Transactional
    public void recordDailyMetrics(UUID labId, BigDecimal orderAmount) {
        recordDailyMetrics(labId, 0, orderAmount);
    }

    @Transactional
    public void recordDailyMetrics(UUID labId, int rollsCount, BigDecimal orderAmount) {
        if (dailyAnalyticsRepository == null || labId == null) {
            return;
        }
        LocalDate today = LocalDate.now(VN_ZONE);
        LabDailyAnalytics analytics = dailyAnalyticsRepository
                .findByLabIdAndMetricDate(labId, today)
                .orElseGet(() -> LabDailyAnalytics.builder()
                        .labId(labId)
                        .metricDate(today)
                        .build());

        analytics.setOrdersReceived(analytics.getOrdersReceived() + 1);
        analytics.setOrdersCompleted(analytics.getOrdersCompleted() + 1);
        if (rollsCount > 0) {
            analytics.setRollsProcessed(analytics.getRollsProcessed() + rollsCount);
        }
        if (orderAmount != null && orderAmount.compareTo(BigDecimal.ZERO) > 0) {
            analytics.setGrossRevenueVnd(analytics.getGrossRevenueVnd().add(orderAmount));
        }
        dailyAnalyticsRepository.save(analytics);
    }

    private static double calculateRate(long numerator, long denominator) {
        if (denominator <= 0 || numerator <= 0) {
            return 0.0;
        }
        return BigDecimal.valueOf((double) numerator * 100.0 / denominator)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
    }

    private static final class MonthlyAccumulator {
        long ordersCompleted = 0;
        long rollsProcessed = 0;
        BigDecimal grossRevenueVnd = BigDecimal.ZERO;
        BigDecimal netRevenueVnd = BigDecimal.ZERO;
    }
}
