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
  CreditCard,
  Film,
  Images,
  PackageCheck,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Star,
  Truck,
  Wallet,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { bookingApi } from "@/features/booking/api/bookingApi";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { InlineAddressPicker } from "@/features/iam/components/InlineAddressPicker";
import {
  formatDisputeReasonLabel,
  formatPayoutStatusLabel,
  getPayoutBadgeVariant,
  getSubmittedLabOrderRatings,
  ordersWalletApi,
} from "@/features/payment/api/ordersWalletApi";
import type {
  DisputeReasonCode,
  DisputeTypeCode,
  MarketOrderDetailView,
  MarketOrderSummary,
} from "@/features/payment/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { RoleGuard } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { ErrorRetryState } from "@/shared/components/ui/ErrorRetryState";
import { Input } from "@/shared/components/ui/Input";
import { InteractiveStarRating } from "@/shared/components/ui/InteractiveStarRating";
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
  { key: 1, label: "Đã đặt" },
  { key: 2, label: "Gửi phim" },
  { key: 3, label: "Đang tráng" },
  { key: 4, label: "Đang scan" },
  { key: 5, label: "Có ảnh" },
];

type OrderStatusChip = "ALL" | "PENDING_PAYMENT" | "PROCESSING" | "COMPLETED" | "CANCELLED";

const STATUS_FILTER_CHIPS: Array<{ id: OrderStatusChip; label: string }> = [
  { id: "ALL", label: "Tất cả" },
  { id: "PENDING_PAYMENT", label: "Chờ thanh toán" },
  { id: "PROCESSING", label: "Đang xử lý" },
  { id: "COMPLETED", label: "Hoàn thành" },
  { id: "CANCELLED", label: "Đã hủy" },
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
    s === "RECEIVED_AT_LAB" ||
    s === "CONFIRMED"
  ) {
    return 2;
  }
  return 1;
}

