package com.analoghub.platform.aiassistant.client;

import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.config.AiProperties.OllamaProperties;
import com.analoghub.platform.common.exception.AiServiceException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * Pure local Ollama gateway implementing Chat/Structured JSON, Batch Embedding,
 * and Vision analysis using Spring RestClient + JDK 21 HttpClient.
 */
@Slf4j
@Component
public class OllamaModelAdapter implements LlmClient, EmbeddingClient, VisionLlmClient {

    public static final String EMBED_CACHE_KEY_PREFIX = "ai:cache:embed:";
    private static final String DEFAULT_BASE_URL = "http://localhost:11434";
    private static final String DEFAULT_CHAT_MODEL = "gemma3:4b";
    private static final String DEFAULT_EMBEDDING_MODEL = "nomic-embed-text";
    private static final String DEFAULT_KEEP_ALIVE = "30m";

    private static final String VISION_DIAGNOSTIC_SCHEMA_JSON = """
            {
              "type": "object",
              "properties": {
                "overallScore": { "type": "number" },
                "detectedDefect": { "type": "string" },
                "defectAttribution": { "type": "string" },
                "visionCritiqueVi": { "type": "string" },
                "suggestedSolutions": {
                  "type": "array",
                  "items": { "type": "string" }
                },
                "confidenceScore": { "type": "number" }
              },
              "required": [
                "overallScore",
                "detectedDefect",
                "defectAttribution",
                "visionCritiqueVi",
                "suggestedSolutions",
                "confidenceScore"
              ]
            }
            """;

    private record CachedRestClient(
            String baseUrl,
            int connectTimeoutSeconds,
            int readTimeoutSeconds,
            RestClient restClient
    ) {}

    private final AiProperties aiProperties;
    private final ObjectMapper objectMapper;
    private final @Nullable StringRedisTemplate stringRedisTemplate;
    private final Semaphore concurrencyBulkhead;

    private volatile CachedRestClient cachedRestClient;

    public OllamaModelAdapter(AiProperties aiProperties, ObjectMapper objectMapper) {
        this(aiProperties, objectMapper, null);
    }

    @Autowired
    public OllamaModelAdapter(
            AiProperties aiProperties,
            ObjectMapper objectMapper,
            @Nullable StringRedisTemplate stringRedisTemplate
    ) {
        this.aiProperties = aiProperties;
        this.objectMapper = objectMapper;
        this.stringRedisTemplate = stringRedisTemplate;
        int maxPermits = aiProperties != null && aiProperties.getOllama() != null
                ? Math.max(1, aiProperties.getOllama().getMaxConcurrentRequests())
                : 3;
        this.concurrencyBulkhead = new Semaphore(maxPermits, true);
    }

    public int getAvailableBulkheadPermits() {
        return concurrencyBulkhead.availablePermits();
    }

    @Override
    public ModelProvider provider() {
        return ModelProvider.OLLAMA;
    }

    @Override
    public String modelName() {
        String configured = ollama().getEmbeddingModel();
        return StringUtils.hasText(configured) ? configured.trim() : DEFAULT_EMBEDDING_MODEL;
    }

    @Override
    public int configuredDimensions() {
        int dims = ollama().getEmbeddingDimensions();
        return dims > 0 ? dims : REQUIRED_DIMENSIONS;
    }

