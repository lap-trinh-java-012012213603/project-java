package com.analoghub.platform.delivery.provider;

import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.delivery.domain.DeliveryTask;
import com.analoghub.platform.delivery.domain.DeliveryTaskStatus;
import com.analoghub.platform.delivery.domain.LogisticsProviderType;
import com.analoghub.platform.platformconfig.facade.PlatformConfigFacade;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Component
public class LalamoveLogisticsProvider implements LogisticsProvider {

    private static final BigDecimal DEFAULT_BASE_FEE = new BigDecimal("24000.00");
    private static final BigDecimal DEFAULT_PER_KM_FEE = new BigDecimal("5200.00");
    private static final String DEFAULT_BASE_URL = "https://rest.sandbox.lalamove.com";

    private final PlatformConfigFacade platformConfigFacade;
    private final boolean liveProviderEnabled;
    private final String defaultBaseUrl;
    private final String defaultApiKey;
    private final String defaultApiSecret;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public LalamoveLogisticsProvider(PlatformConfigFacade platformConfigFacade) {
        this(platformConfigFacade, false, DEFAULT_BASE_URL, "", "", RestClient.create(), new ObjectMapper());
    }

    @Autowired
    public LalamoveLogisticsProvider(
            PlatformConfigFacade platformConfigFacade,
            @Value("${app.delivery.live-provider-enabled:false}") boolean liveProviderEnabled,
            @Value("${app.delivery.lalamove.base-url:${LALAMOVE_BASE_URL:https://rest.sandbox.lalamove.com}}") String defaultBaseUrl,
            @Value("${app.delivery.lalamove.api-key:${LALAMOVE_API_KEY:}}") String defaultApiKey,
            @Value("${app.delivery.lalamove.api-secret:${LALAMOVE_API_SECRET:}}") String defaultApiSecret,
            @Nullable ObjectMapper objectMapper
    ) {
        this(
                platformConfigFacade,
                liveProviderEnabled,
                defaultBaseUrl,
                defaultApiKey,
                defaultApiSecret,
                RestClient.create(),
                objectMapper != null ? objectMapper : new ObjectMapper()
        );
    }

