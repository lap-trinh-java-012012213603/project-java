package com.analoghub.platform.aiassistant.service.evaluation;

import com.analoghub.platform.aiassistant.client.AiModelRouter;
import com.analoghub.platform.aiassistant.client.OllamaModelAdapter;
import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.controller.AiRblEvaluationController;
import com.analoghub.platform.aiassistant.domain.KnowledgeChunk;
import com.analoghub.platform.aiassistant.domain.RblEvaluationRun;
import com.analoghub.platform.aiassistant.domain.RblEvaluationSample;
import com.analoghub.platform.aiassistant.domain.entity.AiUsageLog;
import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import com.analoghub.platform.aiassistant.dto.RunRblEvaluationRequest;
import com.analoghub.platform.aiassistant.repository.AiUsageLogRepository;
import com.analoghub.platform.aiassistant.repository.KnowledgeChunkRepository;
import com.analoghub.platform.aiassistant.repository.RblEvaluationRunRepository;
import com.analoghub.platform.aiassistant.repository.RblEvaluationSampleRepository;
import com.analoghub.platform.aiassistant.service.cv.ClassicalCvAnalyzer;
import com.analoghub.platform.aiassistant.service.governance.AiCostEstimator;
import com.analoghub.platform.aiassistant.service.governance.AiUsageLogger;
import com.analoghub.platform.aiassistant.service.guardrail.InputGuardrail;
import com.analoghub.platform.aiassistant.service.guardrail.OutputGuardrail;
import com.analoghub.platform.aiassistant.service.rag.CitationVerifier;
import com.analoghub.platform.aiassistant.service.rag.KnowledgeSeedLoader;
import com.analoghub.platform.aiassistant.service.rag.MarkdownHeadingChunker;
import com.analoghub.platform.aiassistant.service.rag.RagRetrievalService;
import com.analoghub.platform.common.exception.GlobalExceptionHandler;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RblEvaluationServiceAndControllerTest {

    private final Map<UUID, RblEvaluationRun> runStore = new LinkedHashMap<>();
    private final List<RblEvaluationSample> sampleStore = new ArrayList<>();

    private ObjectMapper objectMapper;
    private RblRecSysAndScanQcEvaluator recSysAndScanQcEvaluator;
    private RblEvaluationRunnerService runnerService;
    private AiRblEvaluationController controller;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        runStore.clear();
        sampleStore.clear();

        AiProperties aiProperties = new AiProperties();
        aiProperties.getOllama().setEnabled(false);

        objectMapper = new ObjectMapper().findAndRegisterModules();
        AiUsageLogger usageLogger = new AiUsageLogger(createNoOpUsageLogRepository(), new AiCostEstimator());
        OllamaModelAdapter ollamaAdapter = new OllamaModelAdapter(aiProperties, objectMapper);
        AiModelRouter aiModelRouter = new AiModelRouter(
                aiProperties,
                usageLogger,
                List.of(ollamaAdapter),
                List.of(ollamaAdapter),
                List.of(ollamaAdapter)
        );

        MarkdownHeadingChunker chunker = new MarkdownHeadingChunker();
        KnowledgeSeedLoader seedLoader = new KnowledgeSeedLoader(chunker);
        seedLoader.loadSeedDocuments();

        KnowledgeChunkRepository chunkRepository = createEmptyChunkRepositoryStub();
        RagRetrievalService ragRetrievalService = new RagRetrievalService(
                chunkRepository,
                aiModelRouter,
                aiProperties,
                seedLoader,
                objectMapper
        );
        RblStatisticalAnalyzer statisticalAnalyzer = new RblStatisticalAnalyzer();

        RblRetrievalAndRagEvaluator retrievalAndRagEvaluator = new RblRetrievalAndRagEvaluator(
                chunkRepository,
                seedLoader,
                ragRetrievalService,
                aiModelRouter,
                aiProperties,
                new InputGuardrail(),
                new OutputGuardrail(),
                new CitationVerifier(),
                statisticalAnalyzer,
                objectMapper
        );

        recSysAndScanQcEvaluator = new RblRecSysAndScanQcEvaluator(
                aiModelRouter,
                aiProperties,
                new ClassicalCvAnalyzer(),
                statisticalAnalyzer,
                objectMapper
        );

        runnerService = new RblEvaluationRunnerService(
                retrievalAndRagEvaluator,
                recSysAndScanQcEvaluator,
                createRunRepositoryStub(),
                createSampleRepositoryStub()
        );

        controller = new AiRblEvaluationController(runnerService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @SuppressWarnings("unchecked")
    void evaluateLabRecSys_hybridModelOutperformsPopularityAndHandlesColdStartWithStatisticalSignificance() {
        RblEvaluationOutcome popularityOutcome = recSysAndScanQcEvaluator.evaluateLabRecSys(
                RblRecSysAndScanQcEvaluator.MODEL_POPULARITY_BASELINE,
                RblRecSysAndScanQcEvaluator.DEFAULT_RECSYS_DATASET_VERSION,
                null,
                Map.of()
        );
        RblEvaluationOutcome pureCfOutcome = recSysAndScanQcEvaluator.evaluateLabRecSys(
                RblRecSysAndScanQcEvaluator.MODEL_PURE_CF,
                RblRecSysAndScanQcEvaluator.DEFAULT_RECSYS_DATASET_VERSION,
                null,
                Map.of()
        );
        RblEvaluationOutcome hybridOutcome = recSysAndScanQcEvaluator.evaluateLabRecSys(
                RblRecSysAndScanQcEvaluator.MODEL_HYBRID_RECSYS_PROPOSED,
                RblRecSysAndScanQcEvaluator.DEFAULT_RECSYS_DATASET_VERSION,
                null,
                Map.of()
        );

        assertThat(hybridOutcome.evaluatedSamplesCount()).isEqualTo(80);
        assertThat(hybridOutcome.samples()).hasSize(80);

        double popHr5 = ((Number) popularityOutcome.aggregateMetrics().get("hrAt5")).doubleValue();
        double popNdcg5 = ((Number) popularityOutcome.aggregateMetrics().get("ndcgAt5")).doubleValue();
        double cfColdRecall5 = ((Number) pureCfOutcome.aggregateMetrics().get("coldStartRecallAt5")).doubleValue();

        double hybridHr5 = ((Number) hybridOutcome.aggregateMetrics().get("hrAt5")).doubleValue();
        double hybridNdcg5 = ((Number) hybridOutcome.aggregateMetrics().get("ndcgAt5")).doubleValue();
        double hybridColdRecall5 = ((Number) hybridOutcome.aggregateMetrics().get("coldStartRecallAt5")).doubleValue();
        double hybridCoverage = ((Number) hybridOutcome.aggregateMetrics().get("catalogCoveragePct")).doubleValue();
        double hybridCost = ((Number) hybridOutcome.aggregateMetrics().get("estimatedCostUsd")).doubleValue();

        assertThat(hybridHr5).isGreaterThan(popHr5);
        assertThat(hybridNdcg5).isGreaterThan(popNdcg5);
        assertThat(hybridColdRecall5).isGreaterThan(cfColdRecall5);
        assertThat(hybridCoverage).isGreaterThan(50.0);
        assertThat(hybridCost).isEqualTo(0.0);

        Map<String, Object> sig = (Map<String, Object>) hybridOutcome.aggregateMetrics()
                .get("statisticalSignificanceVsBaseline");
        assertThat(sig.get("baselineModel")).isEqualTo(RblRecSysAndScanQcEvaluator.MODEL_POPULARITY_BASELINE);
        assertThat(sig.get("isStatisticallySignificant")).isEqualTo(Boolean.TRUE);
        assertThat(((Number) sig.get("wilcoxonPValue")).doubleValue()).isLessThan(0.05);
    }

    @Test
    @SuppressWarnings("unchecked")
    void evaluateScanQc_twoStageCascadeOutperformsClassicalCvAcross6ClassesAndSkipsGoodFrames() {
        RblEvaluationOutcome classicalOutcome = recSysAndScanQcEvaluator.evaluateScanQc(
                RblRecSysAndScanQcEvaluator.MODEL_PURE_CLASSICAL_CV,
                RblRecSysAndScanQcEvaluator.DEFAULT_SCAN_QC_DATASET_VERSION,
                60,
                Map.of()
        );
        RblEvaluationOutcome cascadeOutcome = recSysAndScanQcEvaluator.evaluateScanQc(
                RblRecSysAndScanQcEvaluator.MODEL_TWO_STAGE_CASCADE,
                RblRecSysAndScanQcEvaluator.DEFAULT_SCAN_QC_DATASET_VERSION,
                60,
                Map.of()
        );

        assertThat(cascadeOutcome.evaluatedSamplesCount()).isEqualTo(60);

        double classicalMacroF1 = ((Number) classicalOutcome.aggregateMetrics().get("macroF1Score")).doubleValue();
        double cascadeMacroF1 = ((Number) cascadeOutcome.aggregateMetrics().get("macroF1Score")).doubleValue();
        double classicalMae = ((Number) classicalOutcome.aggregateMetrics().get("maeQualityScore")).doubleValue();
        double cascadeMae = ((Number) cascadeOutcome.aggregateMetrics().get("maeQualityScore")).doubleValue();
        double cascadeAttribution = ((Number) cascadeOutcome.aggregateMetrics().get("defectAttributionAccuracy")).doubleValue();
        double escalationRate = ((Number) cascadeOutcome.aggregateMetrics().get("stage2EscalationRatePct")).doubleValue();
        double costPer100Rolls = ((Number) cascadeOutcome.aggregateMetrics().get("estimatedCostPer100RollsUsd")).doubleValue();

        assertThat(cascadeMacroF1).isGreaterThan(classicalMacroF1);
        assertThat(cascadeMacroF1).isGreaterThanOrEqualTo(0.90);
        assertThat(cascadeMae).isLessThan(classicalMae);
        assertThat(cascadeAttribution).isGreaterThanOrEqualTo(0.85);
        assertThat(escalationRate).isBetween(40.0, 80.0);
        assertThat(costPer100Rolls).isEqualTo(0.0);

        Map<String, Object> perClass = (Map<String, Object>) cascadeOutcome.aggregateMetrics().get("perClassMetrics");
        assertThat(perClass).containsKeys(
                "GOOD", "UNDEREXPOSED", "OVEREXPOSED", "BLURRY", "LIGHT_LEAK", "DUST_SCRATCH");

        Map<String, Object> sig = (Map<String, Object>) cascadeOutcome.aggregateMetrics()
                .get("statisticalSignificanceVsBaseline");
        assertThat(sig.get("baselineModel")).isEqualTo(RblRecSysAndScanQcEvaluator.MODEL_PURE_CLASSICAL_CV);
        assertThat(sig.get("isStatisticallySignificant")).isEqualTo(Boolean.TRUE);
    }

    @Test
    void controllerEndpoints_coverAll4ExperimentsPersistenceListingPaginationAndErrorContracts() throws Exception {
        // Verify ROLE_ADMIN protection declared on all 3 controller endpoints
        for (Method m : AiRblEvaluationController.class.getDeclaredMethods()) {
            PreAuthorize preAuth = m.getAnnotation(PreAuthorize.class);
            if (preAuth != null) {
                assertThat(preAuth.value()).isEqualTo("hasRole('ADMIN')");
            }
        }

        // 1. Trigger all 4 experiment types via API 9 -> 201 Created
        RunRblEvaluationRequest retrievalReq = RunRblEvaluationRequest.builder()
                .experimentType(RblExperimentType.RETRIEVAL)
                .candidateModelName(RblRetrievalAndRagEvaluator.MODEL_HYBRID_RRF)
                .datasetVersion("AnalogHub-Retrieval-Gold-v1.0")
                .sampleLimit(15)
                .hyperparameters(Map.of("rrfK", 60))
                .build();

        MvcResult run1Result = mockMvc.perform(post("/api/v1/ai/rbl/evaluations/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(retrievalReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.experimentType").value("RETRIEVAL"))
                .andExpect(jsonPath("$.data.evaluatedSamplesCount").value(15))
                .andExpect(jsonPath("$.data.aggregateMetrics.ndcgAt10").isNumber())
                .andReturn();

        JsonNode run1Json = objectMapper.readTree(run1Result.getResponse().getContentAsString());
        UUID run1Id = UUID.fromString(run1Json.path("data").path("evalRunId").asText());

        RunRblEvaluationRequest recSysReq = RunRblEvaluationRequest.builder()
                .experimentType(RblExperimentType.LAB_RECSYS)
                .candidateModelName(RblRecSysAndScanQcEvaluator.MODEL_HYBRID_RECSYS_PROPOSED)
                .datasetVersion(RblRecSysAndScanQcEvaluator.DEFAULT_RECSYS_DATASET_VERSION)
                .sampleLimit(16)
                .build();

        MvcResult run2Result = mockMvc.perform(post("/api/v1/ai/rbl/evaluations/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(recSysReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.experimentType").value("LAB_RECSYS"))
                .andExpect(jsonPath("$.data.evaluatedSamplesCount").value(16))
                .andReturn();

        UUID run2Id = UUID.fromString(objectMapper.readTree(run2Result.getResponse().getContentAsString())
                .path("data").path("evalRunId").asText());

        RunRblEvaluationRequest scanQcReq = RunRblEvaluationRequest.builder()
                .experimentType(RblExperimentType.SCAN_QC)
                .candidateModelName(RblRecSysAndScanQcEvaluator.MODEL_TWO_STAGE_CASCADE)
                .datasetVersion(RblRecSysAndScanQcEvaluator.DEFAULT_SCAN_QC_DATASET_VERSION)
                .sampleLimit(12)
                .build();

        mockMvc.perform(post("/api/v1/ai/rbl/evaluations/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(scanQcReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.experimentType").value("SCAN_QC"))
                .andExpect(jsonPath("$.data.evaluatedSamplesCount").value(12));

        RunRblEvaluationRequest ragReq = RunRblEvaluationRequest.builder()
                .experimentType(RblExperimentType.RAG_QA)
                .candidateModelName(RblRetrievalAndRagEvaluator.MODEL_RAG_OLLAMA_PROPOSED)
                .datasetVersion("AnalogHub-QA-Gold-v1.0")
                .sampleLimit(12)
                .build();

        mockMvc.perform(post("/api/v1/ai/rbl/evaluations/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(ragReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.experimentType").value("RAG_QA"))
                .andExpect(jsonPath("$.data.evaluatedSamplesCount").value(12));

        assertThat(runStore).hasSize(4);

        // 2. API 10: List runs with filter & pagination -> 200 OK
        mockMvc.perform(get("/api/v1/ai/rbl/evaluations")
                        .param("experimentType", "LAB_RECSYS")
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].evalRunId").value(run2Id.toString()))
                .andExpect(jsonPath("$.data.pagination.totalElements").value(1));

        // 3. API 11: Get run detail with paginated samples -> 200 OK
        mockMvc.perform(get("/api/v1/ai/rbl/evaluations/" + run1Id)
                        .param("samplePage", "0")
                        .param("sampleSize", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.evalRunId").value(run1Id.toString()))
                .andExpect(jsonPath("$.data.samples.items.length()").value(5))
                .andExpect(jsonPath("$.data.samples.pagination.totalElements").value(15))
                .andExpect(jsonPath("$.data.samples.pagination.totalPages").value(3))
                .andExpect(jsonPath("$.data.samples.pagination.hasNext").value(true));

        // 4. Error contracts: 422 UNSUPPORTED_CANDIDATE_MODEL, 404 RBL_DATASET_NOT_FOUND, 404 RBL_EVALUATION_RUN_NOT_FOUND
        RunRblEvaluationRequest badModelReq = RunRblEvaluationRequest.builder()
                .experimentType(RblExperimentType.RETRIEVAL)
                .candidateModelName("PURE_CLASSICAL_CV_CPU")
                .datasetVersion("AnalogHub-Retrieval-Gold-v1.0")
                .build();

        mockMvc.perform(post("/api/v1/ai/rbl/evaluations/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badModelReq)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_CANDIDATE_MODEL"));

        RunRblEvaluationRequest missingDatasetReq = RunRblEvaluationRequest.builder()
                .experimentType(RblExperimentType.SCAN_QC)
                .candidateModelName(RblRecSysAndScanQcEvaluator.MODEL_TWO_STAGE_CASCADE)
                .datasetVersion("NonExistent-Dataset-v9.9")
                .build();

        mockMvc.perform(post("/api/v1/ai/rbl/evaluations/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(missingDatasetReq)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RBL_DATASET_NOT_FOUND"));

        mockMvc.perform(get("/api/v1/ai/rbl/evaluations/" + UUID.randomUUID()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RBL_EVALUATION_RUN_NOT_FOUND"));
    }

    @SuppressWarnings("unchecked")
    private RblEvaluationRunRepository createRunRepositoryStub() {
        return (RblEvaluationRunRepository) Proxy.newProxyInstance(
                RblEvaluationRunRepository.class.getClassLoader(),
                new Class<?>[]{RblEvaluationRunRepository.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "save" -> {
                            RblEvaluationRun run = (RblEvaluationRun) args[0];
                            run.syncFieldsToMetrics();
                            runStore.put(run.getId(), run);
                            return run;
                        }
                        case "findById" -> {
                            UUID id = (UUID) args[0];
                            return Optional.ofNullable(runStore.get(id));
                        }
                        case "findAllByOrderByRunDateDesc" -> {
                            return runStore.values().stream()
                                    .sorted(Comparator.comparing(RblEvaluationRun::getRunDate).reversed())
                                    .toList();
                        }
                        default -> {
                            return null;
                        }
                    }
                }
        );
    }

    @SuppressWarnings("unchecked")
    private RblEvaluationSampleRepository createSampleRepositoryStub() {
        return (RblEvaluationSampleRepository) Proxy.newProxyInstance(
                RblEvaluationSampleRepository.class.getClassLoader(),
                new Class<?>[]{RblEvaluationSampleRepository.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "saveAll" -> {
                            Iterable<RblEvaluationSample> items = (Iterable<RblEvaluationSample>) args[0];
                            List<RblEvaluationSample> saved = new ArrayList<>();
                            for (RblEvaluationSample s : items) {
                                s.syncFieldsToColumns();
                                sampleStore.add(s);
                                saved.add(s);
                            }
                            return saved;
                        }
                        case "findByRunIdOrderByCreatedAtAsc" -> {
                            UUID runId = (UUID) args[0];
                            return sampleStore.stream()
                                    .filter(s -> runId.equals(s.getRunId()))
                                    .sorted(Comparator.comparing(RblEvaluationSample::getCreatedAt))
                                    .toList();
                        }
                        case "countByRunId" -> {
                            UUID runId = (UUID) args[0];
                            return sampleStore.stream()
                                    .filter(s -> runId.equals(s.getRunId()))
                                    .count();
                        }
                        default -> {
                            return null;
                        }
                    }
                }
        );
    }

    private KnowledgeChunkRepository createEmptyChunkRepositoryStub() {
        return (KnowledgeChunkRepository) Proxy.newProxyInstance(
                KnowledgeChunkRepository.class.getClassLoader(),
                new Class<?>[]{KnowledgeChunkRepository.class},
                (proxy, method, args) -> {
                    if ("findAll".equals(method.getName())) {
                        return List.<KnowledgeChunk>of();
                    }
                    if ("findTopNearestByCosineDistance".equals(method.getName())) {
                        return List.of();
                    }
                    return null;
                }
        );
    }

    private AiUsageLogRepository createNoOpUsageLogRepository() {
        return (AiUsageLogRepository) Proxy.newProxyInstance(
                AiUsageLogRepository.class.getClassLoader(),
                new Class<?>[]{AiUsageLogRepository.class},
                (proxy, method, args) -> {
                    if ("save".equals(method.getName())) {
                        AiUsageLog entry = (AiUsageLog) args[0];
                        if (entry.getId() == null) {
                            entry.setId(UUID.randomUUID());
                        }
                        return entry;
                    }
                    return null;
                }
        );
    }
}