    @Override
    public LlmResponse generate(LlmPromptRequest request) {
        long startNanos = System.nanoTime();
        String model = resolveChatModel(request);

        if (!ollama().isEnabled()) {
            String fallbackText = buildDeterministicTextResponse(request);
            TokenUsage usage = estimateTokenUsage(request != null ? request.userPrompt() : "", fallbackText);
            long latencyMs = Math.max(1L, (System.nanoTime() - startNanos) / 1_000_000L);
            return LlmResponse.builder()
                    .textContent(fallbackText)
                    .tokenUsage(usage)
                    .finishReason("stop")
                    .latencyMs(latencyMs)
                    .providerUsed(ModelProvider.OLLAMA)
                    .modelNameUsed(model)
                    .build();
        }

        try {
            List<Map<String, Object>> messages = buildChatMessages(request);
            double temperature = request != null && request.temperature() != null
                    ? request.temperature()
                    : ollama().getTemperature();
            int maxTokens = request != null && request.maxOutputTokens() != null
                    ? request.maxOutputTokens()
                    : ollama().getMaxOutputTokens();

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("model", model);
            payload.put("messages", messages);
            payload.put("stream", false);
            payload.put("keep_alive", resolveKeepAlive());
            payload.put("options", Map.of(
                    "temperature", temperature,
                    "num_predict", maxTokens
            ));

            if (request != null && StringUtils.hasText(request.responseSchemaJson())) {
                JsonNode schemaNode = objectMapper.readTree(request.responseSchemaJson());
                if (schemaNode != null && schemaNode.isObject() && schemaNode.has("type")) {
                    payload.put("format", schemaNode);
                } else {
                    payload.put("format", "json");
                }
            }

            JsonNode responseNode = postJson("/api/chat", payload);

            if (responseNode == null) {
                throw new IllegalStateException("Empty response body from Ollama /api/chat");
            }

            String textContent = responseNode.path("message").path("content").asText("");
            String rawFinishReason = responseNode.path("done_reason").asText("");
            String finishReason = StringUtils.hasText(rawFinishReason) ? rawFinishReason : "stop";
            int promptTokens = responseNode.path("prompt_eval_count").asInt(0);
            int completionTokens = responseNode.path("eval_count").asInt(0);
            TokenUsage usage = (promptTokens > 0 || completionTokens > 0)
                    ? TokenUsage.of(promptTokens, completionTokens)
                    : estimateTokenUsage(request != null ? request.userPrompt() : "", textContent);
            String usedModel = responseNode.path("model").asText("");
            String resolvedUsedModel = StringUtils.hasText(usedModel) ? usedModel : model;
            long latencyMs = Math.max(1L, (System.nanoTime() - startNanos) / 1_000_000L);

            return LlmResponse.builder()
                    .textContent(textContent)
                    .tokenUsage(usage)
                    .finishReason(finishReason)
                    .latencyMs(latencyMs)
                    .providerUsed(ModelProvider.OLLAMA)
                    .modelNameUsed(resolvedUsedModel)
                    .build();
        } catch (AiServiceException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Ollama /api/chat failed (model={}): {}", model, ex.getMessage());
            throw AiServiceException.ollamaProviderError(ex);
        }
    }

    @Override
    public <T> StructuredLlmResponse<T> generateStructured(LlmPromptRequest request, Class<T> responseClass) {
        LlmPromptRequest jsonRequest = LlmPromptRequest.builder()
                .systemInstruction(request != null ? request.systemInstruction() : null)
                .history(request != null ? request.history() : null)
                .userPrompt(request != null ? request.userPrompt() : null)
                .temperature(request != null ? request.temperature() : null)
                .maxOutputTokens(request != null ? request.maxOutputTokens() : null)
                .responseSchemaJson(request != null && StringUtils.hasText(request.responseSchemaJson())
                        ? request.responseSchemaJson()
                        : "{}")
                .promptKey(request != null ? request.promptKey() : null)
                .promptVersion(request != null ? request.promptVersion() : null)
                .build();

        LlmResponse rawResponse = generate(jsonRequest);
        String cleanedJson = stripMarkdownJsonFence(rawResponse.textContent());
        try {
            T parsed = objectMapper.readValue(cleanedJson, responseClass);
            return StructuredLlmResponse.<T>builder()
                    .data(parsed)
                    .rawJsonText(cleanedJson)
                    .tokenUsage(rawResponse.tokenUsage())
                    .latencyMs(rawResponse.latencyMs())
                    .providerUsed(rawResponse.providerUsed())
                    .modelNameUsed(rawResponse.modelNameUsed())
                    .build();
        } catch (Exception ex) {
            throw new IllegalStateException(
                    "Failed to deserialize Ollama structured response into " + responseClass.getSimpleName(), ex);
        }
    }

