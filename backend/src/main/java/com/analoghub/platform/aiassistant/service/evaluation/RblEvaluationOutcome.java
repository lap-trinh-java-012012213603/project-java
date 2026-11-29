package com.analoghub.platform.aiassistant.service.evaluation;

import com.analoghub.platform.aiassistant.domain.RblEvaluationSample;
import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import lombok.Builder;

import java.util.List;
import java.util.Map;

@Builder
public record RblEvaluationOutcome(
        RblExperimentType experimentType,
        String candidateModelName,
        String datasetVersion,
        int evaluatedSamplesCount,
        Map<String, Object> aggregateMetrics,
        List<RblEvaluationSample> samples
) {
}
