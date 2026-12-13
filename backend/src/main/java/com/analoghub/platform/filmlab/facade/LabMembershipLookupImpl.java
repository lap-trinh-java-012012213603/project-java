package com.analoghub.platform.filmlab.facade;

import com.analoghub.platform.common.security.LabMembershipLookup;
import com.analoghub.platform.filmlab.domain.Lab;
import com.analoghub.platform.filmlab.domain.LabMember;
import com.analoghub.platform.filmlab.repository.LabMemberRepository;
import com.analoghub.platform.filmlab.repository.LabRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Pure read-only leaf {@link LabMembershipLookup} bean backed only by {@link LabMemberRepository}
 * and {@link LabRepository} so {@code iam} services can resolve lab memberships without risking
 * Spring runtime bean cycles with {@link FilmLabFacadeImpl}.
 */
@Service
@Primary
@RequiredArgsConstructor
public class LabMembershipLookupImpl implements LabMembershipLookup {

    private final LabRepository labRepository;
    private final LabMemberRepository labMemberRepository;

    @Override
    @Transactional(readOnly = true)
    public List<UUID> findLabIdsByMemberUserId(UUID userId) {
        return findLabMembershipsByMemberUserId(userId).stream()
                .map(LabMembershipSummary::labId)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<LabMembershipSummary> findLabMembershipsByMemberUserId(UUID userId) {
        if (userId == null) {
            return List.of();
        }

        Map<UUID, String> roleByLabId = new LinkedHashMap<>();
        List<LabMember> memberships = labMemberRepository.findByUserIdAndIsActiveTrue(userId);
        if (memberships != null) {
            for (LabMember member : memberships) {
                if (member != null && member.getLabId() != null) {
                    roleByLabId.putIfAbsent(member.getLabId(), member.getMemberRole());
                }
            }
        }

        Map<UUID, Lab> labsById = new LinkedHashMap<>();
        List<Lab> ownedLabs = labRepository.findByOwnerUserIdAndDeletedAtIsNull(userId);
        if (ownedLabs != null) {
            for (Lab lab : ownedLabs) {
                if (lab != null && lab.getId() != null) {
                    labsById.put(lab.getId(), lab);
                    roleByLabId.putIfAbsent(lab.getId(), "OWNER");
                }
            }
        }

        List<UUID> missingLabIds = roleByLabId.keySet().stream()
                .filter(id -> !labsById.containsKey(id))
                .toList();
        if (!missingLabIds.isEmpty()) {
            for (Lab lab : labRepository.findAllById(missingLabIds)) {
                if (lab != null && lab.getId() != null) {
                    labsById.put(lab.getId(), lab);
                }
            }
        }

        if (roleByLabId.isEmpty()) {
            return List.of();
        }

        return roleByLabId.entrySet().stream()
                .filter(entry -> {
                    Lab lab = labsById.get(entry.getKey());
                    return lab == null || !lab.isDeleted();
                })
                .map(entry -> {
                    Lab lab = labsById.get(entry.getKey());
                    return new LabMembershipSummary(
                            entry.getKey(),
                            lab != null ? lab.getName() : null,
                            lab != null ? lab.getSlug() : null,
                            entry.getValue()
                    );
                })
                .toList();
    }
}
