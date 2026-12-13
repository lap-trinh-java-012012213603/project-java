package com.analoghub.platform.aiassistant.service.kg;

import com.analoghub.platform.aiassistant.domain.KgEdge;
import com.analoghub.platform.aiassistant.domain.KgNode;
import com.analoghub.platform.aiassistant.repository.KgEdgeRepository;
import com.analoghub.platform.aiassistant.repository.KgNodeRepository;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Automatically seeds the darkroom domain Knowledge Graph (film stocks, chemical processes,
 * film scanners, scan defects, and chunk/lab cross-links) into PostgreSQL {@code ai_kg_nodes}
 * and {@code ai_kg_edges}. Also exposes an immutable in-memory snapshot for unit tests.
 */
@Slf4j
@Component
public class KnowledgeGraphSeedLoader implements ApplicationRunner {

    public record SeedGraph(
            Map<String, KgNode> nodesByKey,
            List<KgEdge> edges
    ) {}

    private final @Nullable KgNodeRepository kgNodeRepository;
    private final @Nullable KgEdgeRepository kgEdgeRepository;
    private final SeedGraph seedGraph;

    public KnowledgeGraphSeedLoader() {
        this(null, null);
    }

    @Autowired
    public KnowledgeGraphSeedLoader(
            @Nullable KgNodeRepository kgNodeRepository,
            @Nullable KgEdgeRepository kgEdgeRepository
    ) {
        this.kgNodeRepository = kgNodeRepository;
        this.kgEdgeRepository = kgEdgeRepository;
        this.seedGraph = buildCuratedSeedGraph();
    }

    public SeedGraph getCuratedSeedGraph() {
        return seedGraph;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedIfAbsent();
    }

    @Transactional
    public int seedIfAbsent() {
        if (kgNodeRepository == null || kgEdgeRepository == null) {
            return 0;
        }
        try {
            int insertedNodes = 0;
            Map<String, UUID> persistedIdByKey = new LinkedHashMap<>();

            for (KgNode node : seedGraph.nodesByKey().values()) {
                KgNode existing = kgNodeRepository.findByCanonicalKey(node.getCanonicalKey()).orElse(null);
                if (existing != null) {
                    persistedIdByKey.put(node.getCanonicalKey(), existing.getId());
                } else {
                    KgNode saved = kgNodeRepository.save(KgNode.builder()
                            .id(node.getId())
                            .nodeType(node.getNodeType())
                            .canonicalKey(node.getCanonicalKey())
                            .label(node.getLabel())
                            .metadata(new LinkedHashMap<>(node.getMetadata()))
                            .build());
                    persistedIdByKey.put(node.getCanonicalKey(), saved.getId());
                    insertedNodes++;
                }
            }

            Map<UUID, String> keyBySeedId = new LinkedHashMap<>();
            seedGraph.nodesByKey().forEach((k, v) -> keyBySeedId.put(v.getId(), k));

            int insertedEdges = 0;
            for (KgEdge edge : seedGraph.edges()) {
                String srcKey = keyBySeedId.get(edge.getSourceNodeId());
                String tgtKey = keyBySeedId.get(edge.getTargetNodeId());
                UUID srcId = srcKey != null ? persistedIdByKey.get(srcKey) : null;
                UUID tgtId = tgtKey != null ? persistedIdByKey.get(tgtKey) : null;
                if (srcId == null || tgtId == null) {
                    continue;
                }
                if (kgEdgeRepository.findBySourceNodeIdAndTargetNodeIdAndRelationType(srcId, tgtId, edge.getRelationType()).isEmpty()) {
                    kgEdgeRepository.save(KgEdge.builder()
                            .id(edge.getId())
                            .sourceNodeId(srcId)
                            .targetNodeId(tgtId)
                            .relationType(edge.getRelationType())
                            .weight(edge.getWeight())
                            .build());
                    insertedEdges++;
                }
            }

            if (insertedNodes > 0 || insertedEdges > 0) {
                log.info("[KnowledgeGraphSeedLoader] Seeded darkroom KG: +{} nodes, +{} edges.", insertedNodes, insertedEdges);
            }
            return insertedNodes;
        } catch (Exception ex) {
            log.warn("[KnowledgeGraphSeedLoader] Skipped DB KG seeding (table may not be ready in slice test): {}", ex.getMessage());
            return 0;
        }
    }

