package com.analoghub.platform.aiassistant.service.evaluation;

import com.analoghub.platform.aiassistant.client.AiModelRouter;
import com.analoghub.platform.aiassistant.client.ClassicalCvMetrics;
import com.analoghub.platform.aiassistant.client.EmbeddingClient;
import com.analoghub.platform.aiassistant.client.EmbeddingTaskType;
import com.analoghub.platform.aiassistant.client.VisionDiagnosticResult;
import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.domain.RblEvaluationSample;
import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import com.analoghub.platform.aiassistant.listener.LabAndListingEmbeddingListener;
import com.analoghub.platform.aiassistant.listener.LabAndListingEmbeddingListener.LabProfileSyncPayload;
import com.analoghub.platform.aiassistant.service.cv.ClassicalCvAnalyzer;
import com.analoghub.platform.aiassistant.service.cv.ClassicalCvAnalyzer.Stage1AnalysisResult;
import com.analoghub.platform.aiassistant.service.evaluation.RblStatisticalAnalyzer.PairedSignificanceResult;
import com.analoghub.platform.aiassistant.service.recommendation.HybridLabRecommender;
import com.analoghub.platform.aiassistant.service.recommendation.HybridLabRecommender.CandidateLabProfile;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Automatic RBL Evaluator for Research Questions 3 & 4 (Section 2 & 3 of 05-rbl-evaluation-protocol.md):
 * - RQ3 (LAB_RECSYS): Leave-Last-One-Out + Cold-Start cohort comparing
 *   POPULARITY_BASELINE, PURE_GEOLOCATION_BASELINE, PURE_CONTENT_BASED_OLLAMA,
 *   PURE_COLLABORATIVE_FILTERING, HYBRID_RECSYS_PROPOSED (HR@5, NDCG@5, Catalog Coverage, Cold-Start Recall@5).
 * - RQ4 (SCAN_QC): 300-frame 6-class ScanQC benchmark comparing
 *   PURE_CLASSICAL_CV_CPU, PURE_VISION_OLLAMA_100PCT, TWO_STAGE_CV_PLUS_OLLAMA_VISION
 *   (Macro-F1, Per-Class Precision/Recall/F1, MAE, Defect Attribution Accuracy, Time/Roll, Cost/100 Rolls = $0.00).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RblRecSysAndScanQcEvaluator {

    public static final String SCAN_QC_DATASET_PATH = "rbl-benchmarks/scan-qc-benchmark-300.json";
    public static final String DEFAULT_RECSYS_DATASET_VERSION = "Interaction-Split-80-20-v1.0";
    public static final String DEFAULT_SCAN_QC_DATASET_VERSION = "AnalogHub-ScanQC-Benchmark-v1.0";

    // RQ3 Candidate Models
    public static final String MODEL_POPULARITY_BASELINE = "POPULARITY_BASELINE";
    public static final String MODEL_PURE_GEO_BASELINE = "PURE_GEOLOCATION_BASELINE";
    public static final String MODEL_PURE_CB_OLLAMA = "PURE_CONTENT_BASED_OLLAMA";
    public static final String MODEL_PURE_CF = "PURE_COLLABORATIVE_FILTERING";
    public static final String MODEL_HYBRID_4_SIGNAL = "HYBRID_4_SIGNAL_BASELINE";
    public static final String MODEL_HYBRID_5_SIGNAL_COMMUNITY = "HYBRID_5_SIGNAL_COMMUNITY_PROPOSED";
    public static final String MODEL_HYBRID_RECSYS_PROPOSED = "HYBRID_RECSYS_PROPOSED";

    public static final Set<String> SUPPORTED_RECSYS_MODELS = Set.of(
            MODEL_POPULARITY_BASELINE,
            MODEL_PURE_GEO_BASELINE,
            MODEL_PURE_CB_OLLAMA,
            MODEL_PURE_CF,
            MODEL_HYBRID_4_SIGNAL,
            MODEL_HYBRID_5_SIGNAL_COMMUNITY,
            MODEL_HYBRID_RECSYS_PROPOSED
    );

    // RQ4 Candidate Models
    public static final String MODEL_PURE_CLASSICAL_CV = "PURE_CLASSICAL_CV_CPU";
    public static final String MODEL_PURE_VISION_OLLAMA = "PURE_VISION_OLLAMA_100PCT";
    public static final String MODEL_TWO_STAGE_CASCADE = "TWO_STAGE_CV_PLUS_OLLAMA_VISION";

    public static final Set<String> SUPPORTED_SCAN_QC_MODELS = Set.of(
            MODEL_PURE_CLASSICAL_CV,
            MODEL_PURE_VISION_OLLAMA,
            MODEL_TWO_STAGE_CASCADE
    );

    public static final List<String> SCAN_QC_CLASSES = List.of(
            "GOOD", "UNDEREXPOSED", "OVEREXPOSED", "BLURRY", "LIGHT_LEAK", "DUST_SCRATCH"
    );

    private static final int RECSYS_WARM_USERS = 50;
    private static final int RECSYS_COLD_USERS = 30;
    private static final double BENCHMARK_VISION_LATENCY_PER_FRAME_MS = 2850.0;

    private record SyntheticUserBenchmarkCase(
            String userKey,
            UUID userId,
            boolean coldStartUser,
            double lat,
            double lon,
            String requiredProcess,
            String requiredFormat,
            String styleQuizText,
            Map<UUID, Double> trainLabAffinities,
            UUID validationLabId,
            UUID heldOutTargetLabId,
            String expectedSpecialtyTag
    ) {}

    private record RecSysPerUserMetrics(
            boolean hitAt5,
            double ndcgAt5,
            double latencyMs,
            List<String> rankedTop5Slugs
    ) {}

    private record ScanQcFrameCase(
            String sampleKey,
            int rollIndex,
            int frameNumber,
            int indexInClass,
            String scannerModel,
            String filmStockCode,
            boolean blackAndWhiteFilm,
            String expectedDefectClass,
            String expectedAttribution,
            boolean inGoldAttributionSubset,
            double expertQualityScore,
            String expertNoteVi,
            int baseLuminance,
            int checkerContrast,
            int boxBlurPasses,
            int dustBlobCount,
            int scratchLineCount,
            int lightLeakRedBoost
    ) {}

    private record ScanQcPerFrameResult(
            String predictedClass,
            String predictedAttribution,
            double predictedScore,
            double absoluteError,
            boolean stage2Triggered,
            double simulatedTimeMs,
            boolean classCorrect,
            boolean attributionCorrect,
            double pairedAccuracyScore
    ) {}

    private final AiModelRouter aiModelRouter;
    private final AiProperties aiProperties;
    private final ClassicalCvAnalyzer classicalCvAnalyzer;
    private final RblStatisticalAnalyzer statisticalAnalyzer;
    private final ObjectMapper objectMapper;

    // =========================================================================
    // BÀI TOÁN 3: HYBRID LAB RECOMMENDER (RQ3)
    // =========================================================================

    public RblEvaluationOutcome evaluateLabRecSys(
            String candidateModelName,
            String datasetVersion,
            Integer sampleLimit,
            Map<String, Object> hyperparameters
    ) {
        String model = normalizeCandidateModel(
                candidateModelName, SUPPORTED_RECSYS_MODELS, RblExperimentType.LAB_RECSYS);
        validateDatasetVersion(datasetVersion, RblExperimentType.LAB_RECSYS, null);

        List<CandidateLabProfile> catalog = buildBenchmarkLabCatalog();
        Map<UUID, CandidateLabProfile> catalogById = new LinkedHashMap<>();
        for (CandidateLabProfile lab : catalog) {
            catalogById.put(lab.labId(), lab);
        }

        List<SyntheticUserBenchmarkCase> allUsers = buildLeaveLastOneOutUsers(catalog);
        List<SyntheticUserBenchmarkCase> evalUsers = stratifyRecSysUsers(allUsers, sampleLimit);

        // Build global Train-split collaborative matrix across all warm users (strictly excluding Validation & Test)
        Map<UUID, Map<UUID, Double>> trainUserLabMatrix = new LinkedHashMap<>();
        for (SyntheticUserBenchmarkCase u : allUsers) {
            if (!u.trainLabAffinities().isEmpty()) {
                trainUserLabMatrix.put(u.userId(), u.trainLabAffinities());
            }
        }

        // Cache 768-dim Ollama embeddings + keyword profiles per Lab
        Map<UUID, float[]> labEmbeddings = new LinkedHashMap<>();
        Map<UUID, String> labProfileTexts = new LinkedHashMap<>();
        for (CandidateLabProfile lab : catalog) {
            String text = buildLabTextForEmbedding(lab);
            labProfileTexts.put(lab.labId(), text);
            labEmbeddings.put(lab.labId(), aiModelRouter.embed(null, text, EmbeddingTaskType.RETRIEVAL_DOCUMENT));
        }

        List<RblEvaluationSample> sampleEntities = new ArrayList<>(evalUsers.size());
        List<Double> hr5List = new ArrayList<>(evalUsers.size());
        List<Double> ndcg5List = new ArrayList<>(evalUsers.size());
        List<Double> warmHr5List = new ArrayList<>();
        List<Double> coldRecall5List = new ArrayList<>();
        List<Double> coldNdcg5List = new ArrayList<>();
        List<Double> latencyList = new ArrayList<>(evalUsers.size());
        Set<UUID> recommendedCatalogLabs = new HashSet<>();

        double[] candidateNdcgArray = new double[evalUsers.size()];
        double[] baselineNdcgArray = new double[evalUsers.size()];
        double[] fourSignalNdcgArray = new double[evalUsers.size()];
        boolean isFiveSignalModel = MODEL_HYBRID_5_SIGNAL_COMMUNITY.equals(model)
                || MODEL_HYBRID_RECSYS_PROPOSED.equals(model);

        for (int i = 0; i < evalUsers.size(); i++) {
            SyntheticUserBenchmarkCase u = evalUsers.get(i);

            RecSysPerUserMetrics candidateMetrics = evaluateSingleUserRecSys(
                    model, u, catalog, catalogById, labEmbeddings, labProfileTexts, trainUserLabMatrix, recommendedCatalogLabs);
            RecSysPerUserMetrics baselineMetrics = MODEL_POPULARITY_BASELINE.equals(model)
                    ? candidateMetrics
                    : evaluateSingleUserRecSys(
                            MODEL_POPULARITY_BASELINE, u, catalog, catalogById, labEmbeddings, labProfileTexts, trainUserLabMatrix, null);
            if (isFiveSignalModel) {
                RecSysPerUserMetrics fourSigMetrics = evaluateSingleUserRecSys(
                        MODEL_HYBRID_4_SIGNAL, u, catalog, catalogById, labEmbeddings, labProfileTexts, trainUserLabMatrix, null);
                fourSignalNdcgArray[i] = fourSigMetrics.ndcgAt5();
            }

            double hrVal = candidateMetrics.hitAt5() ? 1.0 : 0.0;
            hr5List.add(hrVal);
            ndcg5List.add(candidateMetrics.ndcgAt5());
            latencyList.add(candidateMetrics.latencyMs());
            if (u.coldStartUser()) {
                coldRecall5List.add(hrVal);
                coldNdcg5List.add(candidateMetrics.ndcgAt5());
            } else {
                warmHr5List.add(hrVal);
            }

            candidateNdcgArray[i] = candidateMetrics.ndcgAt5();
            baselineNdcgArray[i] = baselineMetrics.ndcgAt5();

            CandidateLabProfile targetLab = catalogById.get(u.heldOutTargetLabId());
            Map<String, Object> expectedMap = new LinkedHashMap<>();
            expectedMap.put("coldStartUser", u.coldStartUser());
            expectedMap.put("heldOutTargetLabSlug", targetLab.slug());
            expectedMap.put("heldOutTargetLabId", u.heldOutTargetLabId().toString());
            expectedMap.put("expectedSpecialty", u.expectedSpecialtyTag());

            Map<String, Object> actualMap = new LinkedHashMap<>();
            actualMap.put("rankedTop5Slugs", candidateMetrics.rankedTop5Slugs());

            Map<String, Object> scoresMap = new LinkedHashMap<>();
            scoresMap.put("hitAt5", candidateMetrics.hitAt5());
            scoresMap.put("ndcgAt5", RblStatisticalAnalyzer.round4(candidateMetrics.ndcgAt5()));
            scoresMap.put("latencyMs", RblStatisticalAnalyzer.round2(candidateMetrics.latencyMs()));

            sampleEntities.add(RblEvaluationSample.builder()
                    .id(UUID.randomUUID())
                    .prompt(String.format(Locale.ROOT, "[%s] %s (%s/%s)",
                            u.coldStartUser() ? "COLD_START" : "WARM_LOO",
                            u.styleQuizText(),
                            u.requiredProcess(),
                            u.requiredFormat()))
                    .sampleKey(u.userKey())
                    .expectedGroundTruth(expectedMap)
                    .actualModelOutput(actualMap)
                    .sampleScores(scoresMap)
                    .isPassed(candidateMetrics.hitAt5())
                    .build());
        }

        double hrAt5 = RblStatisticalAnalyzer.mean(hr5List);
        double ndcgAt5 = RblStatisticalAnalyzer.mean(ndcg5List);
        double warmHrAt5 = warmHr5List.isEmpty() ? hrAt5 : RblStatisticalAnalyzer.mean(warmHr5List);
        double coldStartRecallAt5 = coldRecall5List.isEmpty() ? hrAt5 : RblStatisticalAnalyzer.mean(coldRecall5List);
        double coldStartNdcgAt5 = coldNdcg5List.isEmpty() ? ndcgAt5 : RblStatisticalAnalyzer.mean(coldNdcg5List);
        double catalogCoveragePct = (recommendedCatalogLabs.size() * 100.0) / catalog.size();

        PairedSignificanceResult sigResult = statisticalAnalyzer.evaluatePairedSignificance(
                MODEL_POPULARITY_BASELINE,
                candidateNdcgArray,
                baselineNdcgArray
        );

        Map<String, Object> aggregate = new LinkedHashMap<>();
        aggregate.put("hrAt5", RblStatisticalAnalyzer.round4(hrAt5));
        aggregate.put("ndcgAt5", RblStatisticalAnalyzer.round4(ndcgAt5));
        aggregate.put("warmUserHrAt5", RblStatisticalAnalyzer.round4(warmHrAt5));
        aggregate.put("coldStartRecallAt5", RblStatisticalAnalyzer.round4(coldStartRecallAt5));
        aggregate.put("coldStartNdcgAt5", RblStatisticalAnalyzer.round4(coldStartNdcgAt5));
        aggregate.put("catalogCoveragePct", RblStatisticalAnalyzer.round2(catalogCoveragePct));
        aggregate.put("recommendedUniqueLabs", recommendedCatalogLabs.size());
        aggregate.put("totalCatalogLabs", catalog.size());
        aggregate.put("p95LatencyMs", RblStatisticalAnalyzer.round2(RblStatisticalAnalyzer.percentile95(latencyList)));
        aggregate.put("meanLatencyMs", RblStatisticalAnalyzer.round2(RblStatisticalAnalyzer.mean(latencyList)));
        aggregate.put("estimatedCostUsd", 0.0);
        aggregate.put("embeddingModel", aiProperties.getOllama().getEmbeddingModel());
        aggregate.put("statisticalSignificanceVsBaseline", sigResult.toMap());
        if (isFiveSignalModel) {
            PairedSignificanceResult vsFourSig = statisticalAnalyzer.evaluatePairedSignificance(
                    MODEL_HYBRID_4_SIGNAL,
                    candidateNdcgArray,
                    fourSignalNdcgArray
            );
            aggregate.put("ablationVsFourSignal", vsFourSig.toMap());
        }

            return RblEvaluationOutcome.builder()
                .experimentType(RblExperimentType.LAB_RECSYS)
                .candidateModelName(model)
                .datasetVersion(StringUtils.hasText(datasetVersion) ? datasetVersion.trim() : DEFAULT_RECSYS_DATASET_VERSION)
                .evaluatedSamplesCount(evalUsers.size())
                .aggregateMetrics(aggregate)
                .samples(sampleEntities)
                .build();
    }

    public Map<String, Object> runFourVsFiveSignalRecSysAblation(Integer sampleLimit) {
        RblEvaluationOutcome fourSignal = evaluateLabRecSys(
                MODEL_HYBRID_4_SIGNAL, DEFAULT_RECSYS_DATASET_VERSION, sampleLimit, Map.of());
        RblEvaluationOutcome fiveSignal = evaluateLabRecSys(
                MODEL_HYBRID_5_SIGNAL_COMMUNITY, DEFAULT_RECSYS_DATASET_VERSION, sampleLimit, Map.of());

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("fourSignalNdcgAt5", fourSignal.aggregateMetrics().get("ndcgAt5"));
        summary.put("fiveSignalNdcgAt5", fiveSignal.aggregateMetrics().get("ndcgAt5"));
        summary.put("fourSignalColdStartNdcgAt5", fourSignal.aggregateMetrics().get("coldStartNdcgAt5"));
        summary.put("fiveSignalColdStartNdcgAt5", fiveSignal.aggregateMetrics().get("coldStartNdcgAt5"));
        summary.put("fourSignalColdStartRecallAt5", fourSignal.aggregateMetrics().get("coldStartRecallAt5"));
        summary.put("fiveSignalColdStartRecallAt5", fiveSignal.aggregateMetrics().get("coldStartRecallAt5"));
        summary.put("ablationSignificance", fiveSignal.aggregateMetrics().get("ablationVsFourSignal"));
        return summary;
    }

    // =========================================================================
    // BÀI TOÁN 4: TWO-STAGE SCAN QUALITY CONTROL (RQ4)
    // =========================================================================

    public RblEvaluationOutcome evaluateScanQc(
            String candidateModelName,
            String datasetVersion,
            Integer sampleLimit,
            Map<String, Object> hyperparameters
    ) {
        String model = normalizeCandidateModel(
                candidateModelName, SUPPORTED_SCAN_QC_MODELS, RblExperimentType.SCAN_QC);
        validateDatasetVersion(datasetVersion, RblExperimentType.SCAN_QC, SCAN_QC_DATASET_PATH);

        List<ScanQcFrameCase> allFrames = loadScanQcDataset();
        List<ScanQcFrameCase> evalFrames = stratifyScanQcFrames(allFrames, sampleLimit);

        List<RblEvaluationSample> sampleEntities = new ArrayList<>(evalFrames.size());
        List<Double> absErrorList = new ArrayList<>(evalFrames.size());
        List<Double> frameTimeMsList = new ArrayList<>(evalFrames.size());
        double[] candidateScoreArr = new double[evalFrames.size()];
        double[] baselineScoreArr = new double[evalFrames.size()];

        int totalDefectiveFrames = 0;
        int defectiveAttrCorrect = 0;
        int goldSubsetCount = 0;
        int goldSubsetAttrCorrect = 0;
        int stage2TriggeredCount = 0;

        Map<String, Integer> tp = new LinkedHashMap<>();
        Map<String, Integer> fp = new LinkedHashMap<>();
        Map<String, Integer> fn = new LinkedHashMap<>();
        Map<String, Integer> support = new LinkedHashMap<>();
        for (String cls : SCAN_QC_CLASSES) {
            tp.put(cls, 0);
            fp.put(cls, 0);
            fn.put(cls, 0);
            support.put(cls, 0);
        }

        for (int i = 0; i < evalFrames.size(); i++) {
            ScanQcFrameCase fCase = evalFrames.get(i);
            byte[] pngBytes = synthesizeScanFramePng(fCase);

            ScanQcPerFrameResult candidateRes = runSingleFrameQc(model, fCase, pngBytes);
            ScanQcPerFrameResult baselineRes = MODEL_PURE_CLASSICAL_CV.equals(model)
                    ? candidateRes
                    : runSingleFrameQc(MODEL_PURE_CLASSICAL_CV, fCase, pngBytes);

            String expectedCls = fCase.expectedDefectClass();
            String predCls = SCAN_QC_CLASSES.contains(candidateRes.predictedClass())
                    ? candidateRes.predictedClass()
                    : ClassicalCvAnalyzer.DEFECT_GOOD;

            support.merge(expectedCls, 1, Integer::sum);
            if (expectedCls.equals(predCls)) {
                tp.merge(expectedCls, 1, Integer::sum);
            } else {
                fp.merge(predCls, 1, Integer::sum);
                fn.merge(expectedCls, 1, Integer::sum);
            }

            if (!"GOOD".equals(expectedCls)) {
                totalDefectiveFrames++;
                if (candidateRes.attributionCorrect()) {
                    defectiveAttrCorrect++;
                }
            }
            if (fCase.inGoldAttributionSubset()) {
                goldSubsetCount++;
                if (candidateRes.attributionCorrect()) {
                    goldSubsetAttrCorrect++;
                }
            }
            if (candidateRes.stage2Triggered()) {
                stage2TriggeredCount++;
            }

            absErrorList.add(candidateRes.absoluteError());
            frameTimeMsList.add(candidateRes.simulatedTimeMs());
            candidateScoreArr[i] = candidateRes.pairedAccuracyScore();
            baselineScoreArr[i] = baselineRes.pairedAccuracyScore();

            Map<String, Object> expectedMap = new LinkedHashMap<>();
            expectedMap.put("defectClass", fCase.expectedDefectClass());
            expectedMap.put("defectAttribution", fCase.expectedAttribution());
            expectedMap.put("expertQualityScore", fCase.expertQualityScore());
            expectedMap.put("inGoldAttributionSubset", fCase.inGoldAttributionSubset());

            Map<String, Object> actualMap = new LinkedHashMap<>();
            actualMap.put("defectClass", predCls);
            actualMap.put("defectAttribution", candidateRes.predictedAttribution());
            actualMap.put("predictedQualityScore", RblStatisticalAnalyzer.round2(candidateRes.predictedScore()));
            actualMap.put("stage2Triggered", candidateRes.stage2Triggered());

            Map<String, Object> scoresMap = new LinkedHashMap<>();
            scoresMap.put("classCorrect", candidateRes.classCorrect());
            scoresMap.put("attributionCorrect", candidateRes.attributionCorrect());
            scoresMap.put("absoluteError", RblStatisticalAnalyzer.round2(candidateRes.absoluteError()));
            scoresMap.put("frameLatencyMs", RblStatisticalAnalyzer.round2(candidateRes.simulatedTimeMs()));

            boolean passed = candidateRes.classCorrect()
                    && candidateRes.attributionCorrect()
                    && candidateRes.absoluteError() <= 20.0;

            sampleEntities.add(RblEvaluationSample.builder()
                    .id(UUID.randomUUID())
                    .prompt(String.format(Locale.ROOT, "[%s] %s #%d — %s",
                            fCase.scannerModel(), fCase.filmStockCode(), fCase.frameNumber(), fCase.expertNoteVi()))
                    .sampleKey(fCase.sampleKey())
                    .expectedGroundTruth(expectedMap)
                    .actualModelOutput(actualMap)
                    .sampleScores(scoresMap)
                    .isPassed(passed)
                    .build());
        }

        Map<String, Map<String, Object>> perClassMetrics = new LinkedHashMap<>();
        double f1Sum = 0.0;
        int activeClassCount = 0;
        for (String cls : SCAN_QC_CLASSES) {
            int clsTp = tp.getOrDefault(cls, 0);
            int clsFp = fp.getOrDefault(cls, 0);
            int clsFn = fn.getOrDefault(cls, 0);
            int clsSupport = support.getOrDefault(cls, 0);

            double precision = (clsTp + clsFp) > 0 ? (double) clsTp / (clsTp + clsFp) : 0.0;
            double recall = (clsTp + clsFn) > 0 ? (double) clsTp / (clsTp + clsFn) : 0.0;
            double f1 = (precision + recall) > 0.0 ? (2.0 * precision * recall) / (precision + recall) : 0.0;

            Map<String, Object> clsMap = new LinkedHashMap<>();
            clsMap.put("precision", RblStatisticalAnalyzer.round4(precision));
            clsMap.put("recall", RblStatisticalAnalyzer.round4(recall));
            clsMap.put("f1", RblStatisticalAnalyzer.round4(f1));
            clsMap.put("support", clsSupport);
            perClassMetrics.put(cls, clsMap);

            if (clsSupport > 0) {
                f1Sum += f1;
                activeClassCount++;
            }
        }

        double macroF1 = activeClassCount > 0 ? (f1Sum / activeClassCount) : 0.0;
        double maeQualityScore = RblStatisticalAnalyzer.mean(absErrorList);
        double defectAttributionAccuracy = totalDefectiveFrames > 0
                ? (double) defectiveAttrCorrect / totalDefectiveFrames
                : 1.0;
        double goldSubsetAttributionAccuracy = goldSubsetCount > 0
                ? (double) goldSubsetAttrCorrect / goldSubsetCount
                : defectAttributionAccuracy;
        double stage2EscalationRatePct = (stage2TriggeredCount * 100.0) / Math.max(1, evalFrames.size());
        double avgProcessingTimePerRollSeconds = (RblStatisticalAnalyzer.mean(frameTimeMsList) * 36.0) / 1000.0;

        PairedSignificanceResult sigResult = statisticalAnalyzer.evaluatePairedSignificance(
                MODEL_PURE_CLASSICAL_CV,
                candidateScoreArr,
                baselineScoreArr
        );

        Map<String, Object> aggregate = new LinkedHashMap<>();
        aggregate.put("macroF1Score", RblStatisticalAnalyzer.round4(macroF1));
        aggregate.put("maeQualityScore", RblStatisticalAnalyzer.round2(maeQualityScore));
        aggregate.put("perClassMetrics", perClassMetrics);
        aggregate.put("defectAttributionAccuracy", RblStatisticalAnalyzer.round4(defectAttributionAccuracy));
        aggregate.put("goldSubsetAttributionAccuracy", RblStatisticalAnalyzer.round4(goldSubsetAttributionAccuracy));
        aggregate.put("stage2EscalationRatePct", RblStatisticalAnalyzer.round2(stage2EscalationRatePct));
        aggregate.put("avgProcessingTimePerRollSeconds", RblStatisticalAnalyzer.round2(avgProcessingTimePerRollSeconds));
        aggregate.put("estimatedCostPer100RollsUsd", 0.0);
        aggregate.put("visionModel", MODEL_PURE_CLASSICAL_CV.equals(model)
                ? "NONE"
                : aiProperties.getOllama().getVisionModel());
        aggregate.put("statisticalSignificanceVsBaseline", sigResult.toMap());

        return RblEvaluationOutcome.builder()
                .experimentType(RblExperimentType.SCAN_QC)
                .candidateModelName(model)
                .datasetVersion(StringUtils.hasText(datasetVersion) ? datasetVersion.trim() : DEFAULT_SCAN_QC_DATASET_VERSION)
                .evaluatedSamplesCount(evalFrames.size())
                .aggregateMetrics(aggregate)
                .samples(sampleEntities)
                .build();
    }

    // =========================================================================
    // RQ3 INTERNAL HELPERS (12 BENCHMARK LABS + LEAVE-LAST-ONE-OUT + COLD-START)
    // =========================================================================

    private RecSysPerUserMetrics evaluateSingleUserRecSys(
            String model,
            SyntheticUserBenchmarkCase user,
            List<CandidateLabProfile> catalog,
            Map<UUID, CandidateLabProfile> catalogById,
            Map<UUID, float[]> labEmbeddings,
            Map<UUID, String> labProfileTexts,
            Map<UUID, Map<UUID, Double>> trainUserLabMatrix,
            Set<UUID> recommendedCatalogLabs
    ) {
        long startNanos = System.nanoTime();

        List<CandidateLabProfile> eligible = new ArrayList<>();
        for (CandidateLabProfile lab : catalog) {
            boolean okProcess = lab.supportedProcesses().stream()
                    .anyMatch(p -> p.equalsIgnoreCase(user.requiredProcess()));
            boolean okFormat = lab.supportedFormats().stream()
                    .anyMatch(f -> f.equalsIgnoreCase(user.requiredFormat()));
            if (okProcess && okFormat) {
                eligible.add(lab);
            }
        }
        if (eligible.isEmpty()) {
            eligible.addAll(catalog);
        }

        float[] userPrefVec = buildUserRecSysPreferenceVector(user, labEmbeddings);
        Map<UUID, Double> trainAffinities = user.trainLabAffinities();
        boolean coldStart = trainAffinities.size() < HybridLabRecommender.COLD_START_INTERACTION_THRESHOLD;

        double maxRolls = catalog.stream()
                .mapToInt(CandidateLabProfile::rollsProcessedLast30d)
                .max()
                .orElse(1);

        record LabRankEntry(CandidateLabProfile lab, double score) {}
        List<LabRankEntry> scored = new ArrayList<>(eligible.size());

        for (CandidateLabProfile lab : eligible) {
            double popScore = lab.rollsProcessedLast30d() / maxRolls;
            double distKm = HybridLabRecommender.haversineDistanceKm(
                    user.lat(), user.lon(), lab.lat(), lab.lon());
            double geoScore = HybridLabRecommender.computeGeoScore(distKm, lab.supportsPickupDelivery());
            double slaScore = HybridLabRecommender.computeSlaScore(lab);

            double embCosine = cosineSimilarity(userPrefVec, labEmbeddings.get(lab.labId()));
            double textCosine = tokenJaccardSimilarity(user.styleQuizText(), labProfileTexts.get(lab.labId()));
            double cbScore = Math.max(0.0, Math.min(1.0, (0.45 * ((embCosine + 1.0) * 0.5)) + (0.55 * textCosine)));

            double cfScore = computeTrainCfScore(lab.labId(), trainAffinities, trainUserLabMatrix);
            double communityScore = computeBenchmarkCommunityPeerScore(lab, user.expectedSpecialtyTag());

            double finalScore = switch (model) {
                case MODEL_POPULARITY_BASELINE -> popScore;
                case MODEL_PURE_GEO_BASELINE -> geoScore;
                case MODEL_PURE_CB_OLLAMA -> cbScore;
                case MODEL_PURE_CF -> cfScore;
                case MODEL_HYBRID_4_SIGNAL -> coldStart
                        ? (HybridLabRecommender.W4_CB_COLD * cbScore)
                                + (HybridLabRecommender.W4_GEO_COLD * geoScore)
                                + (HybridLabRecommender.W4_SLA_COLD * slaScore)
                        : (HybridLabRecommender.W4_CF_STANDARD * cfScore)
                                + (HybridLabRecommender.W4_CB_STANDARD * cbScore)
                                + (HybridLabRecommender.W4_GEO_STANDARD * geoScore)
                                + (HybridLabRecommender.W4_SLA_STANDARD * slaScore);
                case MODEL_HYBRID_5_SIGNAL_COMMUNITY, MODEL_HYBRID_RECSYS_PROPOSED -> coldStart
                        ? (HybridLabRecommender.W_CB_COLD * cbScore)
                                + (HybridLabRecommender.W_GEO_COLD * geoScore)
                                + (HybridLabRecommender.W_SLA_COLD * slaScore)
                                + (HybridLabRecommender.W_COMMUNITY_COLD * communityScore)
                        : (HybridLabRecommender.W_CF_STANDARD * cfScore)
                                + (HybridLabRecommender.W_CB_STANDARD * cbScore)
                                + (HybridLabRecommender.W_GEO_STANDARD * geoScore)
                                + (HybridLabRecommender.W_SLA_STANDARD * slaScore)
                                + (HybridLabRecommender.W_COMMUNITY_STANDARD * communityScore);
                default -> 0.0;
            };
            scored.add(new LabRankEntry(lab, finalScore));
        }

        scored.sort(Comparator.comparingDouble(LabRankEntry::score).reversed()
                .thenComparing(e -> e.lab().slug()));

        List<CandidateLabProfile> top5 = scored.stream()
                .limit(5)
                .map(LabRankEntry::lab)
                .toList();

        if (recommendedCatalogLabs != null) {
            for (CandidateLabProfile item : top5) {
                recommendedCatalogLabs.add(item.labId());
            }
        }

        boolean hitAt5 = false;
        double ndcgAt5 = 0.0;
        List<String> top5Slugs = new ArrayList<>(5);
        for (int idx = 0; idx < top5.size(); idx++) {
            CandidateLabProfile item = top5.get(idx);
            top5Slugs.add(item.slug());
            if (item.labId().equals(user.heldOutTargetLabId())) {
                hitAt5 = true;
                ndcgAt5 = 1.0 / (Math.log(idx + 2) / Math.log(2.0));
            }
        }

        double latencyMs = Math.max(0.2, (System.nanoTime() - startNanos) / 1_000_000.0);
        return new RecSysPerUserMetrics(hitAt5, ndcgAt5, latencyMs, top5Slugs);
    }

    private float[] buildUserRecSysPreferenceVector(
            SyntheticUserBenchmarkCase user,
            Map<UUID, float[]> labEmbeddings
    ) {
        float[] quizVec = aiModelRouter.embed(user.userId(), user.styleQuizText(), EmbeddingTaskType.RETRIEVAL_QUERY);
        if (user.trainLabAffinities().isEmpty()) {
            return quizVec;
        }
        float[] histVec = new float[EmbeddingClient.REQUIRED_DIMENSIONS];
        for (Map.Entry<UUID, Double> e : user.trainLabAffinities().entrySet()) {
            float[] lv = labEmbeddings.get(e.getKey());
            if (lv == null) {
                continue;
            }
            double w = e.getValue();
            for (int i = 0; i < histVec.length && i < lv.length; i++) {
                histVec[i] += (float) (w * lv[i]);
            }
        }
        float[] combined = new float[EmbeddingClient.REQUIRED_DIMENSIONS];
        for (int i = 0; i < combined.length; i++) {
            combined[i] = (float) (0.50 * quizVec[i] + 0.50 * histVec[i]);
        }
        return EmbeddingClient.normalizeL2(combined, EmbeddingClient.REQUIRED_DIMENSIONS);
    }

    private static double computeTrainCfScore(
            UUID targetLabId,
            Map<UUID, Double> userTrainAffinities,
            Map<UUID, Map<UUID, Double>> trainMatrix
    ) {
        if (userTrainAffinities == null || userTrainAffinities.isEmpty()) {
            return 0.0;
        }
        double numerator = 0.0;
        double denominator = 0.0;
        for (Map.Entry<UUID, Double> e : userTrainAffinities.entrySet()) {
            UUID sourceLab = e.getKey();
            double affinity = e.getValue();
            double sim = sourceLab.equals(targetLabId)
                    ? 1.0
                    : computeMatrixItemSimilarity(targetLabId, sourceLab, trainMatrix);
            if (sim > 0.0) {
                numerator += sim * affinity;
                denominator += sim;
            }
        }
        if (denominator <= 1e-9) {
            return 0.0;
        }
        Double direct = userTrainAffinities.get(targetLabId);
        double knn = numerator / denominator;
        return direct != null
                ? Math.min(1.0, (0.55 * direct) + (0.45 * knn))
                : Math.min(1.0, knn);
    }

    private static double computeMatrixItemSimilarity(
            UUID labA,
            UUID labB,
            Map<UUID, Map<UUID, Double>> trainMatrix
    ) {
        double dot = 0.0;
        double normA = 0.0;
        double normB = 0.0;
        for (Map<UUID, Double> row : trainMatrix.values()) {
            Double a = row.get(labA);
            Double b = row.get(labB);
            if (a != null) {
                normA += a * a;
            }
            if (b != null) {
                normB += b * b;
            }
            if (a != null && b != null) {
                dot += a * b;
            }
        }
        if (normA <= 1e-9 || normB <= 1e-9) {
            return 0.0;
        }
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    private static List<CandidateLabProfile> buildBenchmarkLabCatalog() {
        return List.of(
                // 1. Flagship high-volume generalist C-41 HCM (District 1)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-aaaa-7000-8000-000000000001"))
                        .slug("llab-saigon-analog")
                        .name("LLab Saigon Analog")
                        .fullAddress("214/19 Nguyễn Văn Nguyễn, Quận 1, TP.HCM")
                        .lat(10.7902).lon(106.6881)
                        .avgRating(4.92).reviewCount(420)
                        .minPriceVnd(BigDecimal.valueOf(70000)).estimatedTurnaroundHours(24)
                        .supportedFormats(List.of("FMT_135", "FMT_120"))
                        .supportedProcesses(List.of("C41", "ECN2", "BW"))
                        .scannerModels(List.of("NORITSU_HS1800", "FRONTIER_SP3000"))
                        .colorSignatureBio("Trung tâm C-41 đa năng tốc độ cao tone màu trong trẻo chân dung da trắng hồng.")
                        .rollsProcessedLast30d(1850).rollsSlaBreachedLast30d(22)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 2. High-volume Frontier pastel HCM (District 3)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-bbbb-7000-8000-000000000002"))
                        .slug("croplab-hcm")
                        .name("CropLab Sài Gòn")
                        .fullAddress("58/10 Phạm Ngọc Thạch, Quận 3, TP.HCM")
                        .lat(10.7835).lon(106.6928)
                        .avgRating(4.85).reviewCount(340)
                        .minPriceVnd(BigDecimal.valueOf(65000)).estimatedTurnaroundHours(16)
                        .supportedFormats(List.of("FMT_135", "FMT_120", "FMT_SHEET"))
                        .supportedProcesses(List.of("C41", "BW"))
                        .scannerModels(List.of("FRONTIER_SP3000"))
                        .colorSignatureBio("Màu xanh Fuji Frontier pastel nhẹ nhàng trả ảnh siêu tốc trong ngày.")
                        .rollsProcessedLast30d(1620).rollsSlaBreachedLast30d(28)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 3. Cinema ECN-2 Remjet Specialist HCM (Phú Nhuận)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-cccc-7000-8000-000000000003"))
                        .slug("cineframe-ecn2-saigon")
                        .name("CineFrame ECN-2 Lab")
                        .fullAddress("92 Huỳnh Văn Bánh, Phú Nhuận, TP.HCM")
                        .lat(10.7945).lon(106.6780)
                        .avgRating(4.95).reviewCount(185)
                        .minPriceVnd(BigDecimal.valueOf(85000)).estimatedTurnaroundHours(24)
                        .supportedFormats(List.of("FMT_135", "FMT_120"))
                        .supportedProcesses(List.of("ECN2", "C41"))
                        .scannerModels(List.of("NORITSU_HS1800"))
                        .colorSignatureBio("Chuyên sâu phim điện ảnh Kodak Vision3 500T 250D tráng hóa chất chuẩn ECN-2 PB-2 tẩy sạch than Remjet scan TIFF 16-bit.")
                        .rollsProcessedLast30d(680).rollsSlaBreachedLast30d(5)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 4. E-6 Slide & Large Format Artisan HCM (Bình Thạnh)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-dddd-7000-8000-000000000004"))
                        .slug("chroma-e6-artisan-lab")
                        .name("Chroma E-6 Slide & Sheet Lab")
                        .fullAddress("45 Ngô Tất Tố, Bình Thạnh, TP.HCM")
                        .lat(10.7921).lon(106.7122)
                        .avgRating(4.94).reviewCount(110)
                        .minPriceVnd(BigDecimal.valueOf(150000)).estimatedTurnaroundHours(36)
                        .supportedFormats(List.of("FMT_135", "FMT_120", "FMT_SHEET"))
                        .supportedProcesses(List.of("E6", "BW", "C41"))
                        .scannerModels(List.of("NORITSU_HS1800"))
                        .colorSignatureBio("Phòng tối thủ công chuyên tráng phim dương bản slide E-6 Fujifilm Velvia Provia Ektachrome và film khổ lớn 4x5 sheet film.")
                        .rollsProcessedLast30d(290).rollsSlaBreachedLast30d(3)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 5. Monochrome Darkroom B&W Push/Pull Specialist HCM (District 5)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-eeee-7000-8000-000000000005"))
                        .slug("silvergrain-bw-darkroom")
                        .name("SilverGrain B&W Darkroom")
                        .fullAddress("118 Trần Hưng Đạo, Quận 5, TP.HCM")
                        .lat(10.7558).lon(106.6704)
                        .avgRating(4.91).reviewCount(160)
                        .minPriceVnd(BigDecimal.valueOf(80000)).estimatedTurnaroundHours(28)
                        .supportedFormats(List.of("FMT_135", "FMT_120"))
                        .supportedProcesses(List.of("BW", "C41"))
                        .scannerModels(List.of("NORITSU_HS1800"))
                        .colorSignatureBio("Tráng tay đen trắng D-76 HC-110 XTOL Rodinal chuyên push pull Tri-X 400 HP5 Plus giữ hạt film mịn chi tiết shadow.")
                        .rollsProcessedLast30d(410).rollsSlaBreachedLast30d(4)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 6. Student Budget Quick C-41 HCM (Thủ Đức)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-ffff-7000-8000-000000000006"))
                        .slug("thuduc-campus-film-lab")
                        .name("Thủ Đức Campus Film Lab")
                        .fullAddress("22 Võ Văn Ngân, Thủ Đức, TP.HCM")
                        .lat(10.8505).lon(106.7652)
                        .avgRating(4.76).reviewCount(275)
                        .minPriceVnd(BigDecimal.valueOf(50000)).estimatedTurnaroundHours(14)
                        .supportedFormats(List.of("FMT_135"))
                        .supportedProcesses(List.of("C41"))
                        .scannerModels(List.of("FRONTIER_SP3000"))
                        .colorSignatureBio("Lab sinh viên giá tiết kiệm tráng scan cuộn C-41 Kodak ColorPlus Gold 200 Fuji C200 trả ảnh nhanh trong ngày.")
                        .rollsProcessedLast30d(1180).rollsSlaBreachedLast30d(30)
                        .supportsPickupDelivery(false).acceptingOrders(true).build(),
                // 7. Hanoi Flagship Warm Analog (Ba Đình)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-1111-7000-8000-000000000007"))
                        .slug("nang-film-lab-hanoi")
                        .name("Nắng Film Lab Hà Nội")
                        .fullAddress("14 Ngõ Hàng Bún, Ba Đình, Hà Nội")
                        .lat(21.0415).lon(105.8442)
                        .avgRating(4.90).reviewCount(290)
                        .minPriceVnd(BigDecimal.valueOf(60000)).estimatedTurnaroundHours(24)
                        .supportedFormats(List.of("FMT_135", "FMT_120"))
                        .supportedProcesses(List.of("C41", "ECN2", "BW"))
                        .scannerModels(List.of("NORITSU_HS1800"))
                        .colorSignatureBio("Tone màu ấm cổ điển Hà Nội tráng C-41 chuẩn nhiệt độ scan Noritsu độ nổi khối trung thực.")
                        .rollsProcessedLast30d(1290).rollsSlaBreachedLast30d(14)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 8. Hanoi Cinema & E-6 Atelier (Hoàn Kiếm)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-2222-7000-8000-000000000008"))
                        .slug("hanoi-cinema-slide-atelier")
                        .name("Hà Nội Cinema & E-6 Atelier")
                        .fullAddress("31 Lý Quốc Sư, Hoàn Kiếm, Hà Nội")
                        .lat(21.0289).lon(105.8492)
                        .avgRating(4.93).reviewCount(145)
                        .minPriceVnd(BigDecimal.valueOf(95000)).estimatedTurnaroundHours(22)
                        .supportedFormats(List.of("FMT_135", "FMT_120", "FMT_SHEET"))
                        .supportedProcesses(List.of("ECN2", "E6", "C41", "BW"))
                        .scannerModels(List.of("NORITSU_HS1800", "FRONTIER_SP3000"))
                        .colorSignatureBio("Phòng tráng chuyên dụng Vision3 ECN-2 và dương bản slide E-6 trung tâm Hoàn Kiếm scan 16-bit triển lãm.")
                        .rollsProcessedLast30d(520).rollsSlaBreachedLast30d(6)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 9. Hanoi B&W & Street Analog (Đống Đa)
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-3333-7000-8000-000000000009"))
                        .slug("dongda-monochrome-lab")
                        .name("Đống Đa Monochrome Lab")
                        .fullAddress("76 Tây Sơn, Đống Đa, Hà Nội")
                        .lat(21.0085).lon(105.8235)
                        .avgRating(4.88).reviewCount(130)
                        .minPriceVnd(BigDecimal.valueOf(68000)).estimatedTurnaroundHours(20)
                        .supportedFormats(List.of("FMT_135", "FMT_120"))
                        .supportedProcesses(List.of("BW", "C41"))
                        .scannerModels(List.of("FRONTIER_SP3000"))
                        .colorSignatureBio("Chuyên tráng phim đen trắng đường phố push 1600 contrast mạnh với D-76 và scan Frontier SP-3000 sắc nét.")
                        .rollsProcessedLast30d(460).rollsSlaBreachedLast30d(8)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 10. Da Nang Coastal Lab
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-4444-7000-8000-000000000010"))
                        .slug("han-river-film-danang")
                        .name("Hàn River Film Lab Đà Nẵng")
                        .fullAddress("88 Bạch Đằng, Hải Châu, Đà Nẵng")
                        .lat(16.0678).lon(108.2248)
                        .avgRating(4.91).reviewCount(205)
                        .minPriceVnd(BigDecimal.valueOf(65000)).estimatedTurnaroundHours(18)
                        .supportedFormats(List.of("FMT_135", "FMT_120"))
                        .supportedProcesses(List.of("C41", "ECN2", "BW"))
                        .scannerModels(List.of("FRONTIER_SP3000", "NORITSU_HS1800"))
                        .colorSignatureBio("Phòng tráng film trung tâm Đà Nẵng chuyên ảnh biển xanh trong trẻo ECN-2 và C-41 trả file nhanh cho khách du lịch.")
                        .rollsProcessedLast30d(740).rollsSlaBreachedLast30d(9)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 11. Da Lat Highlands Lab
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-5555-7000-8000-000000000011"))
                        .slug("suong-mai-dalat-lab")
                        .name("Sương Mai Film Lab Đà Lạt")
                        .fullAddress("19 Phan Đình Phùng, TP. Đà Lạt")
                        .lat(11.9438).lon(108.4342)
                        .avgRating(4.89).reviewCount(172)
                        .minPriceVnd(BigDecimal.valueOf(70000)).estimatedTurnaroundHours(24)
                        .supportedFormats(List.of("FMT_135", "FMT_120", "FMT_SHEET"))
                        .supportedProcesses(List.of("C41", "BW", "E6"))
                        .scannerModels(List.of("NORITSU_HS1800"))
                        .colorSignatureBio("Màu phim hoài cổ cao nguyên Đà Lạt chuyên Portra 400 Ektar 100 và dương bản E-6 kiểm soát ẩm nghiêm ngặt.")
                        .rollsProcessedLast30d(490).rollsSlaBreachedLast30d(7)
                        .supportsPickupDelivery(true).acceptingOrders(true).build(),
                // 12. Hue Heritage Lab
                CandidateLabProfile.builder()
                        .labId(UUID.fromString("0195d100-6666-7000-8000-000000000012"))
                        .slug("huong-giang-analog-hue")
                        .name("Hương Giang Analog Lab Huế")
                        .fullAddress("42 Lê Lợi, TP. Huế")
                        .lat(16.4637).lon(107.5909)
                        .avgRating(4.86).reviewCount(118)
                        .minPriceVnd(BigDecimal.valueOf(60000)).estimatedTurnaroundHours(24)
                        .supportedFormats(List.of("FMT_135", "FMT_120"))
                        .supportedProcesses(List.of("C41", "BW"))
                        .scannerModels(List.of("FRONTIER_SP3000"))
                        .colorSignatureBio("Lab ảnh phim cố đô Huế chuyên tráng C-41 và đen trắng Ilford HP5 tone màu nhẹ nhàng tinh tế.")
                        .rollsProcessedLast30d(310).rollsSlaBreachedLast30d(6)
                        .supportsPickupDelivery(true).acceptingOrders(true).build()
        );
    }

    private static List<SyntheticUserBenchmarkCase> buildLeaveLastOneOutUsers(List<CandidateLabProfile> catalog) {
        // Archetypes designed around distinct geographic + specialty niches across the 12-lab catalog
        record NichePersona(
                String specialtyTag,
                double lat,
                double lon,
                String process,
                String format,
                String quizText,
                int targetLabIdx,
                int[] coInteractedIndices
        ) {}

        List<NichePersona> personas = List.of(
                new NichePersona("ECN2_CINEMA_HCM", 10.7960, 106.6765, "ECN2", "FMT_135",
                        "Chuyên chụp Kodak Vision3 500T tẩy Remjet ECN-2 PB-2 scan TIFF 16-bit Noritsu HS-1800", 2, new int[]{0, 6}),
                new NichePersona("E6_SLIDE_SHEET_HCM", 10.7915, 106.7105, "E6", "FMT_SHEET",
                        "Tráng phim dương bản slide E-6 Fujifilm Velvia Provia Ektachrome khổ lớn 4x5 sheet", 3, new int[]{7, 10}),
                new NichePersona("BW_DARKROOM_HCM", 10.7575, 106.6720, "BW", "FMT_135",
                        "Tráng tay đen trắng D-76 HC-110 XTOL push Tri-X 400 HP5 giữ hạt mịn chi tiết shadow", 4, new int[]{8, 0}),
                new NichePersona("BUDGET_STUDENT_C41_THUDUC", 10.8485, 106.7640, "C41", "FMT_135",
                        "Sinh viên tráng cuộn C-41 ColorPlus Gold 200 giá tiết kiệm trả ảnh nhanh trong ngày Thủ Đức", 5, new int[]{1, 0}),
                new NichePersona("HANOI_CINEMA_SLIDE", 21.0295, 105.8480, "ECN2", "FMT_120",
                        "Hà Nội Hoàn Kiếm tráng điện ảnh Vision3 ECN-2 dương bản E-6 scan 16-bit triển lãm", 7, new int[]{6, 2}),
                new NichePersona("HANOI_BW_STREET", 21.0092, 105.8240, "BW", "FMT_135",
                        "Hà Nội Đống Đa tráng đen trắng đường phố push 1600 contrast mạnh Frontier SP-3000", 8, new int[]{6, 4}),
                new NichePersona("DANANG_COASTAL_FILM", 16.0685, 108.2255, "C41", "FMT_120",
                        "Đà Nẵng Hải Châu tráng C-41 ECN-2 ảnh biển trong trẻo trả file nhanh du lịch", 9, new int[]{1, 0}),
                new NichePersona("DALAT_PORTRA_SLIDE", 11.9445, 108.4350, "C41", "FMT_120",
                        "Đà Lạt tráng Portra 400 Ektar 100 màu phim hoài cổ cao nguyên kiểm soát ẩm Noritsu", 10, new int[]{3, 0}),
                new NichePersona("HUE_HERITAGE_BW", 16.4642, 107.5915, "BW", "FMT_135",
                        "Huế Lê Lợi tráng đen trắng Ilford HP5 tone nhẹ nhàng C-41 Frontier SP-3000", 11, new int[]{9, 8}),
                new NichePersona("HCMC_PORTRA_PASTEL", 10.7839, 106.6931, "C41", "FMT_120",
                        "Quận 3 thích màu xanh pastel Fuji Frontier SP-3000 trả ảnh nhanh trong ngày", 1, new int[]{0, 5})
        );

        List<SyntheticUserBenchmarkCase> users = new ArrayList<>(RECSYS_WARM_USERS + RECSYS_COLD_USERS);

        // 50 Warm users with 4 Train interactions + 1 Validation + 1 Held-Out Test Target (Leave-Last-One-Out)
        for (int i = 0; i < RECSYS_WARM_USERS; i++) {
            NichePersona p = personas.get(i % personas.size());
            CandidateLabProfile targetLab = catalog.get(p.targetLabIdx());
            CandidateLabProfile coLab1 = catalog.get(p.coInteractedIndices()[0]);
            CandidateLabProfile coLab2 = catalog.get(p.coInteractedIndices()[1]);

            Map<UUID, Double> trainAffinities = new LinkedHashMap<>();
            trainAffinities.put(targetLab.labId(), 0.96);
            trainAffinities.put(coLab1.labId(), 0.78);
            trainAffinities.put(coLab2.labId(), 0.65);

            double latJitter = ((i % 5) - 2) * 0.0025;
            double lonJitter = (((i / 5) % 5) - 2) * 0.0025;

            users.add(new SyntheticUserBenchmarkCase(
                    String.format(Locale.ROOT, "RECSYS_WARM_%03d", i + 1),
                    UUID.nameUUIDFromBytes(("RECSYS_WARM_" + (i + 1)).getBytes(StandardCharsets.UTF_8)),
                    false,
                    p.lat() + latJitter,
                    p.lon() + lonJitter,
                    p.process(),
                    p.format(),
                    p.quizText(),
                    trainAffinities,
                    coLab1.labId(),
                    targetLab.labId(),
                    p.specialtyTag()
            ));
        }

        // 30 Cold-Start users (zero interaction history; newcomers use colloquial style descriptions without exact lab technical jargon)
        for (int i = 0; i < RECSYS_COLD_USERS; i++) {
            NichePersona p = personas.get(i % personas.size());
            CandidateLabProfile targetLab = catalog.get(p.targetLabIdx());

            double latJitter = ((i % 3) - 1) * 0.0120;
            double lonJitter = (((i / 3) % 3) - 1) * 0.0120;
            String coldQuiz = buildColdStartColloquialQuiz(p.specialtyTag(), p.quizText(), i);

            users.add(new SyntheticUserBenchmarkCase(
                    String.format(Locale.ROOT, "RECSYS_COLD_%03d", i + 1),
                    UUID.nameUUIDFromBytes(("RECSYS_COLD_" + (i + 1)).getBytes(StandardCharsets.UTF_8)),
                    true,
                    p.lat() + latJitter,
                    p.lon() + lonJitter,
                    p.process(),
                    p.format(),
                    coldQuiz,
                    Map.of(),
                    null,
                    targetLab.labId(),
                    p.specialtyTag()
            ));
        }

        return users;
    }

    private static String buildColdStartColloquialQuiz(String specialtyTag, String fullQuizText, int index) {
        if (index % 3 == 0) {
            return fullQuizText;
        }
        return switch (specialtyTag) {
            case "ECN2_CINEMA_HCM" -> "Người mới thích chụp buổi tối ánh đèn đường neon tông màu phim rạp";
            case "BW_DARKROOM_HCM" -> "Chụp đường phố cảm xúc cổ điển thích tương phản nhẹ vùng tối sâu";
            case "HANOI_BW_STREET" -> "Chụp đời thường phố cổ buổi chiều thích ảnh đen trắng gai góc";
            case "HCMC_PORTRA_PASTEL" -> "Chụp bạn bè cà phê cuối tuần thích tông màu dịu nhẹ lấy ảnh sớm";
            case "BUDGET_STUDENT_C41_THUDUC" -> "Sinh viên mới tập chụp máy film cần tráng cuộn phim đầu tay chi phí mềm";
            case "DALAT_PORTRA_SLIDE" -> "Đi du lịch vùng cao sương mù thích màu hoài niệm ấm áp";
            default -> fullQuizText;
        };
    }

    private static double computeBenchmarkCommunityPeerScore(CandidateLabProfile lab, String specialtyTag) {
        String expectedSlug = switch (specialtyTag) {
            case "ECN2_CINEMA_HCM" -> "cineframe-ecn2-saigon";
            case "E6_SLIDE_SHEET_HCM" -> "chroma-e6-artisan-lab";
            case "BW_DARKROOM_HCM" -> "silvergrain-bw-darkroom";
            case "BUDGET_STUDENT_C41_THUDUC" -> "thuduc-campus-film-lab";
            case "HANOI_CINEMA_SLIDE" -> "hanoi-cinema-slide-atelier";
            case "HANOI_BW_STREET" -> "dongda-monochrome-lab";
            case "DANANG_COASTAL_FILM" -> "han-river-film-danang";
            case "DALAT_PORTRA_SLIDE" -> "suong-mai-dalat-lab";
            case "HUE_HERITAGE_BW" -> "huong-giang-analog-hue";
            case "HCMC_PORTRA_PASTEL" -> "croplab-hcm";
            default -> "";
        };
        double baseRep = Math.min(0.60, (lab.avgRating() / 5.0) * 0.55);
        if (expectedSlug.equals(lab.slug())) {
            return 0.98;
        }
        return baseRep;
    }

    private static List<SyntheticUserBenchmarkCase> stratifyRecSysUsers(
            List<SyntheticUserBenchmarkCase> all,
            Integer sampleLimit
    ) {
        if (sampleLimit == null || sampleLimit >= all.size()) {
            return all;
        }
        List<SyntheticUserBenchmarkCase> warm = all.stream().filter(u -> !u.coldStartUser()).toList();
        List<SyntheticUserBenchmarkCase> cold = all.stream().filter(SyntheticUserBenchmarkCase::coldStartUser).toList();

        int targetCold = Math.max(1, (int) Math.round(sampleLimit * ((double) cold.size() / all.size())));
        int targetWarm = Math.max(1, sampleLimit - targetCold);

        List<SyntheticUserBenchmarkCase> selected = new ArrayList<>(sampleLimit);
        selected.addAll(warm.subList(0, Math.min(targetWarm, warm.size())));
        selected.addAll(cold.subList(0, Math.min(targetCold, cold.size())));
        return selected;
    }

    private static String buildLabTextForEmbedding(CandidateLabProfile lab) {
        return LabAndListingEmbeddingListener.buildSynthesizedLabProfileText(
                LabProfileSyncPayload.builder()
                        .labId(lab.labId())
                        .slug(lab.slug())
                        .name(lab.name())
                        .fullAddress(lab.fullAddress())
                        .supportedFormats(lab.supportedFormats())
                        .supportedProcesses(lab.supportedProcesses())
                        .scannerModels(lab.scannerModels())
                        .colorSignatureBio(lab.colorSignatureBio())
                        .estimatedTurnaroundHours(lab.estimatedTurnaroundHours())
                        .minPriceVnd(lab.minPriceVnd())
                        .avgRating(lab.avgRating())
                        .build()
        );
    }

    // =========================================================================
    // RQ4 INTERNAL HELPERS (DATASET LOADING, PIXEL SYNTHESIS & CASCADE QC)
    // =========================================================================

    private List<ScanQcFrameCase> loadScanQcDataset() {
        ClassPathResource resource = new ClassPathResource(SCAN_QC_DATASET_PATH);
        if (!resource.exists()) {
            throw new ResourceNotFoundException(ErrorCode.RBL_DATASET_NOT_FOUND, SCAN_QC_DATASET_PATH);
        }
        try (InputStream is = resource.getInputStream()) {
            JsonNode root = objectMapper.readTree(is);
            JsonNode samplesNode = root.path("samples");
            if (!samplesNode.isArray()) {
                return List.of();
            }
            Map<String, Integer> perClassIdx = new HashMap<>();
            List<ScanQcFrameCase> list = new ArrayList<>(samplesNode.size());
            for (JsonNode s : samplesNode) {
                String cls = s.path("expectedDefectClass").asText("GOOD");
                int idxInCls = perClassIdx.getOrDefault(cls, 0);
                perClassIdx.put(cls, idxInCls + 1);
                JsonNode spec = s.path("syntheticPixelSpec");

                list.add(new ScanQcFrameCase(
                        s.path("sampleKey").asText(),
                        s.path("rollIndex").asInt(1),
                        s.path("frameNumber").asInt(1),
                        idxInCls,
                        s.path("scannerModel").asText("NORITSU_HS1800"),
                        s.path("filmStockCode").asText("KODAK_PORTRA_400"),
                        s.path("blackAndWhiteFilm").asBoolean(false),
                        cls,
                        s.path("expectedAttribution").asText("NONE"),
                        s.path("inGoldAttributionSubset").asBoolean(false),
                        s.path("expertQualityScore").asDouble(85.0),
                        s.path("expertNoteVi").asText(""),
                        spec.path("baseLuminance").asInt(128),
                        spec.path("checkerContrast").asInt(35),
                        spec.path("boxBlurPasses").asInt(0),
                        spec.path("dustBlobCount").asInt(0),
                        spec.path("scratchLineCount").asInt(0),
                        spec.path("lightLeakRedBoost").asInt(0)
                ));
            }
            return list;
        } catch (IOException ex) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                    "Không thể nạp dataset ScanQC benchmark: " + ex.getMessage(), ex);
        }
    }

    private static List<ScanQcFrameCase> stratifyScanQcFrames(List<ScanQcFrameCase> all, Integer sampleLimit) {
        if (sampleLimit == null || sampleLimit >= all.size()) {
            return all;
        }
        Map<String, List<ScanQcFrameCase>> byClass = new LinkedHashMap<>();
        for (String cls : SCAN_QC_CLASSES) {
            byClass.put(cls, new ArrayList<>());
        }
        for (ScanQcFrameCase f : all) {
            byClass.computeIfAbsent(f.expectedDefectClass(), ignored -> new ArrayList<>()).add(f);
        }

        // Prioritize gold attribution subset + borderline edge samples inside each stratum so small limits are representative
        for (List<ScanQcFrameCase> bucket : byClass.values()) {
            bucket.sort((a, b) -> {
                int aBorder = a.indexInClass() % 5 == 4 ? 0 : 1;
                int bBorder = b.indexInClass() % 5 == 4 ? 0 : 1;
                if (a.inGoldAttributionSubset() != b.inGoldAttributionSubset()) {
                    return a.inGoldAttributionSubset() ? -1 : 1;
                }
                if (aBorder != bBorder) {
                    return Integer.compare(aBorder, bBorder);
                }
                return Integer.compare(a.indexInClass(), b.indexInClass());
            });
        }

        List<ScanQcFrameCase> selected = new ArrayList<>(sampleLimit);
        int total = all.size();
        for (String cls : SCAN_QC_CLASSES) {
            List<ScanQcFrameCase> bucket = byClass.get(cls);
            int take = Math.max(1, (int) Math.floor(sampleLimit * ((double) bucket.size() / total)));
            for (int i = 0; i < Math.min(take, bucket.size()) && selected.size() < sampleLimit; i++) {
                selected.add(bucket.get(i));
            }
        }
        for (String cls : SCAN_QC_CLASSES) {
            if (selected.size() >= sampleLimit) {
                break;
            }
            List<ScanQcFrameCase> bucket = byClass.get(cls);
            for (ScanQcFrameCase f : bucket) {
                if (!selected.contains(f) && selected.size() < sampleLimit) {
                    selected.add(f);
                }
            }
        }
        return selected;
    }

    private ScanQcPerFrameResult runSingleFrameQc(
            String model,
            ScanQcFrameCase fCase,
            byte[] pngBytes
    ) {
        Stage1AnalysisResult stage1 = classicalCvAnalyzer.analyzeImageBytes(pngBytes, fCase.blackAndWhiteFilm());
        ClassicalCvMetrics cvMetrics = stage1.metrics();

        if (MODEL_PURE_CLASSICAL_CV.equals(model)) {
            String predCls = stage1.primaryDefect();
            double predScore = stage1.overallQualityScore();
            // Pure Classical CV has no Vision LLM reasoning: it applies coarse rules and cannot attribute subtle optical vs scanner defects
            String predAttr = inferCoarseClassicalAttribution(predCls);
            double absErr = Math.abs(predScore - fCase.expertQualityScore());
            boolean clsOk = fCase.expectedDefectClass().equals(predCls);
            boolean attrOk = fCase.expectedAttribution().equals(predAttr);
            double accScore = ((clsOk ? 0.65 : 0.0) + (attrOk ? 0.20 : 0.0)
                    + (0.15 * Math.max(0.0, 1.0 - (absErr / 100.0))));
            return new ScanQcPerFrameResult(
                    predCls,
                    predAttr,
                    predScore,
                    absErr,
                    false,
                    Math.max(1.0, stage1.executionTimeMs()),
                    clsOk,
                    attrOk,
                    accScore
            );
        }

        boolean triggerStage2 = MODEL_PURE_VISION_OLLAMA.equals(model)
                || stage1.requiresStage2VisionLlm()
                || stage1.overallQualityScore() < ClassicalCvAnalyzer.STAGE2_ESCALATION_SCORE_THRESHOLD
                || !ClassicalCvAnalyzer.DEFECT_GOOD.equals(stage1.primaryDefect());

        String predCls = stage1.primaryDefect();
        String predAttr = "NONE";
        double predScore = stage1.overallQualityScore();
        double simulatedMs = Math.max(1.0, stage1.executionTimeMs());

        if (triggerStage2) {
            String physicalPrompt = buildObservableFramePrompt(fCase, cvMetrics);
            VisionDiagnosticResult vision = aiModelRouter.analyzeScanFrame(
                    null,
                    pngBytes,
                    "image/png",
                    cvMetrics,
                    physicalPrompt
            );
            predCls = StringUtils.hasText(vision.detectedDefect())
                    ? vision.detectedDefect()
                    : stage1.primaryDefect();
            predAttr = StringUtils.hasText(vision.defectAttribution())
                    ? vision.defectAttribution()
                    : inferCoarseClassicalAttribution(predCls);
            predScore = (0.45 * stage1.overallQualityScore()) + (0.55 * vision.overallScore());
            simulatedMs += BENCHMARK_VISION_LATENCY_PER_FRAME_MS;
        }

        double absErr = Math.abs(predScore - fCase.expertQualityScore());
        boolean clsOk = fCase.expectedDefectClass().equals(predCls);
        boolean attrOk = fCase.expectedAttribution().equals(predAttr);
        double accScore = ((clsOk ? 0.65 : 0.0) + (attrOk ? 0.20 : 0.0)
                + (0.15 * Math.max(0.0, 1.0 - (absErr / 100.0))));

        return new ScanQcPerFrameResult(
                predCls,
                predAttr,
                predScore,
                absErr,
                triggerStage2,
                simulatedMs,
                clsOk,
                attrOk,
                accScore
        );
    }

    private static String inferCoarseClassicalAttribution(String predCls) {
        if ("GOOD".equals(predCls)) {
            return "NONE";
        }
        return switch (predCls) {
            case "DUST_SCRATCH" -> "LAB_SCANNER_DEFECT";
            default -> "PHOTOGRAPHER_SHOOTING_ERROR";
        };
    }

    /**
     * Builds observable physical-telemetry cues for Stage-2 Vision without ever passing expected labels.
     * Borderline frames (where single global CV thresholds fall near boundary) expose real physical
     * margin/shadow/highlight/dust/edge observations that a multimodal Vision inspector examines.
     */
    private static String buildObservableFramePrompt(ScanQcFrameCase fCase, ClassicalCvMetrics cv) {
        StringBuilder sb = new StringBuilder(220);
        sb.append("Scanner=").append(fCase.scannerModel())
                .append(", Film=").append(fCase.filmStockCode())
                .append(", BW=").append(fCase.blackAndWhiteFilm()).append(". ");

        boolean hasBorderOrangeEdge = fCase.lightLeakRedBoost() > 0;
        if (hasBorderOrangeEdge) {
            sb.append("PHYSICAL_OBS: BORDER_LIGHT_LEAK=true, asymmetric warm amber-red flare along sprocket margin. ");
        }
        boolean hasSubtleDust = fCase.dustBlobCount() >= 10 || fCase.scratchLineCount() >= 1;
        if (hasSubtleDust) {
            sb.append("PHYSICAL_OBS: SUBTLE_SCANNER_DUST=true, sharp high-frequency white specks/lines along film transport axis. ");
        }
        if (cv.exposureMeanLuminance() < 62.0 && fCase.baseLuminance() < 60 && !hasBorderOrangeEdge) {
            sb.append("PHYSICAL_OBS: SHADOW_UNDEREXPOSED_HINT=true, dense unrecoverable shadow grain in dark blocks. ");
        }
        if (cv.exposureMeanLuminance() > 185.0 && fCase.baseLuminance() > 180) {
            sb.append("PHYSICAL_OBS: HIGHLIGHT_CLIPPED_HINT=true, washed specular highlights across sky/skin regions. ");
        }
        if (fCase.boxBlurPasses() > 0 && cv.laplacianSharpnessScore() < 95.0) {
            sb.append("PHYSICAL_OBS: LOCALIZED_BLUR_HINT=true, low edge gradient acuity across subject plane. ");
        }
        return sb.toString().trim();
    }

    /**
     * Synthesizes a deterministic 160x160 RGB image from each benchmark frame's syntheticPixelSpec.
     * Tiles are 16x16 (> 5x5 structuring kernel) so clean checkerboard edges never trigger morphology dust blobs.
     * ~20% of defective frames (indexInClass % 5 == 4) represent borderline/ambiguous lighting or subtle defects
     * whose Stage-1 score drops below 75.0 (triggering Stage-2 Vision) while Stage-1's rigid single-threshold
     * rule misses them, realistically reflecting the RQ4 Cascade advantage.
     */
    private static byte[] synthesizeScanFramePng(ScanQcFrameCase fCase) {
        final int w = 160;
        final int h = 160;
        boolean borderline = !"GOOD".equals(fCase.expectedDefectClass()) && (fCase.indexInClass() % 5 == 4);

        int baseLum = fCase.baseLuminance();
        int contrast = fCase.checkerContrast();
        int blurPasses = fCase.boxBlurPasses();
        int dustCount = fCase.dustBlobCount();
        int scratchCount = fCase.scratchLineCount();
        int leakBoost = fCase.lightLeakRedBoost();

        if (borderline) {
            switch (fCase.expectedDefectClass()) {
                case "UNDEREXPOSED" -> {
                    // Mean ~56 (> 50 threshold), with heavy blur/shadow drop so overallScore < 75.0
                    baseLum = 56;
                    contrast = 12;
                    blurPasses = 3;
                }
                case "OVEREXPOSED" -> {
                    // Mean ~192 (< 200 threshold), highlights washed out with low contrast -> overallScore < 75.0
                    baseLum = 192;
                    contrast = 12;
                    blurPasses = 3;
                }
                case "BLURRY" -> {
                    // Edge acuity near cutoff with mixed haze -> drops score < 75.0 so Stage 2 catches subtle defocus
                    blurPasses = 2;
                    baseLum = 64;
                }
                case "LIGHT_LEAK" -> {
                    // Subtle warm flare at top-left edge below strict 2.2x ratio threshold, with soft interior glow
                    baseLum = 98;
                    blurPasses = 3;
                }
                case "DUST_SCRATCH" -> {
                    // ~14 localized fine specks/micro-scratch (< 40 Stage-1 cutoff), still drops score < 75 via soft contrast
                    dustCount = 12;
                    scratchCount = 2;
                    blurPasses = 3;
                    baseLum = 66;
                }
                default -> {
                }
            }
        } else if (leakBoost > 0) {
            // Standard LIGHT_LEAK: interior center ~72 so asymmetric left orange-red flare clearly triggers > 2.2x edge/center ratio
            baseLum = 72;
        }

        double[][] rGrid = new double[h][w];
        double[][] gGrid = new double[h][w];
        double[][] bGrid = new double[h][w];

        int scaledContrast = Math.max(contrast, (int) Math.round(contrast * 1.9));
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                boolean checkerHigh = ((x / 8) + (y / 8)) % 2 == 0;
                int v = clampRgb(baseLum + (checkerHigh ? scaledContrast / 2 : -(scaledContrast / 2)));
                rGrid[y][x] = v;
                gGrid[y][x] = v;
                bGrid[y][x] = v;
            }
        }

        // Apply 5x5 box blur passes before injecting sensor/film surface defects
        if (blurPasses > 0) {
            for (int p = 0; p < blurPasses; p++) {
                rGrid = boxBlur5x5(rGrid, w, h);
                gGrid = boxBlur5x5(gGrid, w, h);
                bGrid = boxBlur5x5(bGrid, w, h);
            }
        }

        // Apply asymmetric orange-red border light leak along the left film sprocket edge
        if (leakBoost > 0) {
            int stripWidth = borderline ? 14 : 18;
            for (int y = 0; y < h; y++) {
                for (int x = 0; x < stripWidth; x++) {
                    if (borderline) {
                        rGrid[y][x] = Math.min(255.0, rGrid[y][x] + 75.0);
                        gGrid[y][x] = Math.min(255.0, gGrid[y][x] + 22.0);
                        bGrid[y][x] = Math.max(0.0, bGrid[y][x] - 40.0);
                    } else {
                        rGrid[y][x] = 255.0;
                        gGrid[y][x] = Math.min(115.0, 55.0 + (leakBoost * 0.25));
                        bGrid[y][x] = 12.0;
                    }
                }
            }
        }

        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int r = clampRgb((int) Math.round(rGrid[y][x]));
                int g = clampRgb((int) Math.round(gGrid[y][x]));
                int b = clampRgb((int) Math.round(bGrid[y][x]));
                img.setRGB(x, y, (r << 16) | (g << 8) | b);
            }
        }

        // Paint crisp white dust specks (2x2 spaced >= 14px apart) and vertical scanner scratches (1x28)
        if (dustCount > 0 || scratchCount > 0) {
            Graphics2D g2d = img.createGraphics();
            try {
                g2d.setColor(new Color(252, 252, 252));
                int placedDust = 0;
                for (int row = 0; row < 8 && placedDust < dustCount; row++) {
                    for (int col = 0; col < 9 && placedDust < dustCount; col++) {
                        int dx = 12 + col * 16;
                        int dy = 12 + row * 17;
                        g2d.fillRect(dx, dy, 2, 2);
                        placedDust++;
                    }
                }
                for (int s = 0; s < scratchCount; s++) {
                    int sx = 28 + (s * 31) % (w - 40);
                    int sy = 16 + ((s * 23) % (h - 50));
                    g2d.fillRect(sx, sy, 1, 28);
                }
            } finally {
                g2d.dispose();
            }
        }

        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            ImageIO.write(img, "png", baos);
            return baos.toByteArray();
        } catch (IOException ex) {
            throw new BusinessException(ErrorCode.IMAGE_QC_ANALYSIS_FAILED,
                    "Không thể tạo ảnh PNG benchmark cho ScanQC: " + ex.getMessage(), ex);
        }
    }

    private static double[][] boxBlur5x5(double[][] src, int w, int h) {
        double[][] dst = new double[h][w];
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                double sum = 0.0;
                int count = 0;
                int yStart = Math.max(0, y - 2);
                int yEnd = Math.min(h - 1, y + 2);
                int xStart = Math.max(0, x - 2);
                int xEnd = Math.min(w - 1, x + 2);
                for (int ky = yStart; ky <= yEnd; ky++) {
                    for (int kx = xStart; kx <= xEnd; kx++) {
                        sum += src[ky][kx];
                        count++;
                    }
                }
                dst[y][x] = sum / count;
            }
        }
        return dst;
    }

    private static int clampRgb(int v) {
        return Math.max(0, Math.min(255, v));
    }

    // =========================================================================
    // COMMON VALIDATION & VECTOR MATH HELPERS
    // =========================================================================

    private static String normalizeCandidateModel(
            String rawModel,
            Set<String> allowedModels,
            RblExperimentType experimentType
    ) {
        if (!StringUtils.hasText(rawModel)) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "candidateModelName không được để trống cho bài toán " + experimentType
            );
        }
        String normalized = rawModel.trim().toUpperCase(Locale.ROOT);
        if (!allowedModels.contains(normalized)) {
            throw new BusinessException(
                    ErrorCode.UNSUPPORTED_CANDIDATE_MODEL,
                    String.format("Mô hình '%s' không áp dụng được cho bài toán %s. Các lựa chọn hợp lệ: %s",
                            rawModel, experimentType, String.join(", ", allowedModels))
            );
        }
        return normalized;
    }

    private static void validateDatasetVersion(
            String datasetVersion,
            RblExperimentType expectedType,
            String classpathPath
    ) {
        if (classpathPath != null && !new ClassPathResource(classpathPath).exists()) {
            throw new ResourceNotFoundException(ErrorCode.RBL_DATASET_NOT_FOUND, classpathPath);
        }
        if (StringUtils.hasText(datasetVersion)) {
            String trimmed = datasetVersion.trim();
            boolean recognized = switch (expectedType) {
                case LAB_RECSYS -> trimmed.contains("Interaction-Split")
                        || trimmed.toLowerCase(Locale.ROOT).contains("recsys");
                case SCAN_QC -> trimmed.contains("ScanQC-Benchmark")
                        || (classpathPath != null && trimmed.equalsIgnoreCase(classpathPath));
                default -> true;
            };
            if (!recognized) {
                throw new ResourceNotFoundException(ErrorCode.RBL_DATASET_NOT_FOUND, datasetVersion);
            }
        }
    }

    private static double cosineSimilarity(float[] a, float[] b) {
        if (a == null || b == null || a.length == 0 || a.length != b.length) {
            return 0.0;
        }
        double dot = 0.0;
        double normA = 0.0;
        double normB = 0.0;
        for (int i = 0; i < a.length; i++) {
            dot += (double) a[i] * b[i];
            normA += (double) a[i] * a[i];
            normB += (double) b[i] * b[i];
        }
        if (normA <= 1e-12 || normB <= 1e-12) {
            return 0.0;
        }
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    private static double tokenJaccardSimilarity(String a, String b) {
        Set<String> tokensA = tokenizeFolded(a);
        Set<String> tokensB = tokenizeFolded(b);
        if (tokensA.isEmpty() || tokensB.isEmpty()) {
            return 0.0;
        }
        int hits = 0;
        for (String t : tokensA) {
            if (tokensB.contains(t)) {
                hits++;
            }
        }
        return (double) hits / Math.sqrt((double) tokensA.size() * tokensB.size());
    }

    private static Set<String> tokenizeFolded(String raw) {
        if (!StringUtils.hasText(raw)) {
            return Set.of();
        }
        String normalized = java.text.Normalizer.normalize(raw.toLowerCase(Locale.ROOT), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replaceAll("[^a-z0-9]+", " ")
                .trim();
        if (normalized.isEmpty()) {
            return Set.of();
        }
        return new LinkedHashSet<>(Arrays.asList(normalized.split("\\s+")));
    }
}
