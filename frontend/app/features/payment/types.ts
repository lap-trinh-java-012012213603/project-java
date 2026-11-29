export interface WalletSummary {
  walletId: string;
  availableBalanceVnd: number;
  lockedBalanceVnd: number;
  totalBalanceVnd: number;
  pendingEscrowReceivableVnd: number;
  currency: string;
  updatedAt?: string | null;
}

export interface WalletLedgerEntry {
  ledgerEntryId: string;
  entryDirection: "CREDIT" | "DEBIT" | string;
  entryType: string;
  amountVnd: number;
  balanceAfterVnd: number;
  referenceType?: string | null;
  createdAt: string;
}

export interface CreatePayoutInput {
  amountVnd: number;
  bankCode: string;
  bankAccountNo: string;
  bankAccountName: string;
}

export interface PayoutResult {
  payoutId: string;
  amountVnd: number;
  bankCode: string;
  bankAccountNo: string;
  bankAccountName: string;
  status: string;
  availableBalanceAfterVnd: number;
  lockedBalanceAfterVnd: number;
  createdAt?: string | null;
}

export interface MarketOrderSummary {
  id: string;
  orderCode: string;
  orderType: string;
  counterparty: {
    userId: string;
    fullName: string;
    avatarUrl?: string | null;
  };
  primaryItemTitle: string;
  primaryItemThumbnailUrl?: string | null;
  totalPayableVnd: number;
  status: string;
  inspectionDeadlineAt?: string | null;
  createdAt: string;
  isDemo?: boolean;
}

export interface CreateSellerReviewInput {
  rating: number;
  itemAsDescribed: boolean;
  comment: string;
}

export type DisputeTypeCode = "LAB_ORDER_DISPUTE" | "MARKETPLACE_ORDER_DISPUTE";

export type DisputeReasonCode =
  | "DAMAGED_NEGATIVE"
  | "SEVERE_SCAN_DEFECT"
  | "SLA_EXTREME_DELAY"
  | "ITEM_NOT_AS_DESCRIBED"
  | "SHUTTER_METER_DEFECT"
  | "COUNTERFEIT_OR_MISSING_ITEM";

export interface OpenDisputeInput {
  disputeType: DisputeTypeCode;
  referenceOrderId: string;
  reasonCategory: DisputeReasonCode;
  claimDescription: string;
  requestedRefundAmountVnd: number;
  initialEvidenceS3Keys?: string[];
}
