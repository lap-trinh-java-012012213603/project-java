package com.analoghub.platform.labworkflow.service;

import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.OrderException;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.analoghub.platform.common.websocket.StompNotificationPublisher;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.labworkflow.domain.FilmRoll;
import com.analoghub.platform.labworkflow.domain.FilmRollStatusLog;
import com.analoghub.platform.labworkflow.dto.FilmRollResponse;
import com.analoghub.platform.labworkflow.dto.UpdateRollStatusRequest;
import com.analoghub.platform.labworkflow.event.FilmRollStatusChangedEvent;
import com.analoghub.platform.labworkflow.event.LabWorkflowEvent;
import com.analoghub.platform.labworkflow.repository.FilmRollRepository;
import com.analoghub.platform.labworkflow.repository.FilmRollStatusLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RollKanbanService {

    private static final Map<String, Set<String>> ALLOWED_TRANSITIONS = Map.of(
            "AWAITING_CHECKIN", Set.of("CHECKED_IN", "CANCELLED"),
            "CHECKED_IN", Set.of("DEVELOPING", "CANCELLED"),
            "DEVELOPING", Set.of("WASHING_DRYING", "SCANNING", "BLANK_ROLL_DETECTED"),
            "WASHING_DRYING", Set.of("SCANNING", "BLANK_ROLL_DETECTED", "COMPLETED"),
            "SCANNING", Set.of("POST_PROCESSING_QC", "BLANK_ROLL_DETECTED"),
            "POST_PROCESSING_QC", Set.of("COMPLETED"),
            "COMPLETED", Set.of("NEGATIVE_RETURNED"),
            "BLANK_ROLL_DETECTED", Set.of("NEGATIVE_RETURNED", "COMPLETED")
    );

    private final FilmRollRepository filmRollRepository;
    private final FilmRollStatusLogRepository statusLogRepository;
    private final FilmLabFacade filmLabFacade;
    private final ApplicationEventPublisher eventPublisher;
    private final StompNotificationPublisher stompPublisher;

    @Transactional
    public FilmRollResponse transitionStatus(UUID labId, UUID rollId, UUID operatorId, UpdateRollStatusRequest request) {
        FilmRoll roll = filmRollRepository.findById(rollId)
                .orElseThrow(() -> ResourceNotFoundException.roll(rollId));

        if (!roll.getLabId().equals(labId)) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED, "Cuộn film này không thuộc Lab của bạn");
        }

        String currentStatus = roll.getStatus();
        String targetStatus = request.targetStatus().trim().toUpperCase();

        if (!ALLOWED_TRANSITIONS.getOrDefault(currentStatus, Set.of()).contains(targetStatus)) {
            throw OrderException.invalidRollTransition(currentStatus, targetStatus);
        }

        OffsetDateTime now = OffsetDateTime.now();
        roll.setStatus(targetStatus);
        if ("CHECKED_IN".equals(targetStatus)) {
            if (roll.getCheckedInAt() == null) {
                roll.setCheckedInAt(now);
            }
            if (roll.getSlaDeadlineAt() == null) {
                int turnaroundHours = filmLabFacade.getEstimatedTurnaroundHours(labId, roll.getProcessType());
                roll.setSlaDeadlineAt(now.plusHours(turnaroundHours));
            }
        }
        if ("COMPLETED".equals(targetStatus)) {
            roll.setCompletedAt(now);
            filmLabFacade.releaseCapacity(labId, roll.getProcessType(), 1);
        }

        FilmRoll saved = filmRollRepository.save(roll);
        FilmRollStatusLog log = new FilmRollStatusLog();
        log.setFilmRollId(saved.getId());
        log.setLabId(labId);
        log.setFromStatus(currentStatus);
        log.setToStatus(targetStatus);
        log.setChangedByUserId(operatorId);
        log.setNote(request.note());
        statusLogRepository.save(log);

        FilmRollResponse response = toDto(saved);

        stompPublisher.publishToTopic("/topic/orders/" + saved.getOrderId() + "/rolls", response);
        stompPublisher.publishToTopic("/topic/labs/" + labId + "/kanban", response);

        eventPublisher.publishEvent(new FilmRollStatusChangedEvent(
                saved.getId(),
                saved.getOrderId(),
                saved.getLabId(),
                saved.getCustomerId(),
                saved.getRollCode(),
                currentStatus,
                targetStatus,
                saved.getSlaDeadlineAt(),
                now
        ));
        eventPublisher.publishEvent(new LabWorkflowEvent(
                saved.getId(),
                saved.getCustomerId(),
                targetStatus
        ));
        return response;
    }

    @Transactional(readOnly = true)
    public List<FilmRollResponse> getLabKanbanRolls(UUID labId) {
        return filmRollRepository.findByLabIdOrderByCheckedInAtAsc(labId).stream()
                .map(this::toDto)
                .toList();
    }

    private FilmRollResponse toDto(FilmRoll r) {
        return new FilmRollResponse(
                r.getId(),
                r.getOrderId(),
                r.getOrderItemId(),
                r.getLabId(),
                r.getCustomerId(),
                r.getRollCode(),
                r.getFilmFormat(),
                r.getProcessType(),
                r.getScanResolution(),
                r.getPushPullStops(),
                r.getStatus(),
                Boolean.TRUE.equals(r.getIsBlankRoll()),
                r.getCheckedInAt(),
                r.getSlaDeadlineAt(),
                Boolean.TRUE.equals(r.getSlaBreachNotified()),
                r.getCompletedAt()
        );
    }
}
