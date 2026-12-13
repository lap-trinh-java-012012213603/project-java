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

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Component
public class AhamoveLogisticsProvider implements LogisticsProvider {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyMMdd");
    private static final BigDecimal DEFAULT_BASE_FEE = new BigDecimal("22000.00");
    private static final BigDecimal DEFAULT_PER_KM_FEE = new BigDecimal("5500.00");
    private static final String DEFAULT_BASE_URL = "https://apistg.ahamove.com";

    private final PlatformConfigFacade platformConfigFacade;
    private final boolean liveProviderEnabled;
    private final String defaultBaseUrl;
    private final String defaultApiKey;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public AhamoveLogisticsProvider(PlatformConfigFacade platformConfigFacade) {
        this(platformConfigFacade, false, DEFAULT_BASE_URL, "", RestClient.create(), new ObjectMapper());
    }

    @Autowired
    public AhamoveLogisticsProvider(
            PlatformConfigFacade platformConfigFacade,
            @Value("${app.delivery.live-provider-enabled:false}") boolean liveProviderEnabled,
            @Value("${app.delivery.ahamove.base-url:${AHAMOVE_BASE_URL:https://apistg.ahamove.com}}") String defaultBaseUrl,
            @Value("${app.delivery.ahamove.api-key:${AHAMOVE_API_KEY:}}") String defaultApiKey,
            @Nullable ObjectMapper objectMapper
    ) {
        this(
                platformConfigFacade,
                liveProviderEnabled,
                defaultBaseUrl,
                defaultApiKey,
                RestClient.create(),
                objectMapper != null ? objectMapper : new ObjectMapper()
        );
    }

