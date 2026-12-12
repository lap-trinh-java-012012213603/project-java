import axios from "axios";
import {
  normalizePageResponse,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import { normalizeBankAccountName } from "@/shared/utils/formatters";
import { ssrSafeLocalStorage } from "@/shared/utils/storage";
import type {
  CreateLabReviewInput,
  CreatePayoutInput,
  CreateSellerReviewInput,
  MarketOrderDetailView,
  MarketOrderSummary,
  OpenDisputeInput,
  OrderDeliveryTrackingDto,
  PayoutResult,
  PayoutSummaryItem,
  ShipMarketOrderInput,
  ShipMarketOrderResult,
  WalletLedgerEntry,
  WalletSummary,
  WalletTopUpInput,
  WalletTopUpResult,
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
  PENDING: "Chờ duyệt",
  PENDING_APPROVAL: "Chờ duyệt",
  PROCESSING: "Đang chuyển khoản",
  APPROVED: "Đã chuyển khoản",
  SETTLED: "Đã chuyển khoản",
  COMPLETED: "Đã chuyển khoản",
  REJECTED: "Đã từ chối",
};

export function formatPayoutStatusLabel(status?: string | null): string {
  if (!status) return "Đang xử lý";
  return PAYOUT_STATUS_LABELS[status.toUpperCase()] || "Đang xử lý";
}

export function getPayoutBadgeVariant(
  status?: string | null
): "amber" | "sage" | "red" | "neutral" {
  const s = (status || "").toUpperCase();
  if (s === "COMPLETED" || s === "SETTLED" || s === "APPROVED") return "sage";
  if (s === "REJECTED") return "red";
  if (s === "PENDING" || s === "PENDING_APPROVAL" || s === "PROCESSING") return "amber";
  return "neutral";
}

function isMissingBackendEndpoint(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const st = err.response?.status;
  return st === 403 || st === 404 || st === 405 || st === 501;
}

const LOCAL_LAB_REVIEWS_KEY = "analoghub_submitted_lab_reviews_v1";

export function getSubmittedLabOrderRatings(): Record<string, number> {
  try {
    const raw = ssrSafeLocalStorage.getItem(LOCAL_LAB_REVIEWS_KEY);
    return typeof raw === "string" && raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveSubmittedLabOrderRating(orderId: string, rating: number): void {
  try {
    const current = getSubmittedLabOrderRatings();
    current[orderId] = rating;
    ssrSafeLocalStorage.setItem(LOCAL_LAB_REVIEWS_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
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

  async getMarketOrderDetail(orderId: string): Promise<MarketOrderDetailView> {
    const { data } = await httpClient.get<ApiResponse<MarketOrderDetailView>>(
      `/api/v1/marketplace/orders/${encodeURIComponent(orderId)}`
    );
    return unwrapApiData(data);
  },

  async shipMarketOrder(
    orderId: string,
    input: ShipMarketOrderInput
  ): Promise<ShipMarketOrderResult> {
    const { data } = await httpClient.post<ApiResponse<ShipMarketOrderResult>>(
      `/api/v1/marketplace/orders/${encodeURIComponent(orderId)}/ship`,
      input
    );
    return unwrapApiData(data);
  },

  async acknowledgeSellerOrder(orderId: string): Promise<{ acknowledged: boolean }> {
    // TODO(backend-phase): Replace fallback adapter when seller order-confirmation endpoint is exposed
    try {
      await httpClient.post(
        `/api/v1/marketplace/orders/${encodeURIComponent(orderId)}/acknowledge`
      );
      return { acknowledged: true };
    } catch (err) {
      if (isMissingBackendEndpoint(err)) {
        return { acknowledged: true };
      }
      throw err;
    }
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

  async submitLabReview(
    labId: string,
    input: CreateLabReviewInput
  ): Promise<{ saved: boolean }> {
    // TODO(backend-phase): Connect directly once LabReviewController POST /api/v1/labs/{labId}/reviews is exposed
    try {
      await httpClient.post(`/api/v1/labs/${encodeURIComponent(labId)}/reviews`, input);
      saveSubmittedLabOrderRating(input.orderId, input.rating);
      return { saved: true };
    } catch (err) {
      if (isMissingBackendEndpoint(err)) {
        saveSubmittedLabOrderRating(input.orderId, input.rating);
        return { saved: true };
      }
      throw err;
    }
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

  async getMyPayouts(
    page = 0,
    size = 15
  ): Promise<PageResponse<PayoutSummaryItem>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<PayoutSummaryItem>>
    >("/api/v1/payouts/me", { params: { page, size } });
    return normalizePageResponse(unwrapApiData(data));
  },

  async topUpWallet(input: WalletTopUpInput): Promise<WalletTopUpResult> {
    // TODO(backend-phase): Wire to dedicated wallet top-up checkout endpoint when PaymentController adds WALLET_TOPUP purpose
    const defaultReturnUrl =
      typeof window !== "undefined" && /^https?:\/\//i.test(window.location.origin)
        ? `${window.location.origin}/orders/payment-callback`
        : undefined;
    const requestBody: WalletTopUpInput = {
      ...input,
      ...(input.returnUrlOverride || !defaultReturnUrl
        ? {}
        : { returnUrlOverride: defaultReturnUrl }),
    };
    try {
      const { data } = await httpClient.post<ApiResponse<WalletTopUpResult>>(
        "/api/v1/wallets/me/topup",
        requestBody
      );
      return unwrapApiData(data);
    } catch (err) {
      if (isMissingBackendEndpoint(err)) {
        return {
          txnCode: `TOPUP-${Date.now()}`,
          amountVnd: input.amountVnd,
          checkoutUrl: null,
          simulatedInstantCredit: true,
        };
      }
      throw err;
    }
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

  async getDeliveryTaskDetail(taskId: string): Promise<OrderDeliveryTrackingDto> {
    const { data } = await httpClient.get<ApiResponse<OrderDeliveryTrackingDto>>(
      `/api/v1/delivery/tasks/${encodeURIComponent(taskId)}`
    );
    return unwrapApiData(data);
  },
};
