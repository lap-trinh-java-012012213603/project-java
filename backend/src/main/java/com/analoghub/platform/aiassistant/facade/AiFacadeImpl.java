package com.analoghub.platform.aiassistant.facade;

import com.analoghub.platform.aiassistant.client.ModelProvider;
import com.analoghub.platform.aiassistant.dto.CreateAiChatSessionRequest;
import com.analoghub.platform.aiassistant.dto.SendAiChatMessageRequest;
import com.analoghub.platform.aiassistant.dto.SendAiChatMessageResponse;
import com.analoghub.platform.aiassistant.service.cv.ScanQualityCvService;
import com.analoghub.platform.aiassistant.service.guardrail.InputGuardrail;
import com.analoghub.platform.aiassistant.service.rag.RagChatService;
import com.analoghub.platform.aiassistant.service.rag.RagIngestionService;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.UUID;

/**
 * Spring Modulith facade implementation for the aiassistant module, exposing
 * knowledge ingestion, grounded RAG Q&A, content safety filtering, and scan QC.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AiFacadeImpl implements AiFacade {

    private static final UUID SYSTEM_FACADE_USER_ID = UUID.nameUUIDFromBytes(
            "ANALOGHUB_AI_FACADE_SYSTEM".getBytes(StandardCharsets.UTF_8)
    );

    private final RagIngestionService ragIngestionService;
    private final RagChatService ragChatService;
    private final InputGuardrail inputGuardrail;
    private final ScanQualityCvService scanQualityCvService;

    @Override
    public void ingestKnowledgeChunk(String content) {
        if (!StringUtils.hasText(content)) {
            return;
        }
        String trimmed = content.trim();
        UUID sourceRefId = UUID.nameUUIDFromBytes(("AI_FACADE_CHUNK:" + trimmed).getBytes(StandardCharsets.UTF_8));
        String slug = "facade-knowledge-" + sourceRefId.toString().substring(0, 8);

        ragIngestionService.ingestArticleContent(
                sourceRefId,
                slug,
                "Tài liệu tri thức nội bộ AnalogHub",
                trimmed
        );
    }

    @Override
    public String askAssistant(UUID userId, UUID sessionId, String prompt) {
        UUID effectiveUserId = userId != null ? userId : SYSTEM_FACADE_USER_ID;
        UUID targetSessionId = sessionId != null
                ? sessionId
                : createDefaultOllamaSession(effectiveUserId);

        SendAiChatMessageRequest request = SendAiChatMessageRequest.builder()
                .question(prompt)
                .build();

        try {
            SendAiChatMessageResponse response = ragChatService.sendMessage(effectiveUserId, targetSessionId, request);
            return response != null ? response.answer() : "";
        } catch (ResourceNotFoundException ex) {
            if (sessionId == null) {
                throw ex;
            }
            log.debug("Session {} not found via AiFacade.askAssistant; creating fallback session for user {}",
                    sessionId, effectiveUserId);
            UUID fallbackSessionId = createDefaultOllamaSession(effectiveUserId);
            SendAiChatMessageResponse response = ragChatService.sendMessage(effectiveUserId, fallbackSessionId, request);
            return response != null ? response.answer() : "";
        }
    }

    @Override
    public boolean checkContentSafety(String text) {
        if (!StringUtils.hasText(text)) {
            return false;
        }
        String trimmed = text.trim();
        if (inputGuardrail.isPromptInjection(trimmed)) {
            return false;
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        return !lower.contains("<script")
                && !lower.contains("javascript:")
                && !lower.contains("sql injection")
                && !lower.contains("scrape password")
                && !lower.contains("hack wifi");
    }

    @Override
    public void analyzeScanQuality(UUID frameId, String s3Url) {
        if (frameId == null) {
            return;
        }
        scanQualityCvService.analyzeFrameFromFacade(frameId, s3Url);
    }

    private UUID createDefaultOllamaSession(UUID userId) {
        return ragChatService.createSession(
                userId,
                CreateAiChatSessionRequest.builder()
                        .preferredProvider(ModelProvider.OLLAMA)
                        .build()
        ).sessionId();
    }
}
