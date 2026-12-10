package com.analoghub.platform.aiassistant.service.evaluation;

import com.analoghub.platform.aiassistant.client.AiModelRouter;
import com.analoghub.platform.aiassistant.client.OllamaModelAdapter;
import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.domain.entity.AiUsageLog;
import com.analoghub.platform.aiassistant.repository.AiUsageLogRepository;
import com.analoghub.platform.aiassistant.service.cv.ClassicalCvAnalyzer;
import com.analoghub.platform.aiassistant.service.governance.AiCostEstimator;
import com.analoghub.platform.aiassistant.service.governance.AiUsageLogger;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class RblRecSysAndScanQcEvaluatorTest {

    private RblRecSysAndScanQcEvaluator evaluator;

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

        evaluator = new RblRecSysAndScanQcEvaluator(
                aiModelRouter,
                aiProperties,
                new ClassicalCvAnalyzer(),
                new RblStatisticalAnalyzer(),
                objectMapper
        );
    }

    @Test
    @SuppressWarnings("unchecked")
    void ablation_fiveSignalCommunityRecSysImprovesNdcg5AndColdStartOverFourSignalBaseline() {
        Map<String, Object> ablation = evaluator.runFourVsFiveSignalRecSysAblation(null);

        double fourSigNdcg5 = ((Number) ablation.get("fourSignalNdcgAt5")).doubleValue();
        double fiveSigNdcg5 = ((Number) ablation.get("fiveSignalNdcgAt5")).doubleValue();
        double fourSigColdNdcg5 = ((Number) ablation.get("fourSignalColdStartNdcgAt5")).doubleValue();
        double fiveSigColdNdcg5 = ((Number) ablation.get("fiveSignalColdStartNdcgAt5")).doubleValue();
        double fourSigColdRecall5 = ((Number) ablation.get("fourSignalColdStartRecallAt5")).doubleValue();
        double fiveSigColdRecall5 = ((Number) ablation.get("fiveSignalColdStartRecallAt5")).doubleValue();

        assertThat(fiveSigNdcg5).isGreaterThan(fourSigNdcg5);
        assertThat(fiveSigColdNdcg5).isGreaterThan(fourSigColdNdcg5);
        assertThat(fiveSigColdRecall5).isGreaterThanOrEqualTo(fourSigColdRecall5);

        Map<String, Object> sig = (Map<String, Object>) ablation.get("ablationSignificance");
        assertThat(sig).isNotNull();
        assertThat(sig.get("baselineModel")).isEqualTo(RblRecSysAndScanQcEvaluator.MODEL_HYBRID_4_SIGNAL);
        assertThat(((Number) sig.get("meanDelta")).doubleValue()).isGreaterThan(0.0);
    }

    @Test
    void scanQcTwoStageCascadeAchievesHighMacroF1AtZeroCost() {
        RblEvaluationOutcome outcome = evaluator.evaluateScanQc(
                RblRecSysAndScanQcEvaluator.MODEL_TWO_STAGE_CASCADE,
                RblRecSysAndScanQcEvaluator.DEFAULT_SCAN_QC_DATASET_VERSION,
                30,
                Map.of()
        );

        assertThat(outcome.evaluatedSamplesCount()).isEqualTo(30);
        assertThat(((Number) outcome.aggregateMetrics().get("macroF1Score")).doubleValue()).isGreaterThanOrEqualTo(0.88);
        assertThat(((Number) outcome.aggregateMetrics().get("estimatedCostPer100RollsUsd")).doubleValue()).isEqualTo(0.0);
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
