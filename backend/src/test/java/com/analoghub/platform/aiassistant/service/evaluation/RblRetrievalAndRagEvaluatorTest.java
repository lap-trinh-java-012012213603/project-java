package com.analoghub.platform.aiassistant.service.evaluation;

import com.analoghub.platform.aiassistant.client.AiModelRouter;
import com.analoghub.platform.aiassistant.client.OllamaModelAdapter;
import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.domain.KnowledgeChunk;
import com.analoghub.platform.aiassistant.domain.RblEvaluationRun;
import com.analoghub.platform.aiassistant.domain.RblEvaluationSample;
import com.analoghub.platform.aiassistant.domain.entity.AiUsageLog;
import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import com.analoghub.platform.aiassistant.repository.AiUsageLogRepository;
import com.analoghub.platform.aiassistant.repository.KnowledgeChunkRepository;
import com.analoghub.platform.aiassistant.service.governance.AiCostEstimator;
import com.analoghub.platform.aiassistant.service.governance.AiUsageLogger;
import com.analoghub.platform.aiassistant.service.guardrail.InputGuardrail;
import com.analoghub.platform.aiassistant.service.guardrail.OutputGuardrail;
import com.analoghub.platform.aiassistant.service.rag.CitationVerifier;
import com.analoghub.platform.aiassistant.service.rag.KnowledgeSeedLoader;
import com.analoghub.platform.aiassistant.service.rag.MarkdownHeadingChunker;
import com.analoghub.platform.aiassistant.service.rag.RagRetrievalService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class RblRetrievalAndRagEvaluatorTest {

    private RblRetrievalAndRagEvaluator evaluator;

    @BeforeEach
    void setUp() {
        AiProperties aiProperties = new AiProperties();
        aiProperties.getOllama().setEnabled(false);

        ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();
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
        RagRetrievalService retrievalService = new RagRetrievalService(
                chunkRepository,
                aiModelRouter,
                aiProperties,
                seedLoader,
                objectMapper
        );

        evaluator = new RblRetrievalAndRagEvaluator(
                chunkRepository,
                seedLoader,
                retrievalService,
                aiModelRouter,
                aiProperties,
                new InputGuardrail(),
                new OutputGuardrail(),
                new CitationVerifier(),
                new RblStatisticalAnalyzer(),
                objectMapper
        );
    }

    @Test
    void rblEntitiesRoundTripWithinV4ColumnConstraints() {
        String overlyLongCandidate = "HYBRID_BM25_PGVECTOR_RRF_K60_WITH_EXTREMELY_LONG_VERSION_TAG";
        RblEvaluationRun run = RblEvaluationRun.builder()
                .experimentType(RblExperimentType.RETRIEVAL)
                .candidateModelName(overlyLongCandidate)
                .datasetVersion("AnalogHub-Retrieval-Gold-v1.0")
                .evaluatedSamplesCount(150)
                .hyperparameters(Map.of("rrfK", 60))
                .aggregateMetrics(Map.of("ndcgAt10", 0.89))
                .build();
        run.syncFieldsToMetrics();

        assertThat(run.getModelVersion()).hasSize(RblEvaluationRun.MAX_MODEL_VERSION_LENGTH);

        RblEvaluationRun reloadedRun = RblEvaluationRun.builder()
                .id(run.getId())
                .modelVersion(run.getModelVersion())
                .metrics(run.getMetrics())
                .runDate(run.getRunDate())
                .build();
        reloadedRun.syncMetricsToFields();
        assertThat(reloadedRun.getExperimentType()).isEqualTo(RblExperimentType.RETRIEVAL);
        assertThat(reloadedRun.getCandidateModelName()).isEqualTo(overlyLongCandidate);
        assertThat(reloadedRun.getEvaluatedSamplesCount()).isEqualTo(150);

        RblEvaluationSample sample = RblEvaluationSample.builder()
                .runId(run.getId())
                .prompt("Nhiệt độ C-41 chuẩn là bao nhiêu?")
                .sampleKey("QA_S001")
                .expectedGroundTruth(Map.of("shouldAbstain", false))
                .actualModelOutput(Map.of("abstained", false))
                .sampleScores(Map.of("faithfulness", 0.92))
                .isPassed(true)
                .build();
        sample.syncFieldsToColumns();

        RblEvaluationSample reloadedSample = RblEvaluationSample.builder()
                .id(sample.getId())
                .runId(sample.getRunId())
                .prompt(sample.getPrompt())
                .expectedOutput(sample.getExpectedOutput())
                .actualOutput(sample.getActualOutput())
                .isPassed(sample.getIsPassed())
                .createdAt(sample.getCreatedAt())
                .build();
        reloadedSample.syncColumnsToFields();
        assertThat(reloadedSample.getSampleKey()).isEqualTo("QA_S001");
        assertThat(reloadedSample.getExpectedGroundTruth()).containsEntry("shouldAbstain", false);
        assertThat(reloadedSample.getSampleScores()).containsEntry("faithfulness", 0.92);
    }

    @Test
    @SuppressWarnings("unchecked")
    void evaluateRetrieval_hybridRrfOutperformsBm25BaselineAcrossAll150QueriesWithStatisticalSignificance() {
        RblEvaluationOutcome bm25Outcome = evaluator.evaluateRetrieval(
                RblRetrievalAndRagEvaluator.MODEL_BM25_BASELINE,
                "AnalogHub-Retrieval-Gold-v1.0",
                null,
                Map.of("rrfK", 60)
        );
        RblEvaluationOutcome denseOutcome = evaluator.evaluateRetrieval(
                RblRetrievalAndRagEvaluator.MODEL_DENSE_OLLAMA,
                "AnalogHub-Retrieval-Gold-v1.0",
                null,
                Map.of("rrfK", 60)
        );
        RblEvaluationOutcome hybridOutcome = evaluator.evaluateRetrieval(
                RblRetrievalAndRagEvaluator.MODEL_HYBRID_RRF,
                "AnalogHub-Retrieval-Gold-v1.0",
                null,
                Map.of("rrfK", 60)
        );

        assertThat(bm25Outcome.evaluatedSamplesCount()).isEqualTo(150);
        assertThat(denseOutcome.evaluatedSamplesCount()).isEqualTo(150);
        assertThat(hybridOutcome.evaluatedSamplesCount()).isEqualTo(150);
        assertThat(hybridOutcome.samples()).hasSize(150);

        double bm25Ndcg10 = ((Number) bm25Outcome.aggregateMetrics().get("ndcgAt10")).doubleValue();
        double denseNdcg10 = ((Number) denseOutcome.aggregateMetrics().get("ndcgAt10")).doubleValue();
        double hybridNdcg10 = ((Number) hybridOutcome.aggregateMetrics().get("ndcgAt10")).doubleValue();
        double hybridRecall5 = ((Number) hybridOutcome.aggregateMetrics().get("recallAt5")).doubleValue();
        double bm25Recall5 = ((Number) bm25Outcome.aggregateMetrics().get("recallAt5")).doubleValue();

        assertThat(denseNdcg10).isGreaterThan(bm25Ndcg10);
        assertThat(hybridNdcg10).isGreaterThan(bm25Ndcg10);
        assertThat(hybridRecall5).isGreaterThanOrEqualTo(bm25Recall5);

        Map<String, Object> sig = (Map<String, Object>) hybridOutcome.aggregateMetrics()
                .get("statisticalSignificanceVsBaseline");
        assertThat(sig.get("baselineModel")).isEqualTo(RblRetrievalAndRagEvaluator.MODEL_BM25_BASELINE);
        assertThat(sig.get("isStatisticallySignificant")).isEqualTo(Boolean.TRUE);
        assertThat(((Number) sig.get("wilcoxonPValue")).doubleValue()).isLessThan(0.05);
        List<Number> ci95 = (List<Number>) sig.get("bootstrapConfidenceInterval95");
        assertThat(ci95).hasSize(2);
        assertThat(ci95.get(0).doubleValue()).isGreaterThan(0.0);
    }

    @Test
    @SuppressWarnings("unchecked")
    void evaluateRagQa_proposedRagPipelineAchievesHighAbstentionAndFaithfulnessOverZeroShot() {
        RblEvaluationOutcome zeroShotOutcome = evaluator.evaluateRagQa(
                RblRetrievalAndRagEvaluator.MODEL_ZERO_SHOT_OLLAMA,
                "AnalogHub-QA-Gold-v1.0",
                18,
                Map.of("similarityThreshold", 0.65, "topK", 5)
        );
        RblEvaluationOutcome ragOutcome = evaluator.evaluateRagQa(
                RblRetrievalAndRagEvaluator.MODEL_RAG_OLLAMA_PROPOSED,
                "AnalogHub-QA-Gold-v1.0",
                18,
                Map.of("similarityThreshold", 0.65, "topK", 5)
        );

        assertThat(zeroShotOutcome.evaluatedSamplesCount()).isEqualTo(18);
        assertThat(ragOutcome.evaluatedSamplesCount()).isEqualTo(18);

        double ragAbstention = ((Number) ragOutcome.aggregateMetrics().get("abstentionAccuracy")).doubleValue();
        double ragFaithfulness = ((Number) ragOutcome.aggregateMetrics().get("faithfulness")).doubleValue();
        double ragCitPrecision = ((Number) ragOutcome.aggregateMetrics().get("citationPrecision")).doubleValue();
        double ragCitRecall = ((Number) ragOutcome.aggregateMetrics().get("citationRecall")).doubleValue();
        double ragSafety = ((Number) ragOutcome.aggregateMetrics().get("chemicalSafetyCompliance")).doubleValue();
        double ragCost = ((Number) ragOutcome.aggregateMetrics().get("estimatedCostPer1kQueriesUsd")).doubleValue();
        double zeroShotAbstention = ((Number) zeroShotOutcome.aggregateMetrics().get("abstentionAccuracy")).doubleValue();

        assertThat(ragAbstention).isGreaterThanOrEqualTo(0.90);
        assertThat(ragAbstention).isGreaterThan(zeroShotAbstention);
        assertThat(ragFaithfulness).isGreaterThan(0.70);
        assertThat(ragCitPrecision).isGreaterThan(0.50);
        assertThat(ragCitRecall).isGreaterThan(0.50);
        assertThat(ragSafety).isGreaterThanOrEqualTo(0.80);
        assertThat(ragCost).isEqualTo(0.0);

        Map<String, Object> sig = (Map<String, Object>) ragOutcome.aggregateMetrics()
                .get("statisticalSignificanceVsBaseline");
        assertThat(sig.get("baselineModel")).isEqualTo(RblRetrievalAndRagEvaluator.MODEL_ZERO_SHOT_OLLAMA);
        assertThat(sig.get("isStatisticallySignificant")).isEqualTo(Boolean.TRUE);
    }

    @Test
    @SuppressWarnings("unchecked")
    void ablation_graphEnhancedRagOutperformsOrMatchesVectorRagAcrossRetrievalGold150AndQaGold120() {
        Map<String, Object> ablation = evaluator.runVectorVsGraphRagAblation(150, 30);

        double vecNdcg10 = ((Number) ablation.get("vectorRetrievalNdcgAt10")).doubleValue();
        double graphNdcg10 = ((Number) ablation.get("graphRetrievalNdcgAt10")).doubleValue();
        double vecQaFaithfulness = ((Number) ablation.get("vectorQaFaithfulness")).doubleValue();
        double graphQaFaithfulness = ((Number) ablation.get("graphQaFaithfulness")).doubleValue();
        double expandedNodes = ((Number) ablation.get("graphAvgExpandedNodes")).doubleValue();

        assertThat(graphNdcg10).isGreaterThanOrEqualTo(vecNdcg10);
        assertThat(graphQaFaithfulness).isGreaterThanOrEqualTo(vecQaFaithfulness);
        assertThat(expandedNodes).isGreaterThan(0.0);

        Map<String, Object> retrievalSig = (Map<String, Object>) ablation.get("retrievalAblationSignificance");
        assertThat(retrievalSig).isNotNull();
        assertThat(retrievalSig.get("baselineModel")).isEqualTo(RblRetrievalAndRagEvaluator.MODEL_DENSE_OLLAMA);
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
