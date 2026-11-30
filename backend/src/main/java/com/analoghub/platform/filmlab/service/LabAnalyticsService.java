package com.analoghub.platform.filmlab.service;

import com.analoghub.platform.filmlab.domain.LabCapacityRule;
import com.analoghub.platform.filmlab.domain.LabDailyAnalytics;
import com.analoghub.platform.filmlab.repository.LabCapacityRuleRepository;
import com.analoghub.platform.filmlab.repository.LabDailyAnalyticsRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class LabAnalyticsService {

    private final LabCapacityRuleRepository capacityRuleRepository;
    private final LabDailyAnalyticsRepository dailyAnalyticsRepository;

    @Autowired
    public LabAnalyticsService(
            LabCapacityRuleRepository capacityRuleRepository,
            LabDailyAnalyticsRepository dailyAnalyticsRepository
    ) {
        this.capacityRuleRepository = capacityRuleRepository;
        this.dailyAnalyticsRepository = dailyAnalyticsRepository;
    }

    public LabAnalyticsService(LabCapacityRuleRepository capacityRuleRepository) {
        this(capacityRuleRepository, null);
    }

    /**
     * Lấy thống kê phân tích hoạt động hàng ngày của Lab
     */
    @Transactional(readOnly = true)
    public Map<String, Object> getDailyAnalytics(UUID labId, LocalDate targetDate) {
        Map<String, Object> metrics = new HashMap<>();

        Optional<LabCapacityRule> ruleOpt = capacityRuleRepository.findById(labId);
        int maxRolls = ruleOpt.map(LabCapacityRule::getMaxDailyRolls).orElse(0);

        LabDailyAnalytics daily = dailyAnalyticsRepository != null
                ? dailyAnalyticsRepository.findByLabIdAndMetricDate(labId, targetDate).orElse(null)
                : null;

        metrics.put("labId", labId);
        metrics.put("targetDate", targetDate);
        metrics.put("maxDailyCapacity", maxRolls);
        metrics.put("capacityUtilizationRate", 0.0);
        metrics.put("ordersReceived", daily != null ? daily.getOrdersReceived() : 0);
        metrics.put("ordersCompleted", daily != null ? daily.getOrdersCompleted() : 0);
        metrics.put("rollsProcessed", daily != null ? daily.getRollsProcessed() : 0);
        metrics.put("grossRevenueVnd", daily != null ? daily.getGrossRevenueVnd() : BigDecimal.ZERO);
        metrics.put("netRevenueVnd", daily != null ? daily.getNetRevenueVnd() : BigDecimal.ZERO);

        return metrics;
    }

    /**
     * Thống kê công suất hiện tại của Lab
     */
    @Transactional(readOnly = true)
    public double calculateCapacityUtilization(UUID labId, int currentBookedRolls) {
        LabCapacityRule rule = capacityRuleRepository.findById(labId)
                .orElseThrow(() -> new IllegalArgumentException("Lab capacity rule not found for id: " + labId));

        if (rule.getMaxDailyRolls() <= 0) {
            return 0.0;
        }
        return (double) currentBookedRolls / rule.getMaxDailyRolls() * 100.0;
    }

    @Transactional
    public void recordDailyMetrics(UUID labId, BigDecimal orderAmount) {
        if (dailyAnalyticsRepository == null || labId == null) {
            return;
        }
        LocalDate today = LocalDate.now();
        LabDailyAnalytics analytics = dailyAnalyticsRepository
                .findByLabIdAndMetricDate(labId, today)
                .orElseGet(() -> LabDailyAnalytics.builder()
                        .labId(labId)
                        .metricDate(today)
                        .build());

        analytics.setOrdersCompleted(analytics.getOrdersCompleted() + 1);
        if (orderAmount != null && orderAmount.compareTo(BigDecimal.ZERO) > 0) {
            analytics.setGrossRevenueVnd(analytics.getGrossRevenueVnd().add(orderAmount));
        }
        dailyAnalyticsRepository.save(analytics);
    }
}