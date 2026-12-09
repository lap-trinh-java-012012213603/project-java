-- ============================================================================
-- V9: PostgreSQL Darkroom Knowledge Graph (ai_kg_nodes, ai_kg_edges)
--     and Scan QC alert flags on wfl_scan_upload_batches (BE-09)
-- ============================================================================

CREATE TABLE IF NOT EXISTS ai_kg_nodes (
    id            UUID         PRIMARY KEY,
    node_type     VARCHAR(64)  NOT NULL,
    canonical_key VARCHAR(160) NOT NULL UNIQUE,
    label         VARCHAR(255) NOT NULL,
    metadata      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_kg_nodes_canonical_key
    ON ai_kg_nodes (canonical_key);

CREATE INDEX IF NOT EXISTS idx_ai_kg_nodes_type
    ON ai_kg_nodes (node_type);

CREATE TABLE IF NOT EXISTS ai_kg_edges (
    id             UUID          PRIMARY KEY,
    source_node_id UUID          NOT NULL REFERENCES ai_kg_nodes (id) ON DELETE CASCADE,
    target_node_id UUID          NOT NULL REFERENCES ai_kg_nodes (id) ON DELETE CASCADE,
    relation_type  VARCHAR(64)   NOT NULL,
    weight         NUMERIC(5, 3) NOT NULL DEFAULT 1.000,
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uk_ai_kg_edges_src_tgt_rel UNIQUE (source_node_id, target_node_id, relation_type)
);

CREATE INDEX IF NOT EXISTS idx_ai_kg_edges_source_rel
    ON ai_kg_edges (source_node_id, relation_type);

CREATE INDEX IF NOT EXISTS idx_ai_kg_edges_target_rel
    ON ai_kg_edges (target_node_id, relation_type);

ALTER TABLE wfl_scan_upload_batches
    ADD COLUMN IF NOT EXISTS qc_alert_flagged BOOLEAN       NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS qc_alert_reason  TEXT          NULL,
    ADD COLUMN IF NOT EXISTS qc_average_score NUMERIC(5, 2) NULL;
