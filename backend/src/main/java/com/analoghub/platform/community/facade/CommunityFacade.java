package com.analoghub.platform.community.facade;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface CommunityFacade {

    record LabSignalTarget(
            UUID labId,
            String slug,
            String name,
            List<String> supportedProcesses,
            List<String> scannerModels
    ) {
    }

    record LabCommunitySignalDto(
            UUID labId,
            String labSlug,
            int highRatedMentionCount,
            int styleMatchedReactionCount,
            int styleMatchedBookmarkCount,
            double normalizedCommunityScore,
            List<String> matchedTopics
    ) {
    }

    LabCommunitySignalDto getCommunitySignalForLab(
            LabSignalTarget target,
            Map<String, Object> viewerStylePreferences
    );

    Map<UUID, LabCommunitySignalDto> getCommunitySignalsForLabs(
            List<LabSignalTarget> targets,
            Map<String, Object> viewerStylePreferences
    );
}
