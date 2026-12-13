package com.analoghub.platform.labworkflow;

import com.analoghub.platform.aiassistant.event.ScanQualityAnalyzedEvent;
import com.analoghub.platform.common.websocket.StompNotificationPublisher;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.labworkflow.domain.ScanUploadBatch;
import com.analoghub.platform.labworkflow.listener.ScanQualityAlertListener;
import com.analoghub.platform.labworkflow.repository.ScanUploadBatchRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ScanQualityAlertListenerTest {

    @Mock
    private ScanUploadBatchRepository scanUploadBatchRepository;
    @Mock
    private FilmLabFacade filmLabFacade;
    @Mock
    private StompNotificationPublisher stompNotificationPublisher;

    @Test
    @DisplayName("BE-09: ScanQualityAlertListener flags ScanUploadBatch and alerts LAB_OWNER when LAB_SCANNER_DEFECT or score < 75")
    @SuppressWarnings("unchecked")
    void onScanQualityAnalyzed_whenDefectDetected_shouldFlagBatchAndNotifyLabOwner() {
        UUID labId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();
        UUID rollId = UUID.randomUUID();

        ScanUploadBatch batch = new ScanUploadBatch();
        batch.setId(UUID.randomUUID());
        batch.setFilmRollId(rollId);
        batch.setLabId(labId);
        batch.setStatus("COMPLETED");

        when(scanUploadBatchRepository.findByFilmRollIdOrderByCreatedAtDesc(rollId)).thenReturn(List.of(batch));
        when(scanUploadBatchRepository.save(any(ScanUploadBatch.class))).thenAnswer(inv -> inv.getArgument(0));
        when(filmLabFacade.findLabById(labId)).thenReturn(Optional.of(
                new FilmLabFacade.ProvisionedLabInfo(labId, ownerId, "saigon-lab", "Saigon Lab", "ACTIVE")
        ));

        ScanQualityAlertListener listener = new ScanQualityAlertListener(
                scanUploadBatchRepository,
                filmLabFacade,
                stompNotificationPublisher
        );

        ScanQualityAnalyzedEvent event = ScanQualityAnalyzedEvent.builder()
                .eventId(UUID.randomUUID())
                .archiveRollId(rollId)
                .sourceLabId(labId)
                .ownerUserId(UUID.randomUUID())
                .analyzedFramesCount(36)
                .stage2EscalatedFramesCount(8)
                .averageQualityScore(54.2)
                .overallQcStatus("LAB_SCANNER_DEFECT")
                .systematicScannerScratchDetected(true)
                .analyzedAt(Instant.now())
                .build();

        listener.onScanQualityAnalyzed(event);

        assertThat(batch.isQcAlertFlagged()).isTrue();
        assertThat(batch.getQcAlertReason()).contains("LAB_SCANNER_DEFECT");
        assertThat(batch.getQcAverageScore()).isEqualByComparingTo("54.20");
        verify(scanUploadBatchRepository).save(batch);

        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(stompNotificationPublisher).publishUserNotification(eq(ownerId), payloadCaptor.capture());
        assertThat(payloadCaptor.getValue())
                .containsEntry("type", "SCAN_QC_ALERT")
                .containsEntry("labId", labId)
                .containsEntry("systematicScannerScratchDetected", true);
        verify(stompNotificationPublisher).publishLabKanbanUpdate(eq(labId), any());
    }

    @Test
    @DisplayName("BE-09: ScanQualityAlertListener ignores healthy scan batches (score >= 75, GOOD, no systematic scratch)")
    void onScanQualityAnalyzed_whenHealthy_shouldNotFlagOrNotify() {
        ScanQualityAlertListener listener = new ScanQualityAlertListener(
                scanUploadBatchRepository,
                filmLabFacade,
                stompNotificationPublisher
        );

        ScanQualityAnalyzedEvent healthyEvent = ScanQualityAnalyzedEvent.builder()
                .eventId(UUID.randomUUID())
                .archiveRollId(UUID.randomUUID())
                .sourceLabId(UUID.randomUUID())
                .analyzedFramesCount(36)
                .averageQualityScore(91.5)
                .overallQcStatus("GOOD")
                .systematicScannerScratchDetected(false)
                .analyzedAt(Instant.now())
                .build();

        listener.onScanQualityAnalyzed(healthyEvent);

        verify(scanUploadBatchRepository, never()).save(any());
        verify(stompNotificationPublisher, never()).publishUserNotification(any(UUID.class), any());
        verify(stompNotificationPublisher, never()).publishLabKanbanUpdate(any(), any());
    }
}
