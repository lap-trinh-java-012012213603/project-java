package com.analoghub.platform.aiassistant.repository;

import com.analoghub.platform.aiassistant.domain.KgEdge;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface KgEdgeRepository extends JpaRepository<KgEdge, UUID> {

    Optional<KgEdge> findBySourceNodeIdAndTargetNodeIdAndRelationType(
            UUID sourceNodeId,
            UUID targetNodeId,
            String relationType
    );

    List<KgEdge> findBySourceNodeIdInOrTargetNodeIdIn(
            Collection<UUID> sourceNodeIds,
            Collection<UUID> targetNodeIds
    );
}