    public LalamoveLogisticsProvider(
            PlatformConfigFacade platformConfigFacade,
            boolean liveProviderEnabled,
            String defaultBaseUrl,
            String defaultApiKey,
            String defaultApiSecret,
            RestClient restClient,
            ObjectMapper objectMapper
    ) {
        this.platformConfigFacade = platformConfigFacade;
        this.liveProviderEnabled = liveProviderEnabled;
        this.defaultBaseUrl = defaultBaseUrl != null && !defaultBaseUrl.isBlank() ? defaultBaseUrl.trim() : DEFAULT_BASE_URL;
        this.defaultApiKey = defaultApiKey != null ? defaultApiKey.trim() : "";
        this.defaultApiSecret = defaultApiSecret != null ? defaultApiSecret.trim() : "";
        this.restClient = restClient != null ? restClient : RestClient.create();
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    @Override
    public LogisticsProviderType providerType() {
        return LogisticsProviderType.LALAMOVE;
    }

    @Override
    public BigDecimal estimateFee(double distanceKm, boolean twoWay) {
        BigDecimal baseFee = platformConfigFacade.getDecimalOrDefault("delivery.lalamove.base_fee_vnd", DEFAULT_BASE_FEE);
        BigDecimal perKmFee = platformConfigFacade.getDecimalOrDefault("delivery.lalamove.per_km_fee_vnd", DEFAULT_PER_KM_FEE);
        double extraKm = Math.max(0.0, distanceKm - 2.0);
        BigDecimal oneWay = baseFee.add(perKmFee.multiply(BigDecimal.valueOf(extraKm)));
        BigDecimal total = twoWay ? oneWay.multiply(BigDecimal.valueOf(2)) : oneWay;
        return total.setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public ProviderDispatchResult dispatch(DeliveryTask task) {
        BigDecimal fallbackFee = task.getShippingFeeVnd() != null ? task.getShippingFeeVnd() : DEFAULT_BASE_FEE;
        if (!isLiveProviderActive()) {
            String shortId = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
            String trackingId = "LLM-" + shortId;
            return new ProviderDispatchResult(trackingId, DeliveryTaskStatus.ASSIGNING_DRIVER, fallbackFee);
        }

        String baseUrl = trimTrailingSlash(platformConfigFacade.getStringOrDefault("delivery.lalamove.base_url", defaultBaseUrl));
        String apiKey = platformConfigFacade.getStringOrDefault("delivery.lalamove.api_key", defaultApiKey);
        String apiSecret = platformConfigFacade.getStringOrDefault("delivery.lalamove.api_secret", defaultApiSecret);
        if (apiKey == null || apiKey.isBlank() || apiSecret == null || apiSecret.isBlank()) {
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Thiếu cấu hình Lalamove API key/secret cho chế độ live 3PL");
        }

        Map<String, Object> dataBody = new LinkedHashMap<>();
        dataBody.put("serviceType", "MOTORCYCLE");
        dataBody.put("referenceId", task.getReferenceId() != null ? task.getReferenceId().toString() : "");
        dataBody.put("direction", task.getDirection() != null ? task.getDirection().name() : "");
        dataBody.put("pickup", task.getPickupContactAddress() != null ? task.getPickupContactAddress() : Map.of());
        dataBody.put("dropoff", task.getDropoffContactAddress() != null ? task.getDropoffContactAddress() : Map.of());

        try {
            String jsonBody = objectMapper.writeValueAsString(Map.of("data", dataBody));
            String path = "/v3/orders";
            String authHeader = buildHmacAuthHeader(apiKey.trim(), apiSecret.trim(), "POST", path, jsonBody);

            String rawResponse = restClient.post()
                    .uri(baseUrl + path)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", authHeader)
                    .header("Market", "VN")
                    .body(jsonBody)
                    .retrieve()
                    .body(String.class);

            JsonNode root = rawResponse != null && !rawResponse.isBlank()
                    ? objectMapper.readTree(rawResponse)
                    : null;
            JsonNode dataNode = root != null && root.hasNonNull("data") ? root.get("data") : root;
            String trackingId = extractText(dataNode, "orderId");
            if (trackingId == null || trackingId.isBlank()) {
                throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Phản hồi Lalamove không chứa orderId");
            }

            BigDecimal fee = extractFee(dataNode, fallbackFee);
            return new ProviderDispatchResult(trackingId, DeliveryTaskStatus.ASSIGNING_DRIVER, fee);
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("[Lalamove] Live dispatch failed for referenceId={}: {}", task.getReferenceId(), ex.getMessage());
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Không thể tạo chuyến giao hàng Lalamove: " + ex.getMessage());
        }
    }

    @Override
    public void cancel(DeliveryTask task, String reason) {
        if (!isLiveProviderActive() || task == null || task.getExternalTrackingId() == null || task.getExternalTrackingId().isBlank()) {
            return;
        }
        String baseUrl = trimTrailingSlash(platformConfigFacade.getStringOrDefault("delivery.lalamove.base_url", defaultBaseUrl));
        String apiKey = platformConfigFacade.getStringOrDefault("delivery.lalamove.api_key", defaultApiKey);
        String apiSecret = platformConfigFacade.getStringOrDefault("delivery.lalamove.api_secret", defaultApiSecret);
        if (apiKey == null || apiKey.isBlank() || apiSecret == null || apiSecret.isBlank()) {
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Thiếu cấu hình Lalamove API key/secret khi hủy chuyến");
        }

        String path = "/v3/orders/" + task.getExternalTrackingId().trim();
        try {
            String authHeader = buildHmacAuthHeader(apiKey.trim(), apiSecret.trim(), "DELETE", path, "");
            restClient.delete()
                    .uri(baseUrl + path)
                    .header("Authorization", authHeader)
                    .header("Market", "VN")
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ex) {
            log.error("[Lalamove] Live cancel failed for trackingId={}: {}", task.getExternalTrackingId(), ex.getMessage());
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Không thể hủy chuyến Lalamove: " + ex.getMessage());
        }
    }

    private boolean isLiveProviderActive() {
        return platformConfigFacade.getBooleanOrDefault("delivery.live_provider_enabled", liveProviderEnabled);
    }

    private static String buildHmacAuthHeader(
            String apiKey,
            String apiSecret,
            String method,
            String path,
            String body
    ) throws Exception {
        String timestamp = String.valueOf(System.currentTimeMillis());
        String rawSignature = timestamp + "\r\n" + method + "\r\n" + path + "\r\n\r\n" + body;
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(apiSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String signature = HexFormat.of().formatHex(mac.doFinal(rawSignature.getBytes(StandardCharsets.UTF_8)));
        return "hmac " + apiKey + ":" + timestamp + ":" + signature;
    }

    private static String trimTrailingSlash(String url) {
        if (url == null || url.isBlank()) {
            return DEFAULT_BASE_URL;
        }
        String trimmed = url.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }

    private static @Nullable String extractText(@Nullable JsonNode node, String field) {
        if (node == null || !node.hasNonNull(field)) {
            return null;
        }
        String val = node.get(field).asText();
        return val != null && !val.isBlank() ? val.trim() : null;
    }

    private static BigDecimal extractFee(@Nullable JsonNode dataNode, BigDecimal fallback) {
        if (dataNode == null) {
            return fallback;
        }
        JsonNode priceNode = dataNode.hasNonNull("priceBreakdown") ? dataNode.get("priceBreakdown") : dataNode;
        if (priceNode.hasNonNull("total")) {
            try {
                return new BigDecimal(priceNode.get("total").asText()).setScale(2, RoundingMode.HALF_UP);
            } catch (NumberFormatException ignored) {
            }
        }
        return fallback;
    }
}
