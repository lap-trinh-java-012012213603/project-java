package com.analoghub.platform.filmlab.controller;

import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.filmlab.domain.LabReview;
import com.analoghub.platform.filmlab.dto.LabReviewListResponse;
import com.analoghub.platform.filmlab.dto.PostLabReviewRequest;
import com.analoghub.platform.filmlab.service.LabReviewService;
import com.analoghub.platform.security.SecurityContextUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/labs/{labId}/reviews")
@RequiredArgsConstructor
public class LabReviewController {

    private final LabReviewService labReviewService;

    @GetMapping
    public ResponseEntity<ApiResponse<LabReviewListResponse>> listLabReviews(
            @PathVariable UUID labId,
            @RequestParam(required = false) Short rating,
            @RequestParam(required = false) Boolean hasPhotos,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        LabReviewListResponse response = labReviewService.listLabReviews(labId, rating, hasPhotos, page, size);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<LabReviewListResponse.LabReviewItemDto>> postLabReview(
            @PathVariable UUID labId,
            @Valid @RequestBody PostLabReviewRequest request
    ) {
        UUID customerId = SecurityContextUtils.getRequiredCurrentUserId();
        LabReview saved = labReviewService.postReview(labId, customerId, request);
        LabReviewListResponse.LabReviewItemDto dto = labReviewService.toItemDto(saved);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Đăng đánh giá Film Lab thành công", dto));
    }
}
