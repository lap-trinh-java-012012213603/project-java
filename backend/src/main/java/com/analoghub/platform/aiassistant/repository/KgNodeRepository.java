package com.analoghub.platform.aiassistant.repository;

import com.analoghub.platform.aiassistant.domain.KgNode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface KgNodeRepository extends JpaRepository<KgNode, UUID> {

    Optional<KgNode> findByCanonicalKey(String canonicalKey);

    List<KgNode> findByCanonicalKeyIn(Collection<String> canonicalKeys);

    /**
     * PostgreSQL {@code WITH RECURSIVE} 1-2 hop graph neighborhood expansion starting from seed nodes.
     */
    @Query(value = """
            WITH RECURSIVE graph_walk(node_id, depth) AS (
                SELECT n.id, 0
                FROM ai_kg_nodes n
                WHERE n.id IN (:seedNodeIds)
                UNION
                SELECT CASE WHEN e.source_node_id = gw.node_id THEN e.target_node_id ELSE e.source_node_id END AS next_node_id,
                       gw.depth + 1
                FROM graph_walk gw
                JOIN ai_kg_edges e ON e.source_node_id = gw.node_id OR e.target_node_id = gw.node_id
                WHERE gw.depth < :maxHops
            )
            SELECT DISTINCT n.*
            FROM ai_kg_nodes n
            JOIN graph_walk gw ON gw.node_id = n.id
            """, nativeQuery = true)
    List<KgNode> expandNeighborhoodNodes(
            @Param("seedNodeIds") Collection<UUID> seedNodeIds,
            @Param("maxHops") int maxHops
    );
}
