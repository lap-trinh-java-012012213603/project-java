package com.analoghub.platform.payment.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record WalletTopUpRequest(
        @NotNull(message = "amountVnd is required")
        @DecimalMin(value = "10000.00", message = "Minimum top-up amount is 10,000.00 VND")
        @DecimalMax(value = "500000000.00", message = "Maximum top-up amount is 500,000,000.00 VND")
        @Digits(integer = 13, fraction = 2, message = "amountVnd format is invalid")
        BigDecimal amountVnd,

        @Size(max = 20, message = "bankCode must not exceed 20 characters")
        String bankCode,

        @Size(max = 500, message = "returnUrlOverride must not exceed 500 characters")
        String returnUrlOverride,

        @Pattern(regexp = "^(vn|en)$", message = "locale must be 'vn' or 'en'")
        String locale
) {
}
