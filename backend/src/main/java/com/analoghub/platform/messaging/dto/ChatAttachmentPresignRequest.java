package com.analoghub.platform.messaging.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChatAttachmentPresignRequest(
        @NotBlank(message = "Tên file ảnh không được để trống")
        @Size(max = 255, message = "Tên file không được vượt quá 255 ký tự")
        String fileName,

        @NotBlank(message = "Định dạng contentType không được để trống")
        @Size(max = 64, message = "contentType không hợp lệ")
        String contentType,

        @Min(value = 1, message = "Kích thước file phải lớn hơn 0 byte")
        @Max(value = 10_485_760L, message = "Ảnh đính kèm trong chat không được vượt quá 10MB")
        long fileSizeBytes
) {
}
