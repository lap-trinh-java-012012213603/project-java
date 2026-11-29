-- ==============================================================================
-- V6: ĐỒNG BỘ KÍCH THƯỚC VECTOR PGVECTOR VỀ CHUẨN 768 CHIỀU (OLLAMA NOMIC-EMBED-TEXT)
-- Không sửa đè V4 để bảo toàn Flyway checksum trên các môi trường đã migrate
-- ==============================================================================

DROP INDEX IF EXISTS ai_knowledge_chunks_embedding_idx;
DROP INDEX IF EXISTS ai_lab_embeddings_embedding_idx;
DROP INDEX IF EXISTS ai_listing_embeddings_embedding_idx;

ALTER TABLE ai_knowledge_chunks
    ALTER COLUMN embedding TYPE vector(768) USING NULL;

ALTER TABLE ai_lab_embeddings
    ALTER COLUMN embedding TYPE vector(768) USING NULL;

ALTER TABLE ai_listing_embeddings
    ALTER COLUMN embedding TYPE vector(768) USING NULL;

CREATE INDEX IF NOT EXISTS ai_knowledge_chunks_embedding_idx
    ON ai_knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS ai_lab_embeddings_embedding_idx
    ON ai_lab_embeddings USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS ai_listing_embeddings_embedding_idx
    ON ai_listing_embeddings USING hnsw (embedding vector_cosine_ops);
