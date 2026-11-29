package com.analoghub.platform.aiassistant.client;

import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.domain.entity.AiUsageLog;
import com.analoghub.platform.aiassistant.repository.AiUsageLogRepository;
import com.analoghub.platform.aiassistant.service.governance.AiCostEstimator;
import com.analoghub.platform.aiassistant.service.governance.AiUsageLogger;
import com.analoghub.platform.common.exception.AiServiceException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiModelRouterAndAdaptersTest {

    record SampleStructuredAdvice(String summary, int recommendedIso) {}

    @Mock
    private AiUsageLogRepository aiUsageLogRepository;

    private AiProperties aiProperties;
    private ObjectMapper objectMapper;
    private AiUsageLogger aiUsageLogger;
    private OllamaModelAdapter ollamaAdapter;
    private AiModelRouter aiModelRouter;
    private HttpServer mockOllamaServer;

    @BeforeEach
    void setUp() {
        aiProperties = new AiProperties();
        aiProperties.getOllama().setEnabled(false);

        objectMapper = new ObjectMapper().findAndRegisterModules();
        AiCostEstimator costEstimator = new AiCostEstimator();
        aiUsageLogger = new AiUsageLogger(aiUsageLogRepository, costEstimator);
        ollamaAdapter = new OllamaModelAdapter(aiProperties, objectMapper);

        aiModelRouter = new AiModelRouter(
                aiProperties,
                aiUsageLogger,
                List.of(ollamaAdapter),
                List.of(ollamaAdapter),
                List.of(ollamaAdapter)
        );
    }

    @AfterEach
    void tearDown() {
        if (mockOllamaServer != null) {
            mockOllamaServer.stop(0);
            mockOllamaServer = null;
        }
    }

    @Test
    void embed_whenOllamaDisabled_returnsL2Normalized768DimensionVectorAndLogsUsage() {
        when(aiUsageLogRepository.save(any(AiUsageLog.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        UUID userId = UUID.randomUUID();
        float[] vector = aiModelRouter.embed(
                userId,
                "Cách kiểm soát nhiệt độ thuốc tráng C-41 ở 38 độ C",
                EmbeddingTaskType.RETRIEVAL_QUERY
        );

        assertThat(vector).hasSize(768);
        assertThat(l2Norm(vector)).isCloseTo(1.0, within(1e-5));

        ArgumentCaptor<AiUsageLog> logCaptor = ArgumentCaptor.forClass(AiUsageLog.class);
        verify(aiUsageLogRepository, atLeastOnce()).save(logCaptor.capture());

        AiUsageLog logged = logCaptor.getValue();
        assertThat(logged.getUserId()).isEqualTo(userId);
        assertThat(logged.getAction()).contains("EMBEDDING:OLLAMA:nomic-embed-text");
        assertThat(logged.getPromptTokens()).isGreaterThan(0);
        assertThat(logged.getEstimatedCostUsd()).isEqualByComparingTo("0.00000000");
        assertThat(logged.getEstimatedCostUsd().scale()).isEqualTo(8);
        assertThat(logged.getLatencyMs()).isGreaterThan(0L);
    }

    @Test
    void embedBatch_whenOllamaEnabled_sendsSingleBatchHttpRequestAndNormalizesAll768Vectors() throws Exception {
        when(aiUsageLogRepository.save(any(AiUsageLog.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        AtomicInteger requestCount = new AtomicInteger(0);
        List<JsonNode> capturedBodies = Collections.synchronizedList(new ArrayList<>());

        startMockServer("/api/embed", 200, requestBody -> {
            requestCount.incrementAndGet();
            capturedBodies.add(objectMapper.readTree(requestBody));

            List<List<Double>> embeddings = List.of(
                    uniformVector(768, 2.0),
                    uniformVector(768, 3.0),
                    uniformVector(768, 4.0)
            );
            return objectMapper.writeValueAsString(java.util.Map.of(
                    "model", "nomic-embed-text",
                    "embeddings", embeddings
            ));
        });

        List<float[]> vectors = aiModelRouter.embedBatch(
                UUID.randomUUID(),
                List.of("C-41 developer", "Kodak Portra 400", "Noritsu HS-1800"),
                EmbeddingTaskType.RETRIEVAL_DOCUMENT
        );

        assertThat(requestCount.get()).isEqualTo(1);
        assertThat(vectors).hasSize(3);
        for (float[] vec : vectors) {
            assertThat(vec).hasSize(768);
            assertThat(l2Norm(vec)).isCloseTo(1.0, within(1e-5));
        }

        JsonNode req = capturedBodies.getFirst();
        assertThat(req.path("model").asText()).isEqualTo("nomic-embed-text");
        assertThat(req.path("keep_alive").asText()).isEqualTo("30m");
        assertThat(req.path("input").isArray()).isTrue();
        assertThat(req.path("input")).hasSize(3);
    }

    @Test
    void generateStructured_whenOllamaEnabled_sendsChatWithJsonSchemaFormatAndMapsTokenUsage() throws Exception {
        when(aiUsageLogRepository.save(any(AiUsageLog.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        List<JsonNode> capturedBodies = Collections.synchronizedList(new ArrayList<>());
        startMockServer("/api/chat", 200, requestBody -> {
            capturedBodies.add(objectMapper.readTree(requestBody));
            return """
                    {
                      "model": "gemma3:4b",
                      "done_reason": "stop",
                      "prompt_eval_count": 42,
                      "eval_count": 18,
                      "message": {
                        "role": "assistant",
                        "content": "{\\"summary\\":\\"Chụp Portra 400 ở EI 200 cho tông da ấm.\\",\\"recommendedIso\\":200}"
                      }
                    }
                    """;
        });

        String schema = """
                {
                  "type": "object",
                  "properties": {
                    "summary": { "type": "string" },
                    "recommendedIso": { "type": "integer" }
                  },
                  "required": ["summary", "recommendedIso"]
                }
                """;

        LlmPromptRequest request = LlmPromptRequest.builder()
                .systemInstruction("Bạn là chuyên gia phim âm bản.")
                .userPrompt("Tư vấn chụp chân dung ngược sáng bằng Portra 400.")
                .temperature(0.2)
                .maxOutputTokens(1024)
                .responseSchemaJson(schema)
                .promptKey("FILM_ADVISOR")
                .build();

        StructuredLlmResponse<SampleStructuredAdvice> response = aiModelRouter.generateStructured(
                UUID.randomUUID(),
                AiModelRouter.FEATURE_FILM_ADVISOR,
                request,
                SampleStructuredAdvice.class
        );

        assertThat(response.providerUsed()).isEqualTo(ModelProvider.OLLAMA);
        assertThat(response.modelNameUsed()).isEqualTo("gemma3:4b");
        assertThat(response.tokenUsage().promptTokens()).isEqualTo(42);
        assertThat(response.tokenUsage().completionTokens()).isEqualTo(18);
        assertThat(response.tokenUsage().totalTokens()).isEqualTo(60);
        assertThat(response.data().recommendedIso()).isEqualTo(200);
        assertThat(response.data().summary()).contains("Portra 400");

        JsonNode req = capturedBodies.getFirst();
        assertThat(req.path("stream").asBoolean(true)).isFalse();
        assertThat(req.path("keep_alive").asText()).isEqualTo("30m");
        assertThat(req.path("options").path("temperature").asDouble()).isCloseTo(0.2, within(1e-6));
        assertThat(req.path("options").path("num_predict").asInt()).isEqualTo(1024);
        assertThat(req.path("format").isObject()).isTrue();
        assertThat(req.path("format").path("type").asText()).isEqualTo("object");
        assertThat(req.path("format").path("properties").path("recommendedIso").path("type").asText())
                .isEqualTo("integer");
    }

    @Test
    void analyzeScanFrame_sendsRawBase64PngAndFallsBackToHeuristicCvOnServerError() throws Exception {
        when(aiUsageLogRepository.save(any(AiUsageLog.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        List<JsonNode> capturedBodies = Collections.synchronizedList(new ArrayList<>());
        startMockServer("/api/chat", 200, requestBody -> {
            capturedBodies.add(objectMapper.readTree(requestBody));
            return """
                    {
                      "model": "gemma3:4b",
                      "done_reason": "stop",
                      "prompt_eval_count": 120,
                      "eval_count": 45,
                      "message": {
                        "role": "assistant",
                        "content": "{\\"overallScore\\":91.5,\\"detectedDefect\\":\\"GOOD\\",\\"defectAttribution\\":\\"NONE\\",\\"visionCritiqueVi\\":\\"Ảnh scan sạch, độ nét tốt.\\",\\"suggestedSolutions\\":[],\\"confidenceScore\\":0.94}"
                      }
                    }
                    """;
        });

        byte[] pngBytes = createSamplePngBytes();
        ClassicalCvMetrics metrics = ClassicalCvMetrics.builder()
                .laplacianSharpnessScore(85.0)
                .exposureMeanLuminance(128.0)
                .darkPixelRatio(0.1)
                .brightPixelRatio(0.05)
                .dustScratchBlobCount(1)
                .colorCastCieScore(2.0)
                .isBlackAndWhiteFilm(false)
                .build();

        VisionDiagnosticResult visionResult = aiModelRouter.analyzeScanFrame(
                UUID.randomUUID(),
                pngBytes,
                "image/webp",
                metrics,
                "Kiểm tra bụi xước khung hình"
        );

        assertThat(visionResult.overallScore()).isCloseTo(91.5, within(1e-6));
        assertThat(visionResult.detectedDefect()).isEqualTo("GOOD");

        JsonNode req = capturedBodies.getFirst();
        assertThat(req.path("format").path("type").asText()).isEqualTo("object");
        JsonNode imagesNode = req.path("messages").path(0).path("images");
        assertThat(imagesNode.isArray()).isTrue();
        assertThat(imagesNode).hasSize(1);
        String sentBase64 = imagesNode.get(0).asText();
        assertThat(sentBase64).doesNotStartWith("data:");
        assertThat(Base64.getDecoder().decode(sentBase64)).isNotEmpty();

        // Simulate server outage -> fallback cleanly to Stage-1 heuristic CV
        mockOllamaServer.stop(0);
        mockOllamaServer = null;
        ClassicalCvMetrics dustyMetrics = ClassicalCvMetrics.builder()
                .laplacianSharpnessScore(80.0)
                .exposureMeanLuminance(120.0)
                .darkPixelRatio(0.1)
                .brightPixelRatio(0.05)
                .dustScratchBlobCount(22)
                .colorCastCieScore(2.0)
                .isBlackAndWhiteFilm(false)
                .build();

        VisionDiagnosticResult heuristicFallback = aiModelRouter.analyzeScanFrame(
                UUID.randomUUID(),
                pngBytes,
                "image/png",
                dustyMetrics,
                "Kiểm tra lại"
        );

        assertThat(heuristicFallback.detectedDefect()).isEqualTo("DUST_SCRATCH");
        assertThat(heuristicFallback.defectAttribution()).isEqualTo("LAB_SCANNER_DEFECT");
    }

    @Test
    void generate_whenOllamaReturns500_throwsAiServiceExceptionProviderError() throws Exception {
        startMockServer("/api/chat", 500, body -> "{\"error\":\"model runner crashed\"}");

        LlmPromptRequest request = LlmPromptRequest.builder()
                .systemInstruction("Bạn là chuyên gia buồng tối.")
                .userPrompt("Hóa chất C-41 cần lưu ý gì?")
                .build();

        assertThatThrownBy(() -> aiModelRouter.generate(
                UUID.randomUUID(),
                AiModelRouter.FEATURE_RAG_CHAT,
                request
        ))
                .isInstanceOf(AiServiceException.class)
                .extracting(ex -> ((AiServiceException) ex).getErrorCode())
                .isEqualTo(ErrorCode.AI_PROVIDER_ERROR);
    }

    @FunctionalInterface
    interface JsonResponder {
        String respond(String requestBody) throws Exception;
    }

    private void startMockServer(String path, int statusCode, JsonResponder responder) throws IOException {
        mockOllamaServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockOllamaServer.createContext(path, exchange -> {
            String requestBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            byte[] responseBytes;
            try {
                responseBytes = responder.respond(requestBody).getBytes(StandardCharsets.UTF_8);
            } catch (Exception ex) {
                responseBytes = ("{\"error\":\"" + ex.getMessage() + "\"}").getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(500, responseBytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(responseBytes);
                }
                return;
            }
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(statusCode, responseBytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(responseBytes);
            }
        });
        mockOllamaServer.start();

        int port = mockOllamaServer.getAddress().getPort();
        aiProperties.getOllama().setEnabled(true);
        aiProperties.getOllama().setBaseUrl("http://127.0.0.1:" + port);
    }

    private static byte[] createSamplePngBytes() throws IOException {
        BufferedImage img = new BufferedImage(16, 16, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        try {
            g.setColor(Color.DARK_GRAY);
            g.fillRect(0, 0, 16, 16);
        } finally {
            g.dispose();
        }
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        return baos.toByteArray();
    }

    private static List<Double> uniformVector(int dims, double value) {
        List<Double> list = new ArrayList<>(dims);
        for (int i = 0; i < dims; i++) {
            list.add(value);
        }
        return list;
    }

    private static double l2Norm(float[] vector) {
        double sumSquares = 0.0;
        for (float v : vector) {
            sumSquares += (double) v * v;
        }
        return Math.sqrt(sumSquares);
    }
}
