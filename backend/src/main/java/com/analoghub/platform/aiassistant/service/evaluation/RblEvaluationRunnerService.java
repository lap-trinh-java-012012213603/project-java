package com.analoghub.platform.aiassistant.service.evaluation;

import com.analoghub.platform.aiassistant.domain.RblEvaluationRun;
import com.analoghub.platform.aiassistant.domain.RblEvaluationSample;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunDetailResponse;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunDetailResponse.RblEvaluationSampleDto;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunDetailResponse.SamplesPageDto;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunListResponse;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunListResponse.PaginationMeta;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunListResponse.RblEvaluationRunSummaryDto;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunResponse;
import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import com.analoghub.platform.aiassistant.dto.RunRblEvaluationRequest;
import com.analoghub.platform.aiassistant.repository.RblEvaluationRunRepository;
import com.analoghub.platform.aiassistant.repository.RblEvaluationSampleRepository;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Orchestrates execution, persistence, pagination, and sample drill-down for all 4 RBL experiments
 * (APIs 9, 10, 11 of 15-aiassistant.md & Section 3 of 05-rbl-evaluation-protocol.md).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RblEvaluationRunnerService {

    private final RblRetrievalAndRagEvaluator retrievalAndRagEvaluator;
    private final RblRecSysAndScanQcEvaluator recSysAndScanQcEvaluator;
    private final RblEvaluationRunRepository runRepository;
    private final RblEvaluationSampleRepository sampleRepository;

    @Transactional
    public RblEvaluationRunResponse triggerEvaluationRun(RunRblEvaluationRequest request) {
        if (request == null || request.experimentType() == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "experimentType không được để trống.");
        }

        long startNanos = System.nanoTime();
        RblEvaluationOutcome outcome = switch (request.experimentType()) {
            case RETRIEVAL -> retrievalAndRagEvaluator.evaluateRetrieval(
                    request.candidateModelName(),
                    request.datasetVersion(),
                    request.sampleLimit(),
                    request.hyperparameters()
            );
            case RAG_QA -> retrievalAndRagEvaluator.evaluateRagQa(
                    request.candidateModelName(),
                    request.datasetVersion(),
                    request.sampleLimit(),
                    request.hyperparameters()
            );
            case LAB_RECSYS -> recSysAndScanQcEvaluator.evaluateLabRecSys(
                    request.candidateModelName(),
                    request.datasetVersion(),
                    request.sampleLimit(),
                    request.hyperparameters()
            );
            case SCAN_QC -> recSysAndScanQcEvaluator.evaluateScanQc(
                    request.candidateModelName(),
                    request.datasetVersion(),
                    request.sampleLimit(),
                    request.hyperparameters()
            );
        };

        long totalExecutionMs = Math.max(1L, (System.nanoTime() - startNanos) / 1_000_000L);
        Map<String, Object> enrichedMetrics = outcome.aggregateMetrics() != null
                ? new LinkedHashMap<>(outcome.aggregateMetrics())
                : new LinkedHashMap<>();
        enrichedMetrics.putIfAbsent("totalExecutionTimeMs", totalExecutionMs);

        Instant executedAt = Instant.now();
        UUID runId = UUID.randomUUID();
        RblEvaluationRun runEntity = RblEvaluationRun.builder()
                .id(runId)
                .modelVersion(RblEvaluationRun.truncateModelVersion(outcome.candidateModelName()))
                .runDate(executedAt)
                .experimentType(outcome.experimentType())
                .candidateModelName(outcome.candidateModelName())
                .datasetVersion(outcome.datasetVersion())
                .evaluatedSamplesCount(outcome.evaluatedSamplesCount())
                .hyperparameters(request.hyperparameters() != null
                        ? new LinkedHashMap<>(request.hyperparameters())
                        : Map.of())
                .aggregateMetrics(enrichedMetrics)
                .build();
        runEntity.syncFieldsToMetrics();
        RblEvaluationRun savedRun = runRepository.save(runEntity);
        UUID persistedRunId = savedRun.getId() != null ? savedRun.getId() : runId;

        List<RblEvaluationSample> rawSamples = outcome.samples() != null ? outcome.samples() : List.of();
        List<RblEvaluationSample> preparedSamples = new ArrayList<>(rawSamples.size());
        for (RblEvaluationSample sample : rawSamples) {
            if (sample.getId() == null) {
                sample.setId(UUID.randomUUID());
            }
            sample.setRunId(persistedRunId);
            if (sample.getCreatedAt() == null) {
                sample.setCreatedAt(executedAt);
            }
            sample.syncFieldsToColumns();
            preparedSamples.add(sample);
        }
        if (!preparedSamples.isEmpty()) {
            sampleRepository.saveAll(preparedSamples);
        }

        log.info("[RBL-Eval] Completed {} model={} dataset={} samples={} in {}ms (runId={})",
                outcome.experimentType(),
                outcome.candidateModelName(),
                outcome.datasetVersion(),
                outcome.evaluatedSamplesCount(),
                totalExecutionMs,
                persistedRunId);

        return RblEvaluationRunResponse.builder()
                .evalRunId(persistedRunId)
                .experimentType(outcome.experimentType())
                .candidateModelName(outcome.candidateModelName())
                .datasetVersion(outcome.datasetVersion())
                .evaluatedSamplesCount(outcome.evaluatedSamplesCount())
                .aggregateMetrics(enrichedMetrics)
                .executedAt(savedRun.getRunDate() != null ? savedRun.getRunDate() : executedAt)
                .build();
    }

    @Transactional(readOnly = true)
    public RblEvaluationRunListResponse listEvaluationRuns(
            RblExperimentType experimentType,
            String candidateModelName,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(50, size));
        String modelFilterUpper = StringUtils.hasText(candidateModelName)
                ? candidateModelName.trim().toUpperCase(Locale.ROOT)
                : null;

        List<RblEvaluationRun> allRuns = runRepository.findAllByOrderByRunDateDesc();
        List<RblEvaluationRunSummaryDto> filtered = new ArrayList<>();
        if (allRuns != null) {
            for (RblEvaluationRun run : allRuns) {
                if (run == null) {
                    continue;
                }
                run.syncMetricsToFields();
                if (experimentType != null && run.getExperimentType() != experimentType) {
                    continue;
                }
                if (modelFilterUpper != null) {
                    String cand = run.getCandidateModelName() != null
                            ? run.getCandidateModelName().toUpperCase(Locale.ROOT)
                            : "";
                    if (!cand.contains(modelFilterUpper)) {
                        continue;
                    }
                }
                filtered.add(RblEvaluationRunSummaryDto.builder()
                        .evalRunId(run.getId())
                        .experimentType(run.getExperimentType())
                        .candidateModelName(run.getCandidateModelName() != null
                                ? run.getCandidateModelName()
                                : run.getModelVersion())
                        .datasetVersion(run.getDatasetVersion())
                        .evaluatedSamplesCount(run.getEvaluatedSamplesCount())
                        .aggregateMetrics(run.getAggregateMetrics() != null
                                ? run.getAggregateMetrics()
                                : Map.of())
                        .executedAt(run.getRunDate())
                        .build());
            }
        }

        long totalElements = filtered.size();
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);
        int fromIndex = Math.min(safePage * safeSize, filtered.size());
        int toIndex = Math.min(fromIndex + safeSize, filtered.size());
        List<RblEvaluationRunSummaryDto> pageItems = filtered.subList(fromIndex, toIndex);
        boolean hasNext = (safePage + 1) < totalPages;

        return RblEvaluationRunListResponse.builder()
                .items(List.copyOf(pageItems))
                .pagination(PaginationMeta.builder()
                        .page(safePage)
                        .size(safeSize)
                        .totalElements(totalElements)
                        .totalPages(totalPages)
                        .hasNext(hasNext)
                        .build())
                .build();
    }

    @Transactional(readOnly = true)
    public RblEvaluationRunDetailResponse getEvaluationRunDetail(
            UUID runId,
            int samplePage,
            int sampleSize
    ) {
        if (runId == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "runId không được để trống.");
        }
        RblEvaluationRun run = runRepository.findById(runId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.RBL_EVALUATION_RUN_NOT_FOUND, runId));
        run.syncMetricsToFields();

        int safePage = Math.max(0, samplePage);
        int safeSize = Math.max(1, Math.min(100, sampleSize));

        List<RblEvaluationSample> rawSamples = sampleRepository.findByRunIdOrderByCreatedAtAsc(runId);
        List<RblEvaluationSample> prepared = new ArrayList<>(rawSamples != null ? rawSamples.size() : 0);
        if (rawSamples != null) {
            for (RblEvaluationSample s : rawSamples) {
                if (s == null) {
                    continue;
                }
                s.syncColumnsToFields();
                prepared.add(s);
            }
        }

        prepared.sort(Comparator.comparing(
                RblEvaluationSample::getSampleKey,
                Comparator.nullsLast(String::compareToIgnoreCase)
        ));

        long totalElements = prepared.size();
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);
        int fromIndex = Math.min(safePage * safeSize, prepared.size());
        int toIndex = Math.min(fromIndex + safeSize, prepared.size());

        List<RblEvaluationSampleDto> sampleItems = prepared.subList(fromIndex, toIndex).stream()
                .map(s -> RblEvaluationSampleDto.builder()
                        .sampleId(s.getId())
                        .sampleKey(s.getSampleKey())
                        .prompt(s.getPrompt())
                        .isPassed(s.getIsPassed())
                        .expectedGroundTruth(s.getExpectedGroundTruth() != null
                                ? s.getExpectedGroundTruth()
                                : Map.of())
                        .actualModelOutput(s.getActualModelOutput() != null
                                ? s.getActualModelOutput()
                                : Map.of())
                        .sampleScores(s.getSampleScores() != null
                                ? s.getSampleScores()
                                : Map.of())
                        .build())
                .toList();

        return RblEvaluationRunDetailResponse.builder()
                .evalRunId(run.getId())
                .experimentType(run.getExperimentType())
                .candidateModelName(run.getCandidateModelName() != null
                        ? run.getCandidateModelName()
                        : run.getModelVersion())
                .datasetVersion(run.getDatasetVersion())
                .evaluatedSamplesCount(run.getEvaluatedSamplesCount())
                .executedAt(run.getRunDate())
                .aggregateMetrics(run.getAggregateMetrics() != null
                        ? run.getAggregateMetrics()
                        : Map.of())
                .samples(SamplesPageDto.builder()
                        .items(sampleItems)
                        .pagination(RblEvaluationRunDetailResponse.PaginationMeta.builder()
                                .page(safePage)
                                .size(safeSize)
                                .totalElements(totalElements)
                                .totalPages(totalPages)
                                .hasNext((safePage + 1) < totalPages)
                                .build())
                        .build())
                .build();
    }
}
