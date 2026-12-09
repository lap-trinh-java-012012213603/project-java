package com.analoghub.platform.common.security;

import java.util.List;
import java.util.UUID;

/**
 * Read-only SPI in the shared {@code common} kernel allowing low-tier modules such as {@code iam}
 * to resolve a user's active Film Lab memberships for JWT {@code labIds} claims and user profile responses
 * without creating a cyclic dependency ({@code iam -> filmlab -> payment -> iam}).
 */
public interface LabMembershipLookup {

    record LabMembershipSummary(
            UUID labId,
            String labName,
            String labSlug,
            String memberRole
    ) {}

    List<UUID> findLabIdsByMemberUserId(UUID userId);

    default List<LabMembershipSummary> findLabMembershipsByMemberUserId(UUID userId) {
        return findLabIdsByMemberUserId(userId).stream()
                .map(labId -> new LabMembershipSummary(labId, null, null, null))
                .toList();
    }
}
