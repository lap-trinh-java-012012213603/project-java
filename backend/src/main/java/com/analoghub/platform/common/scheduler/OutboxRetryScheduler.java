package com.analoghub.platform.common.scheduler;

import com.analoghub.platform.common.outbox.OutboxDeadLetterService;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.modulith.events.EventPublication;
import org.springframework.modulith.events.IncompleteEventPublications;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.concurrent.atomic.AtomicInteger;

@Slf4j
@Component
public class OutboxRetryScheduler {

    private static final long DEFAULT_STALE_THRESHOLD_SECONDS = 30L;
    private static final int DEFAULT_MAX_RETRY_ATTEMPTS = 5;

    private final IncompleteEventPublications incompleteEventPublications;
    private final @Nullable OutboxDeadLetterService outboxDeadLetterService;
    private final long staleThresholdSeconds;
    private final int maxRetryAttempts;

    public OutboxRetryScheduler(IncompleteEventPublications incompleteEventPublications) {
        this(incompleteEventPublications, DEFAULT_STALE_THRESHOLD_SECONDS, DEFAULT_MAX_RETRY_ATTEMPTS, null);
    }

    public OutboxRetryScheduler(
            IncompleteEventPublications incompleteEventPublications,
            long staleThresholdSeconds,
            int maxRetryAttempts
    ) {
        this(incompleteEventPublications, staleThresholdSeconds, maxRetryAttempts, null);
    }

    @Autowired
    public OutboxRetryScheduler(
            IncompleteEventPublications incompleteEventPublications,
            @Value("${app.outbox.stale-threshold-seconds:30}") long staleThresholdSeconds,
            @Value("${app.outbox.max-retry-attempts:5}") int maxRetryAttempts,
            @Nullable OutboxDeadLetterService outboxDeadLetterService
    ) {
        this.incompleteEventPublications = incompleteEventPublications;
        this.staleThresholdSeconds = staleThresholdSeconds > 0 ? staleThresholdSeconds : DEFAULT_STALE_THRESHOLD_SECONDS;
        this.maxRetryAttempts = maxRetryAttempts;
        this.outboxDeadLetterService = outboxDeadLetterService;
    }

    @Scheduled(fixedDelayString = "${app.outbox.retry-scan-ms:60000}")
    @SchedulerLock(name = "OutboxRetryScheduler", lockAtMostFor = "PT55S", lockAtLeastFor = "PT5S")
    public void retryIncompleteOutboxEvents() {
        Instant now = Instant.now();
        AtomicInteger retriedCount = new AtomicInteger(0);

        incompleteEventPublications.resubmitIncompletePublications(publication -> {
            boolean eligible = isEligibleForRetry(publication, now);
            if (eligible) {
                retriedCount.incrementAndGet();
            }
            return eligible;
        });

        if (retriedCount.get() > 0) {
            log.info(
                    "OutboxRetryScheduler republished {} stalled incomplete event publication(s) older than {}s",
                    retriedCount.get(),
                    staleThresholdSeconds
            );
        }
    }

    public boolean isEligibleForRetry(EventPublication publication, Instant now) {
        if (publication == null || publication.isCompleted()) {
            return false;
        }

        Instant publicationDate = publication.getPublicationDate();
        Instant staleCutoff = now.minusSeconds(staleThresholdSeconds);
        if (publicationDate == null || publicationDate.isAfter(staleCutoff)) {
            return false;
        }

        if (maxRetryAttempts > 0 && publication.getCompletionAttempts() >= maxRetryAttempts) {
            String reason = String.format(
                    "Exceeded max outbox retry attempts (%d/%d)",
                    publication.getCompletionAttempts(),
                    maxRetryAttempts
            );
            log.error(
                    "Outbox event publication id={} reached max retry attempts ({}/{}), routing to DLQ",
                    publication.getIdentifier(),
                    publication.getCompletionAttempts(),
                    maxRetryAttempts
            );
            if (outboxDeadLetterService != null) {
                try {
                    outboxDeadLetterService.recordDeadLetter(publication, reason);
                } catch (Exception ex) {
                    log.error("[OutboxRetryScheduler] Failed to persist publication id={} into outbox_dead_letters: {}",
                            publication.getIdentifier(), ex.getMessage());
                }
            }
            return false;
        }

        return true;
    }
}
