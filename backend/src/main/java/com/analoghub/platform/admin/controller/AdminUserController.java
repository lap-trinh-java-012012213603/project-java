package com.analoghub.platform.admin.controller;

import com.analoghub.platform.admin.audit.AdminAudited;
import com.analoghub.platform.admin.dto.AdminManagedUserDto;
import com.analoghub.platform.admin.dto.UpdateAdminUserRolesRequest;
import com.analoghub.platform.admin.dto.UpdateAdminUserStatusRequest;
import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.dto.UserSummaryDto;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.security.SecurityContextUtils;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@Validated
@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminUserController {

    private final IamFacade iamFacade;

    @GetMapping
    @RateLimit(keyPrefix = "adm:users:list", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<PageResponse<AdminManagedUserDto>>> listUsers(
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "role", required = false) RoleCode role,
            @RequestParam(value = "status", required = false) AccountStatus status,
            @RequestParam(value = "page", defaultValue = "0") @Min(0) int page,
            @RequestParam(value = "size", defaultValue = "20") @Min(1) @Max(100) int size
    ) {
        PageResponse<UserSummaryDto> userPage = iamFacade.searchUsersForAdmin(keyword, role, status, page, size);
        List<AdminManagedUserDto> mapped = userPage.item().stream()
                .map(AdminManagedUserDto::from)
                .toList();

        PageResponse<AdminManagedUserDto> data = PageResponse.from(
                mapped,
                userPage.page(),
                userPage.size(),
                userPage.totalElements(),
                userPage.totalPages()
        );
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách tài khoản người dùng thành công.", data));
    }

    @PatchMapping("/{id}/status")
    @AdminAudited(actionType = "UPDATE_USER_ACCOUNT_STATUS", targetEntity = "USER", targetIdParam = "userId")
    @RateLimit(keyPrefix = "adm:users:status", capacity = 30, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<AdminManagedUserDto>> updateUserStatus(
            @PathVariable("id") UUID userId,
            @Valid @RequestBody UpdateAdminUserStatusRequest request
    ) {
        AccountStatus targetStatus = request.resolvedStatus();
        String reason = request.resolvedReason();
        if (targetStatus == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Trạng thái tài khoản mục tiêu không được để trống");
        }
        if (reason == null || reason.length() < 5) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Lý do cập nhật trạng thái tài khoản phải từ 5 ký tự trở lên");
        }

        UUID adminId = SecurityContextUtils.getRequiredCurrentUserId();
        iamFacade.updateAccountStatus(userId, targetStatus, adminId, reason);
        UserSummaryDto updated = iamFacade.getRequiredUserById(userId);

        return ResponseEntity.ok(ApiResponse.success(
                "Đã cập nhật trạng thái tài khoản sang " + targetStatus + ".",
                AdminManagedUserDto.from(updated)
        ));
    }

    @PutMapping("/{id}/roles")
    @AdminAudited(actionType = "UPDATE_USER_ROLES", targetEntity = "USER", targetIdParam = "userId")
    @RateLimit(keyPrefix = "adm:users:roles", capacity = 30, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<AdminManagedUserDto>> replaceUserRoles(
            @PathVariable("id") UUID userId,
            @Valid @RequestBody UpdateAdminUserRolesRequest request
    ) {
        UUID adminId = SecurityContextUtils.getRequiredCurrentUserId();
        UserSummaryDto updated = iamFacade.replaceUserRoles(userId, request.roles(), adminId, request.reason());
        return ResponseEntity.ok(ApiResponse.success(
                "Đã cập nhật phân quyền tài khoản thành công.",
                AdminManagedUserDto.from(updated)
        ));
    }
}
