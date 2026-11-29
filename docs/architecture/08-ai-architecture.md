# 08 — AI Architecture

Module `aiassistant` tự chứa toàn bộ hạ tầng LLM cục bộ, RAG, gợi ý, tìm kiếm ngữ nghĩa, kiểm tra chất lượng scan (CV) và khung đánh giá thực nghiệm RBL.

## 1. Model Gateway & Router (`aiassistant.client`)

- Giao diện trừu tượng: `LlmClient`, `EmbeddingClient`, `VisionLlmClient`, điều phối qua `AiModelRouter` theo `featureType`:
  `RAG_CHAT`, `RAG_COMPLEX`, `FILM_ADVISOR`, `SCAN_QC_VISION`, `EMBEDDING`.
- Adapter triển khai thực tế hiện tại chỉ có **`OllamaModelAdapter`** (`ModelProvider.OLLAMA`):
  - Chat / Pro / Vision: mặc định `gemma3:4b` (qua HTTP API của Ollama, hỗ trợ JSON structured output theo schema).
  - Embedding: `nomic-embed-text`, bắt buộc **768 chiều** (chuẩn hoá L2).
- Mọi lời gọi đi qua `AiModelRouter` đều được ước lượng chi phí giả định (`AiCostEstimator`) và ghi nhật ký sử dụng vào `ai_usage_logs` (`AiUsageLogger`).
- Chế độ bảo vệ: `RateLimit` theo phút và theo ngày (`AI_RATE_LIMIT_PER_MINUTE=20`, `AI_RATE_LIMIT_PER_DAY=200`).

## 2. RAG Pipeline — Tư vấn Buồng tối (`aiassistant.service.rag`, `guardrail`)

### Nạp tri thức (Ingestion)
- Khi khởi động, `KnowledgeSeedLoader` (`ApplicationRunner`) quét 8 file `resources/knowledge-seed/*.md` (C-41, ECN-2, B&W, E-6, push/pull, scanner Noritsu/Frontier, bảo quản âm bản, an toàn hoá chất); so sánh SHA-256 để tránh nạp lại nếu không đổi.
- Khi bài chuyên gia được duyệt (`ArticleApprovedForRagEvent`) hoặc thu hồi (`ArticleRetractedEvent`), `RagKnowledgeSyncListener` đồng bộ tự động.
- `MarkdownHeadingChunker` chia tài liệu theo heading Markdown giữ breadcrumb ngữ cảnh (mục tiêu **350–512 token/chunk**), tính vector 768d lưu vào `ai_knowledge_chunks`.

### Truy xuất & Trả lời (Query)

```mermaid
flowchart LR
    Q["Câu hỏi User"] --> IG["InputGuardrail<br/>(3-2000 ký tự, chống prompt injection,<br/>lọc lạc đề, che PII)"]
    IG --> RET["RagRetrievalService<br/>ANN pgvector top-20<br/>+ từ khoá miền"]
    RET --> MMR["MMR Rerank<br/>(topK=5, lambda=0.7)"]
    MMR --> ABS{"top similarity<br/>>= 0.65?"}
    ABS -- Không --> REFUSE["Abstain: từ chối trả lời<br/>(chống bịa đặt)"]
    ABS -- Có --> LLM["Ollama Chat (JSON schema)<br/>+ max 6 tin nhắn lịch sử"]
    LLM --> CIT["CitationVerifier<br/>(Levenshtein >= 0.85 so với chunk)"]
    CIT --> OG["OutputGuardrail<br/>(chống lộ system prompt,<br/>chèn cảnh báo an toàn hoá chất)"]
    OG --> RES["Trả lời + citations[]"]
```

## 3. Hybrid Recommender & Semantic Search (`recommendation`, `search`)

### Gợi ý Film Lab (`HybridLabRecommender`)
Kết hợp 4 tín hiệu với trọng số chuyển đổi tự động theo trạng thái **Cold-Start** (ngưỡng `< 3` tương tác trong `ai_user_lab_interactions`):

