package com.analoghub.platform.labworkflow.event;

import java.util.UUID;

public record LabWorkflowEvent(
        UUID eventId,
        UUID workflowId,
        UUID customerId,
        String status
) {
    public LabWorkflowEvent {
        if (eventId == null) {
            eventId = UUID.randomUUID();
        }
    }

    public LabWorkflowEvent(UUID workflowId, UUID customerId, String status) {
        this(UUID.randomUUID(), workflowId, customerId, status);
    }

    public LabWorkflowEvent(UUID workflowId, String status) {
        this(UUID.randomUUID(), workflowId, null, status);
    }
}