    public static SeedGraph buildCuratedSeedGraph() {
        Map<String, KgNode> nodes = new LinkedHashMap<>();
        List<KgEdge> edges = new ArrayList<>();

        // --- Chemical Processes ---
        addNode(nodes, "PROCESS", "PROCESS_C41", "Quy trình C-41 (Color Negative)",
                Map.of("temperatureC", "38.0", "developer", "CD-4", "summary", "Tiêu chuẩn tráng film màu âm bản ở 38°C ±0.15°C; không được cho film còn lớp Remjet vào máy C-41."));
        addNode(nodes, "PROCESS", "PROCESS_ECN2", "Quy trình ECN-2 (Motion Picture)",
                Map.of("temperatureC", "41.1", "developer", "CD-3", "summary", "Quy trình điện ảnh bắt buộc có bước tiền rửa kiềm PB-2 (Sodium Carbonate/Borax) để tẩy lớp Remjet trước khi hiện hình ở 41.1°C."));
        addNode(nodes, "PROCESS", "PROCESS_BW", "Quy trình B&W (Black & White)",
                Map.of("temperatureC", "20.0", "developers", "D-76, HC-110, Rodinal, XTOL", "summary", "Tráng đen trắng thủ công ở 20°C, linh hoạt push/pull theo công thức từng thuốc hiện."));
        addNode(nodes, "PROCESS", "PROCESS_E6", "Quy trình E-6 (Color Slide Reversal)",
                Map.of("temperatureC", "38.0", "summary", "Tráng dương bản (Slide) 6 bước, dung sai phơi sáng hẹp ±0.5 stop."));

        // --- Film Stocks ---
        addNode(nodes, "FILM_STOCK", "FILM_CINESTILL_800T", "CineStill 800T",
                Map.of("iso", 800, "remjetRemoved", true, "summary", "Cắt từ Kodak Vision3 500T nhưng đã loại bỏ lớp Remjet tại nhà máy -> tráng an toàn trong hóa chất C-41 tạo hiệu ứng halation đỏ đặc trưng; vẫn có thể tráng ECN-2 nếu muốn độ tương phản điện ảnh dịu hơn."));
        addNode(nodes, "FILM_STOCK", "FILM_KODAK_VISION3_500T", "Kodak Vision3 500T (5219)",
                Map.of("iso", 500, "hasRemjet", true, "summary", "Film điện ảnh còn nguyên lớp carbon Remjet ở mặt sau -> BẮT BUỘC tẩy Remjet và tráng ECN-2; tráng thẳng C-41 sẽ làm bẩn toàn bộ bể hóa chất Lab."));
        addNode(nodes, "FILM_STOCK", "FILM_KODAK_PORTRA_400", "Kodak Portra 400",
                Map.of("iso", 400, "summary", "Film màu âm bản chuyên nghiệp C-41, tông da tự nhiên, chịu dư sáng tốt (+2 đến +3 stops)."));
        addNode(nodes, "FILM_STOCK", "FILM_KODAK_GOLD_200", "Kodak Gold 200",
                Map.of("iso", 200, "summary", "Film màu C-41 phổ thông, tông vàng ấm, hạt cổ điển."));
        addNode(nodes, "FILM_STOCK", "FILM_KODAK_TRI_X_400", "Kodak Tri-X 400",
                Map.of("iso", 400, "summary", "Film đen trắng B&W kinh điển, tương phản cao, push tốt lên EI 1600 với D-76 hoặc HC-110."));
        addNode(nodes, "FILM_STOCK", "FILM_ILFORD_HP5_PLUS", "Ilford HP5 Plus 400",
                Map.of("iso", 400, "summary", "Film đen trắng B&W dải sắc độ rộng, rất dễ push lên 800–1600."));
        addNode(nodes, "FILM_STOCK", "FILM_FUJI_VELVIA_50", "Fujifilm Velvia 50",
                Map.of("iso", 50, "summary", "Film slide E-6 độ bão hòa màu và tương phản cực cao cho phong cảnh."));
        addNode(nodes, "FILM_STOCK", "FILM_KODAK_EKTACHROME_E100", "Kodak Ektachrome E100",
                Map.of("iso", 100, "summary", "Film dương bản E-6 hạt mịn, màu sắc trung tính chính xác."));

        // --- Scanners ---
        addNode(nodes, "SCANNER", "SCANNER_NORITSU_HS1800", "Noritsu HS-1800",
                Map.of("tone", "Neutral, wide dynamic range", "digitalIce", true, "summary", "Máy scan chuyên nghiệp cho màu trung tính, giữ chi tiết vùng tối/sáng tốt, hỗ trợ Digital ICE cho film màu C-41/E-6."));
        addNode(nodes, "SCANNER", "SCANNER_FRONTIER_SP3000", "Fujifilm Frontier SP-3000",
                Map.of("tone", "Punchy pastel, green-warm shadows", "digitalIce", true, "summary", "Máy scan nổi tiếng với tông màu pastel rực nhẹ, da sáng và độ tương phản đặc trưng rất hợp Portra/Gold."));

        // --- Scan Defects ---
        addNode(nodes, "DEFECT", "DEFECT_LIGHT_LEAK", "LIGHT_LEAK (Lọt sáng)",
                Map.of("attribution", "PHOTOGRAPHER_SHOOTING_ERROR", "summary", "Vệt cam/đỏ (lọt từ mặt sau film) hoặc trắng/xanh (lọt từ mặt trước) do lão hóa mút chắn sáng nắp lưng máy ảnh."));
        addNode(nodes, "DEFECT", "DEFECT_SCANNER_SCRATCH", "SCANNER_SCRATCH (Xước dọc máy scan)",
                Map.of("attribution", "LAB_SCANNER_DEFECT", "summary", "Đường sọc thẳng đồng nhất qua nhiều frame liên tiếp do bụi cứng trên con lăn/carrier máy scan hoặc cảm biến CCD bị bám bụi."));
        addNode(nodes, "DEFECT", "DEFECT_REMJET_RESIDUE", "REMJET_RESIDUE (Cặn lớp carbon Remjet)",
                Map.of("attribution", "LAB_PROCESS_DEFECT", "summary", "Vệt đen loang lổ trên âm bản điện ảnh do bước tiền rửa tẩy Remjet ECN-2 chưa sạch hoặc nhầm sang quy trình C-41."));
        addNode(nodes, "DEFECT", "DEFECT_UNDEREXPOSED", "UNDEREXPOSED (Thiếu sáng)",
                Map.of("attribution", "PHOTOGRAPHER_SHOOTING_ERROR", "summary", "Vùng tối đục xanh/xám, hạt grain thô do đo sáng thiếu stop khi chụp âm bản màu."));

        // --- Knowledge Chunk Anchors ---
        addNode(nodes, "KNOWLEDGE_CHUNK", "CHUNK_C41_ECN2_REMJET", "Tài liệu: Phân biệt C-41, ECN-2 và Remjet",
                Map.of("articleSlug", "c41-vs-ecn2-remjet-guide", "keywords", "c-41,ecn-2,remjet,cinestill,vision3"));
        addNode(nodes, "KNOWLEDGE_CHUNK", "CHUNK_SCANNER_COMPARISON", "Tài liệu: So sánh Noritsu HS-1800 vs Frontier SP-3000",
                Map.of("articleSlug", "noritsu-vs-frontier-scanner-guide", "keywords", "noritsu,frontier,scan,digital ice"));
        addNode(nodes, "KNOWLEDGE_CHUNK", "CHUNK_DEFECT_DIAGNOSIS", "Tài liệu: Chẩn đoán lỗi scan & lỗi máy ảnh film",
                Map.of("articleSlug", "film-defect-troubleshooting-guide", "keywords", "light leak,scratch,underexposed,remjet"));

        // --- Edges ---
        addEdge(nodes, edges, "FILM_CINESTILL_800T", "PROCESS_C41", "SAFE_FOR_PROCESS", 1.000);
        addEdge(nodes, edges, "FILM_CINESTILL_800T", "PROCESS_ECN2", "OPTIONAL_PROCESS", 0.850);
        addEdge(nodes, edges, "FILM_CINESTILL_800T", "FILM_KODAK_VISION3_500T", "DERIVED_FROM", 0.950);
        addEdge(nodes, edges, "FILM_CINESTILL_800T", "SCANNER_NORITSU_HS1800", "SCANNED_WELL_ON", 0.900);
        addEdge(nodes, edges, "FILM_CINESTILL_800T", "CHUNK_C41_ECN2_REMJET", "LINKED_CHUNK", 1.000);

        addEdge(nodes, edges, "FILM_KODAK_VISION3_500T", "PROCESS_ECN2", "REQUIRES_PROCESS", 1.000);
        addEdge(nodes, edges, "FILM_KODAK_VISION3_500T", "PROCESS_C41", "AVOID_UNLESS_REMJET_REMOVED", 0.950);
        addEdge(nodes, edges, "FILM_KODAK_VISION3_500T", "DEFECT_REMJET_RESIDUE", "RISKS_DEFECT", 0.900);
        addEdge(nodes, edges, "FILM_KODAK_VISION3_500T", "CHUNK_C41_ECN2_REMJET", "LINKED_CHUNK", 1.000);

        addEdge(nodes, edges, "FILM_KODAK_PORTRA_400", "PROCESS_C41", "REQUIRES_PROCESS", 1.000);
        addEdge(nodes, edges, "FILM_KODAK_PORTRA_400", "SCANNER_FRONTIER_SP3000", "SCANNED_WELL_ON", 0.950);
        addEdge(nodes, edges, "FILM_KODAK_PORTRA_400", "SCANNER_NORITSU_HS1800", "SCANNED_WELL_ON", 0.900);

        addEdge(nodes, edges, "FILM_KODAK_GOLD_200", "PROCESS_C41", "REQUIRES_PROCESS", 1.000);
        addEdge(nodes, edges, "FILM_KODAK_GOLD_200", "SCANNER_FRONTIER_SP3000", "SCANNED_WELL_ON", 0.920);

        addEdge(nodes, edges, "FILM_KODAK_TRI_X_400", "PROCESS_BW", "REQUIRES_PROCESS", 1.000);
        addEdge(nodes, edges, "FILM_ILFORD_HP5_PLUS", "PROCESS_BW", "REQUIRES_PROCESS", 1.000);
        addEdge(nodes, edges, "FILM_FUJI_VELVIA_50", "PROCESS_E6", "REQUIRES_PROCESS", 1.000);
        addEdge(nodes, edges, "FILM_KODAK_EKTACHROME_E100", "PROCESS_E6", "REQUIRES_PROCESS", 1.000);

        addEdge(nodes, edges, "PROCESS_ECN2", "DEFECT_REMJET_RESIDUE", "PREVENTS_WITH_PREBATH", 0.950);
        addEdge(nodes, edges, "PROCESS_C41", "CHUNK_C41_ECN2_REMJET", "LINKED_CHUNK", 0.900);
        addEdge(nodes, edges, "PROCESS_ECN2", "CHUNK_C41_ECN2_REMJET", "LINKED_CHUNK", 0.950);

        addEdge(nodes, edges, "SCANNER_NORITSU_HS1800", "CHUNK_SCANNER_COMPARISON", "LINKED_CHUNK", 0.950);
        addEdge(nodes, edges, "SCANNER_FRONTIER_SP3000", "CHUNK_SCANNER_COMPARISON", "LINKED_CHUNK", 0.950);
        addEdge(nodes, edges, "SCANNER_NORITSU_HS1800", "DEFECT_SCANNER_SCRATCH", "MITIGATES_DUST_WITH_ICE", 0.850);
        addEdge(nodes, edges, "DEFECT_LIGHT_LEAK", "CHUNK_DEFECT_DIAGNOSIS", "LINKED_CHUNK", 0.950);
        addEdge(nodes, edges, "DEFECT_SCANNER_SCRATCH", "CHUNK_DEFECT_DIAGNOSIS", "LINKED_CHUNK", 0.950);
        addEdge(nodes, edges, "DEFECT_REMJET_RESIDUE", "CHUNK_DEFECT_DIAGNOSIS", "LINKED_CHUNK", 0.950);
        addEdge(nodes, edges, "DEFECT_UNDEREXPOSED", "CHUNK_DEFECT_DIAGNOSIS", "LINKED_CHUNK", 0.950);

        return new SeedGraph(Collections.unmodifiableMap(nodes), Collections.unmodifiableList(edges));
    }

