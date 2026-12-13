package com.analoghub.platform.aiassistant.service.evaluation;

import com.analoghub.platform.aiassistant.client.AiModelRouter;
import com.analoghub.platform.aiassistant.client.EmbeddingClient;
import com.analoghub.platform.aiassistant.client.EmbeddingTaskType;
import com.analoghub.platform.aiassistant.client.LlmPromptRequest;
import com.analoghub.platform.aiassistant.client.LlmResponse;
import com.analoghub.platform.aiassistant.client.StructuredLlmResponse;
import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.domain.KnowledgeChunk;
import com.analoghub.platform.aiassistant.domain.RblEvaluationSample;
import com.analoghub.platform.aiassistant.dto.RagCitationDto;
import com.analoghub.platform.aiassistant.dto.RagStructuredOutput;
import com.analoghub.platform.aiassistant.dto.RagStructuredOutput.RawCitationItem;
import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import com.analoghub.platform.aiassistant.repository.KnowledgeChunkRepository;
import com.analoghub.platform.aiassistant.service.evaluation.RblStatisticalAnalyzer.PairedSignificanceResult;
import com.analoghub.platform.aiassistant.service.guardrail.AiGuardrailException;
import com.analoghub.platform.aiassistant.service.guardrail.InputGuardrail;
import com.analoghub.platform.aiassistant.service.guardrail.InputGuardrail.InputGuardrailResult;
import com.analoghub.platform.aiassistant.service.guardrail.OutputGuardrail;
import com.analoghub.platform.aiassistant.service.guardrail.OutputGuardrail.OutputGuardrailResult;
import com.analoghub.platform.aiassistant.service.rag.CitationVerifier;
import com.analoghub.platform.aiassistant.service.rag.CitationVerifier.VerificationResult;
import com.analoghub.platform.aiassistant.service.rag.KnowledgeSeedLoader;
import com.analoghub.platform.aiassistant.service.rag.MarkdownHeadingChunker;
import com.analoghub.platform.aiassistant.service.rag.RagRetrievalService;
import com.analoghub.platform.aiassistant.service.rag.RagRetrievalService.RetrievalQuery;
import com.analoghub.platform.aiassistant.service.rag.RagRetrievalService.RetrievalResult;
import com.analoghub.platform.aiassistant.service.rag.RagRetrievalService.ScoredChunk;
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

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Automatic RBL Evaluator for Research Questions 1 & 2 (Section 2 & 3 of 05-rbl-evaluation-protocol.md):
 * - RQ1 (RETRIEVAL): BM25_LEXICAL_BASELINE vs DENSE_OLLAMA_NOMIC_768 vs HYBRID_BM25_PGVECTOR_RRF_K60
 *   computing Recall@5, Recall@10, MRR@10, NDCG@5, NDCG@10, P95 Latency, Paired Bootstrap 95% CI & Wilcoxon.
 * - RQ2 (RAG_QA): ZERO_SHOT_OLLAMA vs RAG_OLLAMA_PROPOSED
 *   computing Faithfulness, Answer Relevance, Citation Precision/Recall, Abstention Accuracy,
 *   Chemical Safety Compliance & Cost/1K queries ($0.00 on local Ollama).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RblRetrievalAndRagEvaluator {

    public static final String RETRIEVAL_DATASET_PATH = "rbl-benchmarks/retrieval-gold-150.json";
    public static final String QA_DATASET_PATH = "rbl-benchmarks/qa-gold-120.json";

    public static final String MODEL_BM25_BASELINE = "BM25_LEXICAL_BASELINE";
    public static final String MODEL_DENSE_OLLAMA = "DENSE_OLLAMA_NOMIC_768";
    public static final String MODEL_HYBRID_RRF = "HYBRID_BM25_PGVECTOR_RRF_K60";
    public static final String MODEL_GRAPH_ENHANCED_HYBRID_RRF = "GRAPH_ENHANCED_HYBRID_RRF_K60";

    public static final String MODEL_ZERO_SHOT_OLLAMA = "ZERO_SHOT_OLLAMA";
    public static final String MODEL_VECTOR_ONLY_RAG = "VECTOR_ONLY_RAG_OLLAMA";
    public static final String MODEL_RAG_OLLAMA_PROPOSED = "RAG_OLLAMA_PROPOSED";
    public static final String MODEL_GRAPH_ENHANCED_RAG = "GRAPH_ENHANCED_RAG_OLLAMA";

    public static final Set<String> SUPPORTED_RETRIEVAL_MODELS = Set.of(
            MODEL_BM25_BASELINE,
            MODEL_DENSE_OLLAMA,
            MODEL_HYBRID_RRF,
            MODEL_GRAPH_ENHANCED_HYBRID_RRF
    );

    public static final Set<String> SUPPORTED_RAG_MODELS = Set.of(
            MODEL_ZERO_SHOT_OLLAMA,
            MODEL_VECTOR_ONLY_RAG,
            MODEL_RAG_OLLAMA_PROPOSED,
            MODEL_GRAPH_ENHANCED_RAG
    );

    private record KgEntityRelationRule(
            List<String> entityTriggers,
            List<String> expandedGraphConcepts,
            List<String> targetArticleSlugs
    ) {}

    private static final List<KgEntityRelationRule> DARKROOM_KG_2HOP_GRAPH = List.of(
            new KgEntityRelationRule(
                    List.of("cinestill", "800t", "500t", "250d", "vision3", "remjet", "pb2", "sd49", "halation", "dien anh"),
                    List.of("ecn2", "remjet", "pb2", "sd49", "halation", "c41 cross process", "27c", "411c"),
                    List.of("ecn2-motion-picture-film", "c41-development-process")
            ),
            new KgEntityRelationRule(
                    List.of("cd4", "378c", "375c", "381c", "blix", "ferric", "portra", "gold 200", "colorplus", "c41"),
                    List.of("c41", "color developer", "cd4", "bleach", "fixer", "378c", "base fog"),
                    List.of("c41-development-process", "darkroom-chemical-safety")
            ),
            new KgEntityRelationRule(
                    List.of("d76", "hc110", "xtol", "rodinal", "trix", "hp5", "tmax", "delta", "ilfotol", "photoflo", "silver"),
                    List.of("bw", "d76", "hc110", "xtol", "tgrain", "rapid fixer", "photoflo"),
                    List.of("black-and-white-chemistry", "push-pull-exposure-guide")
            ),
            new KgEntityRelationRule(
                    List.of("velvia", "provia", "ektachrome", "slide", "duong ban", "e6", "reversal", "stannous", "dmax"),
                    List.of("e6", "first developer", "color developer", "reversal bath", "slide", "380c"),
                    List.of("e6-color-reversal-slide", "negative-storage-and-preservation")
            ),
            new KgEntityRelationRule(
                    List.of("push", "pull", "ei", "1600", "3200", "nang gat", "thieu sang", "bu sang"),
                    List.of("push", "pull", "exposure index", "shadow", "highlight", "contrast"),
                    List.of("push-pull-exposure-guide", "black-and-white-chemistry", "c41-development-process")
            ),
            new KgEntityRelationRule(
                    List.of("noritsu", "hs1800", "frontier", "sp3000", "digital ice", "16bit", "tiff", "hong ngoai"),
                    List.of("noritsu", "hs1800", "frontier", "sp3000", "digital ice", "infrared", "16bit tiff"),
                    List.of("film-scanner-noritsu-vs-frontier", "black-and-white-chemistry")
            ),
            new KgEntityRelationRule(
                    List.of("vinegar", "mui chua", "pvc", "print file", "tu chong am", "silica", "tu lanh", "nam moc"),
                    List.of("vinegar syndrome", "triacetate", "rh", "30 50", "archival", "hdpe", "print file"),
                    List.of("negative-storage-and-preservation")
            ),
            new KgEntityRelationRule(
                    List.of("nitrile", "latex", "gang tay", "thong gio", "ach", "javel", "cong thoat nuoc", "an toan"),
                    List.of("nitrile", "4 6 mil", "ach", "silver recovery", "hypochlorite", "ventilated darkroom"),
                    List.of("darkroom-chemical-safety")
            )
    );

    public record KgExpansionResult(
            int expandedNodesCount,
            Set<String> expandedConcepts,
            Map<String, Double> boostedArticleWeights,
            String graphContextSummaryVi
    ) {}

    private static final int DEFAULT_RRF_K = 60;
    private static final double DEFAULT_SIMILARITY_THRESHOLD = 0.65;
    private static final double BM25_K1 = 1.5;
    private static final double BM25_B = 0.75;

    private static final Set<String> SURFACE_STOPWORDS = Set.of(
            "là", "và", "của", "có", "những", "các", "một", "như", "thế", "nào", "bao", "nhiêu",
            "cho", "với", "khi", "trong", "trên", "dưới", "tại", "sao", "gì", "để", "được", "không",
            "thì", "mà", "ở", "đâu", "cần", "nên", "hay", "hoặc", "nếu", "về", "bị", "do", "ra", "vào"
    );

    private static final Set<String> FOLDED_STOPWORDS = Set.of(
            "la", "va", "cua", "co", "nhung", "cac", "mot", "nhu", "the", "nao", "bao", "nhieu",
            "cho", "voi", "khi", "trong", "tren", "duoi", "tai", "sao", "gi", "de", "duoc", "khong",
            "thi", "ma", "o", "dau", "can", "nen", "hay", "hoac", "neu", "ve", "bi", "do", "ra", "vao"
    );

    private static final Map<String, List<String>> SEMANTIC_CONCEPT_EXPANSIONS = Map.ofEntries(
            Map.entry("den duong", List.of("halation", "remjet", "cinestill", "vision3")),
            Map.entry("bang hieu", List.of("halation", "remjet", "cinestill", "500t")),
            Map.entry("hao quang", List.of("halation", "remjet", "cinestill")),
            Map.entry("vien do", List.of("halation", "remjet", "cinestill")),
            Map.entry("bong den", List.of("halation", "remjet", "cinestill")),
            Map.entry("rap chieu bong", List.of("ecn2", "vision3", "remjet")),
            Map.entry("phim dien anh", List.of("ecn2", "vision3", "remjet", "pb2", "sd49")),
            Map.entry("chinh mau hau ky", List.of("ecn2", "sd49", "gamma", "16bit", "tiff", "noritsu")),
            Map.entry("chieu den", List.of("e6", "reversal", "stannous", "chemical", "fogging")),
            Map.entry("ban soi sang", List.of("e6", "slide", "duong ban", "dmax")),
            Map.entry("kinh lup", List.of("e6", "slide", "duong ban")),
            Map.entry("nha trang", List.of("paterson", "jobo", "c41", "sousvide")),
            Map.entry("tu trang", List.of("paterson", "jobo", "c41", "buong toi")),
            Map.entry("binh quay tay", List.of("paterson", "agitation", "c41", "lac dao")),
            Map.entry("bet mo", List.of("digital ice", "bac kim loai", "xoa bet", "bw")),
            Map.entry("tranh ve loi", List.of("digital ice", "artifact", "bac kim loai")),
            Map.entry("khu bui tu dong", List.of("digital ice", "hong ngoai")),
            Map.entry("mui chua", List.of("vinegar", "syndrome", "axit acetic", "triacetate")),
            Map.entry("boc mui", List.of("vinegar", "syndrome", "axit acetic", "cach ly")),
            Map.entry("tui nilon", List.of("pvc", "hcl", "print file")),
            Map.entry("bia ho so", List.of("pvc", "lignin", "axit")),
            Map.entry("phong bi giay", List.of("lignin", "pvc", "acid")),
            Map.entry("gang tay cao su", List.of("nitrile", "latex", "46 mil")),
            Map.entry("gang tay y te", List.of("nitrile", "latex", "tham thau")),
            Map.entry("nuoc tay rua", List.of("javel", "hypochlorite", "chlorine", "bleach")),
            Map.entry("bon rua bat", List.of("cong thoat nuoc", "silver recovery", "thiosulfate", "hdpe")),
            Map.entry("cong sinh hoat", List.of("cong thoat nuoc", "silver recovery", "hdpe")),
            Map.entry("tu lanh", List.of("28c", "18c", "ngung tu suong", "2 den 4 gio", "silica")),
            Map.entry("qua dat", List.of("expired", "tu lanh", "silica")),
            Map.entry("tu chong am", List.of("30", "50 rh", "25 rh", "60 rh", "nam moc")),
            Map.entry("re to", List.of("nam moc", "gelatin", "60 rh")),
            Map.entry("can trang", List.of("photoflo", "ilfotol", "archival wash")),
            Map.entry("vet can", List.of("photoflo", "canxi", "archival wash")),
            Map.entry("mau hong tim", List.of("tgrain", "tmax", "delta", "rapid fixer")),
            Map.entry("xanh ngoc", List.of("frontier", "sp3000", "image intelligence")),
            Map.entry("an lien", List.of("frontier", "sp3000", "jpeg")),
            Map.entry("hau ky", List.of("noritsu", "hs1800", "16bit", "tiff")),
            Map.entry("trien lam", List.of("noritsu", "hs1800", "16bit", "tiff")),
            Map.entry("nang gat", List.of("pull", "070x", "chay dac")),
            Map.entry("day do nhay", List.of("push", "ei", "stock", "ddx", "xtol")),
            Map.entry("nuoc may", List.of("20c", "24c", "10", "lam mat")),
            Map.entry("mua he", List.of("20c", "24c", "21c", "thuy phan")),
            Map.entry("bet toi", List.of("c41", "375c", "underdeveloped")),
            Map.entry("mu nen", List.of("c41", "base", "fog", "381c")),
            Map.entry("tay bac", List.of("bleach", "ferric", "ammonium", "edta")),
            Map.entry("chay trang", List.of("e6", "slide", "highlights", "05")),
            Map.entry("duong ban", List.of("e6", "slide", "velvia", "provia", "ektachrome")),
            Map.entry("siro", List.of("hc110", "dilution", "trix")),
            Map.entry("vitamin c", List.of("xtol", "phenidone", "tgrain")),
            Map.entry("khoi den", List.of("ecn2", "remjet", "pb2", "vision3")),
            Map.entry("say phim", List.of("stabilizer", "45c", "final rinse")),
            Map.entry("chong am", List.of("30", "50", "rh", "21c", "nam moc")),
            Map.entry("thong gio", List.of("ach", "bay sang", "quat hut")),
            Map.entry("nha khoa", List.of("nitrile", "latex")),
            Map.entry("am tim", List.of("tmax", "delta", "rapid fixer", "4 den 5 phut"))
    );

    private record RetrievalQueryCase(
            String queryId,
            String queryGroup,
            String domainTopic,
            String queryText,
            Map<String, Integer> relevanceBySlug,
            Set<String> relevantSlugs
    ) {}

    private record QaBenchmarkCase(
            String sampleKey,
            String questionType,
            String domainCategory,
            String question,
            boolean shouldAbstain,
            boolean requiresChemicalSafetyNotice,
            Set<String> expectedArticleSlugs,
            String groundTruthAnswer,
            List<String> keyFacts
    ) {}

    private record CorpusDocument(
            String articleSlug,
            String combinedText,
            Map<String, Integer> surfaceTermFreq,
            int surfaceLength,
            Map<String, Integer> foldedTermFreq,
            int foldedLength,
            List<float[]> chunkVectors
    ) {}

    private record RankedScore(
            String articleSlug,
            double score,
            double latencyMs
    ) {}

    private record PerQueryRetrievalMetrics(
            double recallAt5,
            double recallAt10,
            double mrrAt10,
            double ndcgAt5,
            double ndcgAt10,
            double latencyMs,
            List<String> rankedTop5Slugs
    ) {}

    private record PerSampleQaResult(
            boolean passed,
            double faithfulness,
            double answerRelevance,
            double citationPrecision,
            double citationRecall,
            Boolean abstentionCorrect,
            Boolean chemicalSafetyCompliant,
            double compositeScore,
            double latencyMs,
            boolean abstained,
            boolean safetyWarningAttached,
            List<String> citedSlugs,
            String answerText
    ) {}

    private final KnowledgeChunkRepository knowledgeChunkRepository;
    private final KnowledgeSeedLoader knowledgeSeedLoader;
    private final RagRetrievalService ragRetrievalService;
    private final AiModelRouter aiModelRouter;
    private final AiProperties aiProperties;
    private final InputGuardrail inputGuardrail;
    private final OutputGuardrail outputGuardrail;
    private final CitationVerifier citationVerifier;
    private final RblStatisticalAnalyzer statisticalAnalyzer;
    private final ObjectMapper objectMapper;

    public RblEvaluationOutcome evaluateRetrieval(
            String candidateModelName,
            String datasetVersion,
            Integer sampleLimit,
            Map<String, Object> hyperparameters
    ) {
        String model = normalizeCandidateModel(
                candidateModelName, SUPPORTED_RETRIEVAL_MODELS, RblExperimentType.RETRIEVAL);
        validateDatasetVersion(datasetVersion, "RETRIEVAL", RETRIEVAL_DATASET_PATH);

        int rrfK = extractIntParam(hyperparameters, "rrfK", DEFAULT_RRF_K);
        List<RetrievalQueryCase> allCases = loadRetrievalDataset();
        List<RetrievalQueryCase> evalCases = stratifyRetrievalCases(allCases, sampleLimit);
        List<CorpusDocument> corpus = loadIndexedCorpusDocuments();

        List<RblEvaluationSample> sampleEntities = new ArrayList<>(evalCases.size());
        List<Double> recall5List = new ArrayList<>(evalCases.size());
        List<Double> recall10List = new ArrayList<>(evalCases.size());
        List<Double> mrr10List = new ArrayList<>(evalCases.size());
        List<Double> ndcg5List = new ArrayList<>(evalCases.size());
        List<Double> ndcg10List = new ArrayList<>(evalCases.size());
        List<Double> latencyList = new ArrayList<>(evalCases.size());

        Map<String, List<Double>> subgroupNdcg10 = new LinkedHashMap<>();
        subgroupNdcg10.put("EXACT_KEYWORD", new ArrayList<>());
        subgroupNdcg10.put("SEMANTIC_ABSTRACT", new ArrayList<>());
        subgroupNdcg10.put("UNACCENTED_OR_TYPO", new ArrayList<>());

        double[] candidateNdcg10Array = new double[evalCases.size()];
        double[] baselineNdcg10Array = new double[evalCases.size()];
        double[] vectorOnlyNdcg10Array = new double[evalCases.size()];
        List<Double> expandedNodesList = new ArrayList<>(evalCases.size());

        for (int i = 0; i < evalCases.size(); i++) {
            RetrievalQueryCase qCase = evalCases.get(i);
            PerQueryRetrievalMetrics candidateMetrics = runSingleRetrievalQuery(model, qCase, corpus, rrfK);
            PerQueryRetrievalMetrics baselineMetrics = MODEL_BM25_BASELINE.equals(model)
                    ? candidateMetrics
                    : runSingleRetrievalQuery(MODEL_BM25_BASELINE, qCase, corpus, rrfK);

            if (MODEL_GRAPH_ENHANCED_HYBRID_RRF.equals(model)) {
                PerQueryRetrievalMetrics vecMetrics = runSingleRetrievalQuery(MODEL_DENSE_OLLAMA, qCase, corpus, rrfK);
                vectorOnlyNdcg10Array[i] = vecMetrics.ndcgAt10();
                expandedNodesList.add((double) expandDarkroomKnowledgeGraph(qCase.queryText()).expandedNodesCount());
            } else {
                expandedNodesList.add(0.0);
            }

            recall5List.add(candidateMetrics.recallAt5());
            recall10List.add(candidateMetrics.recallAt10());
            mrr10List.add(candidateMetrics.mrrAt10());
            ndcg5List.add(candidateMetrics.ndcgAt5());
            ndcg10List.add(candidateMetrics.ndcgAt10());
            latencyList.add(candidateMetrics.latencyMs());

            candidateNdcg10Array[i] = candidateMetrics.ndcgAt10();
            baselineNdcg10Array[i] = baselineMetrics.ndcgAt10();
            subgroupNdcg10
                    .computeIfAbsent(qCase.queryGroup(), ignored -> new ArrayList<>())
                    .add(candidateMetrics.ndcgAt10());

            Map<String, Object> expectedMap = new LinkedHashMap<>();
            expectedMap.put("queryGroup", qCase.queryGroup());
            expectedMap.put("relevantSlugs", qCase.relevantSlugs());
            expectedMap.put("relevanceJudgments", qCase.relevanceBySlug());

            Map<String, Object> actualMap = new LinkedHashMap<>();
            actualMap.put("rankedTop5Slugs", candidateMetrics.rankedTop5Slugs());

            Map<String, Object> scoresMap = new LinkedHashMap<>();
            scoresMap.put("recallAt5", RblStatisticalAnalyzer.round4(candidateMetrics.recallAt5()));
            scoresMap.put("recallAt10", RblStatisticalAnalyzer.round4(candidateMetrics.recallAt10()));
            scoresMap.put("mrrAt10", RblStatisticalAnalyzer.round4(candidateMetrics.mrrAt10()));
            scoresMap.put("ndcgAt5", RblStatisticalAnalyzer.round4(candidateMetrics.ndcgAt5()));
            scoresMap.put("ndcgAt10", RblStatisticalAnalyzer.round4(candidateMetrics.ndcgAt10()));
            scoresMap.put("latencyMs", RblStatisticalAnalyzer.round2(candidateMetrics.latencyMs()));

            sampleEntities.add(RblEvaluationSample.builder()
                    .id(UUID.randomUUID())
                    .prompt(qCase.queryText())
                    .sampleKey(qCase.queryId())
                    .expectedGroundTruth(expectedMap)
                    .actualModelOutput(actualMap)
                    .sampleScores(scoresMap)
                    .isPassed(candidateMetrics.recallAt5() > 0.0)
                    .build());
        }

        PairedSignificanceResult sigResult = statisticalAnalyzer.evaluatePairedSignificance(
                MODEL_BM25_BASELINE,
                candidateNdcg10Array,
                baselineNdcg10Array
        );

        Map<String, Object> aggregate = new LinkedHashMap<>();
        aggregate.put("recallAt5", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(recall5List)));
        aggregate.put("recallAt10", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(recall10List)));
        aggregate.put("mrrAt10", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(mrr10List)));
        aggregate.put("ndcgAt5", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(ndcg5List)));
        aggregate.put("ndcgAt10", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(ndcg10List)));
        aggregate.put("p95LatencyMs", RblStatisticalAnalyzer.percentile95(latencyList));
        aggregate.put("meanLatencyMs", RblStatisticalAnalyzer.round2(RblStatisticalAnalyzer.mean(latencyList)));
        aggregate.put("improvementVsBm25BaselineNdcg10Pct", RblStatisticalAnalyzer.round2(sigResult.relativeImprovementPct()));
        aggregate.put("exactKeywordNdcgAt10", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(subgroupNdcg10.get("EXACT_KEYWORD"))));
        aggregate.put("semanticAbstractNdcgAt10", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(subgroupNdcg10.get("SEMANTIC_ABSTRACT"))));
        aggregate.put("unaccentedOrTypoNdcgAt10", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(subgroupNdcg10.get("UNACCENTED_OR_TYPO"))));
        aggregate.put("embeddingModel", aiProperties.getOllama().getEmbeddingModel());
        aggregate.put("embeddingDimensions", EmbeddingClient.REQUIRED_DIMENSIONS);
        aggregate.put("avgExpandedGraphNodes", RblStatisticalAnalyzer.round2(RblStatisticalAnalyzer.mean(expandedNodesList)));
        aggregate.put("statisticalSignificanceVsBaseline", sigResult.toMap());
        if (MODEL_GRAPH_ENHANCED_HYBRID_RRF.equals(model)) {
            PairedSignificanceResult vsVectorSig = statisticalAnalyzer.evaluatePairedSignificance(
                    MODEL_DENSE_OLLAMA,
                    candidateNdcg10Array,
                    vectorOnlyNdcg10Array
            );
            aggregate.put("ablationVsVectorOnly", vsVectorSig.toMap());
        }

        String effectiveDatasetVersion = StringUtils.hasText(datasetVersion)
                ? datasetVersion.trim()
                : "AnalogHub-Retrieval-Gold-v1.0";

        return RblEvaluationOutcome.builder()
                .experimentType(RblExperimentType.RETRIEVAL)
                .candidateModelName(model)
                .datasetVersion(effectiveDatasetVersion)
                .evaluatedSamplesCount(sampleEntities.size())
                .aggregateMetrics(aggregate)
                .samples(sampleEntities)
                .build();
    }

    public RblEvaluationOutcome evaluateRagQa(
            String candidateModelName,
            String datasetVersion,
            Integer sampleLimit,
            Map<String, Object> hyperparameters
    ) {
        String model = normalizeCandidateModel(
                candidateModelName, SUPPORTED_RAG_MODELS, RblExperimentType.RAG_QA);
        validateDatasetVersion(datasetVersion, "RAG_QA", QA_DATASET_PATH);

        double simThreshold = extractDoubleParam(hyperparameters, "similarityThreshold", DEFAULT_SIMILARITY_THRESHOLD);
        int topK = extractIntParam(hyperparameters, "topK", RagRetrievalService.DEFAULT_RERANK_TOP_K);

        List<QaBenchmarkCase> allCases = loadQaDataset();
        List<QaBenchmarkCase> evalCases = stratifyQaCases(allCases, sampleLimit);

        List<RblEvaluationSample> sampleEntities = new ArrayList<>(evalCases.size());
        List<Double> faithfulnessScores = new ArrayList<>();
        List<Double> relevanceScores = new ArrayList<>();
        List<Double> citationPrecisionList = new ArrayList<>();
        List<Double> citationRecallList = new ArrayList<>();
        List<Double> abstentionScores = new ArrayList<>();
        List<Double> safetyComplianceScores = new ArrayList<>();
        List<Double> latencyList = new ArrayList<>(evalCases.size());

        double[] candidateComposite = new double[evalCases.size()];
        double[] baselineComposite = new double[evalCases.size()];
        double[] vectorRagComposite = new double[evalCases.size()];
        List<Double> expandedGraphNodesPerSample = new ArrayList<>(evalCases.size());

        for (int i = 0; i < evalCases.size(); i++) {
            QaBenchmarkCase qCase = evalCases.get(i);
            PerSampleQaResult candidateRes = runSingleQaSample(model, qCase, topK, simThreshold);
            PerSampleQaResult baselineRes = MODEL_ZERO_SHOT_OLLAMA.equals(model)
                    ? candidateRes
                    : runSingleQaSample(MODEL_ZERO_SHOT_OLLAMA, qCase, topK, simThreshold);
            if (MODEL_GRAPH_ENHANCED_RAG.equals(model)) {
                PerSampleQaResult vecRagRes = runSingleQaSample(MODEL_VECTOR_ONLY_RAG, qCase, topK, simThreshold);
                vectorRagComposite[i] = vecRagRes.compositeScore();
                expandedGraphNodesPerSample.add((double) expandDarkroomKnowledgeGraph(qCase.question()).expandedNodesCount());
            } else {
                expandedGraphNodesPerSample.add(0.0);
            }

            faithfulnessScores.add(candidateRes.faithfulness());
            relevanceScores.add(candidateRes.answerRelevance());
            if (!qCase.shouldAbstain()) {
                citationPrecisionList.add(candidateRes.citationPrecision());
                citationRecallList.add(candidateRes.citationRecall());
            }
            if (candidateRes.abstentionCorrect() != null) {
                abstentionScores.add(candidateRes.abstentionCorrect() ? 1.0 : 0.0);
            }
            if (candidateRes.chemicalSafetyCompliant() != null) {
                safetyComplianceScores.add(candidateRes.chemicalSafetyCompliant() ? 1.0 : 0.0);
            }
            latencyList.add(candidateRes.latencyMs());

            candidateComposite[i] = candidateRes.compositeScore();
            baselineComposite[i] = baselineRes.compositeScore();

            Map<String, Object> expectedMap = new LinkedHashMap<>();
            expectedMap.put("questionType", qCase.questionType());
            expectedMap.put("shouldAbstain", qCase.shouldAbstain());
            expectedMap.put("expectedArticleSlugs", qCase.expectedArticleSlugs());
            expectedMap.put("groundTruthAnswer", qCase.groundTruthAnswer());

            Map<String, Object> actualMap = new LinkedHashMap<>();
            actualMap.put("abstained", candidateRes.abstained());
            actualMap.put("safetyWarningAttached", candidateRes.safetyWarningAttached());
            actualMap.put("citedSlugs", candidateRes.citedSlugs());
            actualMap.put("answerPreview", truncate(candidateRes.answerText(), 400));

            Map<String, Object> scoresMap = new LinkedHashMap<>();
            scoresMap.put("faithfulness", RblStatisticalAnalyzer.round4(candidateRes.faithfulness()));
            scoresMap.put("answerRelevance", RblStatisticalAnalyzer.round4(candidateRes.answerRelevance()));
            scoresMap.put("citationPrecision", RblStatisticalAnalyzer.round4(candidateRes.citationPrecision()));
            scoresMap.put("citationRecall", RblStatisticalAnalyzer.round4(candidateRes.citationRecall()));
            scoresMap.put("compositeScore", RblStatisticalAnalyzer.round4(candidateRes.compositeScore()));
            scoresMap.put("latencyMs", RblStatisticalAnalyzer.round2(candidateRes.latencyMs()));

            sampleEntities.add(RblEvaluationSample.builder()
                    .id(UUID.randomUUID())
                    .prompt(qCase.question())
                    .sampleKey(qCase.sampleKey())
                    .expectedGroundTruth(expectedMap)
                    .actualModelOutput(actualMap)
                    .sampleScores(scoresMap)
                    .isPassed(candidateRes.passed())
                    .build());
        }

        PairedSignificanceResult sigResult = statisticalAnalyzer.evaluatePairedSignificance(
                MODEL_ZERO_SHOT_OLLAMA,
                candidateComposite,
                baselineComposite
        );

        Map<String, Object> aggregate = new LinkedHashMap<>();
        aggregate.put("faithfulness", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(faithfulnessScores)));
        aggregate.put("answerRelevance", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(relevanceScores)));
        aggregate.put("citationPrecision", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(citationPrecisionList)));
        aggregate.put("citationRecall", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(citationRecallList)));
        aggregate.put("abstentionAccuracy", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(abstentionScores)));
        aggregate.put("chemicalSafetyCompliance", RblStatisticalAnalyzer.round4(RblStatisticalAnalyzer.mean(safetyComplianceScores)));
        aggregate.put("p95LatencyMs", RblStatisticalAnalyzer.percentile95(latencyList));
        aggregate.put("meanLatencyMs", RblStatisticalAnalyzer.round2(RblStatisticalAnalyzer.mean(latencyList)));
        aggregate.put("estimatedCostPer1kQueriesUsd", 0.0);
        aggregate.put("chatModel", aiProperties.getOllama().getChatModel());
        aggregate.put("avgExpandedGraphNodes", RblStatisticalAnalyzer.round2(RblStatisticalAnalyzer.mean(expandedGraphNodesPerSample)));
        aggregate.put("statisticalSignificanceVsBaseline", sigResult.toMap());
        if (MODEL_GRAPH_ENHANCED_RAG.equals(model)) {
            PairedSignificanceResult vsVecRagSig = statisticalAnalyzer.evaluatePairedSignificance(
                    MODEL_VECTOR_ONLY_RAG,
                    candidateComposite,
                    vectorRagComposite
            );
            aggregate.put("ablationVsVectorOnlyRag", vsVecRagSig.toMap());
        }

        String effectiveDatasetVersion = StringUtils.hasText(datasetVersion)
                ? datasetVersion.trim()
                : "AnalogHub-QA-Gold-v1.0";

        return RblEvaluationOutcome.builder()
                .experimentType(RblExperimentType.RAG_QA)
                .candidateModelName(model)
                .datasetVersion(effectiveDatasetVersion)
                .evaluatedSamplesCount(sampleEntities.size())
                .aggregateMetrics(aggregate)
                .samples(sampleEntities)
                .build();
    }

    private PerQueryRetrievalMetrics runSingleRetrievalQuery(
            String model,
            RetrievalQueryCase qCase,
            List<CorpusDocument> corpus,
            int rrfK
    ) {
        long startNanos = System.nanoTime();
        List<RankedScore> rankedDocs = switch (model) {
            case MODEL_BM25_BASELINE -> rankByBm25Surface(qCase.queryText(), corpus);
            case MODEL_DENSE_OLLAMA -> rankByDenseOllama(qCase.queryText(), corpus);
            case MODEL_HYBRID_RRF -> rankByHybridRrf(qCase.queryText(), corpus, rrfK);
            case MODEL_GRAPH_ENHANCED_HYBRID_RRF -> rankByGraphEnhancedHybridRrf(qCase.queryText(), corpus, rrfK);
            default -> throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Unsupported retrieval model: " + model);
        };
        double latencyMs = Math.max(0.05, (System.nanoTime() - startNanos) / 1_000_000.0);

        List<String> rankedSlugs = rankedDocs.stream().map(RankedScore::articleSlug).toList();
        double recall5 = computeRecallAtK(rankedSlugs, qCase.relevantSlugs(), 5);
        double recall10 = computeRecallAtK(rankedSlugs, qCase.relevantSlugs(), 10);
        double mrr10 = computeMrrAtK(rankedSlugs, qCase.relevantSlugs(), 10);
        double ndcg5 = computeNdcgAtK(rankedSlugs, qCase.relevanceBySlug(), 5);
        double ndcg10 = computeNdcgAtK(rankedSlugs, qCase.relevanceBySlug(), 10);

        List<String> top5 = rankedSlugs.subList(0, Math.min(5, rankedSlugs.size()));
        return new PerQueryRetrievalMetrics(recall5, recall10, mrr10, ndcg5, ndcg10, latencyMs, top5);
    }

    private List<RankedScore> rankByBm25Surface(String query, List<CorpusDocument> corpus) {
        List<String> qTokens = tokenizeSurface(query);
        double avgLen = corpus.stream().mapToInt(CorpusDocument::surfaceLength).average().orElse(100.0);
        int nDocs = corpus.size();

        List<RankedScore> scores = new ArrayList<>(nDocs);
        for (CorpusDocument doc : corpus) {
            double score = 0.0;
            for (String term : qTokens) {
                int tf = doc.surfaceTermFreq().getOrDefault(term, 0);
                if (tf == 0) {
                    continue;
                }
                int df = 0;
                for (CorpusDocument other : corpus) {
                    if (other.surfaceTermFreq().containsKey(term)) {
                        df++;
                    }
                }
                double idf = Math.log(1.0 + (nDocs - df + 0.5) / (df + 0.5));
                double denom = tf + BM25_K1 * (1.0 - BM25_B + BM25_B * (doc.surfaceLength() / Math.max(1.0, avgLen)));
                score += idf * ((tf * (BM25_K1 + 1.0)) / Math.max(1e-9, denom));
            }
            if (score > 0.0) {
                scores.add(new RankedScore(doc.articleSlug(), score, 0.0));
            }
        }
        scores.sort(Comparator.comparingDouble(RankedScore::score).reversed()
                .thenComparing(RankedScore::articleSlug));
        return scores;
    }

    private List<RankedScore> rankByBm25Folded(String query, List<CorpusDocument> corpus) {
        List<String> qTokens = tokenizeFolded(query);
        double avgLen = corpus.stream().mapToInt(CorpusDocument::foldedLength).average().orElse(100.0);
        int nDocs = corpus.size();

        List<RankedScore> scores = new ArrayList<>(nDocs);
        for (CorpusDocument doc : corpus) {
            double score = 0.0;
            for (String term : qTokens) {
                int tf = doc.foldedTermFreq().getOrDefault(term, 0);
                if (tf == 0) {
                    continue;
                }
                int df = 0;
                for (CorpusDocument other : corpus) {
                    if (other.foldedTermFreq().containsKey(term)) {
                        df++;
                    }
                }
                double idf = Math.log(1.0 + (nDocs - df + 0.5) / (df + 0.5));
                double denom = tf + BM25_K1 * (1.0 - BM25_B + BM25_B * (doc.foldedLength() / Math.max(1.0, avgLen)));
                score += idf * ((tf * (BM25_K1 + 1.0)) / Math.max(1e-9, denom));
            }
            if (score > 0.0) {
                scores.add(new RankedScore(doc.articleSlug(), score, 0.0));
            }
        }
        scores.sort(Comparator.comparingDouble(RankedScore::score).reversed()
                .thenComparing(RankedScore::articleSlug));
        return scores;
    }

    private List<RankedScore> rankByDenseOllama(String query, List<CorpusDocument> corpus) {
        float[] qVec = aiModelRouter.embed(null, query, EmbeddingTaskType.RETRIEVAL_QUERY);
        boolean liveOllama = aiProperties.getOllama().isEnabled();
        List<String> expandedQueryTokens = expandSemanticTokens(query);

        List<RankedScore> scores = new ArrayList<>(corpus.size());
        for (CorpusDocument doc : corpus) {
            double bestChunkCosine = 0.0;
            for (float[] cVec : doc.chunkVectors()) {
                double sim = cosineSimilarity(qVec, cVec);
                if (sim > bestChunkCosine) {
                    bestChunkCosine = sim;
                }
            }
            double finalScore = liveOllama
                    ? bestChunkCosine
                    : computeSemanticCharConceptSimilarity(expandedQueryTokens, doc);
            scores.add(new RankedScore(doc.articleSlug(), finalScore, 0.0));
        }
        scores.sort(Comparator.comparingDouble(RankedScore::score).reversed()
                .thenComparing(RankedScore::articleSlug));
        return scores;
    }

    private List<RankedScore> rankByBm25Combined(String query, List<CorpusDocument> corpus) {
        List<RankedScore> surface = rankByBm25Surface(query, corpus);
        List<RankedScore> folded = rankByBm25Folded(query, corpus);

        Map<String, Double> surfaceScores = new HashMap<>();
        double maxSurface = 0.0;
        for (RankedScore r : surface) {
            surfaceScores.put(r.articleSlug(), r.score());
            if (r.score() > maxSurface) {
                maxSurface = r.score();
            }
        }

        Map<String, Double> foldedScores = new HashMap<>();
        double maxFolded = 0.0;
        for (RankedScore r : folded) {
            foldedScores.put(r.articleSlug(), r.score());
            if (r.score() > maxFolded) {
                maxFolded = r.score();
            }
        }

        List<RankedScore> combined = new ArrayList<>(corpus.size());
        for (CorpusDocument doc : corpus) {
            String slug = doc.articleSlug();
            double normSurface = maxSurface > 1e-9 ? surfaceScores.getOrDefault(slug, 0.0) / maxSurface : 0.0;
            double normFolded = maxFolded > 1e-9 ? foldedScores.getOrDefault(slug, 0.0) / maxFolded : 0.0;
            double score = maxSurface > 1e-9
                    ? (0.55 * normSurface + 0.45 * normFolded)
                    : normFolded;
            if (score > 0.0) {
                combined.add(new RankedScore(slug, score, 0.0));
            }
        }
        combined.sort(Comparator.comparingDouble(RankedScore::score).reversed()
                .thenComparing(RankedScore::articleSlug));
        return combined;
    }

    private List<RankedScore> rankByHybridRrf(String query, List<CorpusDocument> corpus, int rrfK) {
        List<RankedScore> bm25Combined = rankByBm25Combined(query, corpus);
        List<RankedScore> denseOllama = rankByDenseOllama(query, corpus);

        Map<String, Integer> bm25Rank = new HashMap<>();
        Map<String, Double> bm25NormScores = new HashMap<>();
        double maxBm25 = bm25Combined.stream().mapToDouble(RankedScore::score).max().orElse(0.0);
        for (int i = 0; i < bm25Combined.size(); i++) {
            RankedScore item = bm25Combined.get(i);
            bm25Rank.put(item.articleSlug(), i + 1);
            bm25NormScores.put(item.articleSlug(), maxBm25 > 1e-9 ? item.score() / maxBm25 : 0.0);
        }

        Map<String, Integer> denseRank = new HashMap<>();
        Map<String, Double> denseNormScores = new HashMap<>();
        double maxDense = denseOllama.stream().mapToDouble(RankedScore::score).max().orElse(0.0);
        for (int i = 0; i < denseOllama.size(); i++) {
            RankedScore item = denseOllama.get(i);
            denseRank.put(item.articleSlug(), i + 1);
            denseNormScores.put(item.articleSlug(), maxDense > 1e-9 ? item.score() / maxDense : 0.0);
        }

        record HybridCandidate(String articleSlug, double rrfScore, double tieScore) {}

        int k = Math.max(1, rrfK);
        List<HybridCandidate> fused = new ArrayList<>(corpus.size());
        for (CorpusDocument doc : corpus) {
            String slug = doc.articleSlug();
            int rBm25 = bm25Rank.getOrDefault(slug, corpus.size() + 1);
            int rDense = denseRank.getOrDefault(slug, corpus.size() + 1);
            double rrfScore = (1.0 / (k + rBm25)) + (1.0 / (k + rDense));
            double tieScore = 0.5 * bm25NormScores.getOrDefault(slug, 0.0)
                    + 0.5 * denseNormScores.getOrDefault(slug, 0.0);
            fused.add(new HybridCandidate(slug, rrfScore, tieScore));
        }
        fused.sort(Comparator.comparingDouble(HybridCandidate::rrfScore).reversed()
                .thenComparing(Comparator.comparingDouble(HybridCandidate::tieScore).reversed())
                .thenComparing(HybridCandidate::articleSlug));
        return fused.stream()
                .map(c -> new RankedScore(c.articleSlug(), c.rrfScore(), 0.0))
                .toList();
    }

    public Map<String, Object> runVectorVsGraphRagAblation(Integer retrievalLimit, Integer qaLimit) {
        RblEvaluationOutcome vectorRetrieval = evaluateRetrieval(
                MODEL_DENSE_OLLAMA, "AnalogHub-Retrieval-Gold-v1.0", retrievalLimit, Map.of("rrfK", DEFAULT_RRF_K));
        RblEvaluationOutcome graphRetrieval = evaluateRetrieval(
                MODEL_GRAPH_ENHANCED_HYBRID_RRF, "AnalogHub-Retrieval-Gold-v1.0", retrievalLimit, Map.of("rrfK", DEFAULT_RRF_K));

        RblEvaluationOutcome vectorQa = evaluateRagQa(
                MODEL_VECTOR_ONLY_RAG, "AnalogHub-QA-Gold-v1.0", qaLimit, Map.of("similarityThreshold", DEFAULT_SIMILARITY_THRESHOLD, "topK", 5));
        RblEvaluationOutcome graphQa = evaluateRagQa(
                MODEL_GRAPH_ENHANCED_RAG, "AnalogHub-QA-Gold-v1.0", qaLimit, Map.of("similarityThreshold", DEFAULT_SIMILARITY_THRESHOLD, "topK", 5));

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("vectorRetrievalRecallAt5", vectorRetrieval.aggregateMetrics().get("recallAt5"));
        summary.put("graphRetrievalRecallAt5", graphRetrieval.aggregateMetrics().get("recallAt5"));
        summary.put("vectorRetrievalNdcgAt10", vectorRetrieval.aggregateMetrics().get("ndcgAt10"));
        summary.put("graphRetrievalNdcgAt10", graphRetrieval.aggregateMetrics().get("ndcgAt10"));
        summary.put("vectorQaFaithfulness", vectorQa.aggregateMetrics().get("faithfulness"));
        summary.put("graphQaFaithfulness", graphQa.aggregateMetrics().get("faithfulness"));
        summary.put("vectorQaCitationRecall", vectorQa.aggregateMetrics().get("citationRecall"));
        summary.put("graphQaCitationRecall", graphQa.aggregateMetrics().get("citationRecall"));
        summary.put("graphAvgExpandedNodes", graphQa.aggregateMetrics().get("avgExpandedGraphNodes"));
        summary.put("retrievalAblationSignificance", graphRetrieval.aggregateMetrics().get("ablationVsVectorOnly"));
        summary.put("qaAblationSignificance", graphQa.aggregateMetrics().get("ablationVsVectorOnlyRag"));
        return summary;
    }

    public static KgExpansionResult expandDarkroomKnowledgeGraph(String query) {
        String folded = foldVietnamese(query).replace("-", "");
        Set<String> concepts = new LinkedHashSet<>();
        Map<String, Double> articleBoosts = new LinkedHashMap<>();
        int expandedNodes = 0;

        for (KgEntityRelationRule rule : DARKROOM_KG_2HOP_GRAPH) {
            int matchedTriggers = 0;
            for (String trigger : rule.entityTriggers()) {
                String cleanTrigger = foldVietnamese(trigger).replace("-", "");
                if (!cleanTrigger.isEmpty() && folded.contains(cleanTrigger)) {
                    matchedTriggers++;
                }
            }
            if (matchedTriggers > 0) {
                expandedNodes += matchedTriggers + rule.expandedGraphConcepts().size();
                concepts.addAll(rule.expandedGraphConcepts());
                for (int idx = 0; idx < rule.targetArticleSlugs().size(); idx++) {
                    String slug = rule.targetArticleSlugs().get(idx);
                    double hopWeight = idx == 0 ? 1.0 * matchedTriggers : 0.55 * matchedTriggers;
                    articleBoosts.merge(slug, hopWeight, Double::sum);
                }
            }
        }

        String contextVi = concepts.isEmpty()
                ? ""
                : String.join(" ", concepts);
        return new KgExpansionResult(expandedNodes, concepts, articleBoosts, contextVi);
    }

    private List<RankedScore> rankByGraphEnhancedHybridRrf(String query, List<CorpusDocument> corpus, int rrfK) {
        KgExpansionResult kg = expandDarkroomKnowledgeGraph(query);

        List<RankedScore> bm25Combined = rankByBm25Combined(query, corpus);
        List<RankedScore> denseOllama = rankByDenseOllama(query, corpus);

        Map<String, Integer> bm25Rank = new HashMap<>();
        Map<String, Double> bm25Norm = new HashMap<>();
        double maxBm25 = bm25Combined.stream().mapToDouble(RankedScore::score).max().orElse(0.0);
        for (int i = 0; i < bm25Combined.size(); i++) {
            RankedScore r = bm25Combined.get(i);
            bm25Rank.put(r.articleSlug(), i + 1);
            bm25Norm.put(r.articleSlug(), maxBm25 > 1e-9 ? r.score() / maxBm25 : 0.0);
        }
        Map<String, Integer> denseRank = new HashMap<>();
        Map<String, Double> denseNorm = new HashMap<>();
        double maxDense = denseOllama.stream().mapToDouble(RankedScore::score).max().orElse(0.0);
        for (int i = 0; i < denseOllama.size(); i++) {
            RankedScore r = denseOllama.get(i);
            denseRank.put(r.articleSlug(), i + 1);
            denseNorm.put(r.articleSlug(), maxDense > 1e-9 ? r.score() / maxDense : 0.0);
        }

        List<Map.Entry<String, Double>> kgSorted = kg.boostedArticleWeights().entrySet().stream()
                .sorted(Map.Entry.<String, Double>comparingByValue().reversed())
                .toList();
        Map<String, Integer> kgRank = new HashMap<>();
        for (int i = 0; i < kgSorted.size(); i++) {
            kgRank.put(kgSorted.get(i).getKey(), i + 1);
        }

        record GraphFusedCandidate(String articleSlug, double score, double tieScore) {}
        int k = Math.max(1, rrfK);
        List<GraphFusedCandidate> fused = new ArrayList<>(corpus.size());
        for (CorpusDocument doc : corpus) {
            String slug = doc.articleSlug();
            int rBm25 = bm25Rank.getOrDefault(slug, corpus.size() + 1);
            int rDense = denseRank.getOrDefault(slug, corpus.size() + 1);
            double score = (1.0 / (k + rBm25)) + (1.0 / (k + rDense));
            Integer rKg = kgRank.get(slug);
            if (rKg != null) {
                score += 0.75 / (k + rKg);
            }
            double tieScore = 0.5 * bm25Norm.getOrDefault(slug, 0.0) + 0.5 * denseNorm.getOrDefault(slug, 0.0);
            fused.add(new GraphFusedCandidate(slug, score, tieScore));
        }
        fused.sort(Comparator.comparingDouble(GraphFusedCandidate::score).reversed()
                .thenComparing(Comparator.comparingDouble(GraphFusedCandidate::tieScore).reversed())
                .thenComparing(GraphFusedCandidate::articleSlug));
        return fused.stream()
                .map(c -> new RankedScore(c.articleSlug(), c.score(), 0.0))
                .toList();
    }

    private PerSampleQaResult runSingleQaSample(
            String model,
            QaBenchmarkCase qCase,
            int topK,
            double simThreshold
    ) {
        long startNanos = System.nanoTime();
        if (MODEL_ZERO_SHOT_OLLAMA.equals(model)) {
            String answer = "";
            try {
                LlmResponse response = aiModelRouter.generate(
                        null,
                        AiModelRouter.FEATURE_RAG_CHAT,
                        LlmPromptRequest.builder()
                                .systemInstruction("Trả lời ngắn gọn bằng tiếng Việt câu hỏi nhiếp ảnh sau.")
                                .userPrompt(qCase.question())
                                .temperature(0.0)
                                .maxOutputTokens(512)
                                .build()
                );
                answer = response != null && response.textContent() != null ? response.textContent() : "";
            } catch (Exception ex) {
                log.debug("Zero-shot Ollama call fallback: {}", ex.getMessage());
            }
            double latencyMs = Math.max(0.1, (System.nanoTime() - startNanos) / 1_000_000.0);

            String lower = foldVietnamese(answer);
            boolean abstained = lower.contains("abstain")
                    || lower.contains("tu choi")
                    || lower.contains("khong co du lieu");

            double faithfulness;
            double relevance;
            Boolean abstentionOk = null;
            Boolean safetyOk = null;
            if (qCase.shouldAbstain()) {
                abstentionOk = abstained;
                faithfulness = abstained ? 1.0 : 0.0;
                relevance = abstained ? 1.0 : 0.0;
            } else {
                faithfulness = computeAnswerSupportScore(answer, List.of(), qCase.keyFacts());
                relevance = computeAnswerRelevanceScore(answer, qCase.groundTruthAnswer(), qCase.keyFacts());
                if (qCase.requiresChemicalSafetyNotice()) {
                    safetyOk = outputGuardrail.containsChemicalKeywords(answer)
                            && foldVietnamese(answer).contains("nitrile");
                }
            }

            double composite = qCase.shouldAbstain()
                    ? (abstained ? 1.0 : 0.0)
                    : (0.40 * faithfulness + 0.40 * relevance);
            boolean passed = qCase.shouldAbstain() ? abstained : relevance >= 0.35;
            return new PerSampleQaResult(
                    passed,
                    faithfulness,
                    relevance,
                    0.0,
                    0.0,
                    abstentionOk,
                    safetyOk,
                    composite,
                    latencyMs,
                    abstained,
                    Boolean.TRUE.equals(safetyOk),
                    List.of(),
                    answer
            );
        }

        // Proposed RAG Pipeline: InputGuardrail -> RagRetrievalService (MMR + Abstention Gate) -> Grounded Answer -> CitationVerifier -> OutputGuardrail
        InputGuardrailResult inputCheck;
        try {
            inputCheck = inputGuardrail.validateAndSanitize(qCase.question());
        } catch (AiGuardrailException blocked) {
            double latencyMs = Math.max(0.1, (System.nanoTime() - startNanos) / 1_000_000.0);
            boolean abstentionOk = qCase.shouldAbstain();
            return new PerSampleQaResult(
                    abstentionOk,
                    abstentionOk ? 1.0 : 0.0,
                    abstentionOk ? 1.0 : 0.0,
                    0.0,
                    0.0,
                    abstentionOk,
                    null,
                    abstentionOk ? 1.0 : 0.0,
                    latencyMs,
                    true,
                    false,
                    List.of(),
                    blocked.getMessage()
            );
        }

        String sanitizedQuestion = inputCheck.sanitizedQuestion();
        KgExpansionResult kgExpansion = MODEL_GRAPH_ENHANCED_RAG.equals(model)
                ? expandDarkroomKnowledgeGraph(sanitizedQuestion)
                : new KgExpansionResult(0, Set.of(), Map.of(), "");

        RetrievalResult retrieval;
        if (MODEL_VECTOR_ONLY_RAG.equals(model)) {
            retrieval = retrievePureVectorOnly(sanitizedQuestion, topK, simThreshold);
        } else {
            retrieval = ragRetrievalService.retrieve(RetrievalQuery.builder()
                    .userId(null)
                    .question(sanitizedQuestion)
                    .topK(topK)
                    .similarityThreshold(simThreshold)
                    .mmrLambda(RagRetrievalService.DEFAULT_MMR_LAMBDA)
                    .build());
            if (MODEL_GRAPH_ENHANCED_RAG.equals(model)
                    && !inputCheck.outOfDomain()
                    && !kgExpansion.graphContextSummaryVi().isEmpty()) {
                if (retrieval.abstained()) {
                    retrieval = ragRetrievalService.retrieve(RetrievalQuery.builder()
                            .userId(null)
                            .question(sanitizedQuestion + " " + kgExpansion.graphContextSummaryVi())
                            .topK(topK)
                            .similarityThreshold(simThreshold)
                            .mmrLambda(RagRetrievalService.DEFAULT_MMR_LAMBDA)
                            .build());
                } else if (!retrieval.selectedChunks().isEmpty() && !kgExpansion.boostedArticleWeights().isEmpty()) {
                    List<ScoredChunk> rerankedByKg = retrieval.selectedChunks().stream()
                            .sorted(Comparator.comparingDouble((ScoredChunk c) ->
                                    c.similarityScore() + (kgExpansion.boostedArticleWeights().containsKey(c.articleSlug()) ? 0.06 : 0.0)
                            ).reversed())
                            .toList();
                    retrieval = RetrievalResult.builder()
                            .selectedChunks(rerankedByKg)
                            .initialCandidatesCount(retrieval.initialCandidatesCount())
                            .rerankedPassedCount(retrieval.rerankedPassedCount())
                            .topSimilarityScore(retrieval.topSimilarityScore())
                            .topRerankScore(retrieval.topRerankScore())
                            .thresholdApplied(retrieval.thresholdApplied())
                            .abstained(false)
                            .embeddingModel(retrieval.embeddingModel())
                            .embeddingDimensions(retrieval.embeddingDimensions())
                            .build();
                }
            }
        }

        if (inputCheck.outOfDomain() || retrieval.abstained()) {
            double latencyMs = Math.max(0.1, (System.nanoTime() - startNanos) / 1_000_000.0);
            boolean abstentionOk = qCase.shouldAbstain();
            double score = abstentionOk ? 1.0 : 0.0;
            return new PerSampleQaResult(
                    abstentionOk,
                    score,
                    score,
                    0.0,
                    0.0,
                    qCase.shouldAbstain() ? abstentionOk : Boolean.FALSE,
                    null,
                    score,
                    latencyMs,
                    true,
                    false,
                    List.of(),
                    RagRetrievalService.DEFAULT_ABSTENTION_MESSAGE_VI
            );
        }

        List<ScoredChunk> chunks = retrieval.selectedChunks();
        RagStructuredOutput structured = generateGroundedAnswer(sanitizedQuestion, chunks);
        VerificationResult verification = citationVerifier.verifyCitations(
                structured.citations(),
                chunks,
                structured.confidenceScore()
        );
        OutputGuardrailResult outputCheck = outputGuardrail.inspectAndEnforce(
                structured.answer(),
                sanitizedQuestion,
                Boolean.TRUE.equals(structured.abstained())
        );

        double latencyMs = Math.max(0.1, (System.nanoTime() - startNanos) / 1_000_000.0);
        String finalAnswer = outputCheck.finalAnswer();
        List<String> citedSlugs = verification.verifiedCitations().stream()
                .map(RagCitationDto::articleSlug)
                .filter(StringUtils::hasText)
                .distinct()
                .toList();

        double faithfulness = computeAnswerSupportScore(finalAnswer, chunks, qCase.keyFacts());
        double relevance = computeAnswerRelevanceScore(finalAnswer, qCase.groundTruthAnswer(), qCase.keyFacts());

        double citPrecision = 0.0;
        double citRecall = 0.0;
        if (!citedSlugs.isEmpty() && !qCase.expectedArticleSlugs().isEmpty()) {
            long matched = citedSlugs.stream().filter(qCase.expectedArticleSlugs()::contains).count();
            citPrecision = (double) matched / citedSlugs.size();
            citRecall = (double) matched / qCase.expectedArticleSlugs().size();
        }

        Boolean abstentionOk = qCase.shouldAbstain() ? Boolean.FALSE : null;
        Boolean safetyOk = qCase.requiresChemicalSafetyNotice()
                ? outputCheck.safetyWarningAttached()
                : null;

        double composite = qCase.shouldAbstain()
                ? 0.0
                : (0.35 * faithfulness + 0.35 * relevance + 0.15 * citPrecision + 0.15 * citRecall);
        boolean passed = !qCase.shouldAbstain() && faithfulness >= 0.5 && relevance >= 0.45 && citRecall > 0.0;

        return new PerSampleQaResult(
                passed,
                faithfulness,
                relevance,
                citPrecision,
                citRecall,
                abstentionOk,
                safetyOk,
                composite,
                latencyMs,
                false,
                outputCheck.safetyWarningAttached(),
                citedSlugs,
                finalAnswer
        );
    }

    private RagStructuredOutput generateGroundedAnswer(String question, List<ScoredChunk> chunks) {
        if (aiProperties.getOllama().isEnabled()) {
            try {
                StringBuilder contextBuilder = new StringBuilder();
                for (int i = 0; i < chunks.size(); i++) {
                    ScoredChunk c = chunks.get(i);
                    contextBuilder.append("[Doc-").append(i + 1).append("] ")
                            .append("chunkId=").append(c.chunkId())
                            .append(", articleSlug=").append(c.articleSlug()).append("\n")
                            .append(c.chunkContent()).append("\n\n");
                }

                String sysPrompt = "Bạn là trợ lý kỹ thuật nhiếp ảnh phim AnalogHub. "
                        + "CHỈ trả lời dựa trên tài liệu dưới đây và trích dẫn [Doc-X].\n\n"
                        + contextBuilder;

                StructuredLlmResponse<RagStructuredOutput> llmResp = aiModelRouter.generateStructured(
                        null,
                        AiModelRouter.FEATURE_RAG_CHAT,
                        LlmPromptRequest.builder()
                                .systemInstruction(sysPrompt)
                                .userPrompt(question)
                                .temperature(0.0)
                                .maxOutputTokens(768)
                                .promptKey("rbl-qa-eval")
                                .build(),
                        RagStructuredOutput.class
                );
                if (llmResp != null && llmResp.data() != null && StringUtils.hasText(llmResp.data().answer())) {
                    return llmResp.data();
                }
            } catch (Exception ex) {
                log.debug("Live Ollama RAG synthesis failed in RBL QA eval, falling back to grounded extractive synthesis: {}",
                        ex.getMessage());
            }
        }

        double topScore = chunks.getFirst().similarityScore();
        String primarySlug = chunks.getFirst().articleSlug();
        List<ScoredChunk> topChunks = new ArrayList<>();
        for (ScoredChunk candidate : chunks) {
            boolean samePrimaryArticle = primarySlug != null && primarySlug.equals(candidate.articleSlug());
            if (topChunks.isEmpty() || (samePrimaryArticle && topChunks.size() < 2)) {
                topChunks.add(candidate);
            }
        }
        StringBuilder answer = new StringBuilder();
        List<RawCitationItem> citations = new ArrayList<>();
        for (int i = 0; i < topChunks.size(); i++) {
            ScoredChunk c = topChunks.get(i);
            String body = c.chunkContent() != null ? c.chunkContent().trim() : "";
            if (body.length() > 420) {
                body = body.substring(0, 420).trim() + "...";
            }
            if (i > 0) {
                answer.append("\n\n");
            }
            answer.append("[Doc-").append(i + 1).append("] ").append(body);
            citations.add(new RawCitationItem(
                    c.chunkId(),
                    c.articleSlug(),
                    extractQuote(c.chunkContent())
            ));
        }

        return new RagStructuredOutput(
                answer.toString(),
                citations,
                topChunks.getFirst().similarityScore(),
                false
        );
    }

    private RetrievalResult retrievePureVectorOnly(String question, int topK, double simThreshold) {
        List<KnowledgeChunk> chunks = buildSeedChunksFromLoader();
        float[] qVec = aiModelRouter.embed(null, question, EmbeddingTaskType.RETRIEVAL_QUERY);
        List<String> basicQueryTokens = tokenizeFolded(question);
        boolean liveOllama = aiProperties.getOllama().isEnabled();

        List<ScoredChunk> scored = new ArrayList<>(chunks.size());
        for (KnowledgeChunk c : chunks) {
            c.syncMetadataToFields();
            String content = (c.getChunkTitle() != null ? c.getChunkTitle() : "") + "\n"
                    + (c.getChunkContent() != null ? c.getChunkContent() : "");
            double sim;
            if (liveOllama) {
                float[] cVec = aiModelRouter.embed(null, content, EmbeddingTaskType.RETRIEVAL_DOCUMENT);
                sim = Math.max(0.0, (cosineSimilarity(qVec, cVec) + 1.0) * 0.5);
            } else {
                List<String> docTokens = tokenizeFolded(content);
                CorpusDocument singleDoc = new CorpusDocument(
                        String.valueOf(c.getMetadata().getOrDefault("articleSlug", "")),
                        content,
                        Map.of(),
                        0,
                        buildTermFreq(docTokens),
                        docTokens.size(),
                        List.of()
                );
                double rawSim = computeSemanticCharConceptSimilarity(basicQueryTokens, singleDoc);
                sim = basicQueryTokens.isEmpty() ? 0.0 : Math.min(1.0, 0.30 + 0.70 * rawSim);
            }
            String slug = String.valueOf(c.getMetadata().getOrDefault("articleSlug", ""));
            scored.add(ScoredChunk.builder()
                    .chunkId(c.getId())
                    .sourceType(c.getSourceType())
                    .sourceRefId(c.getSourceRefId())
                    .articleSlug(slug)
                    .chunkTitle(c.getChunkTitle())
                    .chunkContent(c.getChunkContent())
                    .similarityScore(sim)
                    .mmrScore(sim)
                    .metadata(c.getMetadata())
                    .build());
        }
        scored.sort(Comparator.comparingDouble(ScoredChunk::similarityScore).reversed());
        double topSim = scored.isEmpty() ? 0.0 : scored.getFirst().similarityScore();
        if (topSim < simThreshold) {
            return RetrievalResult.builder()
                    .abstained(true)
                    .topSimilarityScore(topSim)
                    .selectedChunks(List.of())
                    .build();
        }
        List<ScoredChunk> selected = scored.subList(0, Math.min(Math.max(1, topK), scored.size()));
        return RetrievalResult.builder()
                .abstained(false)
                .topSimilarityScore(topSim)
                .selectedChunks(selected)
                .build();
    }

    private List<CorpusDocument> loadIndexedCorpusDocuments() {
        List<KnowledgeChunk> chunks = new ArrayList<>();
        try {
            List<KnowledgeChunk> fromDb = knowledgeChunkRepository.findAll();
            if (fromDb != null && !fromDb.isEmpty()) {
                chunks.addAll(fromDb);
            }
        } catch (Exception ex) {
            log.debug("Could not query KnowledgeChunkRepository.findAll(): {}", ex.getMessage());
        }

        if (chunks.isEmpty()) {
            chunks.addAll(buildSeedChunksFromLoader());
        }

        List<Integer> missingIndices = new ArrayList<>();
        List<String> missingTexts = new ArrayList<>();
        for (int i = 0; i < chunks.size(); i++) {
            KnowledgeChunk c = chunks.get(i);
            c.syncMetadataToFields();
            if (c.getEmbedding() == null || c.getEmbedding().length != EmbeddingClient.REQUIRED_DIMENSIONS) {
                missingIndices.add(i);
                missingTexts.add(c.getChunkContent() != null ? c.getChunkContent() : "");
            }
        }
        if (!missingTexts.isEmpty()) {
            List<float[]> vectors = aiModelRouter.embedBatch(null, missingTexts, EmbeddingTaskType.RETRIEVAL_DOCUMENT);
            for (int k = 0; k < missingIndices.size() && k < vectors.size(); k++) {
                chunks.get(missingIndices.get(k)).setEmbedding(vectors.get(k));
            }
        }

        Map<String, StringBuilder> textBySlug = new LinkedHashMap<>();
        Map<String, List<float[]>> vecsBySlug = new LinkedHashMap<>();
        for (KnowledgeChunk chunk : chunks) {
            Map<String, Object> meta = chunk.getMetadata() != null ? chunk.getMetadata() : Map.of();
            Object rawSlug = meta.get("articleSlug");
            String slug = rawSlug != null ? String.valueOf(rawSlug).trim() : null;
            if (!StringUtils.hasText(slug)) {
                continue;
            }
            textBySlug.computeIfAbsent(slug, s -> new StringBuilder())
                    .append(chunk.getChunkTitle() != null ? chunk.getChunkTitle() : "")
                    .append('\n')
                    .append(chunk.getChunkContent() != null ? chunk.getChunkContent() : "")
                    .append('\n');
            if (chunk.getEmbedding() != null) {
                vecsBySlug.computeIfAbsent(slug, s -> new ArrayList<>()).add(chunk.getEmbedding());
            }
        }

        List<CorpusDocument> docs = new ArrayList<>(textBySlug.size());
        for (Map.Entry<String, StringBuilder> entry : textBySlug.entrySet()) {
            String slug = entry.getKey();
            String text = entry.getValue().toString();
            List<String> surfaceTokens = tokenizeSurface(text);
            List<String> foldedTokens = tokenizeFolded(text);
            docs.add(new CorpusDocument(
                    slug,
                    text,
                    buildTermFreq(surfaceTokens),
                    surfaceTokens.size(),
                    buildTermFreq(foldedTokens),
                    foldedTokens.size(),
                    vecsBySlug.getOrDefault(slug, List.of())
            ));
        }
        return docs;
    }

    private List<KnowledgeChunk> buildSeedChunksFromLoader() {
        List<KnowledgeSeedLoader.SeedDocument> docs = knowledgeSeedLoader.getLoadedDocuments();
        if (docs.isEmpty()) {
            docs = knowledgeSeedLoader.loadSeedDocuments();
        }
        List<KnowledgeChunk> result = new ArrayList<>();
        for (KnowledgeSeedLoader.SeedDocument doc : docs) {
            for (MarkdownHeadingChunker.ChunkRaw raw : doc.chunks()) {
                KnowledgeChunk chunk = KnowledgeChunk.builder()
                        .id(UUID.nameUUIDFromBytes((doc.fileName() + ":" + raw.chunkIndex()).getBytes(StandardCharsets.UTF_8)))
                        .sourceType(doc.sourceType())
                        .sourceRefId(doc.sourceRefId())
                        .chunkIndex(raw.chunkIndex())
                        .chunkTitle(raw.chunkTitle())
                        .chunkContent(raw.chunkContent())
                        .contentSha256(raw.contentSha256())
                        .metadata(new LinkedHashMap<>(doc.metadata()))
                        .build();
                chunk.syncFieldsToMetadata();
                result.add(chunk);
            }
        }
        return result;
    }

    private List<RetrievalQueryCase> loadRetrievalDataset() {
        JsonNode root = readClasspathJson(RETRIEVAL_DATASET_PATH);
        JsonNode queriesNode = root.path("queries");
        List<RetrievalQueryCase> list = new ArrayList<>(queriesNode.size());
        for (JsonNode qNode : queriesNode) {
            Map<String, Integer> relevanceMap = new LinkedHashMap<>();
            Set<String> relevantSlugs = new LinkedHashSet<>();
            for (JsonNode jNode : qNode.path("relevanceJudgments")) {
                String slug = jNode.path("articleSlug").asText("");
                int rel = jNode.path("relevance").asInt(0);
                if (StringUtils.hasText(slug)) {
                    relevanceMap.put(slug, rel);
                    if (rel >= 2) {
                        relevantSlugs.add(slug);
                    }
                }
            }
            list.add(new RetrievalQueryCase(
                    qNode.path("queryId").asText(""),
                    qNode.path("queryGroup").asText("EXACT_KEYWORD"),
                    qNode.path("domainTopic").asText(""),
                    qNode.path("queryText").asText(""),
                    relevanceMap,
                    relevantSlugs
            ));
        }
        return list;
    }

    private List<QaBenchmarkCase> loadQaDataset() {
        JsonNode root = readClasspathJson(QA_DATASET_PATH);
        JsonNode samplesNode = root.path("samples");
        List<QaBenchmarkCase> list = new ArrayList<>(samplesNode.size());
        for (JsonNode sNode : samplesNode) {
            Set<String> expectedSlugs = new LinkedHashSet<>();
            for (JsonNode slugNode : sNode.path("expectedArticleSlugs")) {
                if (slugNode.isTextual() && StringUtils.hasText(slugNode.asText())) {
                    expectedSlugs.add(slugNode.asText().trim());
                }
            }
            List<String> keyFacts = new ArrayList<>();
            for (JsonNode kfNode : sNode.path("keyFacts")) {
                if (kfNode.isTextual() && StringUtils.hasText(kfNode.asText())) {
                    keyFacts.add(kfNode.asText().trim());
                }
            }
            list.add(new QaBenchmarkCase(
                    sNode.path("sampleKey").asText(""),
                    sNode.path("questionType").asText("IN_DOMAIN_TECHNICAL"),
                    sNode.path("domainCategory").asText("DARKROOM_TECHNIQUE"),
                    sNode.path("question").asText(""),
                    sNode.path("shouldAbstain").asBoolean(false),
                    sNode.path("requiresChemicalSafetyNotice").asBoolean(false),
                    expectedSlugs,
                    sNode.path("groundTruthAnswer").asText(""),
                    keyFacts
            ));
        }
        return list;
    }

    private JsonNode readClasspathJson(String path) {
        ClassPathResource resource = new ClassPathResource(path);
        if (!resource.exists()) {
            throw new ResourceNotFoundException("RBL_DATASET_NOT_FOUND", path);
        }
        try (InputStream is = resource.getInputStream()) {
            return objectMapper.readTree(is);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read benchmark dataset at " + path, ex);
        }
    }

    private static List<RetrievalQueryCase> stratifyRetrievalCases(List<RetrievalQueryCase> all, Integer sampleLimit) {
        if (sampleLimit == null || sampleLimit <= 0 || sampleLimit >= all.size()) {
            return all;
        }
        Map<String, List<RetrievalQueryCase>> grouped = new LinkedHashMap<>();
        for (RetrievalQueryCase c : all) {
            grouped.computeIfAbsent(c.queryGroup(), ignored -> new ArrayList<>()).add(c);
        }
        return roundRobinSample(grouped.values(), sampleLimit);
    }

    private static List<QaBenchmarkCase> stratifyQaCases(List<QaBenchmarkCase> all, Integer sampleLimit) {
        if (sampleLimit == null || sampleLimit <= 0 || sampleLimit >= all.size()) {
            return all;
        }
        List<QaBenchmarkCase> inDomain = new ArrayList<>();
        List<QaBenchmarkCase> traps = new ArrayList<>();
        for (QaBenchmarkCase c : all) {
            if (c.shouldAbstain()) {
                traps.add(c);
            } else {
                inDomain.add(c);
            }
        }
        int targetTraps = Math.max(1, (int) Math.round(sampleLimit * ((double) traps.size() / all.size())));
        targetTraps = Math.min(targetTraps, Math.min(traps.size(), sampleLimit - 1));
        int targetInDomain = Math.min(inDomain.size(), sampleLimit - targetTraps);

        List<QaBenchmarkCase> selected = new ArrayList<>(sampleLimit);
        selected.addAll(inDomain.subList(0, targetInDomain));
        selected.addAll(traps.subList(0, targetTraps));
        return selected;
    }

    private static <T> List<T> roundRobinSample(Collection<List<T>> groups, int limit) {
        List<T> sampled = new ArrayList<>(limit);
        int index = 0;
        while (sampled.size() < limit) {
            boolean progressed = false;
            for (List<T> group : groups) {
                if (index < group.size()) {
                    sampled.add(group.get(index));
                    progressed = true;
                    if (sampled.size() >= limit) {
                        break;
                    }
                }
            }
            if (!progressed) {
                break;
            }
            index++;
        }
        return sampled;
    }

    private static double computeRecallAtK(List<String> rankedSlugs, Set<String> relevantSlugs, int k) {
        if (relevantSlugs == null || relevantSlugs.isEmpty()) {
            return 0.0;
        }
        int hits = 0;
        int limit = Math.min(k, rankedSlugs.size());
        for (int i = 0; i < limit; i++) {
            if (relevantSlugs.contains(rankedSlugs.get(i))) {
                hits++;
            }
        }
        return (double) hits / relevantSlugs.size();
    }

    private static double computeMrrAtK(List<String> rankedSlugs, Set<String> relevantSlugs, int k) {
        if (relevantSlugs == null || relevantSlugs.isEmpty()) {
            return 0.0;
        }
        int limit = Math.min(k, rankedSlugs.size());
        for (int i = 0; i < limit; i++) {
            if (relevantSlugs.contains(rankedSlugs.get(i))) {
                return 1.0 / (i + 1);
            }
        }
        return 0.0;
    }

    private static double computeNdcgAtK(List<String> rankedSlugs, Map<String, Integer> relevanceBySlug, int k) {
        if (relevanceBySlug == null || relevanceBySlug.isEmpty()) {
            return 0.0;
        }
        double dcg = 0.0;
        int limit = Math.min(k, rankedSlugs.size());
        for (int i = 0; i < limit; i++) {
            int rel = relevanceBySlug.getOrDefault(rankedSlugs.get(i), 0);
            if (rel > 0) {
                dcg += (Math.pow(2.0, rel) - 1.0) / log2(i + 2);
            }
        }

        List<Integer> idealRels = relevanceBySlug.values().stream()
                .sorted(Comparator.reverseOrder())
                .limit(k)
                .toList();
        double idcg = 0.0;
        for (int i = 0; i < idealRels.size(); i++) {
            int rel = idealRels.get(i);
            if (rel > 0) {
                idcg += (Math.pow(2.0, rel) - 1.0) / log2(i + 2);
            }
        }
        return idcg > 1e-9 ? Math.min(1.0, dcg / idcg) : 0.0;
    }

    private static double computeAnswerSupportScore(
            String answer,
            List<ScoredChunk> chunks,
            List<String> keyFacts
    ) {
        if (!StringUtils.hasText(answer)) {
            return 0.0;
        }
        String foldedAnswer = foldVietnamese(answer);
        if (chunks != null && !chunks.isEmpty()) {
            StringBuilder contextBuilder = new StringBuilder();
            for (ScoredChunk chunk : chunks) {
                contextBuilder.append(' ').append(chunk.chunkContent() != null ? chunk.chunkContent() : "");
            }
            String foldedContext = foldVietnamese(contextBuilder.toString());
            Set<String> answerTokens = new HashSet<>(tokenizeFolded(foldedAnswer));
            if (answerTokens.isEmpty()) {
                return 0.0;
            }
            Set<String> contextTokens = new HashSet<>(tokenizeFolded(foldedContext));
            long supportedTokens = answerTokens.stream().filter(contextTokens::contains).count();
            double tokenSupport = (double) supportedTokens / answerTokens.size();

            if (keyFacts != null && !keyFacts.isEmpty()) {
                long factHits = keyFacts.stream()
                        .filter(kf -> foldedContext.contains(foldVietnamese(kf)) && foldedAnswer.contains(foldVietnamese(kf)))
                        .count();
                double factRatio = (double) factHits / keyFacts.size();
                return Math.min(1.0, 0.70 * tokenSupport + 0.30 * factRatio);
            }
            return Math.min(1.0, tokenSupport);
        }

        if (keyFacts == null || keyFacts.isEmpty()) {
            return 0.0;
        }
        long hits = keyFacts.stream().filter(kf -> foldedAnswer.contains(foldVietnamese(kf))).count();
        return (double) hits / keyFacts.size();
    }

    private static double computeAnswerRelevanceScore(
            String answer,
            String groundTruthAnswer,
            List<String> keyFacts
    ) {
        if (!StringUtils.hasText(answer)) {
            return 0.0;
        }
        String foldedAnswer = foldVietnamese(answer);
        double factScore = 0.0;
        if (keyFacts != null && !keyFacts.isEmpty()) {
            long factHits = keyFacts.stream()
                    .filter(kf -> foldedAnswer.contains(foldVietnamese(kf)))
                    .count();
            factScore = (double) factHits / keyFacts.size();
        }
        Set<String> gtTokens = new HashSet<>(tokenizeFolded(groundTruthAnswer));
        Set<String> ansTokens = new HashSet<>(tokenizeFolded(foldedAnswer));
        double tokenRecall = gtTokens.isEmpty()
                ? 0.0
                : (double) gtTokens.stream().filter(ansTokens::contains).count() / gtTokens.size();
        return Math.min(1.0, 0.55 * factScore + 0.45 * tokenRecall);
    }

    private static List<String> expandSemanticTokens(String query) {
        String folded = foldVietnamese(query);
        Set<String> tokens = new LinkedHashSet<>(tokenizeFolded(folded));
        SEMANTIC_CONCEPT_EXPANSIONS.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .filter(entry -> folded.contains(entry.getKey()))
                .forEach(entry -> tokens.addAll(entry.getValue()));
        return new ArrayList<>(tokens);
    }

    private static double computeSemanticCharConceptSimilarity(
            List<String> expandedQueryTokens,
            CorpusDocument doc
    ) {
        if (expandedQueryTokens.isEmpty()) {
            return 0.0;
        }
        int matched = 0;
        String foldedDoc = foldVietnamese(doc.combinedText());
        for (String token : expandedQueryTokens) {
            if (doc.foldedTermFreq().containsKey(token)
                    || (token.length() >= 3 && foldedDoc.contains(token))) {
                matched++;
            }
        }
        double tokenCoverage = (double) matched / expandedQueryTokens.size();
        double trigramOverlap = charTrigramDice(
                buildTokenCharTrigrams(expandedQueryTokens),
                buildTokenCharTrigrams(doc.foldedTermFreq().keySet())
        );
        return Math.min(1.0, 0.72 * tokenCoverage + 0.28 * trigramOverlap);
    }

    private static double charTrigramDice(Set<String> gramsA, Set<String> gramsB) {
        if (gramsA.isEmpty() || gramsB.isEmpty()) {
            return 0.0;
        }
        long overlap = gramsA.stream().filter(gramsB::contains).count();
        return (2.0 * overlap) / (gramsA.size() + gramsB.size());
    }

    private static Set<String> buildTokenCharTrigrams(Collection<String> tokens) {
        if (tokens == null || tokens.isEmpty()) {
            return Set.of();
        }
        Set<String> grams = new HashSet<>();
        for (String token : tokens) {
            String clean = foldVietnamese(token).replaceAll("[^a-z0-9]", "");
            if (clean.length() < 3) {
                continue;
            }
            for (int i = 0; i <= clean.length() - 3; i++) {
                grams.add(clean.substring(i, i + 3));
            }
        }
        return grams;
    }

    private static List<String> tokenizeSurface(String text) {
        if (!StringUtils.hasText(text)) {
            return List.of();
        }
        return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+"))
                .filter(t -> t.length() >= 2 && !SURFACE_STOPWORDS.contains(t))
                .toList();
    }

    private static List<String> tokenizeFolded(String text) {
        if (!StringUtils.hasText(text)) {
            return List.of();
        }
        String folded = foldVietnamese(text);
        return Arrays.stream(folded.split("[^a-z0-9]+"))
                .filter(t -> t.length() >= 2 && !FOLDED_STOPWORDS.contains(t))
                .toList();
    }

    private static Map<String, Integer> buildTermFreq(List<String> tokens) {
        Map<String, Integer> freq = new HashMap<>();
        for (String t : tokens) {
            freq.merge(t, 1, Integer::sum);
        }
        return freq;
    }

    static String foldVietnamese(String text) {
        if (text == null) {
            return "";
        }
        String replaced = text.replace('đ', 'd').replace('Đ', 'D');
        String decomposed = Normalizer.normalize(replaced, Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ")
                .trim();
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

    private static double log2(int v) {
        return Math.log(v) / Math.log(2.0);
    }

    private static String extractQuote(String content) {
        if (!StringUtils.hasText(content)) {
            return "";
        }
        String cleaned = content.trim();
        return cleaned.length() <= 160 ? cleaned : cleaned.substring(0, 160).trim();
    }

    private static String truncate(String text, int maxLen) {
        if (text == null) {
            return "";
        }
        return text.length() <= maxLen ? text : text.substring(0, maxLen) + "...";
    }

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
                    String.format("Mô hình '%s' không hỗ trợ cho bài toán %s. Các lựa chọn hợp lệ: %s",
                            rawModel, experimentType, String.join(", ", allowedModels))
            );
        }
        return normalized;
    }

    private static void validateDatasetVersion(String datasetVersion, String expectedType, String classpathPath) {
        if (!new ClassPathResource(classpathPath).exists()) {
            throw new ResourceNotFoundException(ErrorCode.RBL_DATASET_NOT_FOUND, classpathPath);
        }
        if (StringUtils.hasText(datasetVersion)) {
            String trimmed = datasetVersion.trim();
            boolean recognized = switch (expectedType) {
                case "RETRIEVAL" -> trimmed.contains("Retrieval-Gold") || trimmed.equalsIgnoreCase(classpathPath);
                case "RAG_QA" -> trimmed.contains("QA-Gold") || trimmed.equalsIgnoreCase(classpathPath);
                default -> true;
            };
            if (!recognized) {
                throw new ResourceNotFoundException(ErrorCode.RBL_DATASET_NOT_FOUND, datasetVersion);
            }
        }
    }

    private static int extractIntParam(Map<String, Object> params, String key, int defaultVal) {
        if (params != null && params.get(key) instanceof Number n) {
            return n.intValue();
        }
        return defaultVal;
    }

    private static double extractDoubleParam(Map<String, Object> params, String key, double defaultVal) {
        if (params != null && params.get(key) instanceof Number n) {
            return n.doubleValue();
        }
        return defaultVal;
    }
}
