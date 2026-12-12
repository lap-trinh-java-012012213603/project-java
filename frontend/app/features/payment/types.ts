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

export interface PayoutSummaryItem {
  payoutId: string;
  amountVnd: number;
  bankCode: string;
  bankAccountNo: string;
  bankAccountName: string;
  status: string;
  bankTransferRef?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface WalletTopUpInput {
  amountVnd: number;
  gatewayProvider: "VNPAY";
  returnUrlOverride?: string;
}

export interface WalletTopUpResult {
  txnCode: string;
  amountVnd: number;
  checkoutUrl?: string | null;
  simulatedInstantCredit?: boolean;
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
  deliveryTaskId?: string | null;
  externalTrackingId?: string | null;
  createdAt: string;
  isDemo?: boolean;
}

export interface ShipMarketOrderInput {
  pickupAddressId: string;
  packagingVideoOrPhotoKeys: string[];
  sellerPickupNote?: string;
}

export interface ShipMarketOrderResult {
  orderId: string;
  orderCode: string;
  orderStatus: string;
  deliveryTask?: {
    taskId: string;
    direction: string;
    provider: string;
    status: string;
    pickupDeadlineAt?: string | null;
  } | null;
  updatedAt?: string | null;
}

export interface MarketOrderDetailView {
  id?: string;
  orderId?: string;
  orderCode: string;
  status: string;
  totalPayableVnd: number;
  shippingFeeVnd?: number;
  deliveryProvider?: string | null;
  deliveryTaskId?: string | null;
  externalTrackingId?: string | null;
}

export interface OrderDeliveryTrackingDto {
  taskId: string;
  referenceType: string;
  referenceId: string;
  direction: string;
  provider: string;
  externalTrackingId?: string | null;
  assignedDriver?: {
    userId: string;
    fullName: string;
    phoneNumber?: string | null;
    avatarUrl?: string | null;
  } | null;
  pickupContactAddress?: Record<string, unknown> | null;
  dropoffContactAddress?: Record<string, unknown> | null;
  shippingFeeVnd?: number | null;
  status: string;
  proofOfDeliveryPresignedUrl?: string | null;
  pickupDeadlineAt?: string | null;
  latestLiveLocation?: {
    latitude: number;
    longitude: number;
    updatedAt?: string | null;
  } | null;
  trackingLogs?: Array<{
    logId: string;
    status: string;
    latitude?: number | null;
    longitude?: number | null;
    note?: string | null;
    loggedAt: string;
  }>;
}

export interface CreateSellerReviewInput {
  rating: number;
  itemAsDescribed: boolean;
  comment: string;
}

export interface CreateLabReviewInput {
  orderId: string;
  rating: number;
  filmStockUsed?: string;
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
