package com.analoghub.platform.filmlab.dto;

import com.analoghub.platform.common.dto.PageResponse;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record LabReviewListResponse(
        UUID labId,
        BigDecimal avgRating,
        long totalReviews,
        Map<Integer, Long> ratingDistribution,
        PageResponse<LabReviewItemDto> reviews
) {
    public record LabReviewItemDto(
            UUID id,
            UUID labId,
            UUID customerId,
            String customerName,
            String customerAvatarUrl,
            UUID orderId,
            short rating,
            String comment,
            boolean hasPhotos,
            Instant createdAt
    ) {}
}
