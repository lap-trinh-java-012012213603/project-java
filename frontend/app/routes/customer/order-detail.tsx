import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  CreditCard,
  Film,
  Images,
  MessageCircle,
  Printer,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Truck,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { bookingApi } from "@/features/booking/api/bookingApi";
import type { LabOrderResponse } from "@/features/booking/types";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { messagingApi } from "@/features/messaging/api/messagingApi";
import {
  formatDisputeReasonLabel,
  getSubmittedLabOrderRatings,
  ordersWalletApi,
} from "@/features/payment/api/ordersWalletApi";
import type { DisputeReasonCode } from "@/features/payment/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { RoleGuard } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { ClientLightMap, type LightMapMarker } from "@/shared/components/ui/ClientLightMap";
import { ErrorRetryState } from "@/shared/components/ui/ErrorRetryState";
import { Input } from "@/shared/components/ui/Input";
import { InteractiveStarRating } from "@/shared/components/ui/InteractiveStarRating";
import { Modal } from "@/shared/components/ui/Modal";
import { QrCodeBox } from "@/shared/components/ui/QrCodeBox";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useLabOrderHistoryStore } from "@/shared/stores/useLabOrderHistoryStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatDateTimeVi,
  formatFilmFormatLabel,
  formatFulfillmentInLabel,
  formatFulfillmentOutLabel,
  formatLabOrderStatusLabel,
  formatNegativePolicyLabel,
  formatProcessLabel,
  formatScanResolutionLabel,
  formatVnd,
} from "@/shared/utils/formatters";

interface DarkroomTimelineStage {
  step: number;
  title: string;
  description: string;
}

const DARKROOM_6_STAGES: DarkroomTimelineStage[] = [
  {
    step: 1,
    title: "Đã đặt & xác nhận đơn",
    description: "Hệ thống ghi nhận thông tin cuộn phim và bảo chứng thanh toán.",
  },
  {
    step: 2,
    title: "Bàn giao cuộn phim về Lab",
    description: "Shipper nhận túi phim chống sáng hoặc khách gửi trực tiếp tại quầy.",
  },
  {
    step: 3,
    title: "Đã nhận tại Lab (Đối soát QR)",
    description: "Kỹ thuật viên quét mã QR, niêm phong mã cuộn và phân loại hóa chất.",
  },
  {
    step: 4,
    title: "Đang tráng hóa chất buồng tối",
    description: "Xử lý hóa chất tiêu chuẩn C-41 / ECN-2 / B&W theo đúng nhiệt độ & Push/Pull.",
  },
  {
    step: 5,
    title: "Đang quét ảnh độ phân giải cao",
    description: "Quét trên máy Noritsu / Frontier và kiểm định chất lượng khung hình AI QC.",
  },
  {
    step: 6,
    title: "Đã trả ảnh vào Kho ảnh số",
    description: "Đồng bộ toàn bộ file ảnh gốc vào Kho ảnh số cá nhân của bạn.",
  },
];

function resolveDarkroomStageIndex(status?: string | null): number {
  const s = (status || "").toUpperCase();
  if (s === "COMPLETED" || s === "SCAN_DELIVERED") return 6;
  if (s === "SCANNING" || s === "UPLOADED" || s === "QC_READY" || s === "RETURNING_NEGATIVE") {
    return 5;
  }
  if (s === "IN_LAB_PROCESSING" || s === "DEVELOPING") return 4;
  if (s === "CHECKED_IN" || s === "RECEIVED_AT_LAB") return 3;
  if (
    s === "PAID_WAITING_FILM" ||
    s === "CONFIRMED" ||
    s === "AWAITING_DROP_OFF" ||
    s === "IN_DELIVERY_TO_LAB" ||
    s === "IN_TRANSIT_TO_LAB"
  ) {
    return 2;
  }
  return 1;
}

function extractPrintBadgeLabel(specialInstructions?: string | null): string | null {
  if (!specialInstructions) return null;
  const match = specialInstructions.match(/\[IN ẢNH:\s*([^\]]+)\]/i);
  if (match?.[1]) return `Dịch vụ in ảnh: ${match[1].trim()}`;
  if (/in ảnh|10x15|10×15|13x18|13×18/i.test(specialInstructions)) {
    return `Tùy chọn in: ${specialInstructions}`;
  }
  return null;
}

