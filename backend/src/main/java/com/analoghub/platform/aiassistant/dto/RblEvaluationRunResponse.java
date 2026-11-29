package com.analoghub.platform.aiassistant.dto;

import lombok.Builder;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Builder
public record RblEvaluationRunResponse(
        UUID evalRunId,
        RblExperimentType experimentType,
        String candidateModelName,
        String datasetVersion,
        Integer evaluatedSamplesCount,
        Map<String, Object> aggregateMetrics,
        Instant executedAt
) {
}
