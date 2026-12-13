package com.analoghub.platform.aiassistant.service.kg;

import com.analoghub.platform.aiassistant.domain.KgEdge;
import com.analoghub.platform.aiassistant.domain.KgNode;
import com.analoghub.platform.aiassistant.repository.KgEdgeRepository;
import com.analoghub.platform.aiassistant.repository.KgNodeRepository;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Queue;
import java.util.Set;
import java.util.UUID;

/**
 * PostgreSQL-backed Darkroom Knowledge Graph service that extracts domain entities from a user's question,
 * expands 1–2 hops via SQL {@code WITH RECURSIVE} (with an in-memory fallback when running unit tests),
 * and produces augmented context and boost terms for {@code RagRetrievalService} &amp; {@code RagChatService}.
 */
@Slf4j
@Service
public class DarkroomKnowledgeGraphService {

    public static final int DEFAULT_MAX_HOPS = 2;

    public record ExpandedNodeDto(
            UUID id,
            String nodeType,
            String canonicalKey,
            String label,
            String summary
    ) {}

    public record ExpandedRelationDto(
            String sourceLabel,
            String relationType,
            String targetLabel
    ) {}

    public record KgExpansionResult(
            List<String> matchedEntityKeys,
            List<ExpandedNodeDto> expandedNodes,
            List<ExpandedRelationDto> relations,
            String contextPromptBlock,
            Set<String> boostTerms
    ) {
        public static KgExpansionResult empty() {
            return new KgExpansionResult(List.of(), List.of(), List.of(), "", Set.of());
        }

        public int expandedNodeCount() {
            return expandedNodes != null ? expandedNodes.size() : 0;
        }
    }

    private static final Map<String, List<String>> ENTITY_ALIASES = buildEntityAliases();

    private final @Nullable KgNodeRepository kgNodeRepository;
    private final @Nullable KgEdgeRepository kgEdgeRepository;
    private final KnowledgeGraphSeedLoader seedLoader;

    public DarkroomKnowledgeGraphService() {
        this(null, null, new KnowledgeGraphSeedLoader());
    }

    @Autowired
    public DarkroomKnowledgeGraphService(
            @Nullable KgNodeRepository kgNodeRepository,
            @Nullable KgEdgeRepository kgEdgeRepository,
            @Nullable KnowledgeGraphSeedLoader seedLoader
    ) {
        this.kgNodeRepository = kgNodeRepository;
        this.kgEdgeRepository = kgEdgeRepository;
        this.seedLoader = seedLoader != null ? seedLoader : new KnowledgeGraphSeedLoader();
    }

    @Transactional(readOnly = true)
    public KgExpansionResult expandContextForQuery(String question) {
        return expandContextForQuery(question, DEFAULT_MAX_HOPS);
    }