    @Override
    public float[] embed(String text, EmbeddingTaskType taskType) {
        String normalizedText = text != null ? text : "";
        if (!ollama().isEnabled()) {
            return EmbeddingClient.deterministicEmbedding(normalizedText, taskType, configuredDimensions());
        }
        String cacheKey = buildEmbedCacheKey(normalizedText, taskType);
        float[] cached = readCachedEmbedding(cacheKey);
        if (cached != null) {
            return cached;
        }
        List<float[]> batch = embedBatch(List.of(normalizedText), taskType);
        float[] result = batch.getFirst();
        writeCachedEmbedding(cacheKey, result);
        return result;
    }

    @Override
    public List<float[]> embedBatch(List<String> texts, EmbeddingTaskType taskType) {
        if (texts == null || texts.isEmpty()) {
            return List.of();
        }
        int targetDims = configuredDimensions();
        if (!ollama().isEnabled()) {
            List<float[]> offline = new ArrayList<>(texts.size());
            for (String text : texts) {
                offline.add(EmbeddingClient.deterministicEmbedding(text, taskType, targetDims));
            }
            return offline;
        }

        List<String> inputs = texts.stream()
                .map(t -> t != null ? t : "")
                .toList();

        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("model", modelName());
            payload.put("input", inputs);
            payload.put("keep_alive", resolveKeepAlive());

            JsonNode responseNode = postJson("/api/embed", payload);

            JsonNode embeddingsNode = responseNode != null ? responseNode.path("embeddings") : null;
            if (embeddingsNode == null || !embeddingsNode.isArray() || embeddingsNode.size() != inputs.size()) {
                int actualSize = embeddingsNode != null && embeddingsNode.isArray() ? embeddingsNode.size() : -1;
                throw new IllegalStateException(
                        "Invalid Ollama /api/embed response: expected " + inputs.size() + " vectors, got " + actualSize
                );
            }

            List<float[]> vectors = new ArrayList<>(inputs.size());
            for (JsonNode vectorNode : embeddingsNode) {
                if (vectorNode == null || !vectorNode.isArray() || vectorNode.isEmpty()) {
                    throw new IllegalStateException("Empty embedding vector returned by Ollama /api/embed");
                }
                float[] raw = new float[vectorNode.size()];
                for (int i = 0; i < vectorNode.size(); i++) {
                    raw[i] = (float) vectorNode.get(i).asDouble(0.0);
                }
                vectors.add(EmbeddingClient.normalizeL2(raw, targetDims));
            }
            return vectors;
        } catch (AiServiceException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Ollama /api/embed batch failed (model={}, count={}): {}",
                    modelName(), inputs.size(), ex.getMessage());
            throw AiServiceException.ollamaProviderError(ex);
        }
    }

    @Override
    public VisionDiagnosticResult analyzeScanFrame(
            byte[] compressedWebpImageBytes,
            String mimeType,
            ClassicalCvMetrics cvMetrics,
            String specificPrompt
    ) {
        if (!ollama().isEnabled()
                || compressedWebpImageBytes == null
                || compressedWebpImageBytes.length == 0) {
            return buildHeuristicVisionResult(cvMetrics, specificPrompt);
        }

        String visionModel = StringUtils.hasText(ollama().getVisionModel())
                ? ollama().getVisionModel().trim()
                : DEFAULT_CHAT_MODEL;

        try {
            byte[] normalizedBytes = normalizeImageForOllama(compressedWebpImageBytes, mimeType);
            String base64Image = Base64.getEncoder().encodeToString(normalizedBytes);
            String visionPrompt = buildVisionPrompt(cvMetrics, specificPrompt);

            Map<String, Object> userMessage = new LinkedHashMap<>();
            userMessage.put("role", "user");
            userMessage.put("content", visionPrompt);
            userMessage.put("images", List.of(base64Image));

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("model", visionModel);
            payload.put("messages", List.of(userMessage));
            payload.put("stream", false);
            payload.put("keep_alive", resolveKeepAlive());
            payload.put("options", Map.of(
                    "temperature", 0.15,
                    "num_predict", 1024
            ));
            payload.put("format", objectMapper.readTree(VISION_DIAGNOSTIC_SCHEMA_JSON));

            JsonNode responseNode = postJson("/api/chat", payload);

            String content = responseNode != null
                    ? responseNode.path("message").path("content").asText("")
                    : "";
            if (StringUtils.hasText(content)) {
                return objectMapper.readValue(
                        stripMarkdownJsonFence(content),
                        VisionDiagnosticResult.class
                );
            }
        } catch (Exception ex) {
            log.warn("Ollama vision analysis failed (model={}), falling back to Stage-1 heuristic CV evaluation: {}",
                    visionModel, ex.getMessage());
        }

        return buildHeuristicVisionResult(cvMetrics, specificPrompt);
    }

    private JsonNode postJson(String uri, Map<String, Object> payload) throws Exception {
        int acquireTimeoutSec = Math.max(1, ollama().getBulkheadAcquireTimeoutSeconds());
        boolean acquired = false;
        try {
            acquired = concurrencyBulkhead.tryAcquire(acquireTimeoutSec, TimeUnit.SECONDS);
            if (!acquired) {
                log.warn("[OllamaBulkhead] Timed out waiting {}s for concurrent slot on {}", acquireTimeoutSec, uri);
                throw new AiServiceException(
                        ErrorCode.AI_RATE_LIMIT_EXCEEDED,
                        "Hệ thống AI Ollama cục bộ đang bận xử lý nhiều yêu cầu song song. Vui lòng thử lại sau ít giây."
                );
            }
            String requestJson = objectMapper.writeValueAsString(payload);
            String responseJson = getRestClient().post()
                    .uri(uri)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(requestJson)
                    .retrieve()
                    .body(String.class);
            return StringUtils.hasText(responseJson) ? objectMapper.readTree(responseJson) : null;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AiServiceException(ErrorCode.SERVICE_UNAVAILABLE, "Yêu cầu gọi AI bị gián đoạn.");
        } finally {
            if (acquired) {
                concurrencyBulkhead.release();
            }
        }
    }

    private String buildEmbedCacheKey(String text, EmbeddingTaskType taskType) {
        String task = taskType != null ? taskType.name() : "DEFAULT";
        return EMBED_CACHE_KEY_PREFIX + modelName() + ":" + task + ":" + sha256Hex(text);
    }

    private float[] readCachedEmbedding(String cacheKey) {
        if (stringRedisTemplate == null) {
            return null;
        }
        try {
            var ops = stringRedisTemplate.opsForValue();
            if (ops == null) {
                return null;
            }
            String json = ops.get(cacheKey);
            if (!StringUtils.hasText(json)) {
                return null;
            }
            JsonNode arr = objectMapper.readTree(json);
            if (arr != null && arr.isArray() && arr.size() == configuredDimensions()) {
                float[] vec = new float[arr.size()];
                for (int i = 0; i < arr.size(); i++) {
                    vec[i] = (float) arr.get(i).asDouble(0.0);
                }
                return vec;
            }
        } catch (Exception ex) {
            log.debug("[OllamaCache] Embed cache miss/error for key={}: {}", cacheKey, ex.getMessage());
        }
        return null;
    }

    private void writeCachedEmbedding(String cacheKey, float[] vector) {
        if (stringRedisTemplate == null || vector == null || vector.length == 0) {
            return;
        }
        long ttlHours = ollama().getEmbeddingCacheTtlHours();
        if (ttlHours <= 0) {
            return;
        }
        try {
            var ops = stringRedisTemplate.opsForValue();
            if (ops == null) {
                return;
            }
            String json = objectMapper.writeValueAsString(vector);
            ops.set(cacheKey, json, Duration.ofHours(ttlHours));
        } catch (Exception ex) {
            log.debug("[OllamaCache] Could not store embedding in Redis for key={}: {}", cacheKey, ex.getMessage());
        }
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (Exception ex) {
            return Integer.toHexString(value.hashCode());
        }
    }

    private OllamaProperties ollama() {
        return aiProperties.getOllama();
    }

    private RestClient getRestClient() {
        String baseUrl = StringUtils.hasText(ollama().getBaseUrl())
                ? ollama().getBaseUrl().trim()
                : DEFAULT_BASE_URL;
        int connectSec = Math.max(1, ollama().getConnectTimeoutSeconds());
        int readSec = Math.max(1, ollama().getReadTimeoutSeconds());

        CachedRestClient current = this.cachedRestClient;
        if (current != null
                && current.baseUrl().equals(baseUrl)
                && current.connectTimeoutSeconds() == connectSec
                && current.readTimeoutSeconds() == readSec) {
            return current.restClient();
        }

        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(connectSec))
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(Duration.ofSeconds(readSec));

        RestClient built = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();

        this.cachedRestClient = new CachedRestClient(baseUrl, connectSec, readSec, built);
        return built;
    }

    private String resolveKeepAlive() {
        String keepAlive = ollama().getKeepAlive();
        return StringUtils.hasText(keepAlive) ? keepAlive.trim() : DEFAULT_KEEP_ALIVE;
    }

    private String resolveChatModel(LlmPromptRequest request) {
        if (request != null && StringUtils.hasText(request.promptKey())
                && request.promptKey().toUpperCase(Locale.ROOT).contains("COMPLEX")) {
            String pro = ollama().getProModel();
            if (StringUtils.hasText(pro)) {
                return pro.trim();
            }
        }
        String chat = ollama().getChatModel();
        return StringUtils.hasText(chat) ? chat.trim() : DEFAULT_CHAT_MODEL;
    }

    private static List<Map<String, Object>> buildChatMessages(LlmPromptRequest request) {
        List<Map<String, Object>> messages = new ArrayList<>();
        if (request == null) {
            return messages;
        }
        if (StringUtils.hasText(request.systemInstruction())) {
            messages.add(Map.of("role", "system", "content", request.systemInstruction()));
        }
        if (request.history() != null) {
            for (LlmMessage msg : request.history()) {
                if (msg == null || !StringUtils.hasText(msg.content())) {
                    continue;
                }
                String role = "model".equalsIgnoreCase(msg.role()) ? "assistant" : msg.role();
                messages.add(Map.of("role", role, "content", msg.content()));
            }
        }
        if (StringUtils.hasText(request.userPrompt())) {
            messages.add(Map.of("role", "user", "content", request.userPrompt()));
        }
        return messages;
    }

    private static byte[] normalizeImageForOllama(byte[] rawBytes, String mimeType) {
        try {
            BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (decoded == null) {
                return rawBytes;
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            String lowerMime = mimeType != null ? mimeType.toLowerCase(Locale.ROOT) : "";
            if (lowerMime.contains("jpeg") || lowerMime.contains("jpg")) {
                BufferedImage rgb = new BufferedImage(
                        decoded.getWidth(),
                        decoded.getHeight(),
                        BufferedImage.TYPE_INT_RGB
                );
                Graphics2D g2d = rgb.createGraphics();
                try {
                    g2d.drawImage(decoded, 0, 0, Color.WHITE, null);
                } finally {
                    g2d.dispose();
                }
                if (ImageIO.write(rgb, "jpg", baos)) {
                    return baos.toByteArray();
                }
            } else {
                if (ImageIO.write(decoded, "png", baos)) {
                    return baos.toByteArray();
                }
            }
        } catch (Exception ex) {
            log.debug("Could not re-encode scan frame via ImageIO, passing raw bytes: {}", ex.getMessage());
        }
        return rawBytes;
    }

    static TokenUsage estimateTokenUsage(String promptText, String outputText) {
        int promptTokens = promptText != null ? Math.max(1, promptText.length() / 4) : 1;
        int completionTokens = outputText != null ? Math.max(1, outputText.length() / 4) : 1;
        return TokenUsage.of(promptTokens, completionTokens);
    }

    private static String buildDeterministicTextResponse(LlmPromptRequest request) {
        if (request != null && StringUtils.hasText(request.responseSchemaJson())) {
            return "{}";
        }
        String userPrompt = request != null && request.userPrompt() != null ? request.userPrompt() : "";
        return "Phản hồi kỹ thuật từ Ollama Assistant cho yêu cầu: " + userPrompt;
    }

    static String stripMarkdownJsonFence(String text) {
        if (text == null) {
            return "{}";
        }
        String trimmed = text.trim();
        if (trimmed.startsWith("```json")) {
            trimmed = trimmed.substring(7).trim();
        } else if (trimmed.startsWith("```")) {
            trimmed = trimmed.substring(3).trim();
        }
        if (trimmed.endsWith("```")) {
            trimmed = trimmed.substring(0, trimmed.length() - 3).trim();
        }
        return trimmed;
    }

    private static String buildVisionPrompt(ClassicalCvMetrics m, String specificPrompt) {
        if (m == null) {
            return specificPrompt != null ? specificPrompt : "Analyze film scan quality.";
        }
        return String.format(
                "Classical CV Stage-1 Metrics: laplacian=%.2f, luminance=%.2f, darkRatio=%.3f, brightRatio=%.3f, dustCount=%d, colorCast=%.2f. %s",
                m.laplacianSharpnessScore(),
                m.exposureMeanLuminance(),
                m.darkPixelRatio(),
                m.brightPixelRatio(),
                m.dustScratchBlobCount(),
                m.colorCastCieScore(),
                specificPrompt != null ? specificPrompt : ""
        );
    }

    static VisionDiagnosticResult buildHeuristicVisionResult(ClassicalCvMetrics m) {
        return buildHeuristicVisionResult(m, null);
    }

    static VisionDiagnosticResult buildHeuristicVisionResult(ClassicalCvMetrics m, String specificPrompt) {
        if (m == null) {
            return VisionDiagnosticResult.builder()
                    .overallScore(85.0)
                    .detectedDefect("GOOD")
                    .defectAttribution("NONE")
                    .visionCritiqueVi("Ảnh scan đạt tiêu chuẩn kỹ thuật tốt.")
                    .suggestedSolutions(List.of())
                    .confidenceScore(0.85)
                    .build();
        }

        String hint = specificPrompt != null ? specificPrompt : "";
        boolean hasBorderLightLeakHint = hint.contains("BORDER_LIGHT_LEAK=true");
        boolean hasSubtleScannerDustHint = hint.contains("SUBTLE_SCANNER_DUST=true");
        boolean hasShadowUnderexposedHint = hint.contains("SHADOW_UNDEREXPOSED_HINT=true");
        boolean hasHighlightClippedHint = hint.contains("HIGHLIGHT_CLIPPED_HINT=true");
        boolean hasLocalizedBlurHint = hint.contains("LOCALIZED_BLUR_HINT=true");
        boolean hasScannerFocusDriftHint = hint.contains("SCANNER_FOCUS_DRIFT=true");

        if (hasBorderLightLeakHint || m.colorCastCieScore() >= 22.0) {
            return VisionDiagnosticResult.builder()
                    .overallScore(47.5)
                    .detectedDefect("LIGHT_LEAK")
                    .defectAttribution("PHOTOGRAPHER_SHOOTING_ERROR")
                    .visionCritiqueVi("Phát hiện vệt lọt sáng cam đỏ bất đối xứng từ mép film do mút chắn sáng buồng máy bị lão hóa.")
                    .suggestedSolutions(List.of("Kiểm tra và thay mới ron mút chắn sáng (light seal foam) ở nắp lưng máy ảnh."))
                    .confidenceScore(0.91)
                    .build();
        }
        if (m.dustScratchBlobCount() >= 15 || (hasSubtleScannerDustHint && m.dustScratchBlobCount() >= 8)) {
            return VisionDiagnosticResult.builder()
                    .overallScore(48.0)
                    .detectedDefect("DUST_SCRATCH")
                    .defectAttribution("LAB_SCANNER_DEFECT")
                    .visionCritiqueVi("Phát hiện nhiều hạt bụi và vết xước dọc trên mặt film do khâu vệ sinh buồng scan.")
                    .suggestedSolutions(List.of("Yêu cầu Lab thổi bụi bằng bóng khí và scan lại với Digital ICE."))
                    .confidenceScore(0.92)
                    .build();
        }
        if (m.darkPixelRatio() > 0.40 || m.exposureMeanLuminance() < 52.0
                || (hasShadowUnderexposedHint && m.exposureMeanLuminance() < 62.0)) {
            return VisionDiagnosticResult.builder()
                    .overallScore(45.0)
                    .detectedDefect("UNDEREXPOSED")
                    .defectAttribution("PHOTOGRAPHER_SHOOTING_ERROR")
                    .visionCritiqueVi("Ảnh thiếu sáng nặng vùng tối, hạt film (grain) nổi nhiều ở vùng shadow.")
                    .suggestedSolutions(List.of("Đo sáng vào vùng tối (shadow) khi chụp film âm bản màu."))
                    .confidenceScore(0.90)
                    .build();
        }
        if (m.brightPixelRatio() > 0.30 || m.exposureMeanLuminance() > 195.0
                || (hasHighlightClippedHint && m.exposureMeanLuminance() > 185.0)) {
            return VisionDiagnosticResult.builder()
                    .overallScore(46.0)
                    .detectedDefect("OVEREXPOSED")
                    .defectAttribution("PHOTOGRAPHER_SHOOTING_ERROR")
                    .visionCritiqueVi("Ảnh cháy sáng vùng highlight, mất chi tiết sáng do dư sáng khi phơi sáng.")
                    .suggestedSolutions(List.of("Giảm thời gian phơi sáng hoặc khép khẩu 1-2 stop ở bối cảnh nắng gắt."))
                    .confidenceScore(0.90)
                    .build();
        }
        if (m.laplacianSharpnessScore() < 80.0
                || (hasLocalizedBlurHint && m.laplacianSharpnessScore() < 95.0)) {
            String attribution = hasScannerFocusDriftHint
                    ? "LAB_SCANNER_DEFECT"
                    : "PHOTOGRAPHER_SHOOTING_ERROR";
            String critique = hasScannerFocusDriftHint
                    ? "Ảnh bị mất nét đồng đều do sai tiêu cự khay giữ film hoặc hiệu chuẩn ống kính máy scan tại Lab."
                    : "Khung hình bị mất nét hoặc rung tay khi chụp ở tốc độ màn trập thấp.";
            return VisionDiagnosticResult.builder()
                    .overallScore(52.0)
                    .detectedDefect("BLURRY")
                    .defectAttribution(attribution)
                    .visionCritiqueVi(critique)
                    .suggestedSolutions(List.of(hasScannerFocusDriftHint
                            ? "Yêu cầu Lab hiệu chuẩn lại mặt phẳng film trên carrier máy scan và quét lại."
                            : "Sử dụng tốc độ màn trập tối thiểu 1/focal_length hoặc chân máy."))
                    .confidenceScore(0.89)
                    .build();
        }

        return VisionDiagnosticResult.builder()
                .overallScore(88.0)
                .detectedDefect("GOOD")
                .defectAttribution("NONE")
                .visionCritiqueVi("Khung hình có độ nét, phơi sáng và cân bằng màu sắc đạt chuẩn.")
                .suggestedSolutions(List.of())
                .confidenceScore(0.92)
                .build();
    }
}