    public AhamoveLogisticsProvider(
            PlatformConfigFacade platformConfigFacade,
            boolean liveProviderEnabled,
            String defaultBaseUrl,
            String defaultApiKey,
            RestClient restClient,
            ObjectMapper objectMapper
    ) {
        this.platformConfigFacade = platformConfigFacade;
        this.liveProviderEnabled = liveProviderEnabled;
        this.defaultBaseUrl = defaultBaseUrl != null && !defaultBaseUrl.isBlank() ? defaultBaseUrl.trim() : DEFAULT_BASE_URL;
        this.defaultApiKey = defaultApiKey != null ? defaultApiKey.trim() : "";
        this.restClient = restClient != null ? restClient : RestClient.create();
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    @Override
    public LogisticsProviderType providerType() {
        return LogisticsProviderType.AHAMOVE;
    }

    @Override
    public BigDecimal estimateFee(double distanceKm, boolean twoWay) {
        BigDecimal baseFee = platformConfigFacade.getDecimalOrDefault("delivery.ahamove.base_fee_vnd", DEFAULT_BASE_FEE);
        BigDecimal perKmFee = platformConfigFacade.getDecimalOrDefault("delivery.ahamove.per_km_fee_vnd", DEFAULT_PER_KM_FEE);
        double extraKm = Math.max(0.0, distanceKm - 2.0);
        BigDecimal oneWay = baseFee.add(perKmFee.multiply(BigDecimal.valueOf(extraKm)));
        BigDecimal total = twoWay ? oneWay.multiply(BigDecimal.valueOf(2)) : oneWay;
        return total.setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public ProviderDispatchResult dispatch(DeliveryTask task) {
        BigDecimal fallbackFee = task.getShippingFeeVnd() != null ? task.getShippingFeeVnd() : DEFAULT_BASE_FEE;
        if (!isLiveProviderActive()) {
            String datePart = LocalDate.now(ZoneOffset.UTC).format(DATE_FMT);
            String shortId = UUID.randomUUID().toString().substring(0, 4).toUpperCase();
            String trackingId = datePart + "-AHA-" + shortId;
            return new ProviderDispatchResult(trackingId, DeliveryTaskStatus.ASSIGNING_DRIVER, fallbackFee);
        }

        String baseUrl = trimTrailingSlash(platformConfigFacade.getStringOrDefault("delivery.ahamove.base_url", defaultBaseUrl));
        String apiKey = platformConfigFacade.getStringOrDefault("delivery.ahamove.api_key", defaultApiKey);
        if (apiKey == null || apiKey.isBlank()) {
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Thiếu cấu hình Ahamove API key cho chế độ live 3PL");
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("token", apiKey.trim());
        payload.put("service_id", "SGN-BIKE");
        payload.put("reference_id", task.getReferenceId() != null ? task.getReferenceId().toString() : "");
        payload.put("direction", task.getDirection() != null ? task.getDirection().name() : "");
        payload.put("pickup", task.getPickupContactAddress() != null ? task.getPickupContactAddress() : Map.of());
        payload.put("dropoff", task.getDropoffContactAddress() != null ? task.getDropoffContactAddress() : Map.of());

        try {
            String rawResponse = restClient.post()
                    .uri(baseUrl + "/v1/order/create")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .body(payload)
                    .retrieve()
                    .body(String.class);

            JsonNode root = rawResponse != null && !rawResponse.isBlank()
                    ? objectMapper.readTree(rawResponse)
                    : null;
            String trackingId = extractText(root, "order_id");
            if (trackingId == null || trackingId.isBlank()) {
                trackingId = extractText(root, "trackingId");
            }
            if (trackingId == null || trackingId.isBlank()) {
                throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Phản hồi Ahamove không chứa mã vận đơn order_id");
            }

            BigDecimal fee = extractFee(root, fallbackFee);
            return new ProviderDispatchResult(trackingId, DeliveryTaskStatus.ASSIGNING_DRIVER, fee);
        } catch (BusinessException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("[Ahamove] Live dispatch failed for referenceId={}: {}", task.getReferenceId(), ex.getMessage());
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Không thể tạo chuyến giao hàng Ahamove: " + ex.getMessage());
        }
    }

    @Override
    public void cancel(DeliveryTask task, String reason) {
        if (!isLiveProviderActive() || task == null || task.getExternalTrackingId() == null || task.getExternalTrackingId().isBlank()) {
            return;
        }
        String baseUrl = trimTrailingSlash(platformConfigFacade.getStringOrDefault("delivery.ahamove.base_url", defaultBaseUrl));
        String apiKey = platformConfigFacade.getStringOrDefault("delivery.ahamove.api_key", defaultApiKey);
        if (apiKey == null || apiKey.isBlank()) {
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Thiếu cấu hình Ahamove API key khi hủy chuyến");
        }

        Map<String, Object> payload = Map.of(
                "token", apiKey.trim(),
                "order_id", task.getExternalTrackingId(),
                "comment", reason != null ? reason : "Cancelled by AnalogHub"
        );
        try {
            restClient.post()
                    .uri(baseUrl + "/v1/order/cancel")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception ex) {
            log.error("[Ahamove] Live cancel failed for trackingId={}: {}", task.getExternalTrackingId(), ex.getMessage());
            throw new BusinessException(ErrorCode.SERVICE_UNAVAILABLE, "Không thể hủy chuyến Ahamove: " + ex.getMessage());
        }
    }

    private boolean isLiveProviderActive() {
        return platformConfigFacade.getBooleanOrDefault("delivery.live_provider_enabled", liveProviderEnabled);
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

    private static BigDecimal extractFee(@Nullable JsonNode root, BigDecimal fallback) {
        if (root == null) {
            return fallback;
        }
        JsonNode orderNode = root.hasNonNull("order") ? root.get("order") : root;
        if (orderNode.hasNonNull("total_pay")) {
            try {
                return new BigDecimal(orderNode.get("total_pay").asText()).setScale(2, RoundingMode.HALF_UP);
            } catch (NumberFormatException ignored) {
            }
        }
        return fallback;
    }
}
