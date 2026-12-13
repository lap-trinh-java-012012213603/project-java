package com.analoghub.platform.admin.dto;

import com.analoghub.platform.iam.dto.RoleCode;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record UpdateAdminUserRolesRequest(
        @NotEmpty(message = "Danh sách vai trò không được để trống")
        Set<RoleCode> roles,

        @Size(max = 500, message = "Lý do phân quyền không được vượt quá 500 ký tự")
        String reason
) {
}
