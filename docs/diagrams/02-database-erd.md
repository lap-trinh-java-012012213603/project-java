# 02 — Sơ đồ Thực thể Cơ sở Dữ liệu (Database ERD)

Toàn bộ **71 bảng** trong Flyway `V1`–`V4` (`ddl-auto=validate`). Theo quy ước ArchUnit, **chỉ các bảng trong cùng module mới có khóa ngoại SQL (`REFERENCES`)**; tham chiếu xuyên module đều dùng `UUID` không có FK constraint.

## Cụm 1 — Kernel (`common`), `platformconfig` & `iam`

```mermaid
erDiagram
    event_publication {
        UUID id PK
        VARCHAR listener_id
        VARCHAR event_type
        TIMESTAMPTZ publication_date
        TIMESTAMPTZ completion_date
        VARCHAR status
        INT completion_attempts
    }
    shedlock {
        VARCHAR name PK
        TIMESTAMPTZ lock_until
        TIMESTAMPTZ locked_at
        VARCHAR locked_by
    }
    sys_idempotency_keys {
        VARCHAR idempotency_key PK
        UUID user_id
        VARCHAR request_path
        CHAR request_hash
        VARCHAR status
        INT response_status
        TIMESTAMPTZ expires_at
    }
    cfg_system_configurations {
        VARCHAR config_key PK
        TEXT config_value
        VARCHAR value_type
        BIGINT version
    }
    cfg_fee_configurations {
        UUID id PK
        VARCHAR fee_scope
        NUMERIC commission_rate
        NUMERIC fixed_fee_vnd
        BOOLEAN is_active
    }
    cfg_service_categories {
        UUID id PK
        VARCHAR code UK
        VARCHAR name
        VARCHAR category_group
        BOOLEAN is_active
    }

    iam_users {
        UUID id PK
        VARCHAR email UK
        VARCHAR phone_number UK
        VARCHAR full_name
        VARCHAR account_status
        VARCHAR auth_provider
        JSONB style_preferences
        TIMESTAMPTZ deleted_at
    }
    iam_roles {
        UUID id PK
        VARCHAR code UK
        VARCHAR name
    }
    iam_user_roles {
        UUID id PK
        UUID user_id FK
        UUID role_id FK
        TIMESTAMPTZ granted_at
    }
    iam_user_addresses {
        UUID id PK
        UUID user_id FK
        VARCHAR full_address
        VARCHAR province_code
        BOOLEAN is_default
        TIMESTAMPTZ deleted_at
    }
    iam_refresh_tokens {
        UUID id PK
        UUID user_id FK
        UUID token_family_id
        VARCHAR token_hash UK
        TIMESTAMPTZ expires_at
        TIMESTAMPTZ revoked_at
    }
    iam_role_applications {
        UUID id PK
        UUID user_id FK
        VARCHAR requested_role
        JSONB portfolio_payload
        VARCHAR status
        UUID reviewed_by_admin_id
    }

    iam_users ||--o{ iam_user_roles : "has"
    iam_roles ||--o{ iam_user_roles : "assigned"
    iam_users ||--o{ iam_user_addresses : "owns"
    iam_users ||--o{ iam_refresh_tokens : "sessions"
    iam_users ||--o{ iam_role_applications : "submits"
```

*(Kèm bảng `event_publication_archive` cùng cấu trúc `event_publication` cho dữ liệu Outbox đã lưu trữ.)*

---

## Cụm 2 — `filmlab`, `booking`, `labworkflow` & `digitalarchive`

