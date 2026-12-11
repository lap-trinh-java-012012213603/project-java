package com.analoghub.platform.common.outbox;

import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.modulith.events.EventPublication;
import org.springframework.modulith.events.IncompleteEventPublications;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
public class OutboxDeadLetterService {

    private final OutboxDeadLetterRepository deadLetterRepository;
    private final IncompleteEventPublications incompleteEventPublications;
    private final @Nullable JdbcTemplate jdbcTemplate;
    private final @Nullable ObjectMapper objectMapper;

    public OutboxDeadLetterService(
            OutboxDeadLetterRepository deadLetterRepository,
            IncompleteEventPublications incompleteEventPublications
    ) {
        this(deadLetterRepository, incompleteEventPublications, null, null);
    }

    @Autowired
    public OutboxDeadLetterService(
            OutboxDeadLetterRepository deadLetterRepository,
            IncompleteEventPublications incompleteEventPublications,
            @Nullable JdbcTemplate jdbcTemplate,
            @Nullable ObjectMapper objectMapper
    ) {
        this.deadLetterRepository = deadLetterRepository;
        this.incompleteEventPublications = incompleteEventPublications;
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public OutboxDeadLetterDto recordDeadLetter(EventPublication publication, String failureReason) {
        if (publication == null || publication.getIdentifier() == null) {
            throw new IllegalArgumentException("EventPublication with non-null identifier is required");
        }

        UUID publicationId = publication.getIdentifier();
        Optional<OutboxDeadLetter> existingOpt = deadLetterRepository.findByPublicationId(publicationId);
        if (existingOpt.isPresent()) {
            OutboxDeadLetter existing = existingOpt.get();
            if (OutboxDeadLetter.STATUS_DEAD.equalsIgnoreCase(existing.getStatus())) {
                if (publication.getCompletionAttempts() > existing.getRetryCount()) {
                    existing.setRetryCount(publication.getCompletionAttempts());
                    existing = deadLetterRepository.save(existing);
                }
                return OutboxDeadLetterDto.from(existing);
            }
            existing.setStatus(OutboxDeadLetter.STATUS_DEAD);
            existing.setRetryCount(publication.getCompletionAttempts());
            existing.setFailureReason(failureReason);
            existing.setReplayedAt(null);
            OutboxDeadLetter saved = deadLetterRepository.save(existing);
            log.error("[OutboxDLQ] Re-queued publicationId={} eventType={} attempts={} back to DEAD status",
                    publicationId, saved.getEventType(), saved.getRetryCount());
            return OutboxDeadLetterDto.from(saved);
        }

        PublicationRowSnapshot dbRow = queryPublicationRowSnapshot(publicationId);
        String eventType = dbRow != null && dbRow.eventType() != null
                ? dbRow.eventType()
                : resolveEventType(publication);
        String listenerId = dbRow != null && dbRow.listenerId() != null
                ? dbRow.listenerId()
                : resolveListenerId(publication);
        String serializedEvent = dbRow != null && dbRow.serializedEvent() != null
                ? dbRow.serializedEvent()
                : serializeEventPayload(publication.getEvent());

        OutboxDeadLetter deadLetter = OutboxDeadLetter.builder()
                .id(UUID.randomUUID())
                .publicationId(publicationId)
                .eventType(eventType)
                .listenerId(listenerId)
                .serializedEvent(serializedEvent)
                .failureReason(failureReason)
                .retryCount(publication.getCompletionAttempts())
                .status(OutboxDeadLetter.STATUS_DEAD)
                .createdAt(Instant.now())
                .build();

        OutboxDeadLetter saved = deadLetterRepository.save(deadLetter);
        log.error(
                "[OutboxDLQ] Moved exhausted outbox publicationId={} eventType={} listenerId={} attempts={} to outbox_dead_letters (dlqId={})",
                publicationId,
                eventType,
                listenerId,
                publication.getCompletionAttempts(),
                saved.getId()
        );
        return OutboxDeadLetterDto.from(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<OutboxDeadLetterDto> listDeadLetters(@Nullable String status, int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Tham số phân trang Outbox DLQ không hợp lệ");
        }
        PageRequest pageable = PageRequest.of(page, size);
        Page<OutboxDeadLetter> resultPage;
        if (status != null && !status.isBlank()) {
            String normalizedStatus = status.trim().toUpperCase(Locale.ROOT);
            if (!OutboxDeadLetter.STATUS_DEAD.equals(normalizedStatus)
                    && !OutboxDeadLetter.STATUS_REPLAYED.equals(normalizedStatus)) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Trạng thái DLQ chỉ chấp nhận DEAD hoặc REPLAYED");
            }
            resultPage = deadLetterRepository.findByStatusOrderByCreatedAtDesc(normalizedStatus, pageable);
        } else {
            resultPage = deadLetterRepository.findAllByOrderByCreatedAtDesc(pageable);
        }

        List<OutboxDeadLetterDto> items = resultPage.getContent().stream()
                .map(OutboxDeadLetterDto::from)
                .toList();

        return PageResponse.from(
                items,
                resultPage.getNumber(),
                resultPage.getSize(),
                (int) resultPage.getTotalElements(),
                resultPage.getTotalPages()
        );
    }

    @Transactional
    public OutboxDeadLetterDto replayDeadLetter(UUID deadLetterId) {
        if (deadLetterId == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "deadLetterId không được để trống");
        }
        OutboxDeadLetter deadLetter = deadLetterRepository.findById(deadLetterId)
                .orElseThrow(() -> new ResourceNotFoundException("OutboxDeadLetter", deadLetterId));

        resetPublicationAttemptsInDb(deadLetter.getPublicationId());

        incompleteEventPublications.resubmitIncompletePublications(
                publication -> deadLetter.getPublicationId().equals(publication.getIdentifier())
        );

        deadLetter.setStatus(OutboxDeadLetter.STATUS_REPLAYED);
        deadLetter.setReplayedAt(Instant.now());
        OutboxDeadLetter saved = deadLetterRepository.save(deadLetter);

        log.info("[OutboxDLQ] Replayed outbox dead-letter id={} publicationId={} eventType={}",
                saved.getId(), saved.getPublicationId(), saved.getEventType());
        return OutboxDeadLetterDto.from(saved);
    }

