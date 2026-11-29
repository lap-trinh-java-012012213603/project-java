package com.analoghub.platform.aiassistant.domain;

import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "ai_rbl_evaluation_runs")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RblEvaluationRun {

    public static final int MAX_MODEL_VERSION_LENGTH = 50;

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "model_version", length = MAX_MODEL_VERSION_LENGTH)
    private String modelVersion;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "metrics", columnDefinition = "jsonb")
    private Map<String, Object> metrics;

    @Column(name = "run_date")
    private Instant runDate;

    @Transient
    private RblExperimentType experimentType;

    @Transient
    private String candidateModelName;

    @Transient
    private String datasetVersion;

    @Transient
    private Integer evaluatedSamplesCount;

    @Transient
    private Map<String, Object> hyperparameters;

    @Transient
    private Map<String, Object> aggregateMetrics;

    @PrePersist
    @PreUpdate
    public void syncFieldsToMetrics() {
        if (this.id == null) {
            this.id = UUID.randomUUID();
        }
        if (this.runDate == null) {
            this.runDate = Instant.now();
        }
        if (this.modelVersion == null || this.modelVersion.isBlank()) {
            String raw = candidateModelName != null && !candidateModelName.isBlank()
                    ? candidateModelName.trim()
                    : (experimentType != null ? experimentType.name() : "OLLAMA_RBL");
            this.modelVersion = truncateModelVersion(raw);
        } else if (this.modelVersion.length() > MAX_MODEL_VERSION_LENGTH) {
            this.modelVersion = truncateModelVersion(this.modelVersion);
        }

        Map<String, Object> merged = this.metrics != null
                ? new LinkedHashMap<>(this.metrics)
                : new LinkedHashMap<>();

        if (experimentType != null) {
            merged.put("experimentType", experimentType.name());
        }
        if (candidateModelName != null) {
            merged.put("candidateModelName", candidateModelName);
        }
        if (datasetVersion != null) {
            merged.put("datasetVersion", datasetVersion);
        }
        if (evaluatedSamplesCount != null) {
            merged.put("evaluatedSamplesCount", evaluatedSamplesCount);
        }
        if (hyperparameters != null) {
            merged.put("hyperparameters", new LinkedHashMap<>(hyperparameters));
        }
        if (aggregateMetrics != null) {
            merged.put("aggregateMetrics", new LinkedHashMap<>(aggregateMetrics));
        }

        this.metrics = merged;
    }

    @PostLoad
    @SuppressWarnings("unchecked")
    public void syncMetricsToFields() {
        if (metrics == null) {
            return;
        }
        if (experimentType == null && metrics.get("experimentType") instanceof String expStr) {
            try {
                experimentType = RblExperimentType.valueOf(expStr);
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (candidateModelName == null && metrics.get("candidateModelName") instanceof String cand) {
            candidateModelName = cand;
        }
        if (datasetVersion == null && metrics.get("datasetVersion") instanceof String ds) {
            datasetVersion = ds;
        }
        if (evaluatedSamplesCount == null && metrics.get("evaluatedSamplesCount") instanceof Number n) {
            evaluatedSamplesCount = n.intValue();
        }
        if (hyperparameters == null && metrics.get("hyperparameters") instanceof Map<?, ?> hp) {
            hyperparameters = new LinkedHashMap<>((Map<String, Object>) hp);
        }
        if (aggregateMetrics == null && metrics.get("aggregateMetrics") instanceof Map<?, ?> agg) {
            aggregateMetrics = new LinkedHashMap<>((Map<String, Object>) agg);
        }
    }

    public static String truncateModelVersion(String raw) {
        if (raw == null || raw.isBlank()) {
            return "OLLAMA_RBL";
        }
        String trimmed = raw.trim();
        return trimmed.length() <= MAX_MODEL_VERSION_LENGTH
                ? trimmed
                : trimmed.substring(0, MAX_MODEL_VERSION_LENGTH);
    }
}
