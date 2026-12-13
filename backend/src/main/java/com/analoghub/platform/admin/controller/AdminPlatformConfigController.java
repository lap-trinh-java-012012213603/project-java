package com.analoghub.platform.admin.controller;

import com.analoghub.platform.admin.audit.AdminAudited;
import com.analoghub.platform.admin.dto.UpdateAdminFeeRuleRequest;
import com.analoghub.platform.admin.dto.UpdateAdminServiceCategoryRequest;
import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import com.analoghub.platform.platformconfig.dto.FeeConfigDto;
import com.analoghub.platform.platformconfig.dto.FeeScope;
import com.analoghub.platform.platformconfig.dto.ServiceCategoryDto;
import com.analoghub.platform.platformconfig.dto.UpdateFeeConfigCommand;
import com.analoghub.platform.platformconfig.dto.UpdateServiceCategoryCommand;
import com.analoghub.platform.platformconfig.facade.PlatformConfigFacade;
import com.analoghub.platform.security.SecurityContextUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

@Validated
@RestController
@RequestMapping("/api/v1/admin/platform-configs")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminPlatformConfigController {

    private static final BigDecimal MAX_ADMIN_COMMISSION_RATE = new BigDecimal("0.3000");

    private final PlatformConfigFacade platformConfigFacade;

    @PutMapping("/fee-rules/{feeScope}")
    @AdminAudited(actionType = "UPDATE_FEE_CONFIG", targetEntity = "FEE_CONFIGURATION")
    @RateLimit(keyPrefix = "adm:cfg:fee-update", capacity = 30, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<FeeConfigDto>> updateFeeRule(
            @PathVariable("feeScope") FeeScope feeScope,
            @Valid @RequestBody UpdateAdminFeeRuleRequest request
    ) {
        UUID adminId = SecurityContextUtils.getRequiredCurrentUserId();
        BigDecimal resolvedRate = resolveValidatedCommissionRate(request);
        FeeConfigDto existing = platformConfigFacade.getFeeConfig(feeScope);

        UpdateFeeConfigCommand command = new UpdateFeeConfigCommand(
                feeScope,
                resolvedRate,
                request.fixedFeeVnd() != null ? request.fixedFeeVnd() : existing.fixedFeeVnd(),
                request.minFeeVnd() != null ? request.minFeeVnd() : existing.minFeeVnd(),
                request.maxFeeVnd() != null ? request.maxFeeVnd() : existing.maxFeeVnd(),
                request.isActive() != null ? request.isActive() : existing.isActive()
        );

        FeeConfigDto updated = platformConfigFacade.updateFeeConfig(command, adminId);
        return ResponseEntity.ok(ApiResponse.success(
                "Cập nhật biểu phí giao dịch cho " + feeScope + " thành công.",
                updated
        ));
    }

    @PatchMapping("/service-categories/{code}")
    @AdminAudited(actionType = "UPDATE_SERVICE_CATEGORY", targetEntity = "SERVICE_CATEGORY")
    @RateLimit(keyPrefix = "adm:cfg:cat-update", capacity = 30, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<ServiceCategoryDto>> updateServiceCategory(
            @PathVariable("code") String code,
            @Valid @RequestBody UpdateAdminServiceCategoryRequest request
    ) {
        UUID adminId = SecurityContextUtils.getRequiredCurrentUserId();
        UpdateServiceCategoryCommand command = new UpdateServiceCategoryCommand(
                code,
                request.name(),
                request.description(),
                request.displayOrder(),
                request.isActive()
        );
        ServiceCategoryDto updated = platformConfigFacade.updateServiceCategory(command, adminId);
        return ResponseEntity.ok(ApiResponse.success(
                "Cập nhật cấu hình danh mục dịch vụ '" + updated.code() + "' thành công.",
                updated
        ));
    }

    private static BigDecimal resolveValidatedCommissionRate(UpdateAdminFeeRuleRequest request) {
        BigDecimal rate = request.commissionRate();
        if (rate == null && request.commissionPercent() != null) {
            rate = request.commissionPercent().divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
        }
        if (rate == null
                || rate.compareTo(BigDecimal.ZERO) < 0
                || rate.compareTo(MAX_ADMIN_COMMISSION_RATE) > 0) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Tỷ lệ phí hoa hồng phải nằm trong khoảng hợp lệ từ 0% đến 30% (0.0000 - 0.3000)"
            );
        }
        return rate.setScale(4, RoundingMode.HALF_UP);
    }
}
