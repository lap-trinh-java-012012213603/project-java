package com.analoghub.platform.aiassistant.config;

import com.analoghub.platform.aiassistant.client.ModelProvider;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.ai")
public class AiProperties {

    public static final int STANDARD_EMBEDDING_DIMENSIONS = 768;

    private OllamaProperties ollama = new OllamaProperties();
    private RateLimitProperties rateLimit = new RateLimitProperties();
    private BulkheadProperties bulkhead = new BulkheadProperties();

    public ModelProvider resolvePrimaryProvider() {
        return ModelProvider.OLLAMA;
    }

    public ModelProvider resolveEmbeddingProvider() {
        return ModelProvider.OLLAMA;
    }

    @Getter
    @Setter
    public static class OllamaProperties {
        private boolean enabled = true;
        private String baseUrl = "http://localhost:11434";
        private String chatModel = "gemma3:4b";
        private String proModel = "gemma3:4b";
        private String visionModel = "gemma3:4b";
        private String embeddingModel = "nomic-embed-text";
        private int embeddingDimensions = STANDARD_EMBEDDING_DIMENSIONS;
        private double temperature = 0.2;
        private int maxOutputTokens = 2048;
        private String keepAlive = "30m";
        private int connectTimeoutSeconds = 5;
        private int readTimeoutSeconds = 120;
        private int maxConcurrentRequests = 3;
        private int bulkheadAcquireTimeoutSeconds = 15;
        private long embeddingCacheTtlHours = 6;
        private long ragCacheTtlMinutes = 30;
    }

    @Getter
    @Setter
    public static class RateLimitProperties {
        private int requestsPerMinute = 20;
        private int requestsPerDay = 200;
        private int maxDailyTokensPerUser = 100000;
    }

    @Getter
    @Setter
    public static class BulkheadProperties {
        private int maxConcurrentChats = 50;
        private int maxConcurrentVisions = 10;
        private int maxConcurrentEmbeddings = 20;
    }
}
