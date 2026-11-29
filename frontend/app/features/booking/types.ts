export interface CreateLabOrderRequest {
  labId: string;
  fulfillmentIn: "SELF_DROP_OFF" | "PICKUP_DELIVERY";
  fulfillmentOut: "DIGITAL_ONLY" | "SELF_PICKUP_NEGATIVE" | "RETURN_DELIVERY_NEGATIVE";
  negativeHandlingPolicy?: string;
  items: Array<{
    servicePackageId: string;
    filmStockId?: string;
    rollQuantity: number;
    pushPullStops: number;
    specialInstructions?: string;
  }>;
}

export interface LabOrderItemResponse {
  id: string;
  servicePackageId: string;
  filmStockId?: string | null;
  packageNameSnapshot: string;
  filmFormat: string;
  processType: string;
  scanResolution: string;
  rollQuantity: number;
  unitPriceSnapshotVnd: number;
  pushPullStops: number;
  specialInstructions?: string | null;
}

export interface LabOrderResponse {
  id: string;
  orderCode: string;
  customerId: string;
  labId: string;
  status: string;
  fulfillmentIn: string;
  fulfillmentOut: string;
  negativeHandlingPolicy: string;
  totalRolls: number;
  subtotalVnd: number;
  deliveryFeeVnd: number;
  discountVnd: number;
  totalAmountVnd: number;
  estimatedCompletionAt?: string | null;
  paymentExpiresAt?: string | null;
  createdAt?: string | null;
  items: LabOrderItemResponse[];
}

export interface CreateCheckoutRequest {
  paymentPurpose: "LAB_ORDER" | "MARKETPLACE_ORDER" | "MARKETPLACE_SWAP_DEPOSIT" | "WORKSHOP_TICKET";
  referenceId: string;
  referenceCode: string;
  payeeUserId: string;
  amountVnd: number;
  gatewayProvider: "VNPAY" | "INTERNAL_WALLET";
  bankCode?: string;
  returnUrlOverride?: string;
  locale?: "vn" | "en";
}

export interface CheckoutResponse {
  transactionId: string;
  txnCode: string;
  paymentPurpose: string;
  referenceId: string;
  gatewayProvider: "VNPAY" | "INTERNAL_WALLET";
  amountVnd: number;
  status: string;
  checkoutUrl?: string | null;
  expiresAt?: string | null;
  paidAt?: string | null;
}

export interface VnpayIpnResponse {
  RspCode: string;
  Message: string;
}

export interface TransactionEscrowHoldSummary {
  escrowId: string;
  status: string;
  grossAmountVnd: number;
  refundedAmountVnd: number;
  autoReleaseAt?: string | null;
}

export interface TransactionStatusResponse {
  transactionId: string;
  txnCode: string;
  payerUserId: string;
  paymentPurpose: string;
  referenceId: string;
  gatewayProvider: "VNPAY" | "INTERNAL_WALLET";
  gatewayTxnNo?: string | null;
  amountVnd: number;
  status: "INITIATED" | "SUCCEEDED" | "FAILED" | "EXPIRED" | string;
  escrowHold?: TransactionEscrowHoldSummary | null;
  expiresAt?: string | null;
  paidAt?: string | null;
  createdAt?: string | null;
}
