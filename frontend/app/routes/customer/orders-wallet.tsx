import React, { useMemo, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Camera,
  CheckCircle2,
  Clock,
  Film,
  Images,
  ShieldCheck,
  Star,
  Wallet,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { bookingApi } from "@/features/booking/api/bookingApi";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import {
  DEMO_MARKET_ORDERS,
  DEMO_WALLET_LEDGER,
  DEMO_WALLET_SUMMARY,
  formatDisputeReasonLabel,
  ordersWalletApi,
} from "@/features/payment/api/ordersWalletApi";
import type {
  DisputeReasonCode,
  DisputeTypeCode,
  MarketOrderSummary,
} from "@/features/payment/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Tabs } from "@/shared/components/ui/Tabs";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useLabOrderHistoryStore } from "@/shared/stores/useLabOrderHistoryStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatCountdown72h,
  formatDateTimeVi,
  formatLabOrderStatusLabel,
  formatMarketOrderStatusLabel,
  formatVnd,
  formatWalletEntryLabel,
  normalizeBankAccountName,
} from "@/shared/utils/formatters";

const LAB_STEPS = [
  { key: 1, label: "Đặt lịch" },
  { key: 2, label: "Gửi phim" },
  { key: 3, label: "Tráng hóa chất" },
  { key: 4, label: "Quét ảnh" },
  { key: 5, label: "Trả ảnh vào Kho" },
];

function getLabStepIndex(status?: string | null): number {
  const s = (status || "").toUpperCase();
  if (s === "COMPLETED" || s === "SCAN_DELIVERED" || s === "RETURNING_NEGATIVE") {
    return s === "COMPLETED" ? 5 : 4;
  }
  if (s === "SCANNING" || s === "UPLOADED") return 4;
  if (s === "IN_LAB_PROCESSING" || s === "CHECKED_IN" || s === "DEVELOPING") return 3;
  if (
    s === "PAID_WAITING_FILM" ||
    s === "IN_DELIVERY_TO_LAB" ||
    s === "AWAITING_DROP_OFF" ||
    s === "IN_TRANSIT_TO_LAB" ||
    s === "RECEIVED_AT_LAB"
  ) {
    return 2;
  }
  return 1;
}

function canCancelLabOrder(status?: string | null): boolean {
  const s = (status || "").toUpperCase();
  return (
    s === "PENDING_PAYMENT" ||
    s === "PAID_WAITING_FILM" ||
    s === "CONFIRMED" ||
    s === "AWAITING_DROP_OFF"
  );
}

const BANK_OPTIONS = [
  { value: "VCB", label: "Vietcombank (VCB)" },
  { value: "TCB", label: "Techcombank (TCB)" },
  { value: "MB", label: "MB Bank (MB)" },
  { value: "ACB", label: "ACB" },
  { value: "TPB", label: "TPBank" },
  { value: "BIDV", label: "BIDV" },
  { value: "VPB", label: "VPBank" },
];

const LAB_DISPUTE_REASONS: DisputeReasonCode[] = [
  "DAMAGED_NEGATIVE",
  "SEVERE_SCAN_DEFECT",
  "SLA_EXTREME_DELAY",
];

const MARKET_DISPUTE_REASONS: DisputeReasonCode[] = [
  "ITEM_NOT_AS_DESCRIBED",
  "SHUTTER_METER_DEFECT",
  "COUNTERFEIT_OR_MISSING_ITEM",
];

