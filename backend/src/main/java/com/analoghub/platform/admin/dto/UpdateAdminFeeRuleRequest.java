package com.analoghub.platform.admin.dto;

import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateAdminFeeRuleRequest(
        BigDecimal commissionRate,
        BigDecimal commissionPercent,
        BigDecimal fixedFeeVnd,
        BigDecimal minFeeVnd,
        BigDecimal maxFeeVnd,
        Boolean isActive,
        @Size(max = 500, message = "Ghi chú không được vượt quá 500 ký tự")
        String reasonNote
) {
}
