import {
  normalizePageResponse,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import { normalizeBankAccountName } from "@/shared/utils/formatters";
import type {
  CreatePayoutInput,
  CreateSellerReviewInput,
  MarketOrderSummary,
  OpenDisputeInput,
  PayoutResult,
  WalletLedgerEntry,
  WalletSummary,
} from "../types";

const DISPUTE_REASON_LABELS: Record<string, string> = {
  DAMAGED_NEGATIVE: "Phim gốc bị xước hoặc hư hại",
  SEVERE_SCAN_DEFECT: "File ảnh scan lỗi màu hoặc sọc nặng",
  SLA_EXTREME_DELAY: "Trễ hẹn trả ảnh quá lâu",
  ITEM_NOT_AS_DESCRIBED: "Ngoại hình hoặc thấu kính không đúng mô tả",
  SHUTTER_METER_DEFECT: "Cơ tốc màn trập hoặc đo sáng gặp lỗi",
  COUNTERFEIT_OR_MISSING_ITEM: "Thiếu phụ kiện hoặc sai thiết bị",
};

export function formatDisputeReasonLabel(code?: string | null): string {
  if (!code) return "Yêu cầu hỗ trợ đơn hàng";
  return DISPUTE_REASON_LABELS[code.toUpperCase()] || "Yêu cầu hỗ trợ đơn hàng";
}

const PAYOUT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Đang chờ đối soát chuyển khoản",
  PROCESSING: "Đang chuyển khoản về ngân hàng",
  SETTLED: "Đã chuyển về ngân hàng thành công",
  COMPLETED: "Đã chuyển về ngân hàng thành công",
  REJECTED: "Yêu cầu rút tiền bị từ chối",
};

export function formatPayoutStatusLabel(status?: string | null): string {
  if (!status) return "Đang xử lý";
  return PAYOUT_STATUS_LABELS[status.toUpperCase()] || "Đang xử lý";
}

export const DEMO_WALLET_SUMMARY: WalletSummary = {
  walletId: "demo-wallet-preview",
  availableBalanceVnd: 1250000,
  lockedBalanceVnd: 0,
  totalBalanceVnd: 1250000,
  pendingEscrowReceivableVnd: 8900000,
  currency: "VND",
};

export const DEMO_WALLET_LEDGER: WalletLedgerEntry[] = [
  {
    ledgerEntryId: "demo-ledger-1",
    entryDirection: "CREDIT",
    entryType: "ESCROW_RELEASE",
    amountVnd: 1250000,
    balanceAfterVnd: 1250000,
    referenceType: "MARKETPLACE_ORDER",
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    ledgerEntryId: "demo-ledger-2",
    entryDirection: "CREDIT",
    entryType: "BLANK_ROLL_REFUND",
    amountVnd: 45000,
    balanceAfterVnd: 45000,
    referenceType: "LAB_ORDER",
    createdAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

export const DEMO_MARKET_ORDERS: MarketOrderSummary[] = [
  {
    id: "demo-mkt-order-1",
    orderCode: "MKT-20261127-018",
    orderType: "PURCHASE",
    counterparty: {
      userId: "demo-seller-minh-quan",
      fullName: "Nguyễn Minh Quân",
      avatarUrl: null,
    },
    primaryItemTitle: "Nikon FM2n Chrome kèm Nikkor 50mm f/1.4 AI-S",
    primaryItemThumbnailUrl:
      "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=400&q=80",
    totalPayableVnd: 8935000,
    status: "DELIVERED_INSPECTING",
    inspectionDeadlineAt: new Date(Date.now() + 54 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    isDemo: true,
  },
];

export const ordersWalletApi = {
  async getMyMarketOrders(
    role: "BUYER" | "SELLER",
    status?: string
  ): Promise<PageResponse<MarketOrderSummary>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<MarketOrderSummary>>
    >("/api/v1/marketplace/orders/me", {
      params: { role, status: status || undefined, page: 0, size: 20 },
    });
    return normalizePageResponse(unwrapApiData(data));
  },

  async confirmMarketOrderReceived(
    orderId: string,
    inspectionNote?: string
  ): Promise<void> {
    await httpClient.post(
      `/api/v1/marketplace/orders/${encodeURIComponent(orderId)}/confirm-received`,
      { inspectionNote: inspectionNote?.trim() || "Kiểm tra máy ổn định, đúng mô tả" }
    );
  },

  async createSellerReview(
    orderId: string,
    input: CreateSellerReviewInput
  ): Promise<void> {
    await httpClient.post(
      `/api/v1/marketplace/orders/${encodeURIComponent(orderId)}/reviews`,
      input
    );
  },

  async getMyWallet(): Promise<WalletSummary> {
    const { data } = await httpClient.get<ApiResponse<WalletSummary>>(
      "/api/v1/wallets/me"
    );
    return unwrapApiData(data);
  },

  async getMyWalletLedger(
    page = 0,
    size = 15
  ): Promise<PageResponse<WalletLedgerEntry>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<WalletLedgerEntry>>
    >("/api/v1/wallets/me/ledger", { params: { page, size } });
    return normalizePageResponse(unwrapApiData(data));
  },

  async requestPayout(input: CreatePayoutInput): Promise<PayoutResult> {
    const payload: CreatePayoutInput = {
      amountVnd: input.amountVnd,
      bankCode: input.bankCode.trim().toUpperCase(),
      bankAccountNo: input.bankAccountNo.replace(/\s+/g, ""),
      bankAccountName: normalizeBankAccountName(input.bankAccountName),
    };
    const { data } = await httpClient.post<ApiResponse<PayoutResult>>(
      "/api/v1/payouts",
      payload
    );
    return unwrapApiData(data);
  },

  async openDispute(input: OpenDisputeInput): Promise<{ id?: string }> {
    const { data } = await httpClient.post<ApiResponse<{ id?: string }>>(
      "/api/v1/disputes",
      input
    );
    return unwrapApiData(data);
  },
};
