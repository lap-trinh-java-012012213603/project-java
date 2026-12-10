-- ============================================================================
-- FILE: src/main/resources/db/migration/V8__add_outbox_dead_letters.sql
-- Dead-Letter Queue for exhausted Spring Modulith Transactional Outbox events
-- & WALLET_TOPUP check constraint alignment
-- ============================================================================

CREATE TABLE IF NOT EXISTS outbox_dead_letters (
    id               UUID         PRIMARY KEY,
    publication_id   UUID         NOT NULL UNIQUE,
    event_type       VARCHAR(512) NOT NULL,
    listener_id      VARCHAR(512) NOT NULL,
    serialized_event TEXT         NOT NULL,
    failure_reason   TEXT         NULL,
    retry_count      INT          NOT NULL DEFAULT 0,
    status           VARCHAR(32)  NOT NULL DEFAULT 'DEAD' CHECK (status IN ('DEAD', 'REPLAYED')),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    replayed_at      TIMESTAMPTZ  NULL
);

CREATE INDEX IF NOT EXISTS idx_outbox_dlq_status_created
    ON outbox_dead_letters (status, created_at DESC);

ALTER TABLE pay_transactions
    DROP CONSTRAINT IF EXISTS pay_transactions_payment_purpose_check;

ALTER TABLE pay_transactions
    ADD CONSTRAINT pay_transactions_payment_purpose_check
        CHECK (payment_purpose IN (
            'LAB_ORDER',
            'MARKETPLACE_ORDER',
            'MARKETPLACE_SWAP_DEPOSIT',
            'WORKSHOP_TICKET',
            'WALLET_TOPUP'
        ));

ALTER TABLE pay_wallet_ledger_entries
    DROP CONSTRAINT IF EXISTS pay_wallet_ledger_entries_entry_type_check;

ALTER TABLE pay_wallet_ledger_entries
    ADD CONSTRAINT pay_wallet_ledger_entries_entry_type_check
        CHECK (entry_type IN (
            'ESCROW_IN',
            'ESCROW_RELEASE',
            'PLATFORM_FEE',
            'BLANK_ROLL_REFUND',
            'FULL_REFUND',
            'PAYOUT_LOCK',
            'PAYOUT_SETTLE',
            'WALLET_TOPUP'
        ));