```mermaid
erDiagram
    lab_film_labs {
        UUID id PK
        UUID owner_user_id
        VARCHAR slug UK
        VARCHAR name
        VARCHAR status
        NUMERIC avg_rating
        INT review_count
    }
    lab_members {
        UUID id PK
        UUID lab_id FK
        UUID user_id
        VARCHAR member_role
        BOOLEAN is_active
    }
    lab_service_packages {
        UUID id PK
        UUID lab_id FK
        VARCHAR category_code
        VARCHAR film_format
        VARCHAR process_type
        VARCHAR scan_resolution
        NUMERIC unit_price_vnd
    }
    lab_capacity_rules {
        UUID id PK
        UUID lab_id FK
        VARCHAR process_type
        INT max_daily_rolls
        INT current_queued_rolls
        BOOLEAN is_accepting_orders
    }
    lab_reviews {
        UUID id PK
        UUID lab_id FK
        UUID customer_id
        UUID order_id
        SMALLINT rating
    }
    lab_daily_analytics {
        UUID id PK
        UUID lab_id FK
        DATE metric_date
        INT orders_completed
        NUMERIC gross_revenue_vnd
    }
    lab_film_stock_catalog {
        UUID id PK
        VARCHAR code UK
        VARCHAR brand
        INT iso
        VARCHAR film_format
        VARCHAR process_type
    }

    bkg_lab_orders {
        UUID id PK
        VARCHAR order_code UK
        UUID customer_id
        UUID lab_id
        VARCHAR status
        VARCHAR fulfillment_in
        VARCHAR fulfillment_out
        NUMERIC total_amount_vnd
        TIMESTAMPTZ payment_expires_at
    }
    bkg_lab_order_items {
        UUID id PK
        UUID order_id FK
        UUID service_package_id
        UUID film_stock_id
        INT roll_quantity
        NUMERIC unit_price_snapshot_vnd
    }

    wfl_film_rolls {
        UUID id PK
        UUID order_id
        UUID order_item_id
        UUID lab_id
        UUID customer_id
        VARCHAR roll_code
        VARCHAR status
        BOOLEAN is_blank_roll
        TIMESTAMPTZ sla_deadline_at
    }
    wfl_film_roll_status_logs {
        UUID id PK
        UUID film_roll_id FK
        UUID lab_id
        VARCHAR from_status
        VARCHAR to_status
    }
    wfl_scan_upload_batches {
        UUID id PK
        UUID film_roll_id FK
        UUID lab_id
        VARCHAR status
        INT expected_frame_count
        INT uploaded_frame_count
    }

    arc_albums {
        UUID id PK
        UUID owner_user_id
        VARCHAR title
        VARCHAR visibility
    }
    arc_rolls {
        UUID id PK
        UUID owner_user_id
        UUID album_id FK
        UUID source_film_roll_id
        UUID source_order_id
        UUID source_lab_id
        VARCHAR contact_sheet_s3_key
        TIMESTAMPTZ raw_expires_at
    }
    arc_frames {
        UUID id PK
        UUID archive_roll_id FK
        UUID owner_user_id
        SMALLINT frame_number
        VARCHAR s3_key_original
        VARCHAR s3_key_web
        VARCHAR s3_key_thumb
        VARCHAR qc_status
        NUMERIC qc_overall_score
        BOOLEAN is_favorite
    }

    lab_film_labs ||--o{ lab_members : "staff"
    lab_film_labs ||--o{ lab_service_packages : "offers"
    lab_film_labs ||--o{ lab_capacity_rules : "limits"
    lab_film_labs ||--o{ lab_reviews : "receives"
    lab_film_labs ||--o{ lab_daily_analytics : "metrics"
    bkg_lab_orders ||--o{ bkg_lab_order_items : "contains"
    wfl_film_rolls ||--o{ wfl_film_roll_status_logs : "history"
    wfl_film_rolls ||--o{ wfl_scan_upload_batches : "uploads"
    arc_albums ||--o{ arc_rolls : "groups"
    arc_rolls ||--o{ arc_frames : "frames"
```

---

## Cụm 3 — `payment`, `delivery`, `marketplace` & `messaging`

