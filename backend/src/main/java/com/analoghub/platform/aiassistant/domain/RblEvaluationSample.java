package com.analoghub.platform.aiassistant.domain;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "ai_rbl_evaluation_samples")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RblEvaluationSample {

    private static final ObjectMapper SHARED_MAPPER = new ObjectMapper().findAndRegisterModules();
    private static final TypeReference<Map<String, Object>> MAP_TYPE_REF = new TypeReference<>() {};

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "run_id")
    private UUID runId;

    @Column(name = "prompt", columnDefinition = "TEXT")
    private String prompt;

    @Column(name = "expected_output", columnDefinition = "TEXT")
    private String expectedOutput;

    @Column(name = "actual_output", columnDefinition = "TEXT")
    private String actualOutput;

    @Column(name = "is_passed")
    private Boolean isPassed;

    @Column(name = "created_at")
    private Instant createdAt;

    @Transient
    private String sampleKey;

    @Transient
    private Map<String, Object> expectedGroundTruth;

    @Transient
    private Map<String, Object> actualModelOutput;

    @Transient
    private Map<String, Object> sampleScores;

    @PrePersist
    @PreUpdate
    public void syncFieldsToColumns() {
        if (this.id == null) {
            this.id = UUID.randomUUID();
        }
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
        if (this.isPassed == null) {
            this.isPassed = Boolean.FALSE;
        }
        if (this.expectedGroundTruth != null) {
            this.expectedOutput = writeJsonQuietly(this.expectedGroundTruth);
        }
        if (this.sampleKey != null || this.actualModelOutput != null || this.sampleScores != null) {
            Map<String, Object> envelope = new LinkedHashMap<>();
            if (this.sampleKey != null) {
                envelope.put("sampleKey", this.sampleKey);
            }
            if (this.actualModelOutput != null) {
                envelope.put("output", this.actualModelOutput);
            }
            if (this.sampleScores != null) {
                envelope.put("scores", this.sampleScores);
            }
            this.actualOutput = writeJsonQuietly(envelope);
        }
    }

    @PostLoad
    @SuppressWarnings("unchecked")
    public void syncColumnsToFields() {
        if (this.expectedGroundTruth == null && this.expectedOutput != null && !this.expectedOutput.isBlank()) {
            this.expectedGroundTruth = readMapQuietly(this.expectedOutput);
        }
        if (this.actualOutput != null && !this.actualOutput.isBlank()) {
            Map<String, Object> envelope = readMapQuietly(this.actualOutput);
            if (this.sampleKey == null && envelope.get("sampleKey") instanceof String s) {
                this.sampleKey = s;
            }
            if (this.actualModelOutput == null && envelope.get("output") instanceof Map<?, ?> outMap) {
                this.actualModelOutput = new LinkedHashMap<>((Map<String, Object>) outMap);
            }
            if (this.sampleScores == null && envelope.get("scores") instanceof Map<?, ?> scoresMap) {
                this.sampleScores = new LinkedHashMap<>((Map<String, Object>) scoresMap);
            }
        }
    }

    private static String writeJsonQuietly(Map<String, Object> value) {
        try {
            return SHARED_MAPPER.writeValueAsString(value);
        } catch (Exception ex) {
            return "{}";
        }
    }

    private static Map<String, Object> readMapQuietly(String json) {
        try {
            return SHARED_MAPPER.readValue(json, MAP_TYPE_REF);
        } catch (Exception ex) {
            return new LinkedHashMap<>();
        }
    }
}
