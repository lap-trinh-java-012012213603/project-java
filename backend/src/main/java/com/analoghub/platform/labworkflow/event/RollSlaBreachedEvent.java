package com.analoghub.platform.labworkflow.event;

import java.time.OffsetDateTime;
import java.util.UUID;

public record RollSlaBreachedEvent(
        UUID rollId,
        UUID orderId,
        UUID labId,
        UUID customerId,
        String rollCode,
        String status,
        OffsetDateTime slaDeadlineAt
) {
}
