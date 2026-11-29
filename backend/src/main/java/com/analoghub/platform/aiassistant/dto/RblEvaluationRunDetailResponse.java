package com.analoghub.platform.aiassistant.dto;

import lombok.Builder;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Builder
public record RblEvaluationRunDetailResponse(
        UUID evalRunId,
        RblExperimentType experimentType,
        String candidateModelName,
        String datasetVersion,
        Integer evaluatedSamplesCount,
        Instant executedAt,
        Map<String, Object> aggregateMetrics,
        SamplesPageDto samples
) {

    @Builder
    public record SamplesPageDto(
            List<RblEvaluationSampleDto> items,
            PaginationMeta pagination
    ) {
    }

    @Builder
    public record RblEvaluationSampleDto(
            UUID sampleId,
            String sampleKey,
            String prompt,
            Boolean isPassed,
            Map<String, Object> expectedGroundTruth,
            Map<String, Object> actualModelOutput,
            Map<String, Object> sampleScores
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
