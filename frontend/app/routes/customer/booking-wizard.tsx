import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Film,
  Lock,
  MapPin,
  Minus,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  bookingApi,
  calculateLabDeliveryFee,
  redirectToCheckoutUrl,
} from "@/features/booking/api/bookingApi";
import type { LabOrderResponse } from "@/features/booking/types";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { iamApi } from "@/features/iam/api/iamApi";
import { InlineAddressPicker } from "@/features/iam/components/InlineAddressPicker";
import type { UserAddressDto } from "@/features/iam/types";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Select } from "@/shared/components/ui/Select";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import {
  PRINT_OPTION_PRICES_VND,
  useBookingDraftStore,
  type BookingDraftRollItem,
  type PrintPaperFinish,
  type PrintPaperSize,
} from "@/shared/stores/useBookingDraftStore";
import { useLabOrderHistoryStore } from "@/shared/stores/useLabOrderHistoryStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatDateTimeVi,
  formatFilmFormatLabel,
  formatFulfillmentInLabel,
  formatFulfillmentOutLabel,
  formatNegativePolicyLabel,
  formatProcessLabel,
  formatVnd,
} from "@/shared/utils/formatters";
import { formatLocationArea } from "@/shared/utils/vnLocations";

export function meta() {
  return [
    { title: "Đặt lịch tráng & scan phim — AnalogHub" },
    { name: "description", content: "Quy trình đặt lịch gửi cuộn phim 3 bước đơn giản và minh bạch." },
  ];
}

const PUSH_PULL_OPTIONS = [
  { value: "0", label: "Giữ nguyên (0 stop)" },
  { value: "1", label: "Đẩy sáng +1 stop" },
  { value: "2", label: "Đẩy sáng +2 stop" },
  { value: "-1", label: "Giảm sáng -1 stop" },
];

const ALL_NEGATIVE_POLICY_OPTIONS = [
  { value: "HOLD_30_DAYS", label: "Tiệm giữ hộ phim gốc miễn phí 30 ngày" },
  { value: "RETURN_IMMEDIATELY", label: "Gửi trả phim gốc ngay sau khi quét" },
  { value: "DISPOSE_AFTER_SCAN", label: "Không cần giữ lại phim gốc" },
];

export function getAllowedNegativePolicies(
  fulfillmentOut: "DIGITAL_ONLY" | "SELF_PICKUP_NEGATIVE" | "RETURN_DELIVERY_NEGATIVE"
) {
  if (fulfillmentOut === "RETURN_DELIVERY_NEGATIVE") {
    return ALL_NEGATIVE_POLICY_OPTIONS.filter((opt) => opt.value !== "DISPOSE_AFTER_SCAN");
  }
  if (fulfillmentOut === "SELF_PICKUP_NEGATIVE") {
    return ALL_NEGATIVE_POLICY_OPTIONS.filter((opt) => opt.value === "HOLD_30_DAYS");
  }
  // DIGITAL_ONLY: nhận ảnh online, giữ hộ tại tiệm hoặc không giữ phim gốc
  return ALL_NEGATIVE_POLICY_OPTIONS.filter((opt) => opt.value !== "RETURN_IMMEDIATELY");
}

function getDefaultPolicyForFulfillmentOut(
  fulfillmentOut: "DIGITAL_ONLY" | "SELF_PICKUP_NEGATIVE" | "RETURN_DELIVERY_NEGATIVE"
): string {
  if (fulfillmentOut === "RETURN_DELIVERY_NEGATIVE") return "RETURN_IMMEDIATELY";
  return "HOLD_30_DAYS";
}

function formatPrintInstructionTag(item: BookingDraftRollItem): string {
  if (!item.printOption?.enabled) return "";
  const sizeLabel = item.printOption.size === "13x18" ? "13×18 cm" : "10×15 cm";
  const finishLabel = item.printOption.finish === "GLOSSY" ? "Glossy (Bóng)" : "Matte (Mờ)";
  return `[In ảnh: ${sizeLabel} · ${finishLabel}]`;
}

