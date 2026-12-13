package com.analoghub.platform.delivery.controller;

import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import com.analoghub.platform.delivery.domain.LogisticsProviderType;
import com.analoghub.platform.delivery.dto.DeliveryTaskDetailResponse;
import com.analoghub.platform.delivery.dto.ShippingFeeEstimateDto;
import com.analoghub.platform.delivery.provider.LogisticsProviderRegistry;
import com.analoghub.platform.delivery.service.DeliveryPartnerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/delivery")
@RequiredArgsConstructor
public class DeliveryTaskController {

    private final DeliveryPartnerService deliveryPartnerService;
    private final LogisticsProviderRegistry providerRegistry;

    @GetMapping("/estimate")
    @RateLimit(keyPrefix = "dlv:estimate", capacity = 120, windowSeconds = 60, scope = RateLimitScope.IP)
    public ResponseEntity<ApiResponse<ShippingFeeEstimateDto>> estimateShippingFee(
            @RequestParam(required = false) String sellerProvinceCode,
            @RequestParam(required = false) String buyerProvinceCode,
            @RequestParam(required = false) String provider,
            @RequestParam(required = false) Double pickupLat,
            @RequestParam(required = false) Double pickupLon,
            @RequestParam(required = false) Double dropoffLat,
            @RequestParam(required = false) Double dropoffLon,
            @RequestParam(defaultValue = "false") boolean twoWay
    ) {
        double distanceKm;
        boolean isInterProvince;
        if (pickupLat != null && pickupLon != null && dropoffLat != null && dropoffLon != null) {
            distanceKm = LogisticsProviderRegistry.estimateRoadDistanceKm(pickupLat, pickupLon, dropoffLat, dropoffLon);
            isInterProvince = distanceKm > 25.0;
        } else {
            boolean sameProvince = sellerProvinceCode == null || sellerProvinceCode.isBlank()
                    || buyerProvinceCode == null || buyerProvinceCode.isBlank()
                    || sellerProvinceCode.trim().equalsIgnoreCase(buyerProvinceCode.trim());
            distanceKm = sameProvince ? 6.4 : 42.0;
            isInterProvince = !sameProvince;
        }

        LogisticsProviderType providerType = resolveProviderType(provider);
        BigDecimal feeVnd = providerRegistry.getProvider(providerType).estimateFee(distanceKm, twoWay);
        return ResponseEntity.ok(ApiResponse.success(
                "Estimated shipping fee",
                new ShippingFeeEstimateDto(feeVnd, distanceKm, providerType.name(), isInterProvince)
        ));
    }

    @GetMapping("/tasks/{taskId}")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "dlv:detail", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<DeliveryTaskDetailResponse>> getTaskDetail(@PathVariable UUID taskId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        UUID currentUserId = extractUserId(auth);
        boolean isAdmin = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(a -> "ROLE_ADMIN".equals(a) || "ADMIN".equals(a));

        DeliveryTaskDetailResponse result = deliveryPartnerService.getTaskDetail(taskId, currentUserId, isAdmin);
        return ResponseEntity.ok(ApiResponse.success("Delivery task detail retrieved", result));
    }

    private UUID extractUserId(Authentication auth) {
        if (auth.getPrincipal() instanceof UUID uuid) {
            return uuid;
        }
        try {
            return UUID.fromString(auth.getName());
        } catch (Exception ex) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
    }

    private LogisticsProviderType resolveProviderType(String rawProvider) {
        if (rawProvider == null || rawProvider.isBlank()) {
            return LogisticsProviderType.LALAMOVE;
        }
        try {
            return LogisticsProviderType.valueOf(rawProvider.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return LogisticsProviderType.LALAMOVE;
        }
    }
}
