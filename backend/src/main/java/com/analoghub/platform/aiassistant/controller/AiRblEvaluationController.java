package com.analoghub.platform.aiassistant.controller;

import com.analoghub.platform.aiassistant.dto.RblEvaluationRunDetailResponse;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunListResponse;
import com.analoghub.platform.aiassistant.dto.RblEvaluationRunResponse;
import com.analoghub.platform.aiassistant.dto.RblExperimentType;
import com.analoghub.platform.aiassistant.dto.RunRblEvaluationRequest;
import com.analoghub.platform.aiassistant.service.evaluation.RblEvaluationRunnerService;
import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.idempotency.Idempotent;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@Validated
@RestController
@RequestMapping("/api/v1/ai/rbl/evaluations")
@RequiredArgsConstructor
public class AiRblEvaluationController {

    private final RblEvaluationRunnerService runnerService;

    /**
     * API 9: POST /api/v1/ai/rbl/evaluations/run
     * Kích hoạt Bộ Chạy Thực nghiệm Đánh giá Mô hình RBL.
     */
    @PostMapping("/run")
    @PreAuthorize("hasRole('ADMIN')")
    @Idempotent(expirationHours = 24, required = true)
    @RateLimit(keyPrefix = "ai:rbl:run", capacity = 5, windowSeconds = 300, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<RblEvaluationRunResponse>> triggerEvaluationRun(
            @Valid @RequestBody RunRblEvaluationRequest request
    ) {
        RblEvaluationRunResponse response = runnerService.triggerEvaluationRun(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(
                        "Đã hoàn tất chạy thực nghiệm đánh giá mô hình RBL và lưu bảng chỉ số.",
                        response
                ));
    }

    /**
     * API 10: GET /api/v1/ai/rbl/evaluations
     * Xem Danh sách Các Lần Chạy Thực nghiệm RBL.
     */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @RateLimit(keyPrefix = "ai:rbl:list", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<RblEvaluationRunListResponse>> listEvaluationRuns(
            @RequestParam(required = false) RblExperimentType experimentType,
            @RequestParam(required = false) @Size(max = 120) String candidateModelName,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(50) int size
    ) {
        RblEvaluationRunListResponse response = runnerService.listEvaluationRuns(
                experimentType,
                candidateModelName,
                page,
                size
        );
        return ResponseEntity.ok(ApiResponse.success(
                "Lấy danh sách các lần chạy thực nghiệm RBL thành công.",
                response
        ));
    }

    /**
     * API 11: GET /api/v1/ai/rbl/evaluations/{runId}
     * Xem Chi tiết Kết quả Lần Chạy Thực nghiệm RBL & Từng Mẫu Đánh giá.
     */
    @GetMapping("/{runId}")
    @PreAuthorize("hasRole('ADMIN')")
    @RateLimit(keyPrefix = "ai:rbl:detail", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<RblEvaluationRunDetailResponse>> getEvaluationRunDetail(
            @PathVariable UUID runId,
            @RequestParam(defaultValue = "0") @Min(0) int samplePage,
            @RequestParam(defaultValue = "25") @Min(1) @Max(100) int sampleSize
    ) {
        RblEvaluationRunDetailResponse response = runnerService.getEvaluationRunDetail(
                runId,
                samplePage,
                sampleSize
        );
        return ResponseEntity.ok(ApiResponse.success(
                "Lấy chi tiết lần chạy thực nghiệm RBL thành công.",
                response
        ));
    }
}
