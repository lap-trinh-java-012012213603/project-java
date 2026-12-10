package com.analoghub.platform.iam.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ForgotPasswordRequest(
        @NotBlank(message = "Địa chỉ email không được để trống")
        @Email(message = "Địa chỉ email không đúng định dạng")
        @Size(max = 255, message = "Địa chỉ email không được vượt quá 255 ký tự")
        String email
) {
}
