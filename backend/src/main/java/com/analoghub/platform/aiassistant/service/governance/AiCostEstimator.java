package com.analoghub.platform.aiassistant.service.governance;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Component
public class AiCostEstimator {

    private static final BigDecimal ZERO_USD_SCALE_8 = BigDecimal.ZERO.setScale(8, RoundingMode.UNNECESSARY);

    public BigDecimal estimateCostUsd(String modelName, int inputTokens, int outputTokens) {
        // Local self-hosted Ollama inference incurs $0 external API cost;
        // token counts and latency continue to be tracked in AiUsageLogger.
        return ZERO_USD_SCALE_8;
    }
}
