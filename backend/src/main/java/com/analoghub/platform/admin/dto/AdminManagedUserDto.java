package com.analoghub.platform.admin.dto;

import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.AuthProvider;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.dto.UserSummaryDto;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

public record AdminManagedUserDto(
        UUID userId,
        String email,
        String fullName,
        String phoneNumber,
        Set<RoleCode> roles,
        AccountStatus accountStatus,
        AuthProvider authProvider,
        Instant joinedAt
) {
    public static AdminManagedUserDto from(UserSummaryDto summary) {
        return new AdminManagedUserDto(
                summary.id(),
                summary.email(),
                summary.fullName(),
                summary.phoneNumber(),
                summary.roles(),
                summary.accountStatus(),
                summary.authProvider(),
                summary.createdAt()
        );
    }
}