    @Transactional(readOnly = true)
    public KgExpansionResult expandContextForQuery(String question, int maxHops) {
        if (question == null || question.isBlank()) {
            return KgExpansionResult.empty();
        }
        int safeHops = Math.max(1, Math.min(2, maxHops));
        List<String> matchedKeys = extractEntityKeys(question);
        if (matchedKeys.isEmpty()) {
            return KgExpansionResult.empty();
        }

        List<KgNode> expandedNodes = List.of();
        List<KgEdge> connectedEdges = List.of();

        // 1. Try PostgreSQL WITH RECURSIVE query first
        if (kgNodeRepository != null && kgEdgeRepository != null) {
            try {
                List<KgNode> seedNodes = kgNodeRepository.findByCanonicalKeyIn(matchedKeys);
                if (seedNodes != null && !seedNodes.isEmpty()) {
                    List<UUID> seedIds = seedNodes.stream().map(KgNode::getId).toList();
                    List<KgNode> dbExpanded = kgNodeRepository.expandNeighborhoodNodes(seedIds, safeHops);
                    if (dbExpanded != null && !dbExpanded.isEmpty()) {
                        expandedNodes = dbExpanded;
                        Set<UUID> expandedIds = dbExpanded.stream().map(KgNode::getId).collect(java.util.stream.Collectors.toSet());
                        List<KgEdge> rawEdges = kgEdgeRepository.findBySourceNodeIdInOrTargetNodeIdIn(expandedIds, expandedIds);
                        connectedEdges = rawEdges != null
                                ? rawEdges.stream()
                                        .filter(e -> expandedIds.contains(e.getSourceNodeId()) && expandedIds.contains(e.getTargetNodeId()))
                                        .toList()
                                : List.of();
                    }
                }
            } catch (Exception ex) {
                log.debug("[DarkroomKG] PostgreSQL recursive expansion unavailable, falling back to seeded graph: {}", ex.getMessage());
            }
        }

        // 2. Fallback to curated in-memory graph (ensures deterministic expansion in unit tests / unseeded dev)
        if (expandedNodes.isEmpty()) {
            InMemoryExpansion mem = expandInMemory(matchedKeys, safeHops);
            expandedNodes = mem.nodes();
            connectedEdges = mem.edges();
        }

        if (expandedNodes.isEmpty()) {
            return KgExpansionResult.empty();
        }

        Map<UUID, KgNode> nodeById = new LinkedHashMap<>();
        for (KgNode n : expandedNodes) {
            nodeById.put(n.getId(), n);
        }

        List<ExpandedNodeDto> nodeDtos = expandedNodes.stream()
                .map(n -> new ExpandedNodeDto(
                        n.getId(),
                        n.getNodeType(),
                        n.getCanonicalKey(),
                        n.getLabel(),
                        extractSummary(n)
                ))
                .toList();

        List<ExpandedRelationDto> relationDtos = connectedEdges.stream()
                .filter(e -> nodeById.containsKey(e.getSourceNodeId()) && nodeById.containsKey(e.getTargetNodeId()))
                .map(e -> new ExpandedRelationDto(
                        nodeById.get(e.getSourceNodeId()).getLabel(),
                        e.getRelationType(),
                        nodeById.get(e.getTargetNodeId()).getLabel()
                ))
                .toList();

        String contextBlock = formatContextBlock(nodeDtos, relationDtos);
        Set<String> boostTerms = collectBoostTerms(nodeDtos);

        return new KgExpansionResult(matchedKeys, nodeDtos, relationDtos, contextBlock, boostTerms);
    }

    public List<String> extractEntityKeys(String question) {
        String normalized = normalizeText(question);
        if (normalized.isBlank()) {
            return List.of();
        }
        Set<String> matched = new LinkedHashSet<>();
        for (Map.Entry<String, List<String>> entry : ENTITY_ALIASES.entrySet()) {
            for (String alias : entry.getValue()) {
                if (normalized.contains(alias)) {
                    matched.add(entry.getKey());
                    break;
                }
            }
        }
        return new ArrayList<>(matched);
    }

    private record InMemoryExpansion(List<KgNode> nodes, List<KgEdge> edges) {}

    private InMemoryExpansion expandInMemory(Collection<String> seedKeys, int maxHops) {
        KnowledgeGraphSeedLoader.SeedGraph graph = seedLoader.getCuratedSeedGraph();
        Map<UUID, KgNode> byId = new LinkedHashMap<>();
        graph.nodesByKey().values().forEach(n -> byId.put(n.getId(), n));

        Map<UUID, Integer> visitedDepth = new LinkedHashMap<>();
        Queue<UUID> queue = new ArrayDeque<>();

        for (String key : seedKeys) {
            KgNode seed = graph.nodesByKey().get(key);
            if (seed != null && visitedDepth.putIfAbsent(seed.getId(), 0) == null) {
                queue.add(seed.getId());
            }
        }

        while (!queue.isEmpty()) {
            UUID currentId = queue.poll();
            int depth = visitedDepth.getOrDefault(currentId, 0);
            if (depth >= maxHops) {
                continue;
            }
            for (KgEdge edge : graph.edges()) {
                UUID neighborId = null;
                if (edge.getSourceNodeId().equals(currentId)) {
                    neighborId = edge.getTargetNodeId();
                } else if (edge.getTargetNodeId().equals(currentId)) {
                    neighborId = edge.getSourceNodeId();
                }
                if (neighborId != null && !visitedDepth.containsKey(neighborId)) {
                    visitedDepth.put(neighborId, depth + 1);
                    queue.add(neighborId);
                }
            }
        }

        List<KgNode> nodes = visitedDepth.keySet().stream()
                .map(byId::get)
                .filter(java.util.Objects::nonNull)
                .toList();

        List<KgEdge> edges = graph.edges().stream()
                .filter(e -> visitedDepth.containsKey(e.getSourceNodeId()) && visitedDepth.containsKey(e.getTargetNodeId()))
                .toList();

        return new InMemoryExpansion(nodes, edges);
    }

