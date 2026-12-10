package com.analoghub.platform.iam.facade;

import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.RoleApplicationDto;
import com.analoghub.platform.iam.dto.RoleApplicationStatus;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.dto.UserAddressDto;
import com.analoghub.platform.iam.dto.UserSummaryDto;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface IamFacade {

    Optional<UserSummaryDto> findUserById(UUID userId);

    UserSummaryDto getRequiredUserById(UUID userId);

    Map<UUID, UserSummaryDto> findUsersByIds(Collection<UUID> userIds);

    boolean isActiveUser(UUID userId);

    Set<RoleCode> getUserRoles(UUID userId);

    boolean hasRole(UUID userId, RoleCode roleCode);

    Map<String, Object> getUserStylePreferences(UUID userId);

    Optional<UserAddressDto> findAddressById(UUID userId, UUID addressId);

    UserAddressDto getRequiredAddress(UUID userId, UUID addressId);

    Optional<UserAddressDto> findDefaultAddress(UUID userId);

    void grantRole(UUID userId, RoleCode roleCode);

    void revokeRole(UUID userId, RoleCode roleCode);

    RoleApplicationDto getRoleApplicationById(UUID applicationId);

    List<RoleApplicationDto> getRoleApplicationsByStatus(RoleApplicationStatus status);

    RoleApplicationDto approveRoleApplication(UUID applicationId, UUID adminUserId, String reviewNote);

    RoleApplicationDto rejectRoleApplication(UUID applicationId, UUID adminUserId, String reviewNote);

    void updateAccountStatus(UUID userId, AccountStatus newStatus, UUID adminUserId, String reason);

    default PageResponse<UserSummaryDto> searchUsersForAdmin(
            String keyword,
            RoleCode roleFilter,
            AccountStatus statusFilter,
            int page,
            int size
    ) {
        return PageResponse.from(List.of(), page, size, 0, 0);
    }

    default UserSummaryDto replaceUserRoles(
            UUID userId,
            Set<RoleCode> targetRoles,
            UUID adminUserId,
            String reason
    ) {
        throw new UnsupportedOperationException("replaceUserRoles not implemented");
    }

    default List<UUID> findActiveUserIdsByRole(RoleCode roleCode) {
        return List.of();
    }
}