```mermaid
erDiagram
    pay_wallets {
        UUID id PK
        UUID owner_user_id
        VARCHAR wallet_type
        NUMERIC available_balance_vnd
        NUMERIC locked_balance_vnd
    }
    pay_transactions {
        UUID id PK
        VARCHAR txn_code UK
        UUID payer_user_id
        VARCHAR payment_purpose
        UUID reference_id
        VARCHAR gateway_provider
        NUMERIC amount_vnd
        VARCHAR status
    }
    pay_escrow_holds {
        UUID id PK
        UUID payment_txn_id FK
        VARCHAR reference_type
        UUID reference_id
        NUMERIC gross_amount_vnd
        NUMERIC refunded_amount_vnd
        NUMERIC commission_fee_vnd
        VARCHAR status
        TIMESTAMPTZ auto_release_at
    }
    pay_wallet_ledger_entries {
        UUID id PK
        UUID journal_group_id
        UUID wallet_id FK
        UUID payment_txn_id FK
        VARCHAR entry_direction
        VARCHAR entry_type
        NUMERIC amount_vnd
        NUMERIC balance_after_vnd
    }
    pay_refund_requests {
        UUID id PK
        UUID escrow_id FK
        NUMERIC refund_amount_vnd
        VARCHAR status
    }
    pay_payout_requests {
        UUID id PK
        UUID wallet_id FK
        UUID requester_user_id
        NUMERIC amount_vnd
        VARCHAR status
    }
    pay_webhook_logs {
        UUID id PK
        VARCHAR provider
        VARCHAR event_idempotency_key
        BOOLEAN signature_valid
        VARCHAR processing_status
    }

    dlv_tasks {
        UUID id PK
        VARCHAR reference_type
        UUID reference_id
        VARCHAR direction
        VARCHAR provider
        UUID assigned_driver_user_id
        VARCHAR status
        TIMESTAMPTZ pickup_deadline_at
    }
    dlv_tracking_logs {
        UUID id PK
        UUID delivery_task_id FK
        VARCHAR status
        DOUBLE latitude
        DOUBLE longitude
    }
    dlv_webhook_logs {
        UUID id PK
        VARCHAR provider
        VARCHAR webhook_event_id
        VARCHAR processing_status
    }

    mkt_listings {
        UUID id PK
        UUID seller_user_id
        VARCHAR slug UK
        VARCHAR category
        VARCHAR condition_grade
        NUMERIC price_vnd
        VARCHAR status
    }
    mkt_listing_images {
        UUID id PK
        UUID listing_id FK
        VARCHAR s3_key
        SMALLINT sort_order
    }
    mkt_offers {
        UUID id PK
        UUID listing_id FK
        UUID buyer_user_id
        UUID seller_user_id
        VARCHAR offer_type
        NUMERIC offered_price_vnd
        VARCHAR status
    }
    mkt_orders {
        UUID id PK
        VARCHAR order_code UK
        UUID buyer_user_id
        UUID seller_user_id
        UUID accepted_offer_id FK
        VARCHAR order_type
        NUMERIC total_payable_vnd
        VARCHAR status
    }
    mkt_order_items {
        UUID id PK
        UUID market_order_id FK
        UUID listing_id FK
        NUMERIC agreed_price_vnd
    }
    mkt_seller_reviews {
        UUID id PK
        UUID market_order_id FK
        UUID reviewer_user_id
        UUID seller_user_id
        SMALLINT rating
    }

    msg_conversations {
        UUID id PK
        VARCHAR context_type
        UUID context_reference_id
        TIMESTAMPTZ last_message_at
    }
    msg_participants {
        UUID id PK
        UUID conversation_id FK
        UUID user_id
        INT unread_count
    }
    msg_messages {
        UUID id PK
        UUID conversation_id FK
        UUID sender_user_id
        VARCHAR message_type
        JSONB metadata_payload
    }

    pay_transactions ||--o{ pay_escrow_holds : "backs"
    pay_wallets ||--o{ pay_wallet_ledger_entries : "entries"
    pay_transactions ||--o{ pay_wallet_ledger_entries : "links"
    pay_escrow_holds ||--o{ pay_refund_requests : "refunds"
    pay_wallets ||--o{ pay_payout_requests : "payouts"
    dlv_tasks ||--o{ dlv_tracking_logs : "logs"
    mkt_listings ||--o{ mkt_listing_images : "photos"
    mkt_listings ||--o{ mkt_offers : "offers"
    mkt_offers ||--o{ mkt_orders : "converts"
    mkt_orders ||--o{ mkt_order_items : "items"
    mkt_listings ||--o{ mkt_order_items : "referenced"
    mkt_orders ||--|| mkt_seller_reviews : "reviewed"
    msg_conversations ||--o{ msg_participants : "members"
    msg_conversations ||--o{ msg_messages : "messages"
```