| Tín hiệu | Standard (`>= 3` tương tác) | Cold-Start (`< 3`) | Cách tính |
|---|---|---|---|
| **CF** (Collaborative Filtering) | `0.35` | `0.00` | Item-based CF từ trọng số tương tác (`VIEW=1`, `BOOKMARK=3`, `START_BOOKING=4`, `COMPLETE_ORDER=6`, `HIGH_REVIEW=8`, `LOW_REVIEW=-5`) |
| **CB** (Content-Based) | `0.30` | `0.45` | Độ tương đồng cosine giữa vector sở thích user và `ai_lab_embeddings` |
| **Geo** (Địa lý) | `0.20` | `0.30` | Khoảng cách Haversine + thưởng `+0.15` nếu Lab hỗ trợ giao nhận |
| **SLA** (Uy tín) | `0.15` | `0.25` | Tỷ lệ đúng hẹn & điểm đánh giá (Lab mới nhận prior `0.75`) |

Ngoài ra `FilmStockAdvisor` gợi ý tối đa **3 loại cuộn film** bằng LLM dựa trên mô tả bối cảnh chụp + sở thích người dùng.

### Tìm kiếm lai (`SemanticSearchService`)
Chạy song song **2 luồng trên Virtual Threads**:
1. **Lexical Search** qua `SearchFacade` (Elasticsearch).
2. **Dense Vector Search** trên `ai_lab_embeddings` / `ai_listing_embeddings` (pgvector cosine).

Sau đó trộn thứ hạng bằng **Reciprocal Rank Fusion (RRF)**: $\text{score} = \sum \frac{1}{k + \text{rank}}$ với $k = 60$ (mặc định, cấu hình được trong `[10, 120]`).

## 4. Pipeline Kiểm tra Chất lượng Scan 2 tầng (`aiassistant.service.cv`)

Kích hoạt tự động khi nhận `ArchiveRollCreatedEvent` (hoặc gọi lẻ qua API chẩn đoán).

```mermaid
flowchart LR
    F["Tất cả frame trong cuộn<br/>(ví dụ 36 ảnh)"] --> S1["Stage 1: ClassicalCvAnalyzer<br/>(CPU Java 2D/ImageIO trên Virtual Threads,<br/>resize tối đa 384px)"]
    S1 --> AGG["RollAnomalyAggregator<br/>(phát hiện lỗi hệ thống nếu<br/>>= 5 frame liên tiếp cùng vết xước)"]
    S1 --> GATE{"Score < 75.0?<br/>(chọn tối đa 3 frame tệ nhất)"}
    GATE -- "Không (đạt)" --> SAVE["Cập nhật DigitalArchiveFacade<br/>+ phát ScanQualityAnalyzedEvent"]
    GATE -- "Có (<= 3 frame)" --> S2["Stage 2: Ollama Vision LLM<br/>phân định LAB_SCANNER_DEFECT<br/>vs PHOTOGRAPHER_SHOOTING_ERROR"]
    S2 --> SAVE
```

- **Stage 1 (`ClassicalCvAnalyzer`):** viết hoàn toàn bằng **Java ImageIO / BufferedImage** (không dùng native OpenCV), đo: độ nét (Laplacian variance, mờ `< 80`), sáng/phơi sáng (luminance `< 50` hoặc `> 200`, clipping đen/trắng), bụi/xước (morphology delta `>= 28`, lỗi `>= 40`), ám màu (CIELAB `>= 18.0`), lọt sáng (`edge/center >= 2.2`).
- **Stage 2:** dùng `VisionLlmClient` có cấu trúc JSON đầu ra để giảm số lần gọi VLM đắt đỏ xuống tối đa 3 ảnh/cuộn.

## 5. Khung đánh giá thực nghiệm RBL (`aiassistant.service.evaluation`)

Phục vụ đo lường định lượng chất lượng 4 nhóm bài toán trên 3 bộ dữ liệu chuẩn (`resources/rbl-benchmarks/`):

| `RblExperimentType` | Dataset | Mục tiêu đánh giá |
|---|---|---|
| `RETRIEVAL` | `retrieval-gold-150.json` | So sánh Hybrid RRF ($k=60$) vs Lexical/Dense đơn lẻ |
| `RAG_QA` | `qa-gold-120.json` | Độ chính xác trích dẫn, từ chối ngoài phạm vi, an toàn hoá chất |
| `LAB_RECSYS` | *(dữ liệu tương tác)* | Đánh giá bộ gợi ý Lab 4 thành phần |
| `SCAN_QC` | `scan-qc-benchmark-300.json` | Độ chính xác & tốc độ của cascade 2 tầng |

Kết quả lưu vào `ai_rbl_evaluation_runs` và `ai_rbl_evaluation_samples`, kèm kiểm định thống kê (`RblStatisticalAnalyzer`).
