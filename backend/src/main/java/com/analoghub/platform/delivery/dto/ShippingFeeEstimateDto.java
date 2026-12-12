package com.analoghub.platform.delivery.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;

public record ShippingFeeEstimateDto(
        BigDecimal estimatedFeeVnd,
        double distanceKm,
        String provider,
        @JsonProperty("isInterProvince") boolean isInterProvince
) {
    public ShippingFeeEstimateDto(BigDecimal estimatedFeeVnd, double distanceKm, String provider) {
        this(estimatedFeeVnd, distanceKm, provider, distanceKm > 25.0);
    }
}
