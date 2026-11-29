package com.analoghub.platform.labworkflow.scheduler;

import com.analoghub.platform.common.websocket.StompNotificationPublisher;
import com.analoghub.platform.labworkflow.domain.FilmRoll;
import com.analoghub.platform.labworkflow.event.RollSlaBreachedEvent;
import com.analoghub.platform.labworkflow.repository.FilmRollRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
public class RollSlaMonitorScheduler {

    private final FilmRollRepository filmRollRepository;
    private final StompNotificationPublisher stompPublisher;
    private final ApplicationEventPublisher eventPublisher;

    @Scheduled(fixedDelayString = "300000")
    @SchedulerLock(name = "RollSlaMonitorScheduler_checkSlaBreaches", lockAtLeastFor = "PT30S", lockAtMostFor = "PT4M")
    @Transactional
    public void monitorRollSlaBreaches() {
        OffsetDateTime now = OffsetDateTime.now();
        List<FilmRoll> breachedRolls = filmRollRepository.findBreachedSlaRolls(now);

        for (FilmRoll roll : breachedRolls) {
            roll.setSlaBreachNotified(true);
            filmRollRepository.save(roll);

            stompPublisher.publishToTopic("/topic/labs/" + roll.getLabId() + "/kanban", Map.of(
                    "type", "SLA_BREACH_ALERT",
                    "rollId", roll.getId().toString(),
                    "rollCode", roll.getRollCode(),
                    "status", roll.getStatus(),
                    "slaDeadlineAt", roll.getSlaDeadlineAt() != null ? roll.getSlaDeadlineAt().toString() : ""
            ));

            if (roll.getCustomerId() != null) {
                try {
                    eventPublisher.publishEvent(new RollSlaBreachedEvent(
                            roll.getId(),
                            roll.getOrderId(),
                            roll.getLabId(),
                            roll.getCustomerId(),
                            roll.getRollCode(),
                            roll.getStatus(),
                            roll.getSlaDeadlineAt()
                    ));
                } catch (Exception e) {
                    log.warn("Không thể phát sự kiện thông báo SLA cho cuộn {}: {}", roll.getRollCode(), e.getMessage());
                }
            }

            log.warn("Phát hiện cuộn film {} tại Lab {} vi phạm SLA (Hạn: {})",
                    roll.getRollCode(), roll.getLabId(), roll.getSlaDeadlineAt());
        }
    }
}