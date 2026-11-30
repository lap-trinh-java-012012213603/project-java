package com.analoghub.platform.filmlab.listener;

import com.analoghub.platform.filmlab.domain.Lab;
import com.analoghub.platform.filmlab.domain.LabDailyAnalytics;
import com.analoghub.platform.filmlab.repository.LabDailyAnalyticsRepository;
import com.analoghub.platform.filmlab.repository.LabRepository;
import com.analoghub.platform.payment.event.EscrowReleasedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Component
@RequiredArgsConstructor
public class LabEscrowAnalyticsListener {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final LabRepository labRepository;
    private final LabDailyAnalyticsRepository labDailyAnalyticsRepository;

    // Idempotency guard theo escrowId để tránh cộng dồn trùng khi event được phát lại
    private final Set<UUID> processedEscrowIds = ConcurrentHashMap.newKeySet();

    @EventListener
    @Transactional
    public void onEscrowReleased(EscrowReleasedEvent event) {
        if (event == null || event.escrowId() == null || event.payeeUserId() == null) {
            return;
        }
        if (event.referenceType() != null && !"LAB_ORDER".equalsIgnoreCase(event.referenceType())) {
            return;
        }

        // Kiểm tra idempotent theo escrowId
        if (!processedEscrowIds.add(event.escrowId())) {
            log.debug("Bỏ qua EscrowReleasedEvent trùng lặp cho escrowId={}", event.escrowId());
            return;
        }

        BigDecimal netAmount = event.netVnd() != null ? event.netVnd() : BigDecimal.ZERO;
        if (netAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        Lab lab = labRepository.findFirstByOwnerUserId(event.payeeUserId()).orElse(null);
        if (lab == null) {
            log.warn("Không tìm thấy Lab tương ứng với payeeUserId={} cho escrowId={}",
                    event.payeeUserId(), event.escrowId());
            return;
        }

        Instant occurredAt = event.occurredAt() != null ? event.occurredAt() : Instant.now();
        LocalDate metricDate = LocalDate.ofInstant(occurredAt, VN_ZONE);

        LabDailyAnalytics analytics = labDailyAnalyticsRepository
                .findByLabIdAndMetricDate(lab.getId(), metricDate)
                .orElseGet(() -> LabDailyAnalytics.builder()
                        .labId(lab.getId())
                        .metricDate(metricDate)
                        .build());

        analytics.setGrossRevenueVnd(analytics.getGrossRevenueVnd().add(netAmount));
        analytics.setNetRevenueVnd(analytics.getNetRevenueVnd().add(netAmount));

        labDailyAnalyticsRepository.save(analytics);

        log.info("Đã cộng dồn doanh thu Escrow (escrowId={}, amount={} VND) vào lab_daily_analytics cho labId={} ngày {}",
                event.escrowId(), netAmount, lab.getId(), metricDate);
    }
}