export default function BookingWizardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuthStore();
  const {
    labId,
    labSlug,
    labName,
    labAddress,
    labOwnerUserId,
    fulfillmentIn,
    fulfillmentOut,
    negativeHandlingPolicy,
    selectedAddressId,
    items,
    setLabContext,
    addOrUpdateItem,
    updateItem,
    removeItem,
    setFulfillment,
    resetDraft,
  } = useBookingDraftStore();
  const recordOrder = useLabOrderHistoryStore((s) => s.recordOrder);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [gatewayProvider, setGatewayProvider] = useState<"VNPAY" | "INTERNAL_WALLET">("VNPAY");
  const [selectedAddressObjState, setSelectedAddressObjState] = useState<UserAddressDto | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    order: LabOrderResponse;
    checkoutUrl?: string | null;
    gateway: "VNPAY" | "INTERNAL_WALLET";
  } | null>(null);

  // Danh sách phòng Lab để người dùng chọn nhanh nếu vào thẳng /bookings/new
  const { data: quickLabsData } = useQuery({
    queryKey: queryKeys.labs.list({ quickSelect: true, size: 6 }),
    queryFn: () => filmlabApi.searchLabs({ size: 6, sortBy: "RATING" }),
    enabled: !labId,
  });

  const { data: labDetail, isLoading: isLabDetailLoading } = useQuery({
    queryKey: queryKeys.labs.detail(labSlug || labId || ""),
    queryFn: () => filmlabApi.getLabDetail(labSlug || labId || ""),
    enabled: Boolean(labSlug || labId),
  });

  const { data: filmStocks = [] } = useQuery({
    queryKey: queryKeys.filmStocks.all,
    queryFn: () => filmlabApi.getFilmStocks(),
  });

  const { data: addresses = [] } = useQuery({
    queryKey: queryKeys.iam.addresses(),
    queryFn: () => iamApi.getMyAddresses(),
    enabled: isAuthenticated,
  });

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.summary(),
    queryFn: () => ordersWalletApi.getMyWallet(),
    enabled: isAuthenticated,
    retry: 1,
  });

  // Đồng bộ labOwnerUserId thật khi labDetail tải xong (không dùng hardcode demo)
  useEffect(() => {
    if (labDetail?.lab?.id && labDetail.lab.ownerUserId && labDetail.lab.ownerUserId !== labOwnerUserId) {
      setLabContext({
        labId: labDetail.lab.id,
        labSlug: labDetail.lab.slug,
        labName: labDetail.lab.name,
        labAddress: labDetail.lab.fullAddress,
        labOwnerUserId: labDetail.lab.ownerUserId,
      });
    }
  }, [labDetail?.lab, labOwnerUserId, setLabContext]);

  // Tự động chọn địa chỉ mặc định nếu có trong sổ địa chỉ
  useEffect(() => {
    if (addresses.length === 0) return;
    const matched = addresses.find((a) => a.id === selectedAddressId);
    if (matched) {
      setSelectedAddressObjState(matched);
      return;
    }
    const def = addresses.find((a) => a.isDefault) || addresses[0];
    setSelectedAddressObjState(def);
    setFulfillment({ selectedAddressId: def.id });
  }, [addresses, selectedAddressId, setFulfillment]);

  // Ràng buộc nhất quán giữa fulfillmentOut và negativeHandlingPolicy
  const allowedNegativePolicies = useMemo(
    () => getAllowedNegativePolicies(fulfillmentOut),
    [fulfillmentOut]
  );

  useEffect(() => {
    if (!allowedNegativePolicies.some((opt) => opt.value === negativeHandlingPolicy)) {
      setFulfillment({
        negativeHandlingPolicy: getDefaultPolicyForFulfillmentOut(fulfillmentOut),
      });
    }
  }, [allowedNegativePolicies, fulfillmentOut, negativeHandlingPolicy, setFulfillment]);

  const activePackages = useMemo(
    () => (labDetail?.packages || []).filter((p) => p.isActive !== false && p.active !== false),
    [labDetail?.packages]
  );

  // Nếu đã chọn Lab mà chưa có cuộn nào trong nháp, khởi tạo 1 cuộn mặc định khi có package
  useEffect(() => {
    if (labId && items.length === 0 && activePackages.length > 0 && !confirmedOrder) {
      const firstPkg = activePackages[0];
      addOrUpdateItem({
        servicePackageId: firstPkg.id,
        packageName: firstPkg.name,
        filmFormat: firstPkg.filmFormat,
        processType: firstPkg.processType,
        scanResolution: firstPkg.scanResolution,
        unitPriceVnd: Number(firstPkg.unitPriceVnd),
        rollQuantity: 1,
        pushPullStops: 0,
      });
    }
  }, [labId, items.length, activePackages, confirmedOrder, addOrUpdateItem]);

  const totalRolls = items.reduce((sum, i) => sum + i.rollQuantity, 0);
  const devScanSubtotalVnd = items.reduce((sum, i) => sum + i.unitPriceVnd * i.rollQuantity, 0);
  const printAddOnTotalVnd = items.reduce((sum, i) => {
    const extra = i.printOption?.enabled ? i.printOption.pricePerRollVnd : 0;
    return sum + extra * i.rollQuantity;
  }, 0);
  const deliveryFeeVnd = calculateLabDeliveryFee(fulfillmentIn, fulfillmentOut);
  const grandTotalVnd = devScanSubtotalVnd + printAddOnTotalVnd + deliveryFeeVnd;

  const needsShippingAddress =
    fulfillmentIn === "PICKUP_DELIVERY" || fulfillmentOut === "RETURN_DELIVERY_NEGATIVE";

  const selectedAddressObj =
    selectedAddressObjState ||
    addresses.find((a) => a.id === selectedAddressId) ||
    addresses.find((a) => a.isDefault) ||
    addresses[0] ||
    null;

  const effectivePayeeUserId = (labDetail?.lab?.ownerUserId || labOwnerUserId || "").trim();

  // Quy tắc xác thực cho từng bước của Stepper
  const isStep1Valid = Boolean(
    labId && items.length > 0 && items.every((item) => item.rollQuantity >= 1)
  );
  const isStep2Valid =
    isStep1Valid &&
    allowedNegativePolicies.some((opt) => opt.value === negativeHandlingPolicy) &&
    (!needsShippingAddress || Boolean(selectedAddressObj));

  const canNavigateToStep = (target: 1 | 2 | 3): boolean => {
    if (target <= step) return true;
    if (target === 2) return isStep1Valid;
    if (target === 3) return isStep1Valid && isStep2Valid;
    return false;
  };

  const walletAvailableVnd = walletQuery.data?.availableBalanceVnd ?? null;
  const walletHasEnoughBalance =
    walletAvailableVnd !== null && walletAvailableVnd >= grandTotalVnd;

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!labId) {
        throw new Error("Vui lòng chọn Phòng Lab trước khi đặt lịch.");
      }
      if (!effectivePayeeUserId) {
        throw new Error("Đang đồng bộ thông tin chủ Phòng Lab, vui lòng đợi giây lát rồi thử lại.");
      }
      if (items.length === 0) {
        throw new Error("Vui lòng thêm ít nhất 1 cuộn phim.");
      }
      if (needsShippingAddress && !selectedAddressObj) {
        throw new Error(
          "Bạn đã chọn giao nhận tận nơi. Vui lòng chọn hoặc thêm địa chỉ giao nhận ngay tại Bước 2."
        );
      }
      if (gatewayProvider === "INTERNAL_WALLET" && walletAvailableVnd !== null && !walletHasEnoughBalance) {
        throw new Error(
          "Số dư Ví AnalogHub hiện chưa đủ để thanh toán đơn này. Hãy nạp thêm tiền hoặc chọn cổng VNPay."
        );
      }

      const addressSummary =
        needsShippingAddress && selectedAddressObj
          ? `Địa chỉ giao nhận: ${selectedAddressObj.recipientName} (${selectedAddressObj.recipientPhone}) - ${selectedAddressObj.fullAddress}, ${formatLocationArea(selectedAddressObj.provinceCode, selectedAddressObj.districtCode, selectedAddressObj.wardCode)}`
          : "";

      // TODO(backend-phase): Khi CreateLabOrderRequest hỗ trợ trường printOptions riêng, gửi structured payload thay vì nối vào specialInstructions.
      const order = await bookingApi.createOrder({
        labId,
        fulfillmentIn,
        fulfillmentOut,
        negativeHandlingPolicy,
        items: items.map((item, idx) => {
          const printTag = formatPrintInstructionTag(item);
          const mergedNote = [
            printTag,
            item.specialInstructions?.trim(),
            idx === 0 ? addressSummary : "",
          ]
            .filter(Boolean)
            .join(" | ");
          return {
            servicePackageId: item.servicePackageId,
            filmStockId: item.filmStockId || undefined,
            rollQuantity: item.rollQuantity,
            pushPullStops: item.pushPullStops,
            specialInstructions: mergedNote || undefined,
          };
        }),
      });

      recordOrder({
        orderId: order.id,
        orderCode: order.orderCode,
        userId: user?.id,
        labId: order.labId,
        labName: labName || "Phòng Lab AnalogHub",
        labOwnerUserId: effectivePayeeUserId,
        totalRolls: order.totalRolls,
        totalAmountVnd: Number(order.totalAmountVnd),
        status: order.status,
        createdAt: order.createdAt || new Date().toISOString(),
      });

      const checkout = await bookingApi.createCheckout({
        paymentPurpose: "LAB_ORDER",
        referenceId: order.id,
        referenceCode: order.orderCode,
        payeeUserId: effectivePayeeUserId,
        amountVnd: Number(order.totalAmountVnd),
        gatewayProvider,
        locale: "vn",
      });

      return { order, checkoutUrl: checkout.checkoutUrl, gateway: gatewayProvider };
    },
    onSuccess: (result) => {
      setConfirmedOrder(result);
      resetDraft();
      notifySuccess(
        "Đặt lịch tráng phim thành công",
        `Mã đơn ${result.order.orderCode} đã được ghi nhận.`
      );
      if (result.gateway === "VNPAY" && result.checkoutUrl) {
        redirectToCheckoutUrl(result.checkoutUrl);
      }
    },
    onError: (err) => {
      notifyError("Chưa thể hoàn tất đặt lịch", parseApiError(err));
    },
  });

  if (confirmedOrder) {
    return (
      <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-8 shadow-[var(--shadow-editorial-card)] text-center space-y-6">
          <div className="w-14 h-14 rounded-full bg-sage-bg text-sage-text mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <Badge variant="sage">
              {confirmedOrder.gateway === "VNPAY" && confirmedOrder.checkoutUrl
                ? "Đang chuyển sang cổng VNPay"
                : "Đặt lịch thành công"}
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
              Đơn hàng {confirmedOrder.order.orderCode} đã được khởi tạo
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Tổng cộng {confirmedOrder.order.totalRolls} cuộn phim · Thành tiền{" "}
              <strong className="text-ink">{formatVnd(confirmedOrder.order.totalAmountVnd)}</strong>
              {confirmedOrder.order.estimatedCompletionAt && (
                <>
                  {" "}
                  · Dự kiến trả ảnh vào{" "}
                  <strong className="text-ink">
                    {formatDateTimeVi(confirmedOrder.order.estimatedCompletionAt)}
                  </strong>
                </>
              )}
              .
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {confirmedOrder.checkoutUrl && (
              <a href={confirmedOrder.checkoutUrl} className="w-full sm:w-auto">
                <Button variant="primary" size="lg" className="w-full">
                  Mở cổng thanh toán VNPay ngay
                </Button>
              </a>
            )}
            <Link to={`/orders/${confirmedOrder.order.id}`} className="w-full sm:w-auto">
              <Button
                variant={confirmedOrder.checkoutUrl ? "outline" : "primary"}
                size="lg"
                className="w-full"
              >
                Xem chi tiết đơn hàng của tôi
              </Button>
            </Link>
            <Link to="/labs" className="w-full sm:w-auto">
              <Button variant="ghost" size="lg" className="w-full">
                Về danh sách Phòng Lab
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!labId) {
    const quickLabs = quickLabsData?.items ?? [];
    return (
      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <EmptyState
          icon={<Film className="w-5 h-5" />}
          title="Chọn Phòng Lab để bắt đầu gửi phim"
          description="Hãy chọn một phòng Lab uy tín bên dưới hoặc xem bảng giá trên bản đồ trước khi cấu hình cuộn phim."
          action={
            <Link to="/labs">
              <Button variant="primary">Mở bản đồ Phòng Lab</Button>
            </Link>
          }
        />

        {quickLabs.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {quickLabs.slice(0, 4).map((lab) => (
              <button
                key={lab.labId}
                type="button"
                onClick={() =>
                  setLabContext({
                    labId: lab.labId,
                    labSlug: lab.slug,
                    labName: lab.name,
                    labAddress: lab.fullAddress,
                    labOwnerUserId: "",
                  })
                }
                className="p-4 text-left bg-canvas border border-border hover:border-terracotta rounded-[var(--radius-card)] transition-colors space-y-1.5 cursor-pointer"
              >
                <p className="font-semibold font-serif text-ink">{lab.name}</p>
                <p className="text-xs text-ink-secondary line-clamp-1">{lab.fullAddress}</p>
                <p className="text-xs font-medium text-terracotta-cta">
                  Chọn tiệm này · Giá từ {formatVnd(lab.minPriceVnd ?? 65000)} →
                </p>
              </button>
            ))}
          </div>
        )}
      </main>
    );
  }

  const handleAddAnotherRoll = () => {
    const pkg = activePackages[0] || {
      id: items[0]?.servicePackageId || "pkg-default",
      name: items[0]?.packageName || "Tráng & Scan 35mm tiêu chuẩn",
      filmFormat: items[0]?.filmFormat || "FMT_135",
      processType: items[0]?.processType || "C41",
      scanResolution: items[0]?.scanResolution || "STD_JPEG",
      unitPriceVnd: items[0]?.unitPriceVnd || 65000,
    };
    addOrUpdateItem({
      servicePackageId: pkg.id,
      packageName: pkg.name,
      filmFormat: pkg.filmFormat,
      processType: pkg.processType,
      scanResolution: pkg.scanResolution,
      unitPriceVnd: Number(pkg.unitPriceVnd),
      rollQuantity: 1,
      pushPullStops: 0,
    });
  };

  const handleTogglePrintOption = (item: BookingDraftRollItem, enabled: boolean) => {
    const size: PrintPaperSize = item.printOption?.size || "10x15";
    const finish: PrintPaperFinish = item.printOption?.finish || "MATTE";
    updateItem(item.draftItemId, {
      printOption: {
        enabled,
        size,
        finish,
        pricePerRollVnd: PRINT_OPTION_PRICES_VND[size],
      },
    });
  };

  const handleUpdatePrintOption = (
    item: BookingDraftRollItem,
    patch: Partial<{ size: PrintPaperSize; finish: PrintPaperFinish }>
  ) => {
    const nextSize: PrintPaperSize = patch.size ?? item.printOption?.size ?? "10x15";
    const nextFinish: PrintPaperFinish = patch.finish ?? item.printOption?.finish ?? "MATTE";
    updateItem(item.draftItemId, {
      printOption: {
        enabled: true,
        size: nextSize,
        finish: nextFinish,
        pricePerRollVnd: PRINT_OPTION_PRICES_VND[nextSize],
      },
    });
  };

  const stepperSteps = [
    { num: 1 as const, label: "1. Cấu hình phim" },
    { num: 2 as const, label: "2. Giao nhận" },
    { num: 3 as const, label: "3. Thanh toán" },
  ];

  return (
    <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <Link
              to={`/labs/${labSlug || labId}`}
              className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại {labName}</span>
            </Link>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-terracotta-cta">
              Phòng tráng đối tác
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
            Đặt tráng &amp; scan tại {labName}
          </h1>
          <p className="text-sm text-ink-secondary flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-terracotta shrink-0" />
            <span>{labAddress || "Phòng Lab đối tác AnalogHub"}</span>
          </p>
        </div>

        {/* Strict 3-Step Stepper with Connecting Lines (Stitch UI-04) */}
        <ol
          className="flex flex-wrap items-center gap-1.5 text-xs font-medium"
          aria-label="Tiến trình đặt lịch"
        >
          {stepperSteps.map((s, idx) => {
            const isCurrent = step === s.num;
            const isCompleted = step > s.num;
            const unlocked = canNavigateToStep(s.num);
            return (
              <React.Fragment key={s.num}>
                {idx > 0 && (
                  <li aria-hidden="true" className="hidden sm:block">
                    <span
                      className={cn(
                        "block w-6 h-[2px] rounded-full transition-colors",
                        step >= s.num ? "bg-terracotta/50" : "bg-border"
                      )}
                    />
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    disabled={!unlocked}
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => unlocked && setStep(s.num)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border transition-colors",
                      isCurrent
                        ? "bg-terracotta-cta border-terracotta-cta text-white shadow-[var(--shadow-editorial-sm)] cursor-pointer"
                        : isCompleted
                          ? "bg-sage-bg border-sage-text/25 text-sage-text cursor-pointer hover:border-sage-text/50"
                          : unlocked
                            ? "bg-canvas border-border-strong text-ink-secondary hover:text-ink cursor-pointer"
                            : "bg-surface border-border text-ink-muted opacity-70 cursor-not-allowed"
                    )}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : !unlocked ? (
                      <Lock className="w-3 h-3 shrink-0" />
                    ) : (
                      <span
                        className={cn(
                          "w-4 h-4 rounded-full text-[10px] font-semibold inline-flex items-center justify-center shrink-0",
                          isCurrent ? "bg-white/20 text-white" : "bg-pill text-ink-secondary"
                        )}
                      >
                        {s.num}
                      </span>
                    )}
                    <span>{s.label}</span>
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Main Wizard Content (8 Cols) */}
        <div className="lg:col-span-8 space-y-6">
          {step === 1 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold font-serif text-ink">
                  Bước 1 · Chi tiết các cuộn phim gửi tráng
                </h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={handleAddAnotherRoll}
                >
                  Thêm cuộn khác
                </Button>
              </div>

              {items.map((item, idx) => {
                const printEnabled = Boolean(item.printOption?.enabled);
                const printSize: PrintPaperSize = item.printOption?.size || "10x15";
                const printFinish: PrintPaperFinish = item.printOption?.finish || "MATTE";
                return (
                  <div
                    key={item.draftItemId}
                    className="bg-canvas border border-border rounded-[var(--radius-card)] p-5 shadow-[var(--shadow-editorial-sm)] space-y-4"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-border">
                      <span className="text-sm font-semibold text-ink">
                        Nhóm cuộn #{idx + 1} · {formatProcessLabel(item.processType)}
                      </span>
                      {items.length > 1 && (
                        <button
                          type="button"
                          aria-label="Xóa nhóm cuộn phim"
                          onClick={() => removeItem(item.draftItemId)}
                          className="text-xs text-brick-text hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Bỏ</span>
                        </button>
                      )}
                    </div>

                    {activePackages.length > 0 && (
                      <Select
                        label="Gói dịch vụ của Phòng Lab"
                        value={item.servicePackageId}
                        options={activePackages.map((p) => ({
                          value: p.id,
                          label: `${p.name} — ${formatVnd(p.unitPriceVnd)}/cuộn`,
                        }))}
                        onChange={(e) => {
                          const chosen = activePackages.find((p) => p.id === e.target.value);
                          if (chosen) {
                            updateItem(item.draftItemId, {
                              servicePackageId: chosen.id,
                              packageName: chosen.name,
                              filmFormat: chosen.filmFormat,
                              processType: chosen.processType,
                              scanResolution: chosen.scanResolution,
                              unitPriceVnd: Number(chosen.unitPriceVnd),
                            });
                          }
                        }}
                      />
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Select
                        label="Dòng phim bạn chụp"
                        value={item.filmStockId || ""}
                        options={[
                          { value: "", label: "Chưa rõ / Để tiệm xem trên vỏ phim" },
                          ...filmStocks.map((fs) => ({
                            value: fs.id,
                            label: `${fs.name} · ISO ${fs.iso}`,
                          })),
                        ]}
                        onChange={(e) => {
                          const fs = filmStocks.find((s) => s.id === e.target.value);
                          updateItem(item.draftItemId, {
                            filmStockId: fs?.id || undefined,
                            filmStockName: fs?.name || undefined,
                          });
                        }}
                      />

                      <Select
                        label="Bù sáng khi tráng (Push / Pull)"
                        value={String(item.pushPullStops)}
                        options={PUSH_PULL_OPTIONS}
                        onChange={(e) =>
                          updateItem(item.draftItemId, {
                            pushPullStops: Number(e.target.value),
                          })
                        }
                      />
                    </div>

                    {/* Công tắc Dịch vụ in ảnh (Printing) */}
                    <div className="rounded-xl bg-surface border border-border p-3.5 space-y-3">
                      <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                        <span className="flex items-center gap-2 text-xs sm:text-sm font-medium text-ink">
                          <Printer className="w-4 h-4 text-terracotta-cta shrink-0" />
                          <span>Dịch vụ in ảnh (Printing)</span>
                          <span className="px-2 py-0.5 rounded-full bg-terracotta-subtle text-terracotta-cta text-[11px] font-semibold">
                            +{formatVnd(PRINT_OPTION_PRICES_VND[printSize])} / cuộn
                          </span>
                        </span>
                        <input
                          type="checkbox"
                          checked={printEnabled}
                          aria-label={`Bật dịch vụ in ảnh cho nhóm cuộn #${idx + 1}`}
                          onChange={(e) => handleTogglePrintOption(item, e.target.checked)}
                          className="w-4 h-4 accent-terracotta-cta rounded cursor-pointer"
                        />
                      </label>

                      {printEnabled && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/70">
                          <div className="space-y-1.5">
                            <span className="block text-[11px] font-medium text-ink-secondary">
                              Khổ giấy in
                            </span>
                            <div className="grid grid-cols-2 gap-1.5">
                              {(["10x15", "13x18"] as const).map((sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() => handleUpdatePrintOption(item, { size: sz })}
                                  className={cn(
                                    "px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                                    printSize === sz
                                      ? "bg-terracotta-subtle border-terracotta text-terracotta-cta"
                                      : "bg-canvas border-border text-ink-secondary hover:text-ink"
                                  )}
                                >
                                  {sz === "10x15" ? "10×15 cm (+45k)" : "13×18 cm (+65k)"}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <span className="block text-[11px] font-medium text-ink-secondary">
                              Bề mặt giấy
                            </span>
                            <div className="grid grid-cols-2 gap-1.5">
                              {(
                                [
                                  { id: "MATTE" as const, label: "Matte (Mờ)" },
                                  { id: "GLOSSY" as const, label: "Glossy (Bóng)" },
                                ]
                              ).map((fin) => (
                                <button
                                  key={fin.id}
                                  type="button"
                                  onClick={() => handleUpdatePrintOption(item, { finish: fin.id })}
                                  className={cn(
                                    "px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                                    printFinish === fin.id
                                      ? "bg-terracotta-subtle border-terracotta text-terracotta-cta"
                                      : "bg-canvas border-border text-ink-secondary hover:text-ink"
                                  )}
                                >
                                  {fin.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                      <div className="sm:col-span-4 space-y-1.5">
                        <label className="block text-xs font-medium text-ink-secondary">
                          Số lượng cuộn
                        </label>
                        <div className="h-10 inline-flex items-center justify-between w-full border border-border-strong rounded-[var(--radius-control)] bg-canvas px-2">
                          <button
                            type="button"
                            aria-label="Giảm số cuộn"
                            onClick={() =>
                              updateItem(item.draftItemId, {
                                rollQuantity: Math.max(1, item.rollQuantity - 1),
                              })
                            }
                            className="w-7 h-7 rounded flex items-center justify-center hover:bg-pill cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-sm font-semibold text-ink">
                            {item.rollQuantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Tăng số cuộn"
                            onClick={() =>
                              updateItem(item.draftItemId, {
                                rollQuantity: Math.min(20, item.rollQuantity + 1),
                              })
                            }
                            className="w-7 h-7 rounded flex items-center justify-center hover:bg-pill cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="sm:col-span-8">
                        <Input
                          label="Lời dặn kỹ thuật viên (Tùy chọn)"
                          placeholder="Ví dụ: Giữ lại vỏ cuộn phim, ưu tiên màu da sáng nhẹ..."
                          value={item.specialInstructions || ""}
                          onChange={(e) =>
                            updateItem(item.draftItemId, { specialInstructions: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={!isStep1Valid}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  onClick={() => setStep(2)}
                >
                  Tiếp theo: Chọn cách giao nhận
                </Button>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-6 bg-canvas border border-border rounded-[var(--radius-card)] p-6 shadow-[var(--shadow-editorial-card)]">
              <h2 className="text-xl font-semibold font-serif text-ink">
                Bước 2 · Cách gửi phim &amp; nhận lại phim gốc
              </h2>

              <div className="space-y-2.5">
                <p className="text-xs font-medium text-ink-secondary">
                  1. Bạn gửi cuộn phim bằng cách nào?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(["SELF_DROP_OFF", "PICKUP_DELIVERY"] as const).map((opt) => {
                    const active = fulfillmentIn === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFulfillment({ fulfillmentIn: opt })}
                        className={cn(
                          "p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2",
                          active
                            ? "bg-terracotta-subtle/45 border-terracotta ring-1 ring-terracotta/25 text-ink"
                            : "bg-surface border-border text-ink-secondary hover:border-border-strong hover:text-ink"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="w-8 h-8 rounded-lg bg-canvas border border-border flex items-center justify-center text-terracotta-cta">
                            {opt === "SELF_DROP_OFF" ? (
                              <Store className="w-4 h-4" />
                            ) : (
                              <Truck className="w-4 h-4" />
                            )}
                          </div>
                          {opt === "SELF_DROP_OFF" ? (
                            <Badge variant="sage" size="sm">
                              Miễn phí
                            </Badge>
                          ) : (
                            <Badge variant="terracotta" size="sm">
                              Tiện lợi nhất · +30k
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-ink">
                          {formatFulfillmentInLabel(opt)}
                        </p>
                        <p className="text-xs text-ink-secondary leading-relaxed">
                          {opt === "SELF_DROP_OFF"
                            ? "Mang trực tiếp tới quầy tiếp nhận của tiệm, nhận tem QR tức thì"
                            : "Tài xế đối tác đến tận cửa lấy cuộn phim an toàn trong ngày"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-medium text-ink-secondary">
                  2. Bạn muốn nhận lại phim âm bản (negative) thế nào?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    ["DIGITAL_ONLY", "SELF_PICKUP_NEGATIVE", "RETURN_DELIVERY_NEGATIVE"] as const
                  ).map((opt) => {
                    const active = fulfillmentOut === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setFulfillment({
                            fulfillmentOut: opt,
                            negativeHandlingPolicy: getDefaultPolicyForFulfillmentOut(opt),
                          })
                        }
                        className={cn(
                          "p-3.5 rounded-[var(--radius-control)] border text-left transition-all cursor-pointer space-y-1",
                          active
                            ? "bg-terracotta-subtle/50 border-terracotta text-ink"
                            : "bg-surface border-border text-ink-secondary hover:text-ink"
                        )}
                      >
                        <p className="text-sm font-semibold text-ink">
                          {formatFulfillmentOutLabel(opt)}
                        </p>
                        <p className="text-xs text-ink-secondary">
                          {opt === "DIGITAL_ONLY"
                            ? "Nhận ảnh scan online trong Kho ảnh số"
                            : opt === "SELF_PICKUP_NEGATIVE"
                              ? "Ghé tiệm lấy lại cuộn phim sau khi xong"
                              : "Tài xế giao trả phim gốc về tận nhà"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Select
                label="Chính sách lưu giữ phim gốc"
                value={negativeHandlingPolicy}
                options={allowedNegativePolicies}
                onChange={(e) => setFulfillment({ negativeHandlingPolicy: e.target.value })}
              />

              {needsShippingAddress && (
                <div className="p-4 rounded-[var(--radius-control)] bg-surface border border-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-terracotta-cta" />
                      <span>Địa chỉ giao nhận phim</span>
                    </p>
                  </div>

                  {!isAuthenticated ? (
                    <p className="text-xs text-ink-secondary">
                      Bạn cần{" "}
                      <Link
                        to={buildLoginRedirectUrl(location.pathname, location.search)}
                        className="text-terracotta-cta font-medium underline"
                      >
                        đăng nhập
                      </Link>{" "}
                      để chọn hoặc thêm địa chỉ giao nhận ngay tại đây.
                    </p>
                  ) : (
                    <InlineAddressPicker
                      label="Chọn hoặc thêm địa chỉ lấy / trả phim"
                      selectedAddressId={selectedAddressId}
                      onSelectAddress={(nextId, addr) => {
                        setFulfillment({ selectedAddressId: nextId || null });
                        setSelectedAddressObjState(addr ?? null);
                      }}
                    />
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                  ← Quay lại Bước 1
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={!isStep2Valid}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  onClick={() => setStep(3)}
                >
                  Tiếp theo: Xác nhận &amp; Thanh toán
                </Button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="space-y-6 bg-canvas border border-border rounded-[var(--radius-card)] p-6 shadow-[var(--shadow-editorial-card)]">
              <h2 className="text-xl font-semibold font-serif text-ink">
                Bước 3 · Chọn phương thức thanh toán
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setGatewayProvider("VNPAY")}
                  className={cn(
                    "p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2",
                    gatewayProvider === "VNPAY"
                      ? "bg-terracotta-subtle/45 border-terracotta ring-1 ring-terracotta/25"
                      : "bg-surface border-border hover:border-border-strong"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <CreditCard className="w-4 h-4 text-terracotta-cta" />
                      <span>Cổng thanh toán VNPay</span>
                    </div>
                    <Badge variant="neutral" size="sm">
                      <QrCode className="w-3 h-3 mr-1" />
                      QR
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    Chuyển thẳng sang cổng VNPay quét mã QR ngân hàng hoặc thẻ ATM/Visa.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setGatewayProvider("INTERNAL_WALLET")}
                  className={cn(
                    "p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2",
                    gatewayProvider === "INTERNAL_WALLET"
                      ? "bg-terracotta-subtle/45 border-terracotta ring-1 ring-terracotta/25"
                      : "bg-surface border-border hover:border-border-strong"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <Wallet className="w-4 h-4 text-terracotta-cta" />
                      <span>Ví AnalogHub</span>
                    </div>
                    {isAuthenticated && walletAvailableVnd !== null ? (
                      <Badge variant={walletHasEnoughBalance ? "sage" : "amber"} size="sm">
                        {walletHasEnoughBalance ? "Đủ thanh toán" : "Chưa đủ số dư"}
                      </Badge>
                    ) : (
                      <Badge variant="sage" size="sm">
                        Tức thì
                      </Badge>
                    )}
                  </div>

                  {isAuthenticated && walletAvailableVnd !== null ? (
                    <div className="space-y-1.5">
                      <p className="text-xs text-ink-secondary">
                        Trừ ví tự động · Số dư khả dụng:{" "}
                        <strong className="text-ink font-semibold">
                          {formatVnd(walletAvailableVnd)}
                        </strong>
                      </p>
                      {!walletHasEnoughBalance && (
                        <div className="flex items-center justify-between gap-2 text-[11px] text-amber-text bg-amber-bg px-2.5 py-1.5 rounded-lg">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Thiếu {formatVnd(grandTotalVnd - walletAvailableVnd)}
                          </span>
                          <Link
                            to="/orders-wallet"
                            onClick={(e) => e.stopPropagation()}
                            className="font-semibold underline shrink-0"
                          >
                            Nạp thêm
                          </Link>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-ink-secondary">
                      Thanh toán nhanh tức thì bằng số dư khả dụng trong ví của bạn.
                    </p>
                  )}
                </button>
              </div>

              <div className="p-4 rounded-[var(--radius-control)] bg-sage-bg border border-sage-text/20 flex items-start gap-2.5 text-xs text-ink-secondary">
                <ShieldCheck className="w-4 h-4 text-sage-text shrink-0 mt-0.5" />
                <span>
                  {formatNegativePolicyLabel(negativeHandlingPolicy)} · Hoàn 100% phí scan nếu
                  cuộn phim trắng không lên hình.
                </span>
              </div>

              {!isAuthenticated && (
                <div className="p-4 rounded-[var(--radius-control)] bg-amber-bg border border-amber-text/20 text-xs text-amber-text">
                  Bạn chưa đăng nhập. Khi bấm nút xác nhận, cấu hình cuộn phim hiện tại sẽ được
                  giữ nguyên để bạn đăng nhập và hoàn tất ngay.
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                  ← Quay lại Bước 2
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  isLoading={submitMutation.isPending || isLabDetailLoading}
                  disabled={
                    !effectivePayeeUserId ||
                    (gatewayProvider === "INTERNAL_WALLET" &&
                      isAuthenticated &&
                      walletAvailableVnd !== null &&
                      !walletHasEnoughBalance)
                  }
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate(buildLoginRedirectUrl(location.pathname, location.search));
                      return;
                    }
                    submitMutation.mutate();
                  }}
                >
                  Xác nhận đặt lịch &amp; Thanh toán
                </Button>
              </div>
            </section>
          )}
        </div>

        {/* Right Sticky Transparent Breakdown (4 Cols — Stitch UI-04) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-canvas border border-border rounded-[var(--radius-card)] p-5 sm:p-6 shadow-[var(--shadow-editorial-card)] space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-border">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Tóm tắt đơn đặt lịch
              </p>
              <h2 className="text-base font-semibold font-serif text-ink truncate mt-0.5">
                {labName}
              </h2>
              {labAddress && (
                <p className="text-[11px] text-ink-secondary line-clamp-1">{labAddress}</p>
              )}
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-border text-xs font-semibold text-ink shrink-0">
              <Star className="w-3 h-3 fill-terracotta text-terracotta" />
              {labDetail?.lab?.avgRating ? labDetail.lab.avgRating.toFixed(1) : "4.9"}
            </span>
          </div>

          <div className="space-y-2.5 text-sm divide-y divide-border">
            {items.map((item) => {
              const printExtra = item.printOption?.enabled
                ? item.printOption.pricePerRollVnd * item.rollQuantity
                : 0;
              return (
                <div key={item.draftItemId} className="pt-2.5 first:pt-0 flex justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-ink text-xs sm:text-sm">
                      {item.rollQuantity} × {item.packageName}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {formatFilmFormatLabel(item.filmFormat)}
                      {item.filmStockName ? ` · ${item.filmStockName}` : ""}
                      {item.pushPullStops !== 0
                        ? ` · ${item.pushPullStops > 0 ? `+${item.pushPullStops}` : item.pushPullStops} stop`
                        : ""}
                    </p>
                    {item.printOption?.enabled && (
                      <p className="text-[11px] text-terracotta-cta mt-0.5">
                        + In ảnh {item.printOption.size === "13x18" ? "13×18 cm" : "10×15 cm"} (
                        {item.printOption.finish === "GLOSSY" ? "Glossy" : "Matte"})
                      </p>
                    )}
                  </div>
                  <span className="font-semibold text-ink text-xs sm:text-sm shrink-0">
                    {formatVnd(item.unitPriceVnd * item.rollQuantity + printExtra)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-border space-y-2 text-xs text-ink-secondary">
            <div className="flex justify-between gap-2">
              <span>Gửi phim:</span>
              <span className="text-ink font-medium text-right">
                {formatFulfillmentInLabel(fulfillmentIn)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Nhận phim gốc:</span>
              <span className="text-ink font-medium text-right">
                {formatFulfillmentOutLabel(fulfillmentOut)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Lưu giữ phim gốc:</span>
              <span className="text-ink font-medium text-right">
                {formatNegativePolicyLabel(negativeHandlingPolicy)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-border space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between text-ink-secondary">
              <span>Tiền tráng &amp; scan ({totalRolls} cuộn)</span>
              <span>{formatVnd(devScanSubtotalVnd)}</span>
            </div>
            {printAddOnTotalVnd > 0 && (
              <div className="flex justify-between text-ink-secondary">
                <span>Phụ phí in ảnh (Printing)</span>
                <span>{formatVnd(printAddOnTotalVnd)}</span>
              </div>
            )}
            <div className="flex justify-between text-ink-secondary">
              <span>Phí giao nhận phim tận nơi</span>
              <span>{formatVnd(deliveryFeeVnd, { freeLabel: "Miễn phí" })}</span>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <span>Lưu trữ AnalogCloud</span>
              <span className="text-sage-text font-medium">Miễn phí (60 ngày)</span>
            </div>
            <div className="pt-2.5 border-t border-border flex justify-between items-baseline">
              <span className="font-semibold text-ink">Tổng thanh toán</span>
              <span className="font-serif text-xl font-semibold text-terracotta-cta">
                {formatVnd(grandTotalVnd)}
              </span>
            </div>
            <p className="text-[11px] text-ink-muted text-right">
              Đã bao gồm VAT &amp; bảo hiểm SafeLab
            </p>
          </div>

          {/* Estimated Delivery & SafeLab Trust Strip */}
          <div className="rounded-xl bg-surface border border-border p-3.5 space-y-2 text-xs">
            <div className="flex items-start gap-2 text-ink">
              <Clock className="w-3.5 h-3.5 text-terracotta-cta shrink-0 mt-0.5" />
              <span>
                <strong>Dự kiến có ảnh số:</strong> Trong vòng 16–24 giờ kể từ khi Lab check-in
                cuộn phim.
              </span>
            </div>
            <div className="flex items-start gap-2 text-sage-text">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>Hoàn 100% phí scan nếu cuộn trắng · Bảo quản âm bản trong bìa acid-free.</span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
