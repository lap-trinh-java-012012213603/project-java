import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Film,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { bookingApi, calculateLabDeliveryFee } from "@/features/booking/api/bookingApi";
import type { LabOrderResponse } from "@/features/booking/types";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { iamApi } from "@/features/iam/api/iamApi";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Select } from "@/shared/components/ui/Select";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useBookingDraftStore } from "@/shared/stores/useBookingDraftStore";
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
  formatScanResolutionLabel,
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

const NEGATIVE_POLICY_OPTIONS = [
  { value: "HOLD_30_DAYS", label: "Tiệm giữ hộ phim gốc miễn phí 30 ngày" },
  { value: "RETURN_IMMEDIATELY", label: "Gửi trả phim gốc ngay sau khi quét" },
  { value: "DISPOSE_AFTER_SCAN", label: "Không cần giữ lại phim gốc" },
];

export default function BookingWizardPage() {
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

  const { data: labDetail } = useQuery({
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

  // Tự động chọn địa chỉ mặc định nếu cần giao nhận
  useEffect(() => {
    if (!selectedAddressId && addresses.length > 0) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      setFulfillment({ selectedAddressId: def.id });
    }
  }, [addresses, selectedAddressId, setFulfillment]);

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
  const subtotalVnd = items.reduce((sum, i) => sum + i.unitPriceVnd * i.rollQuantity, 0);
  const deliveryFeeVnd = calculateLabDeliveryFee(fulfillmentIn, fulfillmentOut);
  const grandTotalVnd = subtotalVnd + deliveryFeeVnd;

  const needsShippingAddress =
    fulfillmentIn === "PICKUP_DELIVERY" || fulfillmentOut === "RETURN_DELIVERY_NEGATIVE";

  const selectedAddressObj = addresses.find((a) => a.id === selectedAddressId) || addresses[0];

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!labId) {
        throw new Error("Vui lòng chọn Phòng Lab trước khi đặt lịch.");
      }
      if (items.length === 0) {
        throw new Error("Vui lòng thêm ít nhất 1 cuộn phim.");
      }
      if (needsShippingAddress && !selectedAddressObj) {
        throw new Error(
          "Bạn đã chọn giao nhận tận nơi. Vui lòng thêm địa chỉ trong Sổ địa chỉ trước khi tiếp tục."
        );
      }

      const addressSummary =
        needsShippingAddress && selectedAddressObj
          ? `Địa chỉ giao nhận: ${selectedAddressObj.recipientName} (${selectedAddressObj.recipientPhone}) - ${selectedAddressObj.fullAddress}, ${formatLocationArea(selectedAddressObj.provinceCode, selectedAddressObj.districtCode, selectedAddressObj.wardCode)}`
          : "";

      const order = await bookingApi.createOrder({
        labId,
        fulfillmentIn,
        fulfillmentOut,
        negativeHandlingPolicy,
        items: items.map((item, idx) => ({
          servicePackageId: item.servicePackageId,
          filmStockId: item.filmStockId || undefined,
          rollQuantity: item.rollQuantity,
          pushPullStops: item.pushPullStops,
          specialInstructions:
            idx === 0 && addressSummary
              ? [item.specialInstructions?.trim(), addressSummary].filter(Boolean).join(" | ")
              : item.specialInstructions?.trim() || undefined,
        })),
      });

      const effectivePayeeUserId = labDetail?.lab?.ownerUserId || labOwnerUserId;

      recordOrder({
        orderId: order.id,
        orderCode: order.orderCode,
        userId: user?.id,
        labId: order.labId,
        labName: labName || "Phòng Lab AnalogHub",
        labOwnerUserId: effectivePayeeUserId || undefined,
        totalRolls: order.totalRolls,
        totalAmountVnd: Number(order.totalAmountVnd),
        status: order.status,
        createdAt: order.createdAt || new Date().toISOString(),
      });

      let checkoutUrl: string | null | undefined;
      if (effectivePayeeUserId) {
        const checkout = await bookingApi.createCheckout({
          paymentPurpose: "LAB_ORDER",
          referenceId: order.id,
          referenceCode: order.orderCode,
          payeeUserId: effectivePayeeUserId,
          amountVnd: Number(order.totalAmountVnd),
          gatewayProvider,
          locale: "vn",
        });
        checkoutUrl = checkout.checkoutUrl;
      }

      return { order, checkoutUrl, gateway: gatewayProvider };
    },
    onSuccess: (result) => {
      setConfirmedOrder(result);
      resetDraft();
      notifySuccess(
        "Đặt lịch tráng phim thành công",
        `Mã đơn ${result.order.orderCode} đã được ghi nhận.`
      );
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
            <Badge variant="sage">Đặt lịch thành công</Badge>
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
              <a
                href={confirmedOrder.checkoutUrl}
                className="w-full sm:w-auto"
              >
                <Button variant="primary" size="lg" className="w-full">
                  Thanh toán ngay qua VNPay
                </Button>
              </a>
            )}
            <Link to="/orders-wallet" className="w-full sm:w-auto">
              <Button
                variant={confirmedOrder.checkoutUrl ? "outline" : "primary"}
                size="lg"
                className="w-full"
              >
                Theo dõi đơn hàng của tôi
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
                    labOwnerUserId: "owner-demo-01",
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

  return (
    <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to={`/labs/${labSlug || labId}`}
            className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại {labName}</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
            Đặt lịch tráng &amp; scan phim
          </h1>
          <p className="text-sm text-ink-secondary flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-terracotta shrink-0" />
            <span>
              {labName} · {labAddress}
            </span>
          </p>
        </div>

        {/* Stepper Pills */}
        <ol className="flex items-center gap-2 text-xs font-medium">
          {[
            { num: 1 as const, label: "1. Cấu hình phim" },
            { num: 2 as const, label: "2. Giao nhận" },
            { num: 3 as const, label: "3. Thanh toán" },
          ].map((s) => (
            <li key={s.num}>
              <button
                type="button"
                onClick={() => setStep(s.num)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer",
                  step === s.num
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                    : step > s.num
                      ? "bg-sage-bg border-sage-text/20 text-sage-text"
                      : "bg-surface border-border text-ink-muted"
                )}
              >
                {s.label}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Main Wizard Content */}
        <div className="lg:col-span-7 space-y-6">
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

              {items.map((item, idx) => (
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
              ))}

              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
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
                <p className="text-xs font-medium text-ink-secondary">1. Bạn gửi cuộn phim bằng cách nào?</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(["SELF_DROP_OFF", "PICKUP_DELIVERY"] as const).map((opt) => {
                    const active = fulfillmentIn === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFulfillment({ fulfillmentIn: opt })}
                        className={cn(
                          "p-4 rounded-[var(--radius-control)] border text-left transition-all cursor-pointer space-y-1",
                          active
                            ? "bg-terracotta-subtle/50 border-terracotta text-ink"
                            : "bg-surface border-border text-ink-secondary hover:text-ink"
                        )}
                      >
                        <p className="text-sm font-semibold text-ink">
                          {formatFulfillmentInLabel(opt)}
                        </p>
                        <p className="text-xs text-ink-secondary">
                          {opt === "SELF_DROP_OFF"
                            ? "Miễn phí · Mang trực tiếp tới quầy tiếp nhận của tiệm"
                            : "Phụ phí giao nhận tận nơi · Tài xế đến lấy tận cửa"}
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
                        onClick={() => setFulfillment({ fulfillmentOut: opt })}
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
                options={NEGATIVE_POLICY_OPTIONS}
                onChange={(e) => setFulfillment({ negativeHandlingPolicy: e.target.value })}
              />

              {needsShippingAddress && (
                <div className="p-4 rounded-[var(--radius-control)] bg-surface border border-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-terracotta-cta" />
                      <span>Địa chỉ giao nhận phim</span>
                    </p>
                    <Link
                      to="/profile"
                      className="text-xs font-medium text-terracotta-cta hover:underline"
                    >
                      Quản lý sổ địa chỉ
                    </Link>
                  </div>

                  {!isAuthenticated ? (
                    <p className="text-xs text-ink-secondary">
                      Bạn cần{" "}
                      <Link
                        to="/auth/login?redirect=/bookings/new"
                        className="text-terracotta-cta font-medium underline"
                      >
                        đăng nhập
                      </Link>{" "}
                      để chọn địa chỉ từ Sổ địa chỉ cá nhân.
                    </p>
                  ) : addresses.length === 0 ? (
                    <p className="text-xs text-amber-text">
                      Sổ địa chỉ của bạn đang trống. Vui lòng{" "}
                      <Link to="/profile" className="underline font-medium">
                        thêm địa chỉ mới tại Hồ sơ
                      </Link>{" "}
                      hoặc chọn tự mang phim tới tiệm.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {addresses.map((addr) => {
                        const selected = selectedAddressObj?.id === addr.id;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => setFulfillment({ selectedAddressId: addr.id })}
                            className={cn(
                              "w-full text-left p-3 rounded-[var(--radius-control)] border text-xs transition-colors cursor-pointer",
                              selected
                                ? "bg-canvas border-terracotta"
                                : "bg-canvas/70 border-border hover:border-border-strong"
                            )}
                          >
                            <p className="font-semibold text-ink">
                              {addr.recipientName} · {addr.recipientPhone}
                            </p>
                            <p className="text-ink-secondary mt-0.5">
                              {addr.fullAddress},{" "}
                              {formatLocationArea(
                                addr.provinceCode,
                                addr.districtCode,
                                addr.wardCode
                              )}
                            </p>
                          </button>
                        );
                      })}
                    </div>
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
                    "p-4 rounded-[var(--radius-control)] border text-left transition-all cursor-pointer space-y-1",
                    gatewayProvider === "VNPAY"
                      ? "bg-terracotta-subtle/50 border-terracotta"
                      : "bg-surface border-border"
                  )}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <CreditCard className="w-4 h-4 text-terracotta-cta" />
                    <span>Cổng thanh toán VNPay</span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    Quét QR ngân hàng nội địa hoặc thẻ ATM/Visa.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setGatewayProvider("INTERNAL_WALLET")}
                  className={cn(
                    "p-4 rounded-[var(--radius-control)] border text-left transition-all cursor-pointer space-y-1",
                    gatewayProvider === "INTERNAL_WALLET"
                      ? "bg-terracotta-subtle/50 border-terracotta"
                      : "bg-surface border-border"
                  )}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Wallet className="w-4 h-4 text-terracotta-cta" />
                    <span>Ví AnalogHub</span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    Thanh toán nhanh bằng số dư khả dụng trong ví của bạn.
                  </p>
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
                  isLoading={submitMutation.isPending}
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate("/auth/login?redirect=/bookings/new");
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

        {/* Right Sticky Transparent Breakdown */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-surface border border-border rounded-[var(--radius-card)] p-6 shadow-[var(--shadow-editorial-card)] space-y-4">
          <h2 className="text-lg font-semibold font-serif text-ink">Tóm tắt đơn đặt lịch</h2>

          <div className="space-y-2.5 text-sm divide-y divide-border">
            {items.map((item) => (
              <div key={item.draftItemId} className="pt-2.5 first:pt-0 flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {item.rollQuantity} × {item.packageName}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {formatFilmFormatLabel(item.filmFormat)}
                    {item.filmStockName ? ` · ${item.filmStockName}` : ""}
                    {item.pushPullStops !== 0
                      ? ` · ${item.pushPullStops > 0 ? `+${item.pushPullStops}` : item.pushPullStops} stop`
                      : ""}
                  </p>
                </div>
                <span className="font-semibold text-ink shrink-0">
                  {formatVnd(item.unitPriceVnd * item.rollQuantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-border space-y-2 text-xs text-ink-secondary">
            <div className="flex justify-between">
              <span>Gửi phim:</span>
              <span className="text-ink font-medium">{formatFulfillmentInLabel(fulfillmentIn)}</span>
            </div>
            <div className="flex justify-between">
              <span>Nhận phim gốc:</span>
              <span className="text-ink font-medium">
                {formatFulfillmentOutLabel(fulfillmentOut)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-border space-y-2 text-sm">
            <div className="flex justify-between text-ink-secondary">
              <span>Tiền tráng &amp; scan ({totalRolls} cuộn)</span>
              <span>{formatVnd(subtotalVnd)}</span>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <span>Phí giao nhận phim tận nơi</span>
              <span>{formatVnd(deliveryFeeVnd, { freeLabel: "Miễn phí" })}</span>
            </div>
            <div className="pt-2 border-t border-border flex justify-between items-baseline">
              <span className="font-semibold text-ink">Tổng thanh toán</span>
              <span className="text-xl font-semibold text-terracotta-cta">
                {formatVnd(grandTotalVnd)}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
