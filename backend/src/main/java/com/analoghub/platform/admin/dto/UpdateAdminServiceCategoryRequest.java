package com.analoghub.platform.admin.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record UpdateAdminServiceCategoryRequest(
        @Size(max = 150, message = "Tên danh mục không được vượt quá 150 ký tự")
        String name,

        @Size(max = 1000, message = "Mô tả không được vượt quá 1000 ký tự")
        String description,

        @Min(value = 0, message = "Thứ tự hiển thị phải >= 0")
        Integer displayOrder,

        Boolean isActive,

        @Size(max = 500, message = "Ghi chú không được vượt quá 500 ký tự")
        String reasonNote
) {
}
