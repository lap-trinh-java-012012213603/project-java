package com.analoghub.platform.filmlab.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateServicePackageStatusRequest(
        @NotNull(message = "Trạng thái kích hoạt không được để trống")
        Boolean active
) {}