    private static String formatContextBlock(
            List<ExpandedNodeDto> nodes,
            List<ExpandedRelationDto> relations
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append("[NGỮ CẢNH ĐỒ THỊ TRI THỨC BUỒNG TỐI (KNOWLEDGE GRAPH)]:\n");
        for (ExpandedRelationDto rel : relations) {
            sb.append("- ").append(rel.sourceLabel())
                    .append(" --[").append(rel.relationType()).append("]--> ")
                    .append(rel.targetLabel()).append("\n");
        }
        for (ExpandedNodeDto node : nodes) {
            if (node.summary() != null && !node.summary().isBlank()) {
                sb.append("* ").append(node.label()).append(": ").append(node.summary()).append("\n");
            }
        }
        return sb.toString().trim();
    }

    private static Set<String> collectBoostTerms(List<ExpandedNodeDto> nodes) {
        Set<String> terms = new LinkedHashSet<>();
        for (ExpandedNodeDto node : nodes) {
            String normalizedLabel = normalizeText(node.label());
            for (String token : normalizedLabel.split("\\s+")) {
                if (token.length() >= 3) {
                    terms.add(token);
                }
            }
        }
        return terms;
    }

    private static String extractSummary(KgNode node) {
        if (node.getMetadata() == null) {
            return "";
        }
        Object summary = node.getMetadata().get("summary");
        return summary != null ? summary.toString() : "";
    }

    private static String normalizeText(String input) {
        if (input == null) {
            return "";
        }
        String pre = input.replace('đ', 'd').replace('Đ', 'D');
        String decomposed = Normalizer.normalize(pre, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        return decomposed.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\-\\s&]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private static Map<String, List<String>> buildEntityAliases() {
        Map<String, List<String>> map = new LinkedHashMap<>();
        map.put("FILM_CINESTILL_800T", List.of("cinestill 800t", "cinestill800t", "800t", "cinestill"));
        map.put("FILM_KODAK_VISION3_500T", List.of("vision3 500t", "vision 3 500t", "vision3", "5219", "500t", "film dien anh"));
        map.put("FILM_KODAK_PORTRA_400", List.of("portra 400", "portra400", "portra"));
        map.put("FILM_KODAK_GOLD_200", List.of("gold 200", "kodak gold"));
        map.put("FILM_KODAK_TRI_X_400", List.of("tri-x", "trix", "tri x"));
        map.put("FILM_ILFORD_HP5_PLUS", List.of("hp5", "ilford hp5"));
        map.put("FILM_FUJI_VELVIA_50", List.of("velvia 50", "velvia"));
        map.put("FILM_KODAK_EKTACHROME_E100", List.of("ektachrome", "e100"));
        map.put("PROCESS_C41", List.of("c-41", "c41", "c 41"));
        map.put("PROCESS_ECN2", List.of("ecn-2", "ecn2", "ecn 2"));
        map.put("PROCESS_BW", List.of("b&w", "den trang", "black and white", "d-76", "hc-110", "rodinal"));
        map.put("PROCESS_E6", List.of("e-6", "e6", "slide", "duong ban"));
        map.put("SCANNER_NORITSU_HS1800", List.of("noritsu", "hs-1800", "hs1800"));
        map.put("SCANNER_FRONTIER_SP3000", List.of("frontier", "sp-3000", "sp3000"));
        map.put("DEFECT_LIGHT_LEAK", List.of("light leak", "lot sang", "lo sang"));
        map.put("DEFECT_SCANNER_SCRATCH", List.of("scanner scratch", "xuoc doc", "xuoc film", "vet xuoc"));
        map.put("DEFECT_REMJET_RESIDUE", List.of("remjet", "can carbon", "lop than"));
        map.put("DEFECT_UNDEREXPOSED", List.of("underexposed", "thieu sang", "toi om"));
        return map;
    }
}