    private @Nullable PublicationRowSnapshot queryPublicationRowSnapshot(UUID publicationId) {
        if (jdbcTemplate == null) {
            return null;
        }
        try {
            List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                    "SELECT event_type, listener_id, serialized_event FROM event_publication WHERE id = ?",
                    publicationId
            );
            if (rows.isEmpty()) {
                return null;
            }
            Map<String, Object> row = rows.getFirst();
            return new PublicationRowSnapshot(
                    row.get("event_type") != null ? row.get("event_type").toString() : null,
                    row.get("listener_id") != null ? row.get("listener_id").toString() : null,
                    row.get("serialized_event") != null ? row.get("serialized_event").toString() : null
            );
        } catch (Exception ex) {
            log.debug("[OutboxDLQ] Fallback metadata extraction for publicationId={}: {}", publicationId, ex.getMessage());
            return null;
        }
    }

    private void resetPublicationAttemptsInDb(UUID publicationId) {
        if (jdbcTemplate == null) {
            return;
        }
        try {
            jdbcTemplate.update(
                    "UPDATE event_publication SET completion_attempts = 0, status = 'PUBLISHED' WHERE id = ? AND completion_date IS NULL",
                    publicationId
            );
        } catch (Exception ex) {
            log.debug("[OutboxDLQ] Could not reset completion_attempts in DB for publicationId={}: {}",
                    publicationId, ex.getMessage());
        }
    }

    private static String resolveEventType(EventPublication publication) {
        Object event = publication.getEvent();
        if (event == null) {
            return "UNKNOWN_EVENT";
        }
        if (event instanceof String str) {
            return str;
        }
        return event.getClass().getName();
    }

    private static String resolveListenerId(EventPublication publication) {
        try {
            Object targetId = publication.getClass().getMethod("getTargetIdentifier").invoke(publication);
            if (targetId != null) {
                Object value = targetId.getClass().getMethod("getValue").invoke(targetId);
                if (value != null && !value.toString().isBlank()) {
                    return value.toString();
                }
                return targetId.toString();
            }
        } catch (Exception ignored) {
        }
        return "SPRING_MODULITH_LISTENER";
    }

    private String serializeEventPayload(Object event) {
        if (event == null) {
            return "{}";
        }
        if (event instanceof String str) {
            return str;
        }
        if (objectMapper != null) {
            try {
                return objectMapper.writeValueAsString(event);
            } catch (Exception ignored) {
            }
        }
        return event.toString();
    }

    private record PublicationRowSnapshot(
            @Nullable String eventType,
            @Nullable String listenerId,
            @Nullable String serializedEvent
    ) {
    }
}
