package com.analoghub.platform.common.outbox;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "outbox_dead_letters")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OutboxDeadLetter {

    public static final String STATUS_DEAD = "DEAD";
    public static final String STATUS_REPLAYED = "REPLAYED";

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "publication_id", nullable = false, unique = true)
    private UUID publicationId;

    @Column(name = "event_type", length = 512, nullable = false)
    private String eventType;

    @Column(name = "listener_id", length = 512, nullable = false)
    private String listenerId;

    @Column(name = "serialized_event", columnDefinition = "TEXT", nullable = false)
    private String serializedEvent;

    @Column(name = "failure_reason", columnDefinition = "TEXT")
    private String failureReason;

    @Column(name = "retry_count", nullable = false)
    private int retryCount;

    @Builder.Default
    @Column(name = "status", length = 32, nullable = false)
    private String status = STATUS_DEAD;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "replayed_at")
    private Instant replayedAt;

    @PrePersist
    protected void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (status == null || status.isBlank()) {
            status = STATUS_DEAD;
        }
    }
}
