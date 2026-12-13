package com.analoghub.platform.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateAdminListingStatusRequest(
        @NotBlank(message = "Trạng thái mục tiêu không được để trống")
        String status,

        @NotBlank(message = "Lý do kiểm duyệt tin đăng không được để trống")
        @Size(min = 5, max = 500, message = "Lý do phải từ 5 đến 500 ký tự")
        String reason
) {
}
