# 08 — Disputes & Admin Backoffice API

## 1. Khiếu nại Tranh chấp phía Người dùng (`DisputeController` — `/api/v1/disputes`)

Yêu cầu `@PreAuthorize("isAuthenticated()")`.

| Method | Path | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|
| `POST` | `/api/v1/disputes` | **Required** (24h) | 10 / 60s | Mở hồ sơ tranh chấp (201), tự đóng băng Escrow (`FROZEN_BY_DISPUTE`) & đánh dấu đơn `DISPUTED` |
| `POST` | `/api/v1/disputes/{id}/evidences` | **Required** (24h) | 20 / 60s | Nộp bổ sung ảnh/video bằng chứng (201) |

- **`OpenDisputeRequest`:**
  - `disputeType`: `LAB_ORDER_DISPUTE | MARKETPLACE_ORDER_DISPUTE`
  - `referenceOrderId` (`UUID`)
  - `reasonCategory`: `DAMAGED_NEGATIVE | SEVERE_SCAN_DEFECT | SLA_EXTREME_DELAY | ITEM_NOT_AS_DESCRIBED | SHUTTER_METER_DEFECT | COUNTERFEIT_OR_MISSING_ITEM`
  - `claimDescription` (20..3000)
  - `requestedRefundAmountVnd` (`>= 10,000.00`)
  - `initialEvidenceS3Keys?` (tối đa 10 khóa S3)
- **`SubmitDisputeEvidenceRequest`:** `mediaS3Key` (max 300), `description` (10..1500).

---

## 2. Quản trị Backoffice (`/api/v1/admin/**`)

Toàn bộ các controller dưới đây gắn `@PreAuthorize("hasRole('ADMIN')")` (và chặn kép ở `SecurityConfig` cho `/api/v1/admin/**`). Nhiều thao tác ghi kèm bản ghi kiểm toán `@AdminAudited` vào `adm_audit_logs`.

### 2.1. Thẩm định Role & Film Lab (`AdminApprovalController` — `/api/v1/admin/approvals`)

| Method | Path | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|
| `GET` | `/api/v1/admin/approvals/role-applications` | — | 60 / 60s | Danh sách đơn nâng cấp role. Query: `status` (`PENDING\|APPROVED\|REJECTED`, default `PENDING`), `requestedRole?`, `page`, `size` (max 50) |
| `POST` | `/api/v1/admin/approvals/role-applications/{id}/decide` | **Required** (24h) | 30 / 60s | Duyệt/từ chối đơn (`decision`: `APPROVE\|REJECT`, `reviewNote` 10..1000). Nếu duyệt `LAB_OWNER` sẽ tự tạo bản ghi `Lab` |
| `GET` | `/api/v1/admin/approvals/labs` | — | 60 / 60s | Danh sách Film Lab theo trạng thái (`status`, default `PENDING_APPROVAL`) |
| `POST` | `/api/v1/admin/approvals/labs/{labId}/approve` | **Required** (24h) | 30 / 60s | Duyệt mở Lab hoạt động. Body tùy chọn: `{ "reviewNote": "..." }` (5..1000) |

### 2.2. Phân xử Tranh chấp (`AdminDisputeController` — `/api/v1/admin/disputes`)

| Method | Path | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|
| `GET` | `/api/v1/admin/disputes` | — | 60 / 60s | Danh sách hồ sơ tranh chấp. Query: `status?` (`OPENED\|AWAITING_RESPONDENT_EVIDENCE\|UNDER_ADMIN_REVIEW\|RESOLVED_*`), `disputeType?`, `disputeCode?`, `page`, `size` (max 50) |
| `GET` | `/api/v1/admin/disputes/{id}` | — | 60 / 60s | Chi tiết hồ sơ, 2 bên, snapshot Escrow, bằng chứng (`DisputeDetailAdminDto`) |
| `POST` | `/api/v1/admin/disputes/{id}/resolve` | **Required** (24h) | 20 / 60s | Phân xử & tất toán Escrow. Body (`ResolveDisputeRequest`): `resolutionDecision` (`REFUND_BUYER\|RELEASE_SELLER\|SPLIT`), `refundToBuyerVnd` (`>= 0`), `releaseToSellerVnd` (`>= 0`), `waivePlatformCommission?`, `resolutionNote` (20..2000) |

### 2.3. Kiểm duyệt Nội dung (`AdminModerationController` — `/api/v1/admin/moderation/tickets`)

| Method | Path | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|
| `GET` | `/api/v1/admin/moderation/tickets` | — | 60 / 60s | Danh sách ticket báo cáo. Query: `status` (`OPEN`), `targetType?`, `minReportCount` (`1`), `page`, `size` (max 50) |
| `PATCH` | `/api/v1/admin/moderation/tickets/{id}` | **Required** (24h) | 30 / 60s | Xử lý ticket. Body: `moderationAction` (`DISMISS_REPORTS\|HIDE_CONTENT\|HIDE_CONTENT_AND_SUSPEND_USER\|HIDE_CONTENT_AND_BAN_USER\|APPROVE_ARTICLE_FOR_RAG`), `suspensionDays?` (1..365), `resolutionNote` (10..1000) |

### 2.4. Giám sát Tài chính & Chi trả (`AdminPaymentMonitorController` — `/api/v1/admin/payments`)

| Method | Path | Idemp | Rate limit (USER) | Mô tả |
|---|---|---|---|---|
| `GET` | `/api/v1/admin/payments/ledger/reconcile` | — | 30 / 60s | Đối soát tổng `DEBIT` vs `CREDIT` toàn sàn & số dư hệ thống (`LedgerReconciliationReportDto`) |
| `GET` | `/api/v1/admin/payments/ledger` | — | 60 / 60s | Tra cứu sổ cái. Query: `walletId?`, `ownerUserId?`, `journalGroupId?`, `entryDirection?`, `entryType?`, `fromTime?`, `toTime?`, `page`, `size` (max 100) |
| `GET` | `/api/v1/admin/payments/payouts` | — | 60 / 60s | Danh sách yêu cầu rút tiền. Query: `status` (`PENDING_APPROVAL`), `requesterUserId?`, `page`, `size` (max 50) |
| `POST` | `/api/v1/admin/payments/payouts/{id}/decide` | **Required** (24h) | 20 / 60s | Duyệt/từ chối rút tiền. Body: `decision` (`APPROVE_COMPLETED\|REJECT_UNLOCK`), `bankTransferRef?` (5..100), `reviewNote` (5..500) |

### 2.5. Tra cứu Audit Log (`AdminAuditLogController` — `/api/v1/admin/audit-logs`)

| Method | Path | Rate limit (USER) | Query Params → Response |
|---|---|---|---|
| `GET` | `/api/v1/admin/audit-logs` | 60 / 60s | `actorUserId?`, `actionCode?` (max 64), `targetEntityType?` (max 64), `targetEntityId?`, `fromTime?`, `toTime?`, `page` (`0`), `size` (`25`, max 100) → `PageResponse<AdminAuditLogDto>` |
