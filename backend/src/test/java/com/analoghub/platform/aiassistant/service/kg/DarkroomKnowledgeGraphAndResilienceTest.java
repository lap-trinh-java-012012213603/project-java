package com.analoghub.platform.aiassistant.service.kg;

import com.analoghub.platform.aiassistant.client.AiModelRouter;
import com.analoghub.platform.aiassistant.client.EmbeddingClient;
import com.analoghub.platform.aiassistant.client.EmbeddingTaskType;
import com.analoghub.platform.aiassistant.client.ModelProvider;
import com.analoghub.platform.aiassistant.client.OllamaModelAdapter;
import com.analoghub.platform.aiassistant.client.StructuredLlmResponse;
import com.analoghub.platform.aiassistant.client.TokenUsage;
import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.domain.AiChatMessage;
import com.analoghub.platform.aiassistant.domain.AiChatSession;
import com.analoghub.platform.aiassistant.domain.KgEdge;
import com.analoghub.platform.aiassistant.domain.KgNode;
import com.analoghub.platform.aiassistant.dto.RagStructuredOutput;
import com.analoghub.platform.aiassistant.dto.SendAiChatMessageRequest;
import com.analoghub.platform.aiassistant.dto.SendAiChatMessageResponse;
import com.analoghub.platform.aiassistant.repository.AiChatMessageRepository;
import com.analoghub.platform.aiassistant.repository.AiChatSessionRepository;
import com.analoghub.platform.aiassistant.repository.KgEdgeRepository;
import com.analoghub.platform.aiassistant.repository.KgNodeRepository;
import com.analoghub.platform.aiassistant.repository.KnowledgeChunkRepository;
import com.analoghub.platform.aiassistant.service.governance.AiCostEstimator;
import com.analoghub.platform.aiassistant.service.guardrail.InputGuardrail;
import com.analoghub.platform.aiassistant.service.guardrail.OutputGuardrail;
import com.analoghub.platform.aiassistant.service.rag.CitationVerifier;
import com.analoghub.platform.aiassistant.service.rag.KnowledgeSeedLoader;
import com.analoghub.platform.aiassistant.service.rag.MarkdownHeadingChunker;
import com.analoghub.platform.aiassistant.service.rag.RagChatService;
import com.analoghub.platform.aiassistant.service.rag.RagRetrievalService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DarkroomKnowledgeGraphAndResilienceTest {

    @Mock
    private KgNodeRepository kgNodeRepository;
    @Mock
    private KgEdgeRepository kgEdgeRepository;
    @Mock
    private KnowledgeChunkRepository knowledgeChunkRepository;
    @Mock
    private AiChatSessionRepository sessionRepository;
    @Mock
    private AiChatMessageRepository messageRepository;
    @Mock
    private AiModelRouter aiModelRouter;
    @Mock
    private StringRedisTemplate stringRedisTemplate;
    @Mock
    private ValueOperations<String, String> valueOperations;

    @Test
    @DisplayName("BE-09: DarkroomKnowledgeGraphService expands 1-2 hops for 'CineStill 800T tráng ECN-2 hay C-41' with >0 nodes")
    void expandContextForQuery_shouldExpandTwoHopsForCineStill800TQuestion() {
        DarkroomKnowledgeGraphService kgService = new DarkroomKnowledgeGraphService();

        DarkroomKnowledgeGraphService.KgExpansionResult result =
                kgService.expandContextForQuery("CineStill 800T tráng ECN-2 hay C-41?", 2);

        assertThat(result.matchedEntityKeys())
                .contains("FILM_CINESTILL_800T", "PROCESS_ECN2", "PROCESS_C41");
        assertThat(result.expandedNodeCount()).isGreaterThan(3);
        assertThat(result.expandedNodes())
                .extracting(DarkroomKnowledgeGraphService.ExpandedNodeDto::canonicalKey)
                .contains("FILM_CINESTILL_800T", "PROCESS_C41", "PROCESS_ECN2", "FILM_KODAK_VISION3_500T", "DEFECT_REMJET_RESIDUE");
        assertThat(result.contextPromptBlock())
                .contains("CineStill 800T")
                .contains("SAFE_FOR_PROCESS")
                .contains("C-41");
    }

    @Test
    @DisplayName("BE-09: DarkroomKnowledgeGraphService uses PostgreSQL WITH RECURSIVE repository query when seeded in DB")
    void expandContextForQuery_shouldUsePostgresRecursiveQueryWhenDbPopulated() {
        KnowledgeGraphSeedLoader loader = new KnowledgeGraphSeedLoader();
        KnowledgeGraphSeedLoader.SeedGraph seed = loader.getCuratedSeedGraph();
        KgNode cs = seed.nodesByKey().get("FILM_CINESTILL_800T");
        KgNode c41 = seed.nodesByKey().get("PROCESS_C41");
        KgEdge edge = seed.edges().stream()
                .filter(e -> e.getSourceNodeId().equals(cs.getId()) && e.getTargetNodeId().equals(c41.getId()))
                .findFirst()
                .orElseThrow();

        when(kgNodeRepository.findByCanonicalKeyIn(anyCollection())).thenReturn(List.of(cs));
        when(kgNodeRepository.expandNeighborhoodNodes(anyCollection(), eq(2))).thenReturn(List.of(cs, c41));
        when(kgEdgeRepository.findBySourceNodeIdInOrTargetNodeIdIn(anyCollection(), anyCollection())).thenReturn(List.of(edge));

        DarkroomKnowledgeGraphService kgService = new DarkroomKnowledgeGraphService(kgNodeRepository, kgEdgeRepository, loader);
        DarkroomKnowledgeGraphService.KgExpansionResult result =
                kgService.expandContextForQuery("CineStill 800T có tráng C-41 được không?");

        assertThat(result.expandedNodeCount()).isEqualTo(2);
        verify(kgNodeRepository).expandNeighborhoodNodes(anyCollection(), eq(2));
    }

    @Test
    @DisplayName("BE-09: RagChatService populates knowledgeGraphExpandedNodes > 0 and caches repeated RAG answers in Redis")
    void ragChatService_shouldReturnExpandedKgNodesAndCacheRepeatedQuery() {
        UUID userId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        AiProperties aiProperties = new AiProperties();
        aiProperties.getOllama().setEnabled(false);

        Map<String, String> redisKv = new ConcurrentHashMap<>();
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenAnswer(inv -> redisKv.get(inv.getArgument(0)));
        lenient().doAnswer(inv -> {
            redisKv.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(valueOperations).set(anyString(), anyString(), any(Duration.class));

        AiChatSession session = AiChatSession.builder()
                .id(sessionId)
                .userId(userId)
                .status(AiChatSession.STATUS_ACTIVE)
                .title(AiChatSession.DEFAULT_TITLE_VI)
                .activeModelProvider(ModelProvider.OLLAMA)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(sessionRepository.findById(sessionId)).thenReturn(Optional.of(session));
        when(sessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.findBySessionIdOrderByCreatedAtAsc(sessionId)).thenReturn(List.of());
        when(messageRepository.save(any(AiChatMessage.class))).thenAnswer(inv -> inv.getArgument(0));

        when(aiModelRouter.resolveChatModelName(any())).thenReturn("gemma3:4b");
        when(aiModelRouter.embed(any(), anyString(), any(EmbeddingTaskType.class)))
                .thenAnswer(inv -> EmbeddingClient.deterministicEmbedding(
                        inv.getArgument(1), inv.getArgument(2), EmbeddingClient.REQUIRED_DIMENSIONS));

        KnowledgeSeedLoader knowledgeSeedLoader = new KnowledgeSeedLoader(new MarkdownHeadingChunker());
        when(knowledgeChunkRepository.findAll()).thenReturn(List.of());

        RagRetrievalService retrievalService = new RagRetrievalService(
                knowledgeChunkRepository,
                aiModelRouter,
                aiProperties,
                knowledgeSeedLoader,
                new ObjectMapper(),
                new DarkroomKnowledgeGraphService()
        );

        RagStructuredOutput mockedLlm = RagStructuredOutput.builder()
                .answer("CineStill 800T đã loại bỏ lớp Remjet tại nhà máy nên tráng chuẩn bằng quy trình C-41 ở 38°C [Doc-1].")
                .citations(List.of())
                .confidenceScore(0.92)
                .abstained(false)
                .build();
        when(aiModelRouter.generateStructured(any(), anyString(), any(), any(), eq(RagStructuredOutput.class)))
                .thenReturn(StructuredLlmResponse.<RagStructuredOutput>builder()
                        .data(mockedLlm)
                        .tokenUsage(TokenUsage.of(120, 60))
                        .latencyMs(45)
                        .providerUsed(ModelProvider.OLLAMA)
                        .modelNameUsed("gemma3:4b")
                        .build());

        RagChatService ragChatService = new RagChatService(
                sessionRepository,
                messageRepository,
                retrievalService,
                aiModelRouter,
                aiProperties,
                new AiCostEstimator(),
                new InputGuardrail(),
                new OutputGuardrail(),
                new CitationVerifier(),
                stringRedisTemplate,
                new ObjectMapper()
        );

        String question = "CineStill 800T tráng ECN-2 hay C-41?";
        SendAiChatMessageResponse first = ragChatService.sendMessage(
                userId, sessionId, new SendAiChatMessageRequest(question, null, null, 5)
        );
        SendAiChatMessageResponse second = ragChatService.sendMessage(
                userId, sessionId, new SendAiChatMessageRequest(question, null, null, 5)
        );

        assertThat(first.abstained()).isFalse();
        assertThat(first.retrievalTelemetry().knowledgeGraphExpandedNodes()).isGreaterThan(0);
        assertThat(second.answer()).isEqualTo(first.answer());

        // LLM was only called ONCE — second identical query hit Redis RAG cache!
        verify(aiModelRouter, times(1)).generateStructured(any(), anyString(), any(), any(), eq(RagStructuredOutput.class));
        assertThat(redisKv.keySet()).anyMatch(k -> k.startsWith(RagChatService.RAG_CACHE_KEY_PREFIX));
    }

    @Test
    @DisplayName("BE-09: OllamaModelAdapter initializes Semaphore bulkhead (maxConcurrentRequests=3) and serves cached embeddings from Redis")
    void ollamaModelAdapter_shouldExposeBulkheadAndServeCachedEmbedding() throws Exception {
        AiProperties props = new AiProperties();
        props.getOllama().setEnabled(true);
        props.getOllama().setMaxConcurrentRequests(3);

        ObjectMapper mapper = new ObjectMapper();
        float[] cachedVec = EmbeddingClient.deterministicEmbedding("CineStill 800T", EmbeddingTaskType.RETRIEVAL_QUERY, 768);
        String cachedJson = mapper.writeValueAsString(cachedVec);

        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.get(anyString())).thenReturn(cachedJson);

        OllamaModelAdapter adapter = new OllamaModelAdapter(props, mapper, stringRedisTemplate);
        assertThat(adapter.getAvailableBulkheadPermits()).isEqualTo(3);

        // Cache hit -> returns exact 768-dim vector without making any HTTP call to Ollama
        float[] result = adapter.embed("CineStill 800T", EmbeddingTaskType.RETRIEVAL_QUERY);
        assertThat(result).hasSize(768);
        assertThat(result[0]).isEqualTo(cachedVec[0]);
    }

    @Test
    @DisplayName("BE-09: Flyway V9 migration defines ai_kg_nodes, ai_kg_edges, indexes and ScanBatch QC alert columns")
    void flywayV9Migration_shouldDefineKnowledgeGraphAndScanQcColumns() throws Exception {
        ClassPathResource migration = new ClassPathResource("db/migration/V9__add_ai_knowledge_graph.sql");
        assertThat(migration.exists()).isTrue();
        String sql = migration.getContentAsString(StandardCharsets.UTF_8);
        assertThat(sql)
                .contains("ai_kg_nodes")
                .contains("ai_kg_edges")
                .contains("canonical_key")
                .contains("source_node_id, relation_type")
                .contains("qc_alert_flagged");
    }
}
