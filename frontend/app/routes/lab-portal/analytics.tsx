import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, Building2, Save, ShieldCheck, TrendingUp, Wallet } from "lucide-react";
import { labWorkflowApi } from "@/features/labworkflow/api/labWorkflowApi";
import { useActiveLab } from "@/features/labworkflow/hooks/useActiveLab";
import { RevenueChartSvg } from "@/features/labworkflow/components/RevenueChartSvg";
import { ordersWalletApi } from "@/features/payment/api/ordersWalletApi";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatVnd } from "@/shared/utils/formatters";

export function meta() {
  return [
    { title: "Doanh thu & Hồ sơ Phòng Lab — AnalogHub Lab" },
    {
      name: "description",
      content: "Theo dõi sản lượng 7 ngày, số dư Ví Lab, yêu cầu rút tiền và cập nhật hồ sơ Phòng Lab.",
    },
  ];
}

const BANK_OPTIONS = [
  { value: "VCB", label: "Vietcombank (VCB)" },
  { value: "TCB", label: "Techcombank (TCB)" },
  { value: "MB", label: "MB Bank (MB)" },
  { value: "ACB", label: "ACB" },
  { value: "BIDV", label: "BIDV" },
  { value: "VPB", label: "VPBank" },
];

export default function LabPortalAnalyticsPage() {
  const { labId } = useActiveLab();
  const queryClient = useQueryClient();

  const analyticsQuery = useQuery({
    queryKey: queryKeys.labPortal.analytics(labId, "7d"),
    queryFn: () => labWorkflowApi.getAnalyticsDashboard(labId),
  });

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.summary(),
    queryFn: () => ordersWalletApi.getMyWallet(),
    retry: false,
  });

  // Lab profile edit form
  const [labName, setLabName] = useState("");
  const [labBio, setLabBio] = useState("");
  const [labPhone, setLabPhone] = useState("");
  const [labAddress, setLabAddress] = useState("");
  const [operatingHours, setOperatingHours] = useState("");

  // Payout modal state
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("2000000");
  const [bankCode, setBankCode] = useState("VCB");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");

  useEffect(() => {
    if (!analyticsQuery.data) return;
    setLabName(analyticsQuery.data.labName);
    setLabBio(analyticsQuery.data.bio);
    setLabPhone(analyticsQuery.data.phone);
    setLabAddress(analyticsQuery.data.fullAddress);
    setOperatingHours(analyticsQuery.data.operatingHoursSummary);
  }, [analyticsQuery.data]);

  const saveProfileMutation = useMutation({
    mutationFn: () =>
      labWorkflowApi.updateLabProfile(labId, {
        name: labName.trim(),
        bio: labBio.trim(),
        phone: labPhone.trim(),
        fullAddress: labAddress.trim(),
        operatingHoursSummary: operatingHours.trim(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.labPortal.analytics(labId, "7d") });
      notifySuccess("Đã lưu hồ sơ Phòng Lab", "Thông tin hiển thị trên trang Khám phá đã được cập nhật.");
    },
    onError: (err) => {
      notifyError("Không thể cập nhật hồ sơ Phòng Lab", parseApiError(err));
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
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet.summary() });
      setPayoutModalOpen(false);
      setBankAccountNo("");
      setBankAccountName("");
      notifySuccess(
        "Đã gửi yêu cầu rút tiền",
        `Lệnh rút ${formatVnd(res.amountVnd)} đang chờ kế toán đối soát chuyển khoản.`
      );
    },
    onError: (err) => {
      notifyError("Chưa thể tạo lệnh rút tiền", parseApiError(err));
    },
  });

  const analytics = analyticsQuery.data;
  const walletAvailableVnd =
    walletQuery.data?.availableBalanceVnd ?? analytics?.walletAvailableVnd ?? 0;
  const walletPendingEscrowVnd =
    walletQuery.data?.pendingEscrowReceivableVnd ?? analytics?.walletPendingEscrowVnd ?? 0;

  return (
    <div className="space-y-6">
      <header className="pb-5 border-b border-border space-y-1">
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
          Báo cáo Doanh thu, Ví Lab &amp; Hồ sơ tiệm
        </h1>
        <p className="text-sm text-ink-secondary">
          Theo dõi sản lượng tráng scan 7 ngày gần nhất, đối soát số dư ví rút tiền và cập nhật thông tin Phòng Lab.
        </p>
      </header>

      {analyticsQuery.isLoading || !analytics ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-8 h-80 w-full" />
          <Skeleton className="lg:col-span-4 h-80 w-full" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: 7-Day Pure SVG Chart */}
          <section className="lg:col-span-8 rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-serif text-xl font-semibold text-ink">
                  Sản lượng &amp; Doanh thu 7 ngày
                </h2>
                <p className="text-xs text-ink-secondary">
                  Tổng 7 ngày: <strong className="text-ink">{analytics.total7DayRolls} cuộn</strong> ·{" "}
                  <strong className="text-terracotta-cta">
                    {formatVnd(analytics.total7DayRevenueVnd)}
                  </strong>
                </p>
              </div>
              <Badge variant="sage" size="sm">
                <TrendingUp className="w-3.5 h-3.5 mr-1" />
                Tăng trưởng ổn định
              </Badge>
            </div>

            <RevenueChartSvg points={analytics.dailyPoints} />
          </section>

          {/* Right: Lab Wallet Card */}
          <aside className="lg:col-span-4 rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-terracotta-subtle text-terracotta-cta flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink">Ví Phòng Lab</h2>
                <p className="text-xs text-ink-muted">Giải ngân tự động khi hoàn tất bàn giao ảnh</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl bg-canvas border border-border p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-ink-secondary">Số dư Ví Lab khả dụng</span>
                  <span className="inline-flex items-center rounded-full bg-sage-bg px-2 py-0.5 text-[11px] font-semibold text-sage-text">
                    +14,2% tuần này
                  </span>
                </div>
                <p className="font-serif text-2xl font-semibold text-ink">
                  {formatVnd(walletAvailableVnd)}
                </p>
              </div>

              <div className="rounded-xl bg-canvas border border-border p-3.5 flex items-center justify-between text-xs">
                <span className="text-ink-secondary inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-sage-text" />
                  Đang ký quỹ chờ giải ngân
                </span>
                <span className="font-semibold text-ink">{formatVnd(walletPendingEscrowVnd)}</span>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              leftIcon={<Banknote className="w-4 h-4" />}
              onClick={() => setPayoutModalOpen(true)}
            >
              Yêu cầu rút tiền
            </Button>
          </aside>
        </div>
      )}

      {/* Lab Profile Update Form */}
      <section className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-terracotta-cta" />
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">Cập nhật hồ sơ Phòng Lab</h2>
            <p className="text-xs text-ink-secondary">
              Thông tin này hiển thị công khai trên trang Khám phá và Chi tiết Phòng Lab.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveProfileMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Tên Phòng Lab"
              required
              value={labName}
              onChange={(e) => setLabName(e.target.value)}
            />
            <Input
              label="Số điện thoại liên hệ"
              value={labPhone}
              onChange={(e) => setLabPhone(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Địa chỉ nhận phim"
              required
              value={labAddress}
              onChange={(e) => setLabAddress(e.target.value)}
            />
            <Input
              label="Giờ mở cửa"
              value={operatingHours}
              onChange={(e) => setOperatingHours(e.target.value)}
            />
          </div>

          <Textarea
            label="Giới thiệu Phòng Lab & phong cách scan"
            rows={3}
            value={labBio}
            onChange={(e) => setLabBio(e.target.value)}
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              isLoading={saveProfileMutation.isPending}
              leftIcon={<Save className="w-4 h-4" />}
              disabled={!labName.trim() || !labAddress.trim()}
            >
              Lưu hồ sơ Phòng Lab
            </Button>
          </div>
        </form>
      </section>

      {/* Payout Request Modal */}
      <Modal
        isOpen={payoutModalOpen}
        onClose={() => setPayoutModalOpen(false)}
        title="Yêu cầu rút tiền từ Ví Lab"
        description={`Số dư khả dụng hiện tại: ${formatVnd(walletAvailableVnd)}`}
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            payoutMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Số tiền muốn rút (VNĐ)"
            type="number"
            min={100000}
            step={50000}
            required
            value={payoutAmount}
            onChange={(e) => setPayoutAmount(e.target.value)}
          />

          <Select
            label="Ngân hàng nhận"
            value={bankCode}
            options={BANK_OPTIONS}
            onChange={(e) => setBankCode(e.target.value)}
          />

          <Input
            label="Số tài khoản ngân hàng"
            required
            placeholder="0071001234567"
            value={bankAccountNo}
            onChange={(e) => setBankAccountNo(e.target.value)}
          />

          <Input
            label="Tên chủ tài khoản (Không dấu)"
            required
            placeholder="NGUYEN QUOC HUY"
            value={bankAccountName}
            onChange={(e) => setBankAccountName(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPayoutModalOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={payoutMutation.isPending}
              disabled={
                !bankAccountNo.trim() ||
                !bankAccountName.trim() ||
                Number(payoutAmount) < 100000
              }
            >
              Gửi yêu cầu rút tiền
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
