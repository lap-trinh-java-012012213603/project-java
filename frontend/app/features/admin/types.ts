export interface AdminDashboardKpis {
  monthlyGmvVnd: number;
  gmvGrowthPercent: number;
  activeLabsCount: number;
  escrowHeldVnd: number;
  urgentPendingCount: number;
}

export type ApprovalDecisionCode = "APPROVE" | "REJECT";

export interface RoleApplicationAdminItem {
  applicationId: string;
  moderationTicketId?: string | null;
  applicant: {
    userId: string;
    email: string;
    fullName: string;
    phoneNumber?: string | null;
    currentRoles?: string[];
  };
  requestedRole: string;
  status: string;
  portfolioPayload?: Record<string, unknown> | null;
  submittedAt: string;
  reviewedByAdminId?: string | null;
  reviewNote?: string | null;
  reviewedAt?: string | null;
}

export interface DecideRoleApplicationInput {
  decision: ApprovalDecisionCode;
  reviewNote: string;
}

export interface ProvisionedLabAdminItem {
  labId: string;
  slug?: string;
  name: string;
  ownerUserId?: string;
  status: string;
  fullAddress?: string;
  provinceCode?: string;
  createdAt?: string;
}

export type DisputeResolutionDecisionCode = "REFUND_BUYER" | "RELEASE_SELLER" | "SPLIT";

export interface DisputeEvidenceAdminItem {
  evidenceId: string;
  disputeId: string;
  uploadedByUserId: string;
  partyRole: string;
  mediaS3Key: string;
  presignedViewUrl?: string | null;
  description: string;
  disputeStatusAfterUpload?: string | null;
  uploadedAt: string;
}

export interface DisputeSummaryAdminItem {
  disputeId: string;
  disputeCode: string;
  disputeType: "LAB_ORDER_DISPUTE" | "MARKETPLACE_ORDER_DISPUTE" | string;
  referenceOrderId: string;
  complainantUserId: string;
  respondentUserId: string;
  status: string;
  evidenceCount: number;
  createdAt: string;
  updatedAt?: string | null;
}

export interface DisputeDetailAdminItem {
  disputeId: string;
  disputeCode: string;
  disputeType: "LAB_ORDER_DISPUTE" | "MARKETPLACE_ORDER_DISPUTE" | string;
  referenceOrderId: string;
  orderCode: string;
  status: string;
  claimDescription: string;
  aiScanQcExcerpt?: string | null;
  complainant: {
    userId: string;
    fullName: string;
    email: string;
  };
  respondent: {
    userId: string;
    fullName: string;
    email: string;
  };
  escrowSnapshot: {
    escrowId: string;
    status: string;
    grossAmountVnd: number;
    alreadyRefundedAmountVnd: number;
    disputableRemainingAmountVnd: number;
    commissionFeeVnd: number;
    netPayoutAmountVnd: number;
  };
  evidences: DisputeEvidenceAdminItem[];
  resolution?: {
    refundToBuyerVnd: number;
    releaseToSellerVnd: number;
    resolvedByAdminId?: string | null;
    resolutionNote: string;
    resolvedAt: string;
  } | null;
}

export interface ResolveDisputeInput {
  resolutionDecision: DisputeResolutionDecisionCode;
  refundToBuyerVnd: number;
  releaseToSellerVnd: number;
  waivePlatformCommission?: boolean;
  resolutionNote: string;
}

export type ModerationActionCode =
  | "DISMISS_REPORTS"
  | "HIDE_CONTENT"
  | "HIDE_CONTENT_AND_SUSPEND_USER"
  | "HIDE_CONTENT_AND_BAN_USER"
  | "APPROVE_ARTICLE_FOR_RAG";

export interface ModerationTicketAdminItem {
  ticketId: string;
  targetType: string;
  targetId: string;
  reportedContentSubType?: string | null;
  reportedContentSummary?: {
    title?: string;
    authorUserId?: string;
    authorFullName?: string;
    currentModerationStatus?: string;
  } | null;
  reportCount: number;
  topReasonCodes: string[];
  status: string;
  assignedAdminId?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface ResolveModerationTicketInput {
  moderationAction: ModerationActionCode;
  suspensionDays?: number;
  resolutionNote: string;
  violatorUserId?: string;
}

export interface LedgerReconciliationReport {
  balanced: boolean;
  totalDebitVnd: number;
  totalCreditVnd: number;
  discrepancyVnd: number;
  totalLedgerEntries: number;
  totalJournalGroups: number;
  unbalancedJournalGroupIds: string[];
  systemEscrowBalanceVnd: number;
  systemRevenueBalanceVnd: number;
  totalUserAvailableBalanceVnd: number;
  totalUserLockedBalanceVnd: number;
  pendingPayoutCount: number;
  pendingPayoutAmountVnd: number;
  checkedAt: string;
}

export interface AdminWalletLedgerEntryItem {
  ledgerEntryId: string;
  journalGroupId: string;
  walletId: string;
  walletType: string;
  owner?: {
    userId: string;
    fullName: string;
    email: string;
  } | null;
  paymentTxnId?: string | null;
  entryDirection: string;
  entryType: string;
  amountVnd: number;
  balanceAfterVnd: number;
  referenceType?: string | null;
  referenceId?: string | null;
  createdAt: string;
}

export type PayoutDecisionCode = "APPROVE_COMPLETED" | "REJECT_UNLOCK";

export interface PayoutRequestAdminItem {
  payoutRequestId: string;
  walletId: string;
  walletType: string;
  requester: {
    userId: string;
    fullName: string;
    email: string;
  };
  amountVnd: number;
  bankCode: string;
  bankAccountNo: string;
  bankAccountName: string;
  status: string;
  bankTransferRef?: string | null;
  reviewedByAdminId?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface DecidePayoutInput {
  decision: PayoutDecisionCode;
  bankTransferRef?: string;
  reviewNote: string;
}

export type FeeScopeCode =
  | "LAB_ORDER"
  | "MARKETPLACE_SALE"
  | "MARKETPLACE_SWAP"
  | "WORKSHOP_TICKET";

export interface FeeConfigAdminItem {
  id: string;
  feeScope: FeeScopeCode | string;
  commissionRate: number;
  fixedFeeVnd: number;
  minFeeVnd: number;
  maxFeeVnd: number;
  isActive: boolean;
  updatedAt?: string | null;
}

export type ServiceCategoryGroupCode = "DEVELOPING" | "SCANNING" | "PRINTING";

export interface ServiceCategoryAdminItem {
  id: string;
  code: string;
  name: string;
  categoryGroup: ServiceCategoryGroupCode | string;
  description?: string | null;
  displayOrder: number;
  isActive: boolean;
}

export interface SavePlatformConfigInput {
  labCommissionPercent: number;
  marketEscrowPercent: number;
  enabledGroups: Record<ServiceCategoryGroupCode, boolean>;
  reasonNote: string;
}

export interface AdminManagedUserItem {
  userId: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  roles: string[];
  accountStatus: "ACTIVE" | "SUSPENDED" | "BANNED" | string;
  joinedAt: string;
}

export interface UpdateAdminUserStatusInput {
  targetStatus: "ACTIVE" | "SUSPENDED" | "BANNED";
  reasonNote: string;
}

export interface AdminAuditLogItem {
  auditLogId: string;
  actor?: {
    userId: string;
    email: string;
    fullName: string;
  } | null;
  actionCode: string;
  targetEntityType: string;
  targetEntityId?: string | null;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
}