---

## Cụm 4 — `community`, `notification`, `aiassistant` & `admin`

```mermaid
erDiagram
    com_expert_articles {
        UUID id PK
        UUID author_expert_id
        VARCHAR slug UK
        VARCHAR category
        VARCHAR status
        BOOLEAN approved_for_rag
    }
    com_discussion_posts {
        UUID id PK
        UUID author_user_id
        VARCHAR post_type
        UUID attached_archive_frame_id
        UUID accepted_answer_comment_id
        VARCHAR moderation_status
    }
    com_workshops {
        UUID id PK
        UUID organizer_user_id
        VARCHAR workshop_type
        INT max_participants
        NUMERIC ticket_price_vnd
        VARCHAR status
    }
    com_workshop_registrations {
        UUID id PK
        UUID workshop_id FK
        UUID user_id
        VARCHAR status
    }
    com_comments {
        UUID id PK
        VARCHAR target_type
        UUID target_id
        UUID parent_comment_id FK
        UUID author_user_id
    }
    com_reactions {
        UUID id PK
        VARCHAR target_type
        UUID target_id
        UUID user_id
        VARCHAR reaction_type
    }
    com_content_reports {
        UUID id PK
        UUID reporter_user_id
        VARCHAR target_type
        UUID target_id
        VARCHAR status
    }

    ntf_notifications {
        UUID id PK
        UUID recipient_user_id
        UUID source_event_id
        VARCHAR notification_type
        BOOLEAN is_read
    }
    ntf_device_tokens {
        UUID id PK
        UUID user_id
        VARCHAR platform
        BOOLEAN is_active
    }
    ntf_preferences {
        UUID id PK
        UUID user_id
        BOOLEAN in_app_enabled
        BOOLEAN email_enabled
        BOOLEAN push_enabled
    }

    ai_knowledge_chunks {
        UUID id PK
        TEXT chunk_text
        JSONB metadata
        VECTOR embedding
    }
    ai_lab_embeddings {
        UUID id PK
        UUID lab_id
        VECTOR embedding
    }
    ai_listing_embeddings {
        UUID id PK
        UUID listing_id
        VECTOR embedding
    }
    ai_user_lab_interactions {
        UUID id PK
        UUID user_id
        UUID lab_id
        VARCHAR interaction_type
        DECIMAL interaction_score
    }
    ai_chat_sessions {
        UUID id PK
        UUID user_id
        VARCHAR status
    }
    ai_chat_messages {
        UUID id PK
        UUID session_id FK
        VARCHAR sender_role
        INT tokens_used
    }
    ai_scan_qc_reports {
        UUID id PK
        UUID order_id
        DECIMAL qc_score
        JSONB detected_issues
    }
    ai_usage_logs {
        UUID id PK
        UUID user_id
        VARCHAR action
        INT total_tokens
    }
    ai_rbl_evaluation_runs {
        UUID id PK
        VARCHAR model_version
        JSONB metrics
    }
    ai_rbl_evaluation_samples {
        UUID id PK
        UUID run_id FK
        BOOLEAN is_passed
    }

    adm_disputes {
        UUID id PK
        UUID order_id
        UUID reporter_id
        VARCHAR status
    }
    adm_dispute_evidences {
        UUID id PK
        UUID dispute_id FK
        UUID uploader_id
        TEXT file_url
    }
    adm_moderation_tickets {
        UUID id PK
        VARCHAR entity_type
        UUID entity_id
        VARCHAR status
        UUID assigned_admin_id
    }
    adm_audit_logs {
        UUID id PK
        UUID admin_id
        VARCHAR action_type
        VARCHAR target_entity
        UUID target_id
    }

    com_workshops ||--o{ com_workshop_registrations : "tickets"
    com_comments ||--o{ com_comments : "replies"
    ai_chat_sessions ||--o{ ai_chat_messages : "messages"
    ai_rbl_evaluation_runs ||--o{ ai_rbl_evaluation_samples : "samples"
    adm_disputes ||--o{ adm_dispute_evidences : "evidences"
```
