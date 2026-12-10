package com.analoghub.platform.common.outbox;

import java.time.Instant;
import java.util.UUID;

public record OutboxDeadLetterDto(
        UUID id,
        UUID publicationId,
        String eventType,
        String listenerId,
        String serializedEvent,
        String failureReason,
        int retryCount,
        String status,
        Instant createdAt,
        Instant replayedAt
) {
    public static OutboxDeadLetterDto from(OutboxDeadLetter entity) {
        return new OutboxDeadLetterDto(
                entity.getId(),
                entity.getPublicationId(),
                entity.getEventType(),
                entity.getListenerId(),
                entity.getSerializedEvent(),
                entity.getFailureReason(),
                entity.getRetryCount(),
                entity.getStatus(),
                entity.getCreatedAt(),
                entity.getReplayedAt()
        );
    }
}
