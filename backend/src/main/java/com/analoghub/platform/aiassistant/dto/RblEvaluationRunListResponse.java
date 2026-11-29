package com.analoghub.platform.aiassistant.dto;

import lombok.Builder;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Builder
public record RblEvaluationRunListResponse(
        List<RblEvaluationRunSummaryDto> items,
        PaginationMeta pagination
) {

    @Builder
    public record RblEvaluationRunSummaryDto(
            UUID evalRunId,
            RblExperimentType experimentType,
            String candidateModelName,
            String datasetVersion,
            Integer evaluatedSamplesCount,
            Map<String, Object> aggregateMetrics,
            Instant executedAt
    ) {
    }

    @Builder
    public record PaginationMeta(
            int page,
            int size,
            long totalElements,
            int totalPages,
            boolean hasNext
    ) {
    }
}
