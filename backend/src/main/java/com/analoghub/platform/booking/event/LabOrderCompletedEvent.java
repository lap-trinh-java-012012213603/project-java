package com.analoghub.platform.booking.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record LabOrderCompletedEvent(
        UUID orderId,
        String orderCode,
        UUID labId,
        UUID customerId,
        int totalRolls,
        BigDecimal totalAmountVnd,
        boolean returnNegativeRequested,
        Instant completedAt
) {
}