    private static void addNode(
            Map<String, KgNode> nodes,
            String nodeType,
            String canonicalKey,
            String label,
            Map<String, Object> metadata
    ) {
        UUID deterministicId = UUID.nameUUIDFromBytes(("KG_NODE:" + canonicalKey).getBytes(StandardCharsets.UTF_8));
        nodes.put(canonicalKey, KgNode.builder()
                .id(deterministicId)
                .nodeType(nodeType)
                .canonicalKey(canonicalKey)
                .label(label)
                .metadata(new LinkedHashMap<>(metadata))
                .build());
    }

    private static void addEdge(
            Map<String, KgNode> nodes,
            List<KgEdge> edges,
            String srcKey,
            String tgtKey,
            String relationType,
            double weight
    ) {
        KgNode src = nodes.get(srcKey);
        KgNode tgt = nodes.get(tgtKey);
        if (src == null || tgt == null) {
            return;
        }
        UUID deterministicId = UUID.nameUUIDFromBytes(
                ("KG_EDGE:" + srcKey + ":" + relationType + ":" + tgtKey).getBytes(StandardCharsets.UTF_8)
        );
        edges.add(KgEdge.builder()
                .id(deterministicId)
                .sourceNodeId(src.getId())
                .targetNodeId(tgt.getId())
                .relationType(relationType)
                .weight(BigDecimal.valueOf(weight))
                .build());
    }
}
