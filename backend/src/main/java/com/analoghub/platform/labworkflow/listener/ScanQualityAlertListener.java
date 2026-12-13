package com.analoghub.platform.labworkflow.listener;

import com.analoghub.platform.common.event.ScanQualityReport;
import com.analoghub.platform.common.websocket.StompNotificationPublisher;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.labworkflow.domain.ScanUploadBatch;
import com.analoghub.platform.labworkflow.repository.ScanUploadBatchRepository;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Consumes {@code ScanQualityAnalyzedEvent} (via the shared {@link ScanQualityReport} contract)
 * to flag {@link ScanUploadBatch} records and alert {@code LAB_OWNER} in real time when
 * systematic scanner defects or low quality scores (&lt; 75) are detected.
 */
@Slf4j
@Component
public class ScanQualityAlertListener {

    public static final double QUALITY_ALERT_THRESHOLD = 75.0;
    private static final Set<String> ALERT_QC_STATUSES = Set.of(
            "LAB_SCANNER_DEFECT",
            "RESCAN_REQUIRED",
            "FAILED",
            "POOR",
            "CRITICAL"
    );

    private final ScanUploadBatchRepository scanUploadBatchRepository;
    private final @Nullable FilmLabFacade filmLabFacade;
    private final @Nullable StompNotificationPublisher stompNotificationPublisher;

    @Autowired
    public ScanQualityAlertListener(
            ScanUploadBatchRepository scanUploadBatchRepository,
            @Nullable FilmLabFacade filmLabFacade,
            @Nullable StompNotificationPublisher stompNotificationPublisher
    ) {
        this.scanUploadBatchRepository = scanUploadBatchRepository;
        this.filmLabFacade = filmLabFacade;
        this.stompNotificationPublisher = stompNotificationPublisher;
    }

    @EventListener
    @Transactional
    public void onScanQualityAnalyzed(ScanQualityReport event) {
        if (event == null || event.sourceLabId() == null) {
            return;
        }

        boolean defectDetected = isAlertCondition(event);
        if (!defectDetected) {
            return;
        }

        String alertReason = buildAlertReason(event);
        BigDecimal roundedScore = BigDecimal.valueOf(event.averageQualityScore())
                .setScale(2, RoundingMode.HALF_UP);

        ScanUploadBatch targetBatch = resolveTargetBatch(event);
        if (targetBatch != null) {
            targetBatch.setQcAlertFlagged(true);
            targetBatch.setQcAlertReason(alertReason);
            targetBatch.setQcAverageScore(roundedScore);
            scanUploadBatchRepository.save(targetBatch);
            log.warn("[ScanQC-Alert] Flagged ScanUploadBatch id={} labId={} score={} reason={}",
                    targetBatch.getId(), event.sourceLabId(), roundedScore, alertReason);
        } else {
            log.warn("[ScanQC-Alert] No ScanUploadBatch found for labId={} archiveRollId={} — still notifying LAB_OWNER.",
                    event.sourceLabId(), event.archiveRollId());
        }

        notifyLabOwnerRealtime(event, targetBatch != null ? targetBatch.getId() : null, alertReason, roundedScore);
    }

    public boolean isAlertCondition(ScanQualityReport event) {
        if (event.systematicScannerScratchDetected()) {
            return true;
        }
        if (event.averageQualityScore() < QUALITY_ALERT_THRESHOLD) {
            return true;
        }
        if (event.overallQcStatus() != null) {
            String upper = event.overallQcStatus().trim().toUpperCase(Locale.ROOT);
            return ALERT_QC_STATUSES.contains(upper) || upper.contains("SCANNER_DEFECT");
        }
        return false;
    }

    private ScanUploadBatch resolveTargetBatch(ScanQualityReport event) {
        if (event.archiveRollId() != null) {
            List<ScanUploadBatch> byRoll = scanUploadBatchRepository.findByFilmRollIdOrderByCreatedAtDesc(event.archiveRollId());
            if (byRoll != null && !byRoll.isEmpty()) {
                return byRoll.getFirst();
            }
        }
        return scanUploadBatchRepository.findFirstByLabIdOrderByCreatedAtDesc(event.sourceLabId()).orElse(null);
    }

    private void notifyLabOwnerRealtime(
            ScanQualityReport event,
            @Nullable UUID batchId,
            String alertReason,
            BigDecimal score
    ) {
        if (stompNotificationPublisher == null) {
            return;
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "SCAN_QC_ALERT");
        payload.put("eventId", event.eventId());
        payload.put("labId", event.sourceLabId());
        payload.put("archiveRollId", event.archiveRollId());
        payload.put("scanBatchId", batchId);
        payload.put("overallQcStatus", event.overallQcStatus());
        payload.put("averageQualityScore", score);
        payload.put("systematicScannerScratchDetected", event.systematicScannerScratchDetected());
        payload.put("reason", alertReason);
        payload.put("analyzedAt", event.analyzedAt() != null ? event.analyzedAt() : Instant.now());

        try {
            stompNotificationPublisher.publishLabKanbanUpdate(event.sourceLabId(), payload);
        } catch (Exception ex) {
            log.debug("[ScanQC-Alert] Could not publish lab kanban alert for labId={}: {}",
                    event.sourceLabId(), ex.getMessage());
        }

        if (filmLabFacade != null) {
            filmLabFacade.findLabById(event.sourceLabId())
                    .map(FilmLabFacade.ProvisionedLabInfo::ownerUserId)
                    .ifPresent(ownerUserId -> {
                        try {
                            stompNotificationPublisher.publishUserNotification(ownerUserId, payload);
                        } catch (Exception ex) {
                            log.debug("[ScanQC-Alert] Could not send user STOMP notification to ownerUserId={}: {}",
                                    ownerUserId, ex.getMessage());
                        }
                    });
        }
    }

    private static String buildAlertReason(ScanQualityReport event) {
        if (event.systematicScannerScratchDetected()) {
            return String.format(
                    "Phát hiện lỗi xước dọc máy scan có hệ thống (LAB_SCANNER_DEFECT), điểm QC trung bình %.1f/100. Vui lòng kiểm tra buồng scan trước khi giao ảnh.",
                    event.averageQualityScore()
            );
        }
        return String.format(
                "Cảnh báo chất lượng ảnh scan thấp (status=%s, điểm QC %.1f/100 < %.0f). Đề nghị Lab kiểm tra lại trước khi mở khóa Kho ảnh.",
                event.overallQcStatus() != null ? event.overallQcStatus() : "LOW_QUALITY",
                event.averageQualityScore(),
                QUALITY_ALERT_THRESHOLD
        );
    }
}
