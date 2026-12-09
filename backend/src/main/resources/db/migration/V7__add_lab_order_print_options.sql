-- ============================================================================
-- V7: Photo printing options on bkg_lab_order_items and pickup/return delivery
-- task IDs on bkg_lab_orders (BE-04)
-- ============================================================================

ALTER TABLE bkg_lab_order_items
    ADD COLUMN IF NOT EXISTS print_options JSONB NULL,
    ADD COLUMN IF NOT EXISTS print_fee_vnd NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (print_fee_vnd >= 0);

ALTER TABLE bkg_lab_orders
    ADD COLUMN IF NOT EXISTS pickup_delivery_task_id UUID NULL,
    ADD COLUMN IF NOT EXISTS return_delivery_task_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_bkg_lab_orders_pickup_delivery_task
    ON bkg_lab_orders (pickup_delivery_task_id)
    WHERE pickup_delivery_task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bkg_lab_orders_return_delivery_task
    ON bkg_lab_orders (return_delivery_task_id)
    WHERE return_delivery_task_id IS NOT NULL;