function classifyOrderStatusBucket(status?: string | null): Exclude<OrderStatusChip, "ALL"> {
  const s = (status || "").toUpperCase();
  if (s === "PENDING_PAYMENT" || s === "AWAITING_PAYMENT") return "PENDING_PAYMENT";
  if (s === "CANCELLED" || s === "REFUNDED" || s === "EXPIRED" || s === "REJECTED") {
    return "CANCELLED";
  }
  if (s === "COMPLETED" || s === "SCAN_DELIVERED") return "COMPLETED";
  return "PROCESSING";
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

function maskAccountDigits(accountNo?: string | null): string {
  if (!accountNo) return "••••";
  const digits = accountNo.replace(/\s+/g, "");
  if (digits.length <= 4) return digits;
  return `•••• ${digits.slice(-4)}`;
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

const TOPUP_PRESETS = [200000, 500000, 1000000, 2000000];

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

interface MergedLabOrderItem {
  orderId: string;
  orderCode: string;
  labId: string;
  labName: string;
  labOwnerUserId?: string;
  totalRolls: number;
  totalAmountVnd: number;
  status: string;
  createdAt: string;
}

function OrdersAndWalletContent() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { orders: savedLabOrders, updateOrderStatus } = useLabOrderHistoryStore();

  const [orderTab, setOrderTab] = useState<"lab" | "market">("lab");
  const [marketRole, setMarketRole] = useState<"BUYER" | "SELLER">("BUYER");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatusChip>("ALL");
  const [walletSubTab, setWalletSubTab] = useState<"ledger" | "payouts">("ledger");

  const [submittedLabRatings, setSubmittedLabRatings] = useState<Record<string, number>>(() =>
    getSubmittedLabOrderRatings()
  );
  const [acknowledgedSellerOrderIds, setAcknowledgedSellerOrderIds] = useState<
    Record<string, boolean>
  >({});

  // Cancel Lab Order Modal
  const [cancelTarget, setCancelTarget] = useState<{
    orderId: string;
    orderCode: string;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState(
    "Mình muốn thay đổi gói dịch vụ hoặc thời gian gửi phim."
  );

  // Seller Review Modal
  const [reviewTarget, setReviewTarget] = useState<MarketOrderSummary | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [itemAsDescribed, setItemAsDescribed] = useState(true);
  const [reviewComment, setReviewComment] = useState("");

  // Lab Review Modal
  const [labReviewTarget, setLabReviewTarget] = useState<MergedLabOrderItem | null>(null);
  const [labReviewRating, setLabReviewRating] = useState(5);
  const [labReviewFilmStock, setLabReviewFilmStock] = useState("Kodak Portra 400");
  const [labReviewComment, setLabReviewComment] = useState("");

  // Seller Ship Order Modal
  const [shipTarget, setShipTarget] = useState<MarketOrderSummary | null>(null);
  const [pickupAddressId, setPickupAddressId] = useState("");
  const [sellerPickupNote, setSellerPickupNote] = useState("");

  // Tracking Detail Modal for Marketplace Seller/Buyer
  const [trackingModalOrder, setTrackingModalOrder] = useState<MarketOrderSummary | null>(null);
  const [trackingDetail, setTrackingDetail] = useState<MarketOrderDetailView | null>(null);
  const [isLoadingTracking, setIsLoadingTracking] = useState(false);

  // Dispute Modal (Lab or Market)
  const [disputeTarget, setDisputeTarget] = useState<{
    disputeType: DisputeTypeCode;
    orderId: string;
    orderCode: string;
    defaultRefund: number;
  } | null>(null);
  const [disputeReason, setDisputeReason] =
    useState<DisputeReasonCode>("ITEM_NOT_AS_DESCRIBED");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [disputeRefund, setDisputeRefund] = useState("");

  // Top-up Modal
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState("500000");

  // Payout Modal
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("500000");
  const [bankCode, setBankCode] = useState("VCB");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");

  const myLabOrdersQuery = useQuery({
    queryKey: [...queryKeys.bookings.all, "me"],
    queryFn: bookingApi.getMyOrders,
    enabled: isAuthenticated,
  });

  const labsLookupQuery = useQuery({
    queryKey: queryKeys.labs.list({ scope: "orders-lookup" }),
    queryFn: () => filmlabApi.searchLabs({ size: 20 }),
    enabled: isAuthenticated,
  });

  const labDetailQueries = useQueries({
    queries: savedLabOrders.slice(0, 10).map((saved) => ({
      queryKey: queryKeys.bookings.order(saved.orderId),
      queryFn: () => bookingApi.getOrder(saved.orderId),
      enabled: isAuthenticated && Boolean(saved.orderId) && myLabOrdersQuery.isError,
    })),
  });

  const labOrdersList = useMemo<MergedLabOrderItem[]>(() => {
    const labNameMap = new Map<string, string>();
    const labOwnerMap = new Map<string, string>();
    (labsLookupQuery.data?.items || []).forEach((lab) => {
      labNameMap.set(lab.labId, lab.name);
    });
    savedLabOrders.forEach((saved) => {
      if (saved.labId && saved.labName) {
        labNameMap.set(saved.labId, saved.labName);
      }
      if (saved.labId && saved.labOwnerUserId) {
        labOwnerMap.set(saved.labId, saved.labOwnerUserId);
      }
    });

    const mergedById = new Map<string, MergedLabOrderItem>();

    (myLabOrdersQuery.data || []).forEach((srv) => {
      mergedById.set(srv.id, {
        orderId: srv.id,
        orderCode: srv.orderCode,
        labId: srv.labId,
        labName: labNameMap.get(srv.labId) || "Phòng Lab đối tác AnalogHub",
        labOwnerUserId: labOwnerMap.get(srv.labId),
        totalRolls: srv.totalRolls,
        totalAmountVnd: srv.totalAmountVnd,
        status: srv.status,
        createdAt: srv.createdAt || new Date().toISOString(),
      });
    });

    const detailMap = new Map<string, { status: string; totalAmountVnd: number; labId: string }>();
    labDetailQueries.forEach((q) => {
      if (q.data) {
        detailMap.set(q.data.id, {
          status: q.data.status,
          totalAmountVnd: q.data.totalAmountVnd,
          labId: q.data.labId,
        });
      }
    });

    savedLabOrders.forEach((item) => {
      if (mergedById.has(item.orderId)) return;
      const live = detailMap.get(item.orderId);
      mergedById.set(item.orderId, {
        orderId: item.orderId,
        orderCode: item.orderCode,
        labId: live?.labId || item.labId,
        labName: item.labName || labNameMap.get(item.labId) || "Phòng Lab đối tác AnalogHub",
        labOwnerUserId: item.labOwnerUserId || labOwnerMap.get(item.labId),
        totalRolls: item.totalRolls,
        totalAmountVnd: live?.totalAmountVnd ?? item.totalAmountVnd,
        status: live?.status || item.status,
        createdAt: item.createdAt,
      });
    });

    return Array.from(mergedById.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [myLabOrdersQuery.data, labsLookupQuery.data, savedLabOrders, labDetailQueries]);

  const marketOrdersQuery = useQuery({
    queryKey: queryKeys.marketplace.orders(marketRole),
    queryFn: () => ordersWalletApi.getMyMarketOrders(marketRole),
    enabled: isAuthenticated && orderTab === "market",
  });

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.summary(),
    queryFn: ordersWalletApi.getMyWallet,
    enabled: isAuthenticated,
  });

  const ledgerQuery = useQuery({
    queryKey: queryKeys.wallet.ledger({ page: 0, size: 15 }),
    queryFn: () => ordersWalletApi.getMyWalletLedger(0, 15),
    enabled: isAuthenticated,
  });

  const payoutsQuery = useQuery({
    queryKey: queryKeys.wallet.payouts(),
    queryFn: () => ordersWalletApi.getMyPayouts(0, 15),
    enabled: isAuthenticated && walletSubTab === "payouts",
  });

  const marketOrders = marketOrdersQuery.data?.items || [];

  const filteredLabOrders = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    return labOrdersList.filter((order) => {
      if (statusFilter !== "ALL" && classifyOrderStatusBucket(order.status) !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        order.labName.toLowerCase().includes(q)
      );
    });
  }, [labOrdersList, searchKeyword, statusFilter]);

  const filteredMarketOrders = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    return marketOrders.filter((order) => {
      if (statusFilter !== "ALL" && classifyOrderStatusBucket(order.status) !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        order.primaryItemTitle.toLowerCase().includes(q) ||
        order.counterparty.fullName.toLowerCase().includes(q)
      );
    });
  }, [marketOrders, searchKeyword, statusFilter]);

  const activeProcessingLabCount = useMemo(
    () =>
      labOrdersList.filter((item) => classifyOrderStatusBucket(item.status) === "PROCESSING")
        .length,
    [labOrdersList]
  );

  const continuePaymentMutation = useMutation({
    mutationFn: async (order: MergedLabOrderItem) => {
      if (!order.labOwnerUserId) {
        navigate(`/orders/${encodeURIComponent(order.orderId)}`);
        return null;
      }
      return bookingApi.createCheckout({
        paymentPurpose: "LAB_ORDER",
        referenceId: order.orderId,
        referenceCode: order.orderCode,
        payeeUserId: order.labOwnerUserId,
        amountVnd: order.totalAmountVnd,
        gatewayProvider: "VNPAY",
        locale: "vn",
      });
    },
    onSuccess: (checkout) => {
      if (checkout?.checkoutUrl && typeof window !== "undefined") {
        notifySuccess("Đang chuyển sang cổng thanh toán VNPay...");
        window.location.assign(checkout.checkoutUrl);
      }
    },
    onError: (err, order) => {
      notifyInfo("Mở trang chi tiết đơn để tiếp tục thanh toán", parseApiError(err));
      navigate(`/orders/${encodeURIComponent(order.orderId)}`);
    },
  });

  const cancelLabMutation = useMutation({
    mutationFn: async () => {
      if (!cancelTarget) return;
      await bookingApi.cancelOrder(cancelTarget.orderId, cancelReason.trim());
    },
    onSuccess: () => {
      if (cancelTarget) {
        updateOrderStatus(cancelTarget.orderId, "CANCELLED");
        void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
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
      await ordersWalletApi.confirmMarketOrderReceived(order.id);
      return order;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.orders(marketRole) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });
      notifySuccess(
        "Đã xác nhận hài lòng thiết bị",
        "AnalogHub đã hoàn tất đơn hàng và giải ngân cho người bán."
      );
    },
    onError: (err) => {
      notifyError("Chưa thể xác nhận nhận hàng", parseApiError(err));
    },
  });

  const sellerAcknowledgeMutation = useMutation({
    mutationFn: (order: MarketOrderSummary) => ordersWalletApi.acknowledgeSellerOrder(order.id),
    onSuccess: (_, order) => {
      setAcknowledgedSellerOrderIds((prev) => ({ ...prev, [order.id]: true }));
      void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.orders("SELLER") });
      notifySuccess(
        "Đã xác nhận tiếp nhận đơn hàng",
        "Hãy đóng gói chống sốc kỹ và bấm 'Gọi Shipper lấy hàng' khi sẵn sàng."
      );
    },
    onError: (err) => {
      notifyError("Không thể xác nhận đơn bán", parseApiError(err));
    },
  });

  const sellerShipMutation = useMutation({
    mutationFn: async () => {
      if (!shipTarget) return null;
      return ordersWalletApi.shipMarketOrder(shipTarget.id, {
        pickupAddressId,
        packagingVideoOrPhotoKeys: [`protected/orders/${shipTarget.orderCode}/package-proof.jpg`],
        sellerPickupNote: sellerPickupNote.trim() || undefined,
      });
    },
    onSuccess: () => {
      setShipTarget(null);
      setSellerPickupNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.orders("SELLER") });
      notifySuccess(
        "Đã tạo vận đơn & gọi Shipper lấy hàng",
        "Đối tác giao nhận sẽ sớm liên hệ theo địa chỉ lấy máy của bạn."
      );
    },
    onError: (err) => {
      notifyError("Không thể gọi Shipper lấy hàng", parseApiError(err));
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!reviewTarget) return;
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

  const labReviewMutation = useMutation({
    mutationFn: async () => {
      if (!labReviewTarget) return;
      await ordersWalletApi.submitLabReview(labReviewTarget.labId, {
        orderId: labReviewTarget.orderId,
        rating: labReviewRating,
        filmStockUsed: labReviewFilmStock.trim() || undefined,
        comment: labReviewComment.trim(),
      });
    },
    onSuccess: () => {
      if (labReviewTarget) {
        setSubmittedLabRatings((prev) => ({
          ...prev,
          [labReviewTarget.orderId]: labReviewRating,
        }));
      }
      setLabReviewTarget(null);
      setLabReviewComment("");
      notifySuccess("Cảm ơn bạn đã đánh giá chất lượng Phòng Lab");
    },
    onError: (err) => {
      notifyError("Không thể gửi đánh giá Phòng Lab", parseApiError(err));
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async () => {
      if (!disputeTarget) return;
      await ordersWalletApi.openDispute({
        disputeType: disputeTarget.disputeType,
        referenceOrderId: disputeTarget.orderId,
        reasonCategory: disputeReason,
        claimDescription: disputeDesc.trim(),
        requestedRefundAmountVnd: Number(disputeRefund),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.all });
      setDisputeTarget(null);
      setDisputeDesc("");
      notifySuccess(
        "Đã gửi yêu cầu hỗ trợ khiếu nại",
        "Đội ngũ AnalogHub sẽ xem xét và tạm giữ tiền bảo chứng an toàn cho bạn."
      );
    },
    onError: (err) => {
      notifyError("Không thể gửi yêu cầu hỗ trợ", parseApiError(err));
    },
  });

  const topUpMutation = useMutation({
    mutationFn: () =>
      ordersWalletApi.topUpWallet({
        amountVnd: Number(topUpAmount),
        gatewayProvider: "VNPAY",
      }),
    onSuccess: (res) => {
      setTopUpOpen(false);
      if (res.checkoutUrl && typeof window !== "undefined") {
        window.location.assign(res.checkoutUrl);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });
      notifySuccess(
        "Đã khởi tạo lệnh nạp tiền vào Ví AnalogHub",
        `Mã tham chiếu ${res.txnCode} · Số tiền ${formatVnd(res.amountVnd)}`
      );
    },
    onError: (err) => {
      notifyError("Không thể tạo giao dịch nạp ví", parseApiError(err));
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
      setWalletSubTab("payouts");
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.all });
      notifySuccess(
        "Đã tạo yêu cầu rút tiền",
        "Khoản tiền đang được đối soát chuyển về tài khoản ngân hàng của bạn."
      );
    },
    onError: (err) => {
      notifyError("Chưa thể tạo yêu cầu rút tiền", parseApiError(err));
    },
  });

  const handleOpenTrackingModal = async (order: MarketOrderSummary) => {
    setTrackingModalOrder(order);
    setTrackingDetail(null);
    setIsLoadingTracking(true);
    try {
      const detail = await ordersWalletApi.getMarketOrderDetail(order.id);
      setTrackingDetail(detail);
    } catch {
      setTrackingDetail(null);
    } finally {
      setIsLoadingTracking(false);
    }
  };

  const openDisputeModalFor = (params: {
    disputeType: DisputeTypeCode;
    orderId: string;
    orderCode: string;
    defaultRefund: number;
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

  const ledgerItems = ledgerQuery.data?.items || [];
  const payoutItems = payoutsQuery.data?.items || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Editorial Header */}
      <header className="pb-6 border-b border-border space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-terracotta-cta">
              <Wallet className="w-4 h-4" />
              <span>Tài khoản cá nhân / Đơn hàng &amp; Ví</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
              Đơn hàng &amp; Ví của tôi
            </h1>
            <p className="text-sm sm:text-base text-ink-secondary max-w-2xl">
              Theo dõi tiến trình tráng scan cuộn phim, mã QR gửi phim tại quầy, quản lý đơn mua bán thiết bị 72h và số dư ví minh bạch.
            </p>
          </div>

          {activeProcessingLabCount > 0 && (
            <div className="inline-flex items-center gap-2.5 self-start md:self-auto bg-surface border border-border px-3.5 py-2 rounded-full">
              <span className="w-2.5 h-2.5 rounded-full bg-terracotta-cta animate-pulse" />
              <span className="text-xs font-medium text-ink">
                {activeProcessingLabCount} đơn tráng đang xử lý tại Phòng Lab
              </span>
            </div>
          )}
        </div>

        {/* Search + Status Filter Chips */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="w-full md:max-w-md">
            <Input
              placeholder="Tìm theo mã đơn, tên Lab hoặc tên máy..."
              leftIcon={<Search className="w-4 h-4" />}
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {STATUS_FILTER_CHIPS.map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer",
                    active
                      ? "bg-terracotta-cta text-white shadow-[var(--shadow-editorial-sm)]"
                      : "bg-pill border border-border text-ink-secondary hover:text-ink"
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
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
                { id: "lab", label: "Đơn tráng & scan phim", count: filteredLabOrders.length },
                { id: "market", label: "Đơn mua / bán máy ảnh", count: filteredMarketOrders.length },
              ]}
            />

            {orderTab === "market" && (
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
            myLabOrdersQuery.isLoading && savedLabOrders.length === 0 ? (
              <div className="space-y-4">
                {[1, 2].map((idx) => (
                  <Skeleton key={idx} className="h-44 w-full" />
                ))}
              </div>
            ) : myLabOrdersQuery.isError && savedLabOrders.length === 0 ? (
              <ErrorRetryState
                title="Không thể tải danh sách đơn tráng phim"
                description="Máy chủ đơn hàng đang tạm thời gián đoạn. Vui lòng thử tải lại."
                isRetrying={myLabOrdersQuery.isFetching}
                onRetry={() => void myLabOrdersQuery.refetch()}
              />
            ) : filteredLabOrders.length === 0 ? (
              <EmptyState
                icon={<Film className="w-5 h-5" />}
                title={
                  labOrdersList.length === 0
                    ? "Bạn chưa có đơn tráng phim nào"
                    : "Không tìm thấy đơn tráng phim phù hợp"
                }
                description={
                  labOrdersList.length === 0
                    ? "Chọn phòng Lab gần bạn để gửi cuộn phim và theo dõi từng bước tráng quét ngay tại đây."
                    : "Hãy thử đổi từ khóa tìm kiếm hoặc chọn bộ lọc trạng thái 'Tất cả'."
                }
                action={
                  labOrdersList.length === 0 ? (
                    <Link to="/labs">
                      <Button variant="primary">Đặt lịch tráng phim</Button>
                    </Link>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearchKeyword("");
                        setStatusFilter("ALL");
                      }}
                    >
                      Xóa bộ lọc
                    </Button>
                  )
                }
              />
            ) : (
              <div className="space-y-4">
                {filteredLabOrders.map((order) => {
                  const statusUpper = (order.status || "").toUpperCase();
                  const currentStep = getLabStepIndex(order.status);
                  const isPendingPayment = statusUpper === "PENDING_PAYMENT";
                  const isCancelled =
                    statusUpper === "CANCELLED" || statusUpper === "REFUNDED";
                  const isCompleted =
                    statusUpper === "COMPLETED" || statusUpper === "SCAN_DELIVERED";
                  const isActiveProcessing = !isPendingPayment && !isCancelled && !isCompleted;
                  const savedRating = submittedLabRatings[order.orderId];

                  return (
                    <article
                      key={order.orderId}
                      className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 space-y-4 shadow-[var(--shadow-editorial-sm)] hover:border-border-strong transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/orders/${encodeURIComponent(order.orderId)}`}
                              className="font-mono text-xs font-semibold text-ink-muted hover:text-terracotta-cta transition-colors"
                            >
                              {order.orderCode}
                            </Link>
                            <Badge
                              variant={
                                isCancelled
                                  ? "red"
                                  : isPendingPayment
                                    ? "amber"
                                    : isCompleted
                                      ? "sage"
                                      : "terracotta"
                              }
                              size="sm"
                            >
                              {formatLabOrderStatusLabel(order.status)}
                            </Badge>
                          </div>
                          <Link
                            to={`/orders/${encodeURIComponent(order.orderId)}`}
                            className="block font-serif text-lg font-semibold text-ink hover:text-terracotta-cta transition-colors"
                          >
                            {order.labName}
                          </Link>
                          <p className="text-xs text-ink-secondary">
                            {order.totalRolls} cuộn phim · Đặt lúc{" "}
                            {formatDateTimeVi(order.createdAt)}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-base font-semibold text-terracotta-cta">
                            {formatVnd(order.totalAmountVnd)}
                          </p>
                          <span className="text-[11px] text-ink-muted">
                            {isPendingPayment ? "Chưa thanh toán" : "Đã bảo chứng"}
                          </span>
                        </div>
                      </div>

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

                      <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                        <Link
                          to={`/orders/${encodeURIComponent(order.orderId)}`}
                          className="text-xs font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
                        >
                          Xem chi tiết đơn &rarr;
                        </Link>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {isPendingPayment && (
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              isLoading={continuePaymentMutation.isPending}
                              leftIcon={<CreditCard className="w-3.5 h-3.5" />}
                              onClick={() => continuePaymentMutation.mutate(order)}
                            >
                              Thanh toán tiếp
                            </Button>
                          )}

                          {isActiveProcessing && (
                            <>
                              <Link
                                to={`/orders/${encodeURIComponent(order.orderId)}#tracking`}
                              >
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  leftIcon={<Truck className="w-3.5 h-3.5" />}
                                >
                                  Theo dõi vận đơn
                                </Button>
                              </Link>
                              <Link to={`/orders/${encodeURIComponent(order.orderId)}`}>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="primary"
                                  leftIcon={<QrCode className="w-3.5 h-3.5" />}
                                >
                                  Xem chi tiết &amp; Mã QR gửi phim
                                </Button>
                              </Link>
                            </>
                          )}

                          {isCompleted && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                leftIcon={<Star className="w-3.5 h-3.5 text-terracotta-cta" />}
                                onClick={() => {
                                  setLabReviewTarget(order);
                                  setLabReviewRating(savedRating || 5);
                                  setLabReviewComment("");
                                }}
                              >
                                {savedRating
                                  ? `Đã đánh giá (${savedRating}★)`
                                  : "Đánh giá Phòng Lab"}
                              </Button>
                              <Link to="/archive">
                                <Button
                                  size="sm"
                                  variant="primary"
                                  leftIcon={<Images className="w-3.5 h-3.5" />}
                                >
                                  Mở Kho ảnh số
                                </Button>
                              </Link>
                            </>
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
                                })
                              }
                              leftIcon={<AlertTriangle className="w-3.5 h-3.5" />}
                            >
                              Hỗ trợ khiếu nại
                            </Button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : marketOrdersQuery.isLoading ? (
            <div className="space-y-4">
              {[1, 2].map((idx) => (
                <Skeleton key={idx} className="h-40 w-full" />
              ))}
            </div>
          ) : marketOrdersQuery.isError ? (
            <ErrorRetryState
              title="Không thể tải danh sách đơn Chợ máy ảnh"
              description="Kết nối đến phân hệ đơn hàng C2C đang gián đoạn. Vui lòng thử tải lại."
              isRetrying={marketOrdersQuery.isFetching}
              onRetry={() => void marketOrdersQuery.refetch()}
            />
          ) : filteredMarketOrders.length === 0 ? (
            <EmptyState
              icon={<Camera className="w-5 h-5" />}
              title={
                marketOrders.length === 0
                  ? marketRole === "SELLER"
                    ? "Bạn chưa có đơn bán thiết bị nào"
                    : "Chưa có đơn mua máy ảnh nào"
                  : "Không tìm thấy đơn phù hợp bộ lọc"
              }
              description="Khám phá Chợ máy ảnh với cơ chế bảo vệ tiền 72 giờ cho người mua và giải ngân tự động cho người bán."
              action={
                <Link to="/marketplace">
                  <Button variant="primary">Dạo Chợ máy ảnh</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {filteredMarketOrders.map((order) => {
                const st = (order.status || "").toUpperCase();
                const isInspecting =
                  st === "DELIVERED_INSPECTING" || st === "DELIVERED";
                const isCompleted = st === "COMPLETED";
                const isAwaitingShip =
                  st === "ESCROW_HELD_AWAITING_SHIP" ||
                  st === "PAID_ESCROW" ||
                  st === "PAID";
                const isInTransit =
                  st === "SHIPPING" ||
                  st === "IN_TRANSIT" ||
                  st === "PICKUP_SCHEDULED";
                const isBuyer = marketRole === "BUYER";
                const isSellerAcknowledged = Boolean(acknowledgedSellerOrderIds[order.id]);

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
                                : isInspecting || isAwaitingShip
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

                    {!isBuyer && isAwaitingShip && (
                      <div className="rounded-xl bg-surface border border-border p-3 text-xs text-ink-secondary flex items-center justify-between gap-2">
                        <span>
                          Người mua đã thanh toán vào tài khoản bảo chứng 72h. Hãy chuẩn bị đóng gói máy.
                        </span>
                        {isSellerAcknowledged && (
                          <Badge variant="sage" size="sm">
                            Đã xác nhận đơn
                          </Badge>
                        )}
                      </div>
                    )}

                    <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2">
                      {!isBuyer && (
                        <>
                          {isAwaitingShip && !isSellerAcknowledged && (
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              isLoading={sellerAcknowledgeMutation.isPending}
                              leftIcon={<PackageCheck className="w-3.5 h-3.5" />}
                              onClick={() => sellerAcknowledgeMutation.mutate(order)}
                            >
                              Xác nhận đơn
                            </Button>
                          )}

                          {isAwaitingShip && (
                            <Button
                              type="button"
                              size="sm"
                              variant={isSellerAcknowledged ? "primary" : "outline"}
                              leftIcon={<Truck className="w-3.5 h-3.5" />}
                              onClick={() => {
                                setShipTarget(order);
                                setSellerPickupNote("");
                              }}
                            >
                              Gọi Shipper lấy hàng
                            </Button>
                          )}

                          {(isInTransit || isInspecting || isCompleted || isAwaitingShip) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void handleOpenTrackingModal(order)}
                            >
                              Xem mã vận đơn
                            </Button>
                          )}
                        </>
                      )}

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

        {/* RIGHT COLUMN (5 cols): AnalogHub Wallet, Top-up/Payout & Payout Requests */}
        <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          {walletQuery.isLoading ? (
            <Skeleton className="h-80 w-full" />
          ) : walletQuery.isError || !walletQuery.data ? (
            <ErrorRetryState
              title="Không thể tải số dư Ví AnalogHub"
              description="Để đảm bảo an toàn tài chính, hệ thống không hiển thị số dư ước tính khi kết nối gián đoạn. Vui lòng thử tải lại."
              isRetrying={walletQuery.isFetching}
              onRetry={() => {
                void walletQuery.refetch();
                void ledgerQuery.refetch();
                if (walletSubTab === "payouts") {
                  void payoutsQuery.refetch();
                }
              }}
            />
          ) : (
            <div className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5 shadow-[var(--shadow-editorial-sm)]">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-terracotta-subtle text-terracotta-cta flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-ink">
                      Ví AnalogHub
                    </h2>
                    <p className="text-xs text-ink-muted">Cập nhật theo thời gian thực</p>
                  </div>
                </div>
                <Badge variant="sage" size="sm">
                  Đã xác thực
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-canvas border border-border p-4 space-y-1">
                  <p className="text-xs text-ink-muted">Số dư khả dụng</p>
                  <p className="text-2xl font-semibold text-ink">
                    {formatVnd(walletQuery.data.availableBalanceVnd)}
                  </p>
                </div>
                <div className="rounded-xl bg-canvas border border-border p-4 space-y-1">
                  <p className="text-xs text-ink-muted">Đang tạm giữ bảo chứng</p>
                  <p className="text-2xl font-semibold text-amber-text">
                    {formatVnd(
                      (walletQuery.data.pendingEscrowReceivableVnd || 0) +
                        (walletQuery.data.lockedBalanceVnd || 0)
                    )}
                  </p>
                </div>
              </div>

              {/* Side-by-side Top-up & Withdraw Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  leftIcon={<Plus className="w-4 h-4" />}
                  onClick={() => setTopUpOpen(true)}
                >
                  Nạp tiền vào ví
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  leftIcon={<Banknote className="w-4 h-4" />}
                  onClick={() => setPayoutOpen(true)}
                >
                  Rút tiền
                </Button>
              </div>

              {/* Sub-tabs: Biến động số dư | Lệnh rút tiền */}
              <div className="space-y-3 pt-3 border-t border-border">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-pill border border-border">
                  <button
                    type="button"
                    onClick={() => setWalletSubTab("ledger")}
                    className={cn(
                      "py-1.5 px-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer",
                      walletSubTab === "ledger"
                        ? "bg-canvas text-ink font-semibold shadow-[var(--shadow-editorial-sm)]"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    Biến động số dư
                  </button>
                  <button
                    type="button"
                    onClick={() => setWalletSubTab("payouts")}
                    className={cn(
                      "py-1.5 px-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer",
                      walletSubTab === "payouts"
                        ? "bg-canvas text-ink font-semibold shadow-[var(--shadow-editorial-sm)]"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    Lệnh rút tiền
                  </button>
                </div>

                {walletSubTab === "ledger" ? (
                  ledgerQuery.isLoading ? (
                    <Skeleton className="h-28 w-full" />
                  ) : ledgerQuery.isError ? (
                    <ErrorRetryState
                      title="Chưa tải được lịch sử giao dịch"
                      description="Vui lòng bấm thử tải lại."
                      isRetrying={ledgerQuery.isFetching}
                      onRetry={() => void ledgerQuery.refetch()}
                    />
                  ) : ledgerItems.length === 0 ? (
                    <p className="text-xs text-ink-muted py-5 text-center">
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
                  )
                ) : payoutsQuery.isLoading ? (
                  <Skeleton className="h-28 w-full" />
                ) : payoutsQuery.isError ? (
                  <ErrorRetryState
                    title="Chưa tải được danh sách lệnh rút tiền"
                    description="Vui lòng thử tải lại sau giây lát."
                    isRetrying={payoutsQuery.isFetching}
                    onRetry={() => void payoutsQuery.refetch()}
                  />
                ) : payoutItems.length === 0 ? (
                  <p className="text-xs text-ink-muted py-5 text-center">
                    Bạn chưa tạo lệnh rút tiền nào về tài khoản ngân hàng.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {payoutItems.map((payout) => (
                      <div
                        key={payout.payoutId}
                        className="p-3 rounded-xl bg-canvas border border-border flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-medium text-ink truncate">
                            Rút về {payout.bankCode} {maskAccountDigits(payout.bankAccountNo)}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {formatDateTimeVi(payout.createdAt)}
                            {payout.bankTransferRef ? ` · ${payout.bankTransferRef}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <p className="text-xs font-semibold text-ink">
                            -{formatVnd(payout.amountVnd)}
                          </p>
                          <Badge
                            variant={getPayoutBadgeVariant(payout.status)}
                            size="sm"
                          >
                            {formatPayoutStatusLabel(payout.status)}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Cancel Lab Order Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Hủy đơn đặt lịch tráng phim?"
        description={cancelTarget ? `Đơn hàng ${cancelTarget.orderCode}` : undefined}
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

      {/* Lab Review Modal */}
      <Modal
        isOpen={Boolean(labReviewTarget)}
        onClose={() => setLabReviewTarget(null)}
        title="Đánh giá Phòng Lab"
        description={labReviewTarget ? `${labReviewTarget.labName} · ${labReviewTarget.orderCode}` : undefined}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (labReviewComment.trim().length < 10) {
              notifyError("Vui lòng chia sẻ nhận xét tối thiểu 10 ký tự.");
              return;
            }
            labReviewMutation.mutate();
          }}
          className="space-y-4"
        >
          <InteractiveStarRating
            label="Chất lượng tráng & màu ảnh scan"
            value={labReviewRating}
            onChange={setLabReviewRating}
          />
          <Input
            label="Dòng phim đã tráng (tùy chọn)"
            placeholder="Ví dụ: Kodak Portra 400, CineStill 800T..."
            value={labReviewFilmStock}
            onChange={(e) => setLabReviewFilmStock(e.target.value)}
          />
          <Textarea
            label="Nhận xét thực tế *"
            required
            rows={3}
            placeholder="Chia sẻ độ sạch mặt phim, màu scan Noritsu/Frontier và tốc độ trả ảnh của Lab..."
            value={labReviewComment}
            onChange={(e) => setLabReviewComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setLabReviewTarget(null)}>
              Đóng
            </Button>
            <Button type="submit" isLoading={labReviewMutation.isPending}>
              Gửi đánh giá Phòng Lab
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
          <InteractiveStarRating
            label="Mức độ hài lòng với người bán"
            value={reviewRating}
            onChange={setReviewRating}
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

      {/* Seller Ship / Call Pickup Modal */}
      <Modal
        isOpen={Boolean(shipTarget)}
        onClose={() => setShipTarget(null)}
        title="Gọi Shipper lấy thiết bị"
        description={
          shipTarget ? `${shipTarget.orderCode} · ${shipTarget.primaryItemTitle}` : undefined
        }
        maxWidth="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!pickupAddressId) {
              notifyError("Vui lòng chọn hoặc thêm địa chỉ lấy hàng.");
              return;
            }
            sellerShipMutation.mutate();
          }}
          className="space-y-4"
        >
          <InlineAddressPicker
            label="Địa chỉ lấy máy của bạn"
            selectedAddressId={pickupAddressId}
            onSelectAddress={(id) => setPickupAddressId(id)}
            enabled={Boolean(shipTarget)}
          />

          <Textarea
            label="Ghi chú cho tài xế khi lấy máy (tùy chọn)"
            rows={2}
            placeholder="Ví dụ: Hàng máy ảnh cơ dễ vỡ, nhờ tài xế để thẳng hộp chống sốc..."
            value={sellerPickupNote}
            onChange={(e) => setSellerPickupNote(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShipTarget(null)}>
              Hủy
            </Button>
            <Button type="submit" isLoading={sellerShipMutation.isPending}>
              Xác nhận gọi Shipper
            </Button>
          </div>
        </form>
      </Modal>

      {/* Seller / Buyer Waybill Modal */}
      <Modal
        isOpen={Boolean(trackingModalOrder)}
        onClose={() => setTrackingModalOrder(null)}
        title="Thông tin vận đơn giao hàng"
        description={trackingModalOrder?.orderCode}
      >
        {isLoadingTracking ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl bg-surface border border-border p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-ink-muted">Mã đơn hàng</span>
                <span className="font-mono text-xs font-semibold text-ink">
                  {trackingModalOrder?.orderCode}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-ink-muted">Mã vận đơn đối tác</span>
                <span className="font-mono text-xs font-semibold text-terracotta-cta">
                  {trackingDetail?.externalTrackingId ||
                    trackingModalOrder?.externalTrackingId ||
                    "Đang chờ gán mã vận đơn"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-ink-muted">Trạng thái</span>
                <Badge variant="terracotta" size="sm">
                  {formatMarketOrderStatusLabel(
                    trackingDetail?.status || trackingModalOrder?.status
                  )}
                </Badge>
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setTrackingModalOrder(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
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

      {/* Quick Top-Up Modal */}
      <Modal
        isOpen={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        title="Nạp tiền vào Ví AnalogHub"
        description="Thanh toán tức thì qua cổng VNPay (QR Ngân hàng / Thẻ nội địa)"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const amount = Number(topUpAmount);
            if (!Number.isFinite(amount) || amount < 50000) {
              notifyError("Số tiền nạp tối thiểu là 50.000 ₫.");
              return;
            }
            topUpMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <span className="block text-xs font-medium text-ink-secondary">
              Chọn nhanh mệnh giá
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TOPUP_PRESETS.map((preset) => {
                const selected = Number(topUpAmount) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTopUpAmount(String(preset))}
                    className={cn(
                      "py-2 px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer",
                      selected
                        ? "bg-terracotta-subtle border-terracotta text-terracotta-cta"
                        : "bg-canvas border-border text-ink hover:border-terracotta"
                    )}
                  >
                    {formatVnd(preset)}
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            label="Số tiền muốn nạp (VNĐ) *"
            type="number"
            required
            min={50000}
            step={50000}
            value={topUpAmount}
            onChange={(e) => setTopUpAmount(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setTopUpOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" isLoading={topUpMutation.isPending}>
              Tiếp tục nạp qua VNPay
            </Button>
          </div>
        </form>
      </Modal>

      {/* Payout Modal */}
      <Modal
        isOpen={payoutOpen}
        onClose={() => setPayoutOpen(false)}
        title="Rút tiền về tài khoản ngân hàng"
        description={
          walletQuery.data
            ? `Số dư khả dụng hiện có: ${formatVnd(walletQuery.data.availableBalanceVnd)}`
            : undefined
        }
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

export default function OrdersAndWalletPage() {
  return (
    <RoleGuard>
      <OrdersAndWalletContent />
    </RoleGuard>
  );
}