export default function OrdersAndWalletPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { orders: savedLabOrders, updateOrderStatus } = useLabOrderHistoryStore();

  const [orderTab, setOrderTab] = useState<"lab" | "market">("lab");
  const [marketRole, setMarketRole] = useState<"BUYER" | "SELLER">("BUYER");

  // Cancel Lab Order Modal
  const [cancelTarget, setCancelTarget] = useState<{
    orderId: string;
    orderCode: string;
    isDemo?: boolean;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState(
    "Mình muốn thay đổi gói dịch vụ hoặc thời gian gửi phim."
  );

  // Seller Review Modal
  const [reviewTarget, setReviewTarget] = useState<MarketOrderSummary | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [itemAsDescribed, setItemAsDescribed] = useState(true);
  const [reviewComment, setReviewComment] = useState("");

  // Dispute Modal (Lab or Market)
  const [disputeTarget, setDisputeTarget] = useState<{
    disputeType: DisputeTypeCode;
    orderId: string;
    orderCode: string;
    defaultRefund: number;
    isDemo?: boolean;
  } | null>(null);
  const [disputeReason, setDisputeReason] =
    useState<DisputeReasonCode>("ITEM_NOT_AS_DESCRIBED");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [disputeRefund, setDisputeRefund] = useState("");

  // Payout Modal
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("500000");
  const [bankCode, setBankCode] = useState("VCB");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");

  // Demo interactive market orders state
  const [demoMarketOrders, setDemoMarketOrders] = useState(DEMO_MARKET_ORDERS);

  // Hydrate real lab orders from backend + saved local history
  const myLabOrdersQuery = useQuery({
    queryKey: [...queryKeys.bookings.all, "me"],
    queryFn: bookingApi.getMyOrders,
    enabled: isAuthenticated,
    retry: 1,
  });

  const labsLookupQuery = useQuery({
    queryKey: queryKeys.labs.list({ scope: "orders-lookup" }),
    queryFn: () => filmlabApi.searchLabs({ size: 20 }),
    enabled: isAuthenticated,
    retry: 1,
  });

  const labDetailQueries = useQueries({
    queries: savedLabOrders.slice(0, 10).map((saved) => ({
      queryKey: queryKeys.bookings.order(saved.orderId),
      queryFn: () => bookingApi.getOrder(saved.orderId),
      enabled: isAuthenticated && Boolean(saved.orderId) && myLabOrdersQuery.isError,
      retry: 1,
    })),
  });

  const labOrdersList = useMemo(() => {
    if (!isAuthenticated) {
      return [
        {
          orderId: "demo-lab-order-1",
          orderCode: "LAB-20261128-004",
          labName: "Nắng Film Lab — Quận 1",
          totalRolls: 2,
          totalAmountVnd: 130000,
          status: "IN_LAB_PROCESSING",
          createdAt: new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString(),
          isDemo: true,
        },
      ];
    }

    const labNameMap = new Map<string, string>();
    (labsLookupQuery.data?.items || []).forEach((lab) => {
      labNameMap.set(lab.labId, lab.name);
    });
    savedLabOrders.forEach((saved) => {
      if (saved.labId && saved.labName) {
        labNameMap.set(saved.labId, saved.labName);
      }
    });

    const mergedById = new Map<
      string,
      {
        orderId: string;
        orderCode: string;
        labName: string;
        totalRolls: number;
        totalAmountVnd: number;
        status: string;
        createdAt: string;
        isDemo: boolean;
      }
    >();

    (myLabOrdersQuery.data || []).forEach((srv) => {
      mergedById.set(srv.id, {
        orderId: srv.id,
        orderCode: srv.orderCode,
        labName: labNameMap.get(srv.labId) || "Phòng Lab đối tác AnalogHub",
        totalRolls: srv.totalRolls,
        totalAmountVnd: srv.totalAmountVnd,
        status: srv.status,
        createdAt: srv.createdAt || new Date().toISOString(),
        isDemo: false,
      });
    });

    const detailMap = new Map<string, { status: string; totalAmountVnd: number }>();
    labDetailQueries.forEach((q) => {
      if (q.data) {
        detailMap.set(q.data.id, {
          status: q.data.status,
          totalAmountVnd: q.data.totalAmountVnd,
        });
      }
    });

    savedLabOrders.forEach((item) => {
      if (mergedById.has(item.orderId)) return;
      const live = detailMap.get(item.orderId);
      mergedById.set(item.orderId, {
        orderId: item.orderId,
        orderCode: item.orderCode,
        labName: item.labName || labNameMap.get(item.labId) || "Phòng Lab đối tác AnalogHub",
        totalRolls: item.totalRolls,
        totalAmountVnd: live?.totalAmountVnd ?? item.totalAmountVnd,
        status: live?.status || item.status,
        createdAt: item.createdAt,
        isDemo: false,
      });
    });

    return Array.from(mergedById.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [isAuthenticated, myLabOrdersQuery.data, labsLookupQuery.data, savedLabOrders, labDetailQueries]);

  const marketOrdersQuery = useQuery({
    queryKey: queryKeys.marketplace.orders(marketRole),
    queryFn: () => ordersWalletApi.getMyMarketOrders(marketRole),
    enabled: isAuthenticated && orderTab === "market",
    retry: 1,
  });

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.summary(),
    queryFn: ordersWalletApi.getMyWallet,
    enabled: isAuthenticated,
    retry: 1,
  });

  const ledgerQuery = useQuery({
    queryKey: queryKeys.wallet.ledger({ page: 0, size: 15 }),
    queryFn: () => ordersWalletApi.getMyWalletLedger(0, 15),
    enabled: isAuthenticated,
    retry: 1,
  });

  const isDemoMode = !isAuthenticated || Boolean(walletQuery.isError);
  const wallet = isDemoMode ? DEMO_WALLET_SUMMARY : walletQuery.data || DEMO_WALLET_SUMMARY;
  const ledgerItems = isDemoMode
    ? DEMO_WALLET_LEDGER
    : ledgerQuery.data?.items || [];
  const marketOrders = !isAuthenticated
    ? demoMarketOrders
    : marketOrdersQuery.data?.items || [];

  const cancelLabMutation = useMutation({
    mutationFn: async () => {
      if (!cancelTarget) return;
      if (cancelTarget.isDemo) return;
      await bookingApi.cancelOrder(cancelTarget.orderId, cancelReason.trim());
    },
    onSuccess: () => {
      if (cancelTarget && !cancelTarget.isDemo) {
        updateOrderStatus(cancelTarget.orderId, "CANCELLED");
        queryClient.invalidateQueries({
          queryKey: queryKeys.bookings.order(cancelTarget.orderId),
        });
      }
      setCancelTarget(null);
      notifySuccess("Đã hủy đơn đặt lịch tráng phim");
    },
    onError: (err) => {
      notifyError("Không thể hủy đơn hàng", parseApiError(err));
    },
  });

  const confirmReceivedMutation = useMutation({
    mutationFn: async (order: MarketOrderSummary) => {
      if (order.isDemo) return order;
      await ordersWalletApi.confirmMarketOrderReceived(order.id);
      return order;
    },
    onSuccess: (order) => {
      if (order.isDemo) {
        setDemoMarketOrders((prev) =>
          prev.map((o) => (o.id === order.id ? { ...o, status: "COMPLETED" } : o))
        );
      } else {
        queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.orders(marketRole) });
        queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });
      }
      notifySuccess(
        "Đã xác nhận hài lòng thiết bị",
        "AnalogHub đã hoàn tất đơn hàng và giải ngân cho người bán."
      );
    },
    onError: (err) => {
      notifyError("Chưa thể xác nhận nhận hàng", parseApiError(err));
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!reviewTarget) return;
      if (reviewTarget.isDemo) return;
      await ordersWalletApi.createSellerReview(reviewTarget.id, {
        rating: reviewRating,
        itemAsDescribed,
        comment: reviewComment.trim(),
      });
    },
    onSuccess: () => {
      setReviewTarget(null);
      setReviewComment("");
      notifySuccess("Cảm ơn bạn đã gửi đánh giá cho người bán");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi đánh giá", parseApiError(err));
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async () => {
      if (!disputeTarget) return;
      if (disputeTarget.isDemo) return;
      await ordersWalletApi.openDispute({
        disputeType: disputeTarget.disputeType,
        referenceOrderId: disputeTarget.orderId,
        reasonCategory: disputeReason,
        claimDescription: disputeDesc.trim(),
        requestedRefundAmountVnd: Number(disputeRefund),
      });
    },
    onSuccess: () => {
      if (disputeTarget && !disputeTarget.isDemo) {
        queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.all });
      }
      setDisputeTarget(null);
      setDisputeDesc("");
      notifySuccess(
        "Đã gửi yêu cầu hỗ trợ khiếu nại",
        "Đội ngũ AnalogHub sẽ xem xét và tạm giữ tiền an toàn cho bạn."
      );
    },
    onError: (err) => {
      notifyError("Không thể gửi yêu cầu hỗ trợ", parseApiError(err));
    },
  });

  const payoutMutation = useMutation({
    mutationFn: () =>
      ordersWalletApi.requestPayout({
        amountVnd: Number(payoutAmount),
        bankCode,
        bankAccountNo: bankAccountNo.trim(),
        bankAccountName: bankAccountName.trim(),
      }),
    onSuccess: () => {
      setPayoutOpen(false);
      setBankAccountNo("");
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });
      notifySuccess(
        "Đã tạo yêu cầu rút tiền",
        "Khoản tiền đang được đối soát chuyển về tài khoản ngân hàng của bạn."
      );
    },
    onError: (err) => {
      notifyError("Chưa thể tạo yêu cầu rút tiền", parseApiError(err));
    },
  });

  const openDisputeModalFor = (params: {
    disputeType: DisputeTypeCode;
    orderId: string;
    orderCode: string;
    defaultRefund: number;
    isDemo?: boolean;
  }) => {
    setDisputeTarget(params);
    setDisputeReason(
      params.disputeType === "LAB_ORDER_DISPUTE"
        ? "SEVERE_SCAN_DEFECT"
        : "ITEM_NOT_AS_DESCRIBED"
    );
    setDisputeRefund(String(Math.max(10000, Math.round(params.defaultRefund))));
    setDisputeDesc("");
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Editorial Header */}
      <header className="pb-6 border-b border-border flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-terracotta-cta">
            <Wallet className="w-4 h-4" />
            <span>Theo dõi tiến độ &amp; Tài chính cá nhân</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Đơn hàng &amp; Ví AnalogHub
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary">
            Theo dõi từng công đoạn tráng scan tại buồng tối, thời gian 72h kiểm tra máy và quản lý số dư ví minh bạch.
          </p>
        </div>

        {!isAuthenticated && (
          <Link to={buildLoginRedirectUrl(location.pathname, location.search)}>
            <Button variant="primary" size="sm">
              Đăng nhập để xem đơn thật
            </Button>
          </Link>
        )}
      </header>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (7 cols): Lab Orders + Market Orders */}
        <section className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              value={orderTab}
              onChange={(val) => setOrderTab(val as "lab" | "market")}
              items={[
                { id: "lab", label: "Đơn tráng & scan phim", count: labOrdersList.length },
                { id: "market", label: "Đơn mua / bán máy ảnh", count: marketOrders.length },
              ]}
            />

            {orderTab === "market" && isAuthenticated && (
              <div className="inline-flex rounded-full bg-surface border border-border p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setMarketRole("BUYER")}
                  className={cn(
                    "px-3 py-1 rounded-full font-medium cursor-pointer transition-colors",
                    marketRole === "BUYER"
                      ? "bg-terracotta-cta text-white"
                      : "text-ink-secondary hover:text-ink"
                  )}
                >
                  Đơn tôi mua
                </button>
                <button
                  type="button"
                  onClick={() => setMarketRole("SELLER")}
                  className={cn(
                    "px-3 py-1 rounded-full font-medium cursor-pointer transition-colors",
                    marketRole === "SELLER"
                      ? "bg-terracotta-cta text-white"
                      : "text-ink-secondary hover:text-ink"
                  )}
                >
                  Đơn tôi bán
                </button>
              </div>
            )}
          </div>

          {orderTab === "lab" ? (
            labOrdersList.length === 0 ? (
              <EmptyState
                icon={<Film className="w-5 h-5" />}
                title="Bạn chưa có đơn tráng phim nào"
                description="Chọn phòng Lab gần bạn để gửi cuộn phim và theo dõi từng bước tráng quét ngay tại đây."
                action={
                  <Link to="/labs">
                    <Button variant="primary">Đặt lịch tráng phim</Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-4">
                {labOrdersList.map((order) => {
                  const currentStep = getLabStepIndex(order.status);
                  const isCancelled =
                    order.status?.toUpperCase() === "CANCELLED" ||
                    order.status?.toUpperCase() === "REFUNDED";

                  return (
                    <article
                      key={order.orderId}
                      className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 space-y-4 shadow-[var(--shadow-editorial-sm)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-ink-muted">
                              {order.orderCode}
                            </span>
                            <Badge
                              variant={
                                isCancelled
                                  ? "red"
                                  : currentStep === 5
                                    ? "sage"
                                    : "terracotta"
                              }
                              size="sm"
                            >
                              {formatLabOrderStatusLabel(order.status)}
                            </Badge>
                          </div>
                          <h2 className="font-serif text-lg font-semibold text-ink">
                            {order.labName}
                          </h2>
                          <p className="text-xs text-ink-secondary">
                            {order.totalRolls} cuộn phim · Đặt lúc{" "}
                            {formatDateTimeVi(order.createdAt)}
                          </p>
                        </div>

                        <p className="text-base font-semibold text-terracotta-cta">
                          {formatVnd(order.totalAmountVnd)}
                        </p>
                      </div>

                      {/* 5-Step Progress Indicator */}
                      {!isCancelled && (
                        <div className="grid grid-cols-5 gap-1.5 pt-1">
                          {LAB_STEPS.map((step) => {
                            const reached = currentStep >= step.key;
                            const isCurrent = currentStep === step.key;
                            return (
                              <div key={step.key} className="space-y-1.5">
                                <div
                                  className={cn(
                                    "h-1.5 rounded-full transition-colors",
                                    reached ? "bg-terracotta-cta" : "bg-border"
                                  )}
                                />
                                <p
                                  className={cn(
                                    "text-[11px] leading-tight",
                                    isCurrent
                                      ? "font-semibold text-terracotta-cta"
                                      : reached
                                        ? "text-ink font-medium"
                                        : "text-ink-muted"
                                  )}
                                >
                                  {step.label}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2">
                        {currentStep === 5 && (
                          <Link to="/archive">
                            <Button
                              size="sm"
                              variant="primary"
                              leftIcon={<Images className="w-3.5 h-3.5" />}
                            >
                              Mở Kho ảnh số
                            </Button>
                          </Link>
                        )}

                        {canCancelLabOrder(order.status) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setCancelTarget({
                                orderId: order.orderId,
                                orderCode: order.orderCode,
                                isDemo: order.isDemo,
                              })
                            }
                          >
                            Hủy đơn
                          </Button>
                        )}

                        {!isCancelled && currentStep >= 3 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              openDisputeModalFor({
                                disputeType: "LAB_ORDER_DISPUTE",
                                orderId: order.orderId,
                                orderCode: order.orderCode,
                                defaultRefund: order.totalAmountVnd,
                                isDemo: order.isDemo,
                              })
                            }
                            leftIcon={<AlertTriangle className="w-3.5 h-3.5" />}
                          >
                            Hỗ trợ khiếu nại
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : marketOrdersQuery.isLoading && isAuthenticated ? (
            <div className="space-y-4">
              {[1, 2].map((idx) => (
                <Skeleton key={idx} className="h-40 w-full" />
              ))}
            </div>
          ) : marketOrders.length === 0 ? (
            <EmptyState
              icon={<Camera className="w-5 h-5" />}
              title="Chưa có đơn mua bán máy ảnh nào"
              description="Khám phá Chợ máy ảnh với cơ chế bảo vệ tiền 72 giờ cho người mua."
              action={
                <Link to="/marketplace">
                  <Button variant="primary">Dạo Chợ máy ảnh</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {marketOrders.map((order) => {
                const st = (order.status || "").toUpperCase();
                const isInspecting =
                  st === "DELIVERED_INSPECTING" || st === "DELIVERED";
                const isCompleted = st === "COMPLETED";
                const isBuyer = marketRole === "BUYER";

                return (
                  <article
                    key={order.id}
                    className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 space-y-4 shadow-[var(--shadow-editorial-sm)]"
                  >
                    <div className="flex items-start gap-3.5">
                      {order.primaryItemThumbnailUrl ? (
                        <img
                          src={order.primaryItemThumbnailUrl}
                          alt={order.primaryItemTitle}
                          className="w-16 h-16 rounded-xl object-cover border border-border shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-surface border border-border flex items-center justify-center text-ink-muted shrink-0">
                          <Camera className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-ink-muted">
                            {order.orderCode}
                          </span>
                          <Badge
                            variant={
                              isCompleted
                                ? "sage"
                                : isInspecting
                                  ? "amber"
                                  : "neutral"
                            }
                            size="sm"
                          >
                            {formatMarketOrderStatusLabel(order.status)}
                          </Badge>
                        </div>

                        <h2 className="font-serif text-lg font-semibold text-ink truncate">
                          {order.primaryItemTitle}
                        </h2>
                        <p className="text-xs text-ink-secondary">
                          {isBuyer ? "Người bán" : "Người mua"}:{" "}
                          <strong>{order.counterparty.fullName}</strong> ·{" "}
                          <span className="font-semibold text-terracotta-cta">
                            {formatVnd(order.totalPayableVnd)}
                          </span>
                        </p>
                      </div>
                    </div>

                    {isInspecting && isBuyer && (
                      <div className="rounded-xl bg-amber-bg/70 border border-amber-text/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-text">
                          <Clock className="w-4 h-4 shrink-0" />
                          {formatCountdown72h(order.inspectionDeadlineAt)}
                        </span>
                        <span className="text-ink-secondary">
                          Chụp test máy trước khi bấm xác nhận giải ngân
                        </span>
                      </div>
                    )}

                    <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2">
                      {isInspecting && isBuyer && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            isLoading={confirmReceivedMutation.isPending}
                            onClick={() => confirmReceivedMutation.mutate(order)}
                            leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          >
                            Đã kiểm tra máy, hài lòng
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openDisputeModalFor({
                                disputeType: "MARKETPLACE_ORDER_DISPUTE",
                                orderId: order.id,
                                orderCode: order.orderCode,
                                defaultRefund: order.totalPayableVnd,
                                isDemo: order.isDemo,
                              })
                            }
                            leftIcon={<AlertTriangle className="w-3.5 h-3.5" />}
                          >
                            Gửi yêu cầu hỗ trợ khiếu nại
                          </Button>
                        </>
                      )}

                      {isCompleted && isBuyer && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setReviewTarget(order);
                            setReviewRating(5);
                            setItemAsDescribed(true);
                            setReviewComment("");
                          }}
                          leftIcon={<Star className="w-3.5 h-3.5 text-terracotta-cta" />}
                        >
                          Đánh giá người bán
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN (5 cols): AnalogHub Wallet & Ledger */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5 shadow-[var(--shadow-editorial-sm)]">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <div className="w-9 h-9 rounded-full bg-terracotta-subtle text-terracotta-cta flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-serif text-xl font-semibold text-ink">
                    Ví AnalogHub
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {isDemoMode ? "Số dư minh họa" : "Cập nhật theo thời gian thực"}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  if (!isAuthenticated) {
                    notifyInfo("Vui lòng đăng nhập để rút tiền về ngân hàng");
                    navigate(buildLoginRedirectUrl(location.pathname, location.search));
                    return;
                  }
                  setPayoutOpen(true);
                }}
                leftIcon={<Banknote className="w-4 h-4" />}
              >
                Rút tiền
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-canvas border border-border p-4 space-y-1">
                <p className="text-xs text-ink-muted">Số dư khả dụng</p>
                <p className="text-2xl font-semibold text-ink">
                  {formatVnd(wallet.availableBalanceVnd)}
                </p>
              </div>
              <div className="rounded-xl bg-canvas border border-border p-4 space-y-1">
                <p className="text-xs text-ink-muted">Tiền chờ về ví</p>
                <p className="text-2xl font-semibold text-amber-text">
                  {formatVnd(
                    (wallet.pendingEscrowReceivableVnd || 0) +
                      (wallet.lockedBalanceVnd || 0)
                  )}
                </p>
              </div>
            </div>

            {/* Transaction Ledger in Natural Vietnamese */}
            <div className="space-y-3 pt-2 border-t border-border">
              <h3 className="text-sm font-semibold text-ink">
                Lịch sử giao dịch gần đây
              </h3>

              {ledgerItems.length === 0 ? (
                <p className="text-xs text-ink-muted py-4 text-center">
                  Chưa phát sinh giao dịch nào trên ví của bạn.
                </p>
              ) : (
                <div className="divide-y divide-border/80">
                  {ledgerItems.map((entry) => {
                    const isCredit = entry.entryDirection?.toUpperCase() === "CREDIT";
                    return (
                      <div
                        key={entry.ledgerEntryId}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className={cn(
                              "w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5",
                              isCredit
                                ? "bg-sage-bg text-sage-text"
                                : "bg-brick-bg text-brick-text"
                            )}
                          >
                            {isCredit ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-medium text-ink truncate">
                              {formatWalletEntryLabel(entry.entryType)}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {formatDateTimeVi(entry.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={cn(
                              "text-xs sm:text-sm font-semibold",
                              isCredit ? "text-sage-text" : "text-ink"
                            )}
                          >
                            {isCredit ? "+" : "-"}
                            {formatVnd(entry.amountVnd)}
                          </p>
                          <p className="text-[10px] text-ink-muted">
                            Còn {formatVnd(entry.balanceAfterVnd)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Cancel Lab Order Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Hủy đơn đặt lịch tráng phim?"
        description={
          cancelTarget ? `Đơn hàng ${cancelTarget.orderCode}` : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            cancelLabMutation.mutate();
          }}
          className="space-y-4"
        >
          <Textarea
            label="Lý do hủy đơn"
            required
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCancelTarget(null)}>
              Giữ lại
            </Button>
            <Button type="submit" variant="danger" isLoading={cancelLabMutation.isPending}>
              Xác nhận hủy đơn
            </Button>
          </div>
        </form>
      </Modal>

      {/* Seller Review Modal */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title="Đánh giá người bán thiết bị"
        description={reviewTarget?.primaryItemTitle}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reviewComment.trim().length < 10) {
              notifyError("Vui lòng nhập nhận xét tối thiểu 10 ký tự.");
              return;
            }
            reviewMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Mức độ hài lòng"
            options={[
              { value: "5", label: "5 sao — Tuyệt vời, rất đáng tin cậy" },
              { value: "4", label: "4 sao — Hài lòng" },
              { value: "3", label: "3 sao — Tạm ổn" },
              { value: "2", label: "2 sao — Cần cải thiện" },
              { value: "1", label: "1 sao — Không hài lòng" },
            ]}
            value={String(reviewRating)}
            onChange={(e) => setReviewRating(Number(e.target.value))}
          />

          <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={itemAsDescribed}
              onChange={(e) => setItemAsDescribed(e.target.checked)}
              className="accent-terracotta-cta w-4 h-4"
            />
            <span>Ngoại hình &amp; cơ tốc đúng như mô tả của người bán</span>
          </label>

          <Textarea
            label="Nhận xét chi tiết *"
            required
            rows={3}
            placeholder="Chia sẻ trải nghiệm đóng gói, giao hàng và chất lượng thực tế của máy..."
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setReviewTarget(null)}>
              Đóng
            </Button>
            <Button type="submit" isLoading={reviewMutation.isPending}>
              Gửi đánh giá
            </Button>
          </div>
        </form>
      </Modal>

      {/* Dispute Modal */}
      <Modal
        isOpen={Boolean(disputeTarget)}
        onClose={() => setDisputeTarget(null)}
        title="Gửi yêu cầu hỗ trợ khiếu nại"
        description={
          disputeTarget
            ? `Áp dụng cho đơn ${disputeTarget.orderCode} — Tiền tạm giữ sẽ được bảo vệ đến khi xử lý xong.`
            : undefined
        }
        maxWidth="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (disputeDesc.trim().length < 20) {
              notifyError("Vui lòng mô tả chi tiết sự cố tối thiểu 20 ký tự.");
              return;
            }
            disputeMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Vấn đề bạn gặp phải"
            options={(disputeTarget?.disputeType === "LAB_ORDER_DISPUTE"
              ? LAB_DISPUTE_REASONS
              : MARKET_DISPUTE_REASONS
            ).map((code) => ({
              value: code,
              label: formatDisputeReasonLabel(code),
            }))}
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value as DisputeReasonCode)}
          />

          <Input
            label="Số tiền đề nghị hoàn lại (VNĐ)"
            type="number"
            required
            min={10000}
            value={disputeRefund}
            onChange={(e) => setDisputeRefund(e.target.value)}
          />

          <Textarea
            label="Mô tả cụ thể vấn đề (tối thiểu 20 ký tự) *"
            required
            rows={4}
            placeholder="Ví dụ: Khi test cuộn phim đầu tiên, tốc độ 1/1000s bị kẹt rèm sáng một góc ảnh..."
            value={disputeDesc}
            onChange={(e) => setDisputeDesc(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDisputeTarget(null)}>
              Hủy
            </Button>
            <Button type="submit" variant="danger" isLoading={disputeMutation.isPending}>
              Gửi yêu cầu hỗ trợ
            </Button>
          </div>
        </form>
      </Modal>

      {/* Payout Modal */}
      <Modal
        isOpen={payoutOpen}
        onClose={() => setPayoutOpen(false)}
        title="Rút tiền về tài khoản ngân hàng"
        description={`Số dư khả dụng hiện có: ${formatVnd(wallet.availableBalanceVnd)}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const amount = Number(payoutAmount);
            if (!Number.isFinite(amount) || amount < 100000) {
              notifyError("Số tiền rút tối thiểu là 100.000 ₫.");
              return;
            }
            if (!/^[0-9]{6,25}$/.test(bankAccountNo.replace(/\s+/g, ""))) {
              notifyError("Số tài khoản ngân hàng cần từ 6 đến 25 chữ số.");
              return;
            }
            if (normalizeBankAccountName(bankAccountName).length < 3) {
              notifyError("Vui lòng nhập đầy đủ tên chủ tài khoản.");
              return;
            }
            payoutMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Số tiền muốn rút (VNĐ) *"
            type="number"
            required
            min={100000}
            step={50000}
            value={payoutAmount}
            onChange={(e) => setPayoutAmount(e.target.value)}
          />

          <Select
            label="Ngân hàng nhận *"
            options={BANK_OPTIONS}
            value={bankCode}
            onChange={(e) => setBankCode(e.target.value)}
          />

          <Input
            label="Số tài khoản *"
            required
            placeholder="0123456789"
            value={bankAccountNo}
            onChange={(e) => setBankAccountNo(e.target.value)}
          />

          <Input
            label="Tên chủ tài khoản *"
            required
            placeholder="NGUYEN GIA HUY"
            helperText="Hệ thống tự chuẩn hóa sang chữ in hoa không dấu đúng chuẩn ngân hàng."
            value={bankAccountName}
            onChange={(e) => setBankAccountName(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setPayoutOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" isLoading={payoutMutation.isPending}>
              Xác nhận rút tiền
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