const LAB_DISPUTE_REASONS: DisputeReasonCode[] = [
  "DAMAGED_NEGATIVE",
  "SEVERE_SCAN_DEFECT",
  "SLA_EXTREME_DELAY",
];

type ExtendedLabOrder = LabOrderResponse & {
  deliveryTaskId?: string | null;
  blankRollRefunded?: boolean;
};

function LabOrderDetailContent() {
  const { orderId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const savedOrders = useLabOrderHistoryStore((s) => s.orders);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(
    () => getSubmittedLabOrderRatings()[orderId] || 5
  );
  const [reviewFilmStock, setReviewFilmStock] = useState("Kodak Portra 400");
  const [reviewComment, setReviewComment] = useState("");
  const [hasReviewed, setHasReviewed] = useState(() =>
    Boolean(getSubmittedLabOrderRatings()[orderId])
  );

  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] =
    useState<DisputeReasonCode>("SEVERE_SCAN_DEFECT");
  const [disputeRefund, setDisputeRefund] = useState("");
  const [disputeDesc, setDisputeDesc] = useState("");

  const orderQuery = useQuery({
    queryKey: queryKeys.bookings.order(orderId),
    queryFn: () => bookingApi.getOrder(orderId) as Promise<ExtendedLabOrder>,
    enabled: Boolean(orderId),
  });

  const order = orderQuery.data;

  const labDetailQuery = useQuery({
    queryKey: queryKeys.labs.detail(order?.labId || "pending"),
    queryFn: () => filmlabApi.getLabDetail(order!.labId),
    enabled: Boolean(order?.labId),
  });

  const deliveryTaskId = order?.deliveryTaskId || null;

  const deliveryTrackingQuery = useQuery({
    queryKey: queryKeys.delivery.task(deliveryTaskId || "none"),
    queryFn: () => ordersWalletApi.getDeliveryTaskDetail(deliveryTaskId!),
    enabled: Boolean(deliveryTaskId),
  });

  const savedMeta = useMemo(
    () => savedOrders.find((item) => item.orderId === orderId),
    [savedOrders, orderId]
  );

  const labName =
    labDetailQuery.data?.lab?.name ||
    savedMeta?.labName ||
    "Phòng Lab đối tác AnalogHub";

  const labOwnerUserId =
    (labDetailQuery.data?.lab as { ownerUserId?: string } | undefined)?.ownerUserId ||
    savedMeta?.labOwnerUserId;

  const mapMarkers = useMemo<LightMapMarker[]>(() => {
    const list: LightMapMarker[] = [];
    const tracking = deliveryTrackingQuery.data;
    if (tracking?.latestLiveLocation?.latitude && tracking.latestLiveLocation.longitude) {
      list.push({
        id: "driver-live",
        name: tracking.assignedDriver?.fullName || "Tài xế giao nhận phim",
        address: "Vị trí trực tuyến hiện tại",
        lat: tracking.latestLiveLocation.latitude,
        lon: tracking.latestLiveLocation.longitude,
        slug: "driver-live",
      });
    }
    const labInfo = labDetailQuery.data?.lab as
      | { latitude?: number | null; longitude?: number | null; fullAddress?: string }
      | undefined;
    if (labInfo?.latitude && labInfo?.longitude) {
      list.push({
        id: "lab-destination",
        name: labName,
        address: labInfo.fullAddress || labName,
        lat: labInfo.latitude,
        lon: labInfo.longitude,
        slug: "lab-destination",
      });
    }
    return list;
  }, [deliveryTrackingQuery.data, labDetailQuery.data, labName]);

  const chatLabMutation = useMutation({
    mutationFn: async () => {
      if (!order) return null;
      if (!labOwnerUserId) {
        navigate("/messages");
        return null;
      }
      return messagingApi.openOrGetConversation({
        recipientUserId: labOwnerUserId,
        contextType: "LAB_ORDER",
        contextReferenceId: order.id,
        initialMessage: `Chào Phòng Lab, mình cần trao đổi thêm về đơn ${order.orderCode}.`,
      });
    },
    onSuccess: (conv) => {
      if (conv?.conversationId) {
        navigate(`/messages?conversationId=${encodeURIComponent(conv.conversationId)}`);
      } else {
        navigate("/messages");
      }
    },
    onError: () => {
      navigate("/messages");
    },
  });

  const payNowMutation = useMutation({
    mutationFn: async () => {
      if (!order || !labOwnerUserId) {
        throw new Error("Đang đồng bộ thông tin Phòng Lab, vui lòng thử lại sau giây lát.");
      }
      return bookingApi.createCheckout({
        paymentPurpose: "LAB_ORDER",
        referenceId: order.id,
        referenceCode: order.orderCode,
        payeeUserId: labOwnerUserId,
        amountVnd: order.totalAmountVnd,
        gatewayProvider: "VNPAY",
        locale: "vn",
      });
    },
    onSuccess: (checkout) => {
      if (checkout.checkoutUrl && typeof window !== "undefined") {
        window.location.assign(checkout.checkoutUrl);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.order(orderId) });
      notifySuccess("Đã khởi tạo thanh toán cho đơn tráng phim");
    },
    onError: (err) => {
      notifyError("Không thể khởi tạo thanh toán", parseApiError(err));
    },
  });

  const submitReviewMutation = useMutation({
    mutationFn: async () => {
      if (!order) return;
      await ordersWalletApi.submitLabReview(order.labId, {
        orderId: order.id,
        rating: reviewRating,
        filmStockUsed: reviewFilmStock.trim() || undefined,
        comment: reviewComment.trim(),
      });
    },
    onSuccess: () => {
      setHasReviewed(true);
      setReviewOpen(false);
      notifySuccess("Cảm ơn bạn đã gửi đánh giá cho Phòng Lab");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi đánh giá", parseApiError(err));
    },
  });

  const submitDisputeMutation = useMutation({
    mutationFn: async () => {
      if (!order) return;
      await ordersWalletApi.openDispute({
        disputeType: "LAB_ORDER_DISPUTE",
        referenceOrderId: order.id,
        reasonCategory: disputeReason,
        claimDescription: disputeDesc.trim(),
        requestedRefundAmountVnd: Number(disputeRefund || order.totalAmountVnd),
      });
    },
    onSuccess: () => {
      setDisputeOpen(false);
      setDisputeDesc("");
      notifySuccess(
        "Đã gửi yêu cầu hỗ trợ khiếu nại",
        "Đội ngũ AnalogHub sẽ đối chiếu biên bản buồng tối & AI QC để bảo vệ quyền lợi của bạn."
      );
    },
    onError: (err) => {
      notifyError("Không thể gửi yêu cầu khiếu nại", parseApiError(err));
    },
  });

  if (orderQuery.isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <Skeleton className="lg:col-span-7 h-96 w-full" />
          <Skeleton className="lg:col-span-5 h-96 w-full" />
        </div>
      </div>
    );
  }

  if (orderQuery.isError || !order) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <Link
          to="/orders-wallet"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-terracotta-cta"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Đơn hàng &amp; Ví</span>
        </Link>
        <ErrorRetryState
          title="Không tìm thấy hoặc chưa tải được chi tiết đơn tráng phim"
          description="Vui lòng kiểm tra lại kết nối hoặc thử tải lại trang."
          isRetrying={orderQuery.isFetching}
          onRetry={() => void orderQuery.refetch()}
        />
      </div>
    );
  }

  const statusUpper = (order.status || "").toUpperCase();
  const isCancelled = statusUpper === "CANCELLED" || statusUpper === "REFUNDED";
  const isPendingPayment = statusUpper === "PENDING_PAYMENT";
  const isCompleted = statusUpper === "COMPLETED" || statusUpper === "SCAN_DELIVERED";
  const activeStage = resolveDarkroomStageIndex(order.status);
  const usesDeliveryService =
    order.fulfillmentIn === "PICKUP_DELIVERY" ||
    order.fulfillmentOut === "RETURN_DELIVERY_NEGATIVE";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Breadcrumb */}
      <div>
        <Link
          to="/orders-wallet"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Đơn hàng &amp; Ví</span>
        </Link>
      </div>

      {/* Order Header Card */}
      <section className="rounded-[var(--radius-card)] bg-canvas border border-border p-6 sm:p-7 shadow-[var(--shadow-editorial-sm)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
                Mã đơn {order.orderCode}
              </h1>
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
              >
                {formatLabOrderStatusLabel(order.status)}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-secondary">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                <Store className="w-4 h-4 text-terracotta-cta" />
                {labName}
              </span>
              {order.estimatedCompletionAt && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-ink-muted" />
                  Dự kiến trả ảnh số:{" "}
                  <strong className="font-medium text-ink">
                    {formatDateTimeVi(order.estimatedCompletionAt)}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="md"
              isLoading={chatLabMutation.isPending}
              leftIcon={<MessageCircle className="w-4 h-4 text-terracotta-cta" />}
              onClick={() => chatLabMutation.mutate()}
            >
              Nhắn tin Phòng Lab
            </Button>

            {!isCancelled && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                leftIcon={<AlertTriangle className="w-4 h-4" />}
                onClick={() => {
                  setDisputeRefund(String(Math.max(10000, Math.round(order.totalAmountVnd))));
                  setDisputeOpen(true);
                }}
              >
                Hỗ trợ khiếu nại
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Main 2-Column Layout (7 cols / 5 cols sticky) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. 6-Step Darkroom Timeline */}
          <section className="rounded-[var(--radius-card)] bg-canvas border border-border p-6 space-y-6 shadow-[var(--shadow-editorial-sm)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">
                  Tiến độ buồng tối theo thời gian thực
                </h2>
                <p className="text-xs sm:text-sm text-ink-secondary mt-0.5">
                  Cập nhật trực tiếp từ quy trình vận hành cuộn phim tại {labName}
                </p>
              </div>
              <Badge variant="neutral" size="sm">
                Bước {activeStage} / 6
              </Badge>
            </div>

            {isCancelled ? (
              <div className="rounded-xl bg-brick-bg border border-brick-text/25 p-4 text-sm text-brick-text">
                Đơn đặt lịch này đã được hủy. Nếu bạn đã thanh toán trước đó, tiền bảo chứng sẽ được hoàn về Ví AnalogHub.
              </div>
            ) : (
              <ol className="relative space-y-5 before:content-[''] before:absolute before:left-[15px] before:top-2 before:bottom-2 before:w-px before:bg-border-strong">
                {DARKROOM_6_STAGES.map((stage) => {
                  const isDone = activeStage > stage.step || isCompleted;
                  const isCurrent = activeStage === stage.step && !isCompleted;
                  return (
                    <li
                      key={stage.step}
                      className={cn(
                        "relative flex items-start gap-4 pl-10",
                        !isDone && !isCurrent && "opacity-60"
                      )}
                    >
                      <span
                        className={cn(
                          "absolute left-0 top-0.5 w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold border",
                          isDone
                            ? "bg-sage-bg text-sage-text border-sage-text/25"
                            : isCurrent
                              ? "bg-terracotta-cta text-white border-terracotta-cta shadow-[var(--shadow-editorial-sm)]"
                              : "bg-surface text-ink-muted border-border-strong"
                        )}
                      >
                        {isDone ? <Check className="w-4 h-4" /> : stage.step}
                      </span>

                      <div
                        className={cn(
                          "flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 rounded-xl",
                          isCurrent &&
                            "bg-terracotta-subtle/60 border border-terracotta/25 p-3 -mt-1"
                        )}
                      >
                        <div>
                          <p
                            className={cn(
                              "text-sm font-medium",
                              isCurrent ? "font-semibold text-terracotta-cta" : "text-ink"
                            )}
                          >
                            {stage.title}
                          </p>
                          <p className="text-xs text-ink-secondary mt-0.5">
                            {stage.description}
                          </p>
                        </div>
                        <span className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
                          {stage.step === 1 && order.createdAt
                            ? formatDateTimeVi(order.createdAt)
                            : isDone
                              ? "Đã hoàn tất"
                              : isCurrent
                                ? "Đang thực hiện"
                                : "Sắp tới"}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* 2. Individual Film Rolls List */}
          <section className="rounded-[var(--radius-card)] bg-canvas border border-border p-6 space-y-5 shadow-[var(--shadow-editorial-sm)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold text-ink">
                Danh sách cuộn phim ({order.totalRolls} cuộn)
              </h2>
              <span className="text-xs text-ink-secondary">
                {formatNegativePolicyLabel(order.negativeHandlingPolicy)}
              </span>
            </div>

            <div className="space-y-4">
              {(order.items || []).map((item, idx) => {
                const printLabel = extractPrintBadgeLabel(item.specialInstructions);
                const cleanNotes = item.specialInstructions
                  ? item.specialInstructions.replace(/\[IN ẢNH:\s*[^\]]+\]/gi, "").trim()
                  : "";

                return (
                  <article
                    key={item.id || idx}
                    className="rounded-xl border border-border bg-surface/60 p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-terracotta-subtle text-terracotta-cta flex items-center justify-center shrink-0">
                          <Film className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-semibold text-ink">
                              {item.packageNameSnapshot} × {item.rollQuantity} cuộn
                            </h3>
                            {item.pushPullStops !== 0 && (
                              <Badge variant="amber" size="sm">
                                {item.pushPullStops > 0
                                  ? `Push +${item.pushPullStops} stop`
                                  : `Pull ${item.pushPullStops} stop`}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-ink-secondary">
                            {formatFilmFormatLabel(item.filmFormat)} ·{" "}
                            {formatProcessLabel(item.processType)} ·{" "}
                            {formatScanResolutionLabel(item.scanResolution)}
                          </p>
                          {cleanNotes && (
                            <p className="text-xs text-ink-muted italic">
                              Ghi chú kỹ thuật: {cleanNotes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 space-y-1">
                        <p className="text-sm font-semibold text-ink">
                          {formatVnd(item.unitPriceSnapshotVnd * item.rollQuantity)}
                        </p>
                        <Badge variant={isCompleted ? "sage" : "terracotta"} size="sm">
                          {formatLabOrderStatusLabel(order.status)}
                        </Badge>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-canvas border border-border text-ink-secondary">
                        <Printer className="w-3.5 h-3.5 text-terracotta-cta" />
                        <span>{printLabel || "Không kèm dịch vụ in ảnh"}</span>
                      </span>

                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-sage-bg text-sage-text border border-sage-text/20">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {order.blankRollRefunded
                            ? "Đã hoàn 100% phí scan cuộn phim trắng"
                            : "Bảo chứng hoàn 100% phí scan nếu phim trắng"}
                        </span>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* 3. Delivery Tracking Card */}
          <section
            id="tracking"
            className="rounded-[var(--radius-card)] bg-canvas border border-border p-6 space-y-5 shadow-[var(--shadow-editorial-sm)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink">
                  Theo dõi vận đơn giao nhận
                </h2>
                <p className="text-xs sm:text-sm text-ink-secondary mt-0.5">
                  Chiều gửi: {formatFulfillmentInLabel(order.fulfillmentIn)} · Chiều nhận:{" "}
                  {formatFulfillmentOutLabel(order.fulfillmentOut)}
                </p>
              </div>
              {deliveryTrackingQuery.data?.externalTrackingId ? (
                <Badge variant="sage" size="sm">
                  Mã vận đơn: {deliveryTrackingQuery.data.externalTrackingId}
                </Badge>
              ) : (
                <Badge variant="neutral" size="sm">
                  {usesDeliveryService ? "Đang chờ gán tài xế" : "Giao nhận tại quầy"}
                </Badge>
              )}
            </div>

            {mapMarkers.length > 0 && (
              <ClientLightMap markers={mapMarkers} className="h-56" />
            )}

            {/* TODO(backend-phase): booking does not auto-create deliveryTaskId yet; show waiting state cleanly when absent */}
            {deliveryTrackingQuery.data ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-xl bg-surface border border-border">
                  <p className="text-xs text-ink-muted mb-1">Đối tác vận chuyển</p>
                  <p className="font-medium text-ink">
                    {deliveryTrackingQuery.data.provider}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-surface border border-border">
                  <p className="text-xs text-ink-muted mb-1">Tài xế phụ trách</p>
                  <p className="font-medium text-ink">
                    {deliveryTrackingQuery.data.assignedDriver
                      ? `${deliveryTrackingQuery.data.assignedDriver.fullName} · ${
                          deliveryTrackingQuery.data.assignedDriver.phoneNumber || ""
                        }`
                      : "Đang điều phối tài xế gần nhất"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-surface border border-border p-4 flex items-start gap-3 text-xs sm:text-sm text-ink-secondary">
                <Truck className="w-5 h-5 text-terracotta-cta shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-medium text-ink">
                    {usesDeliveryService
                      ? "Đang chờ hệ thống điều phối tài xế lấy/trả túi phim"
                      : "Bạn đã chọn tự mang phim đến gửi trực tiếp tại quầy Phòng Lab"}
                  </p>
                  <p>
                    {usesDeliveryService
                      ? "Ngay khi tài xế nhận chuyến, lộ trình GPS và số điện thoại liên hệ sẽ hiển thị trực tiếp tại đây. Khi bàn giao túi phim, vui lòng đưa mã QR bên cạnh để đối soát."
                      : `Hãy xuất trình mã QR của đơn ${order.orderCode} cho nhân viên quầy ${labName} để check-in cuộn phim ngay lập tức.`}
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT STICKY COLUMN (5 cols) */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          {/* 1. Scannable QR Code Card */}
          <QrCodeBox
            value={`ANALOGHUB:LAB_ORDER:${order.orderCode}`}
            codeLabel={order.orderCode}
            title="Mã QR gửi phim tại quầy / bàn giao Shipper"
            subtitle={`Đưa mã QR này cho Shipper khi lấy túi phim hoặc nhân viên quầy ${labName} để check-in cuộn phim chính xác.`}
          />

          {/* 2. Payment & Escrow Breakdown Card */}
          <section className="rounded-[var(--radius-card)] bg-canvas border border-border p-6 space-y-4 shadow-[var(--shadow-editorial-sm)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Chi tiết thanh toán &amp; Bảo chứng
              </h2>
              <Badge variant={isPendingPayment ? "amber" : "sage"} size="sm">
                {isPendingPayment ? "Chờ thanh toán" : "Đã bảo chứng"}
              </Badge>
            </div>

            <div className="space-y-2.5 text-sm border-b border-border pb-4">
              <div className="flex items-center justify-between text-ink-secondary">
                <span>Tráng &amp; scan ({order.totalRolls} cuộn)</span>
                <span className="font-medium text-ink">
                  {formatVnd(order.subtotalVnd)}
                </span>
              </div>
              <div className="flex items-center justify-between text-ink-secondary">
                <span>Phí giao nhận cuộn phim</span>
                <span className="font-medium text-ink">
                  {formatVnd(order.deliveryFeeVnd || 0)}
                </span>
              </div>
              {(order.discountVnd || 0) > 0 && (
                <div className="flex items-center justify-between text-sage-text">
                  <span>Ưu đãi giảm giá</span>
                  <span className="font-medium">-{formatVnd(order.discountVnd)}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">Tổng thanh toán</span>
              <span className="font-serif text-2xl font-semibold text-terracotta-cta">
                {formatVnd(order.totalAmountVnd)}
              </span>
            </div>

            {isPendingPayment && (
              <Button
                type="button"
                variant="primary"
                className="w-full"
                isLoading={payNowMutation.isPending}
                leftIcon={<CreditCard className="w-4 h-4" />}
                onClick={() => payNowMutation.mutate()}
              >
                Thanh toán ngay qua VNPay
              </Button>
            )}

            <div className="rounded-xl bg-sage-bg/75 border border-sage-text/20 p-3.5 flex items-start gap-2.5 text-xs text-sage-text">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">Hoàn 100% phí scan nếu phim trắng</p>
                <p className="text-ink-secondary">
                  Khoản thanh toán được AnalogHub tạm giữ bảo chứng cho tới khi Phòng Lab bàn giao đầy đủ ảnh số đạt chuẩn vào Kho ảnh của bạn.
                </p>
              </div>
            </div>
          </section>

          {/* 3. Contextual Bottom CTA Card */}
          <section className="rounded-[var(--radius-card)] bg-canvas border border-border p-6 space-y-3.5 shadow-[var(--shadow-editorial-sm)]">
            <Link to="/archive" className="block">
              <Button
                variant="primary"
                className="w-full"
                leftIcon={<Images className="w-4 h-4" />}
              >
                Mở Kho ảnh số
              </Button>
            </Link>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="outline"
                leftIcon={<Star className="w-4 h-4 text-terracotta-cta" />}
                onClick={() => {
                  if (!isCompleted) {
                    notifyInfo(
                      "Đơn đang được Phòng Lab xử lý",
                      "Bạn có thể gửi đánh giá ngay hoặc sau khi nhận ảnh scan trong Kho ảnh số."
                    );
                  }
                  setReviewOpen(true);
                }}
              >
                {hasReviewed ? `Đã đánh giá (${reviewRating}★)` : "Đánh giá Phòng Lab"}
              </Button>

              <Button
                type="button"
                variant="outline"
                isLoading={chatLabMutation.isPending}
                leftIcon={<MessageCircle className="w-4 h-4" />}
                onClick={() => chatLabMutation.mutate()}
              >
                Nhắn tin Phòng Lab
              </Button>
            </div>

            {!isCancelled && (
              <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-ink-secondary">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-terracotta-cta" />
                  Bảo vệ bởi AI Scan QC
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDisputeRefund(
                      String(Math.max(10000, Math.round(order.totalAmountVnd)))
                    );
                    setDisputeOpen(true);
                  }}
                  className="font-medium text-ink-secondary hover:text-brick-text underline underline-offset-4 cursor-pointer"
                >
                  Hỗ trợ khiếu nại
                </button>
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Lab Review Modal */}
      <Modal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Đánh giá chất lượng Phòng Lab"
        description={`${labName} · Mã đơn ${order.orderCode}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reviewComment.trim().length < 10) {
              notifyError("Vui lòng nhập nhận xét tối thiểu 10 ký tự.");
              return;
            }
            submitReviewMutation.mutate();
          }}
          className="space-y-4"
        >
          <InteractiveStarRating
            label="Mức độ hài lòng với bản tráng & scan"
            value={reviewRating}
            onChange={setReviewRating}
          />
          <Input
            label="Dòng phim sử dụng"
            value={reviewFilmStock}
            onChange={(e) => setReviewFilmStock(e.target.value)}
          />
          <Textarea
            label="Nhận xét chi tiết *"
            required
            rows={3}
            placeholder="Màu sắc bản scan, độ sạch bụi/xước mặt phim và thời gian hẹn trả ảnh..."
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setReviewOpen(false)}>
              Đóng
            </Button>
            <Button type="submit" isLoading={submitReviewMutation.isPending}>
              Gửi đánh giá
            </Button>
          </div>
        </form>
      </Modal>

      {/* Dispute Modal */}
      <Modal
        isOpen={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        title="Hỗ trợ khiếu nại đơn tráng & scan"
        description={`Đơn ${order.orderCode} — Khoản tiền bảo chứng sẽ được tạm khóa cho tới khi có kết quả đối soát.`}
        maxWidth="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (disputeDesc.trim().length < 20) {
              notifyError("Vui lòng mô tả chi tiết sự cố tối thiểu 20 ký tự.");
              return;
            }
            submitDisputeMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Nhóm vấn đề gặp phải"
            options={LAB_DISPUTE_REASONS.map((code) => ({
              value: code,
              label: formatDisputeReasonLabel(code),
            }))}
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value as DisputeReasonCode)}
          />
          <Input
            label="Số tiền đề nghị hoàn trả (VNĐ)"
            type="number"
            required
            min={10000}
            value={disputeRefund}
            onChange={(e) => setDisputeRefund(e.target.value)}
          />
          <Textarea
            label="Mô tả cụ thể sự cố (tối thiểu 20 ký tự) *"
            required
            rows={4}
            placeholder="Mô tả khung hình bị sọc, xước phim gốc hoặc trễ hẹn trả ảnh..."
            value={disputeDesc}
            onChange={(e) => setDisputeDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDisputeOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" variant="danger" isLoading={submitDisputeMutation.isPending}>
              Gửi yêu cầu hỗ trợ
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function LabOrderDetailPage() {
  return (
    <RoleGuard>
      <LabOrderDetailContent />
    </RoleGuard>
  );
}
