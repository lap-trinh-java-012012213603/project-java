package com.analoghub.platform.aiassistant.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;

import java.util.Map;

@Builder
public record RunRblEvaluationRequest(
        @NotNull(message = "experimentType không được để trống")
        RblExperimentType experimentType,

        @NotBlank(message = "candidateModelName không được để trống")
        @Size(max = 120, message = "candidateModelName tối đa 120 ký tự")
        String candidateModelName,

        @NotBlank(message = "datasetVersion không được để trống")
        @Size(max = 64, message = "datasetVersion tối đa 64 ký tự")
        String datasetVersion,

        @Min(value = 5, message = "sampleLimit tối thiểu là 5")
        @Max(value = 500, message = "sampleLimit tối đa là 500")
        Integer sampleLimit,

        Map<String, Object> hyperparameters
) {
}
