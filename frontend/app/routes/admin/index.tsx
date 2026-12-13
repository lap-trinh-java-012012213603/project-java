import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router";
import { adminApi } from "@/features/admin/api/adminApi";
import type {
  ApprovalDecisionCode,
  DisputeResolutionDecisionCode,
  DisputeSummaryAdminItem,
  PayoutRequestAdminItem,
  RoleApplicationAdminItem,
  ServiceCategoryGroupCode,
} from "@/features/admin/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatRelativeTimeVi, formatVnd } from "@/shared/utils/formatters";

const ROLE_LABELS: Record<string, string> = {
  LAB_OWNER: "Đăng ký mở Phòng Lab",
  EXPERT: "Nâng vai trò Chuyên gia nhiếp ảnh",
  DELIVERY_PARTNER: "Đăng ký Đối tác giao nhận",
};

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();

  const kpisQuery = useQuery({
    queryKey: queryKeys.admin.summary(),
    queryFn: () => adminApi.getDashboardKpis(),
  });

  const roleAppsQuery = useQuery({
    queryKey: queryKeys.admin.roleApplications({ status: "PENDING", page: 0, size: 3 }),
    queryFn: () => adminApi.listRoleApplications({ status: "PENDING", page: 0, size: 3 }),
  });

  const disputesQuery = useQuery({
    queryKey: queryKeys.admin.disputes({ page: 0, size: 3 }),
    queryFn: () => adminApi.listDisputes({ page: 0, size: 3 }),
  });

  const reconcileQuery = useQuery({
    queryKey: queryKeys.admin.reconcile(),
    queryFn: () => adminApi.reconcileLedger(),
  });

  const payoutsQuery = useQuery({
    queryKey: queryKeys.admin.payouts({ status: "PENDING_APPROVAL", page: 0, size: 3 }),
    queryFn: () => adminApi.listPayoutRequests({ status: "PENDING_APPROVAL", page: 0, size: 3 }),
  });

  const feeRulesQuery = useQuery({
    queryKey: queryKeys.admin.feeRules(),
    queryFn: () => adminApi.getFeeRules(),
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.admin.serviceCategories({ activeOnly: false }),
    queryFn: () => adminApi.getServiceCategories(false),
  });

  // Quick fee & category config form state
  const [labFeePercent, setLabFeePercent] = useState("8");
  const [escrowFeePercent, setEscrowFeePercent] = useState("3.5");
  const [enabledGroups, setEnabledGroups] = useState<Record<ServiceCategoryGroupCode, boolean>>({
    DEVELOPING: true,
    SCANNING: true,
    PRINTING: true,
  });
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [configReason, setConfigReason] = useState("");

  useEffect(() => {
    if (feeRulesQuery.data && feeRulesQuery.data.length > 0) {
      const labRule = feeRulesQuery.data.find((f) => f.feeScope === "LAB_ORDER");
      const marketRule = feeRulesQuery.data.find((f) => f.feeScope === "MARKETPLACE_SALE");
      if (labRule) {
        const pct = labRule.commissionRate <= 1 ? labRule.commissionRate * 100 : labRule.commissionRate;
        setLabFeePercent(String(Number(pct.toFixed(2))));
      }
      if (marketRule) {
        const pct =
          marketRule.commissionRate <= 1
            ? marketRule.commissionRate * 100
            : marketRule.commissionRate;
        setEscrowFeePercent(String(Number(pct.toFixed(2))));
      }
    }
  }, [feeRulesQuery.data]);

  useEffect(() => {
    if (categoriesQuery.data && categoriesQuery.data.length > 0) {
      const next: Record<ServiceCategoryGroupCode, boolean> = {
        DEVELOPING: categoriesQuery.data.some(
          (c) => c.categoryGroup === "DEVELOPING" && c.isActive
        ),
        SCANNING: categoriesQuery.data.some((c) => c.categoryGroup === "SCANNING" && c.isActive),
        PRINTING: categoriesQuery.data.some((c) => c.categoryGroup === "PRINTING" && c.isActive),
      };
      setEnabledGroups(next);
    }
  }, [categoriesQuery.data]);

  // Quick approval modal state
  const [approvalModal, setApprovalModal] = useState<{
    app: RoleApplicationAdminItem;
    decision: ApprovalDecisionCode;
  } | null>(null);
  const [approvalNote, setApprovalNote] = useState("");
  const [previewApp, setPreviewApp] = useState<RoleApplicationAdminItem | null>(null);

  // Quick dispute modal state
  const [disputeModal, setDisputeModal] = useState<{
    dispute: DisputeSummaryAdminItem;
    decision: DisputeResolutionDecisionCode;
  } | null>(null);
  const [disputeNote, setDisputeNote] = useState("");

  // Quick payout modal state
  const [payoutModal, setPayoutModal] = useState<PayoutRequestAdminItem | null>(null);
  const [payoutBankRef, setPayoutBankRef] = useState("");
  const [payoutNote, setPayoutNote] = useState("");

  const decideRoleMutation = useMutation({
    mutationFn: ({ appId, decision, note }: { appId: string; decision: ApprovalDecisionCode; note: string }) =>
      adminApi.decideRoleApplication(appId, { decision, reviewNote: note }),
    onSuccess: () => {
      notifySuccess("Đã cập nhật quyết định thẩm định hồ sơ.");
      setApprovalModal(null);
      setApprovalNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const resolveDisputeMutation = useMutation({
    mutationFn: async ({
      disputeId,
      decision,
      note,
    }: {
      disputeId: string;
      decision: DisputeResolutionDecisionCode;
      note: string;
    }) => {
      const detail = await adminApi.getDisputeDetail(disputeId);
      const remaining = detail.escrowSnapshot?.disputableRemainingAmountVnd ?? 0;
      return adminApi.resolveDispute(disputeId, {
        resolutionDecision: decision,
        refundToBuyerVnd: decision === "REFUND_BUYER" ? remaining : 0,
        releaseToSellerVnd: decision === "RELEASE_SELLER" ? remaining : 0,
        waivePlatformCommission: decision === "REFUND_BUYER",
        resolutionNote: note,
      });
    },
    onSuccess: () => {
      notifySuccess("Đã ghi nhận phán quyết tranh chấp Escrow.");
      setDisputeModal(null);
      setDisputeNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const decidePayoutMutation = useMutation({
    mutationFn: ({
      payoutId,
      bankRef,
      note,
    }: {
      payoutId: string;
      bankRef: string;
      note: string;
    }) =>
      adminApi.decidePayoutRequest(payoutId, {
        decision: "APPROVE_COMPLETED",
        bankTransferRef: bankRef,
        reviewNote: note,
      }),
    onSuccess: () => {
      notifySuccess("Đã duyệt lệnh chi rút tiền thành công.");
      setPayoutModal(null);
      setPayoutBankRef("");
      setPayoutNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      adminApi.savePlatformConfig({
        labCommissionPercent: Number(labFeePercent) || 0,
        marketEscrowPercent: Number(escrowFeePercent) || 0,
        enabledGroups,
        reasonNote: configReason.trim(),
      }),
    onSuccess: () => {
      notifySuccess("Đã lưu cấu hình phí sàn & danh mục dịch vụ.");
      setConfigModalOpen(false);
      setConfigReason("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const kpis = kpisQuery.data;
  const roleApps = roleAppsQuery.data?.items ?? [];
  const roleAppsTotal = roleAppsQuery.data?.totalElements ?? roleApps.length;
  const disputes = disputesQuery.data?.items ?? [];
  const disputesTotal = disputesQuery.data?.totalElements ?? disputes.length;
  const payouts = payoutsQuery.data?.items ?? [];
  const reconcile = reconcileQuery.data;
  const urgentCount =
    kpis?.urgentPendingCount ?? Math.max(0, roleAppsTotal + disputesTotal);

  return (
    <div className="space-y-6">
      {/* 1. Top 4 Platform Health KPI Cards */}
      <section
        aria-label="Chỉ số sức khỏe hệ sinh thái"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
      >
        <div className="bg-canvas border border-border rounded-2xl p-5 flex flex-col justify-between shadow-[var(--shadow-editorial-sm)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-ink-secondary">Tổng GMV tháng</span>
            <TrendingUp className="w-4 h-4 text-terracotta-cta" />
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span className="font-serif text-2xl font-semibold text-ink">
              {formatVnd(kpis?.monthlyGmvVnd ?? 1280000000)}
            </span>
            <Badge variant="sage" size="sm">
              +{kpis?.gmvGrowthPercent ?? 16.4}%
            </Badge>
          </div>
        </div>

        <div className="bg-canvas border border-border rounded-2xl p-5 flex flex-col justify-between shadow-[var(--shadow-editorial-sm)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-ink-secondary">Phòng Lab hoạt động</span>
            <Camera className="w-4 h-4 text-terracotta-cta" />
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span className="font-serif text-2xl font-semibold text-ink">
              {kpis?.activeLabsCount ?? 42} Lab
            </span>
            <Badge variant="sage" size="sm">
              Đang trực tuyến
            </Badge>
          </div>
        </div>

        <div className="bg-canvas border border-border rounded-2xl p-5 flex flex-col justify-between shadow-[var(--shadow-editorial-sm)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-ink-secondary">
              Tiền đang ký quỹ Escrow
            </span>
            <ShieldCheck className="w-4 h-4 text-terracotta-cta" />
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span className="font-serif text-2xl font-semibold text-ink">
              {formatVnd(
                reconcile?.systemEscrowBalanceVnd ?? kpis?.escrowHeldVnd ?? 184500000
              )}
            </span>
            <Badge variant="neutral" size="sm">
              SafeTrade 72h &amp; SafeLab
            </Badge>
          </div>
        </div>

        <div className="bg-canvas border border-border rounded-2xl p-5 flex flex-col justify-between shadow-[var(--shadow-editorial-sm)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-ink-secondary">
              Yêu cầu chờ duyệt &amp; Tranh chấp
            </span>
            <AlertTriangle className="w-4 h-4 text-brick-text" />
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <span className="font-serif text-2xl font-semibold text-ink">{urgentCount}</span>
            <Badge variant="red" size="sm">
              Cần xử lý ngay
            </Badge>
          </div>
        </div>
      </section>

      {/* 2. Middle 2-Column Operational Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column: Hàng đợi Phê duyệt Phòng Lab & Nâng vai trò (7 cols) */}
        <div className="xl:col-span-7 bg-canvas border border-border rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink">
                Hàng đợi Phê duyệt Phòng Lab &amp; Nâng vai trò
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {roleAppsTotal} hồ sơ đang chờ thẩm định pháp lý và năng lực thiết bị
              </p>
            </div>
            <Link
              to="/admin/approvals"
              className="text-xs font-semibold text-terracotta-cta hover:underline shrink-0"
            >
              Xem tất cả ({roleAppsTotal})
            </Link>
          </div>

          {roleApps.length === 0 ? (
            <div className="py-8 text-center text-sm text-ink-muted border border-dashed border-border rounded-xl">
              Hiện không có hồ sơ nâng cấp vai trò nào đang chờ duyệt.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {roleApps.map((item) => (
                <div
                  key={item.applicationId}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-ink">
                        {item.applicant.fullName}
                      </span>
                      <span className="text-xs text-ink-secondary">
                        — {ROLE_LABELS[item.requestedRole] || item.requestedRole}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="sage" size="sm">
                        Đã nộp hồ sơ năng lực
                      </Badge>
                      <span className="text-[11px] text-ink-muted">
                        {item.applicant.email} · {formatRelativeTimeVi(item.submittedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewApp(item)}
                    >
                      Xem hồ sơ
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setApprovalNote("");
                        setApprovalModal({ app: item, decision: "APPROVE" });
                      }}
                    >
                      Phê duyệt
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setApprovalNote("");
                        setApprovalModal({ app: item, decision: "REJECT" });
                      }}
                    >
                      Từ chối
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Phân xử Tranh chấp Escrow ưu tiên (5 cols) */}
        <div className="xl:col-span-5 bg-canvas border border-border rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink">
                Phân xử Tranh chấp Escrow ưu tiên
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {disputesTotal} vụ việc đang tạm giữ tiền ký quỹ
              </p>
            </div>
            <Link
              to="/admin/disputes"
              className="text-xs font-semibold text-terracotta-cta hover:underline shrink-0"
            >
              Tất cả ({disputesTotal})
            </Link>
          </div>

          {disputes.length === 0 ? (
            <div className="py-8 text-center text-sm text-ink-muted border border-dashed border-border rounded-xl">
              Không có tranh chấp Escrow nào cần xử lý khẩn.
            </div>
          ) : (
            <div className="space-y-4">
              {disputes.map((d) => {
                const isLabDispute = d.disputeType === "LAB_ORDER_DISPUTE";
                return (
                  <div
                    key={d.disputeId}
                    className="p-4 rounded-xl bg-surface border border-border space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-brick-text">
                        #{d.disputeCode}
                      </span>
                      <Badge variant={d.status === "RESOLVED" ? "sage" : "amber"} size="sm">
                        {d.status}
                      </Badge>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {isLabDispute
                          ? "Tranh chấp chất lượng tráng / scan cuộn phim"
                          : "Tranh chấp thiết bị Chợ máy ảnh SafeTrade 72h"}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                        {isLabDispute && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-canvas border border-border text-ink-secondary">
                            <Bot className="w-3.5 h-3.5 text-terracotta-cta" />
                            AI Scan QC Report attached
                          </span>
                        )}
                        <span className="text-[11px] text-ink-muted">
                          {d.evidenceCount} bằng chứng · {formatRelativeTimeVi(d.createdAt)}
                        </span>
                      </div>
                    </div>

                    {d.status !== "RESOLVED" && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="border-brick-text text-brick-text hover:bg-brick-bg"
                          onClick={() => {
                            setDisputeNote("");
                            setDisputeModal({ dispute: d, decision: "REFUND_BUYER" });
                          }}
                        >
                          Hoàn tiền người mua
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setDisputeNote("");
                            setDisputeModal({ dispute: d, decision: "RELEASE_SELLER" });
                          }}
                        >
                          Giải ngân đối tác
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. Bottom Compact 2-Column Governance Strip */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Left: Đối soát Sổ cái & Lệnh rút tiền chờ duyệt */}
        <div className="bg-canvas border border-border rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Đối soát Sổ cái &amp; Lệnh rút tiền chờ duyệt
              </h2>
              {reconcile?.balanced !== false ? (
                <Badge variant="sage" size="md" className="gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Sổ cái cân bằng (Balanced Ledger)
                </Badge>
              ) : (
                <Badge variant="red" size="md">
                  Lệch sổ cái: {formatVnd(reconcile.discrepancyVnd)}
                </Badge>
              )}
            </div>

            {payouts.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted border border-dashed border-border rounded-xl">
                Không có lệnh rút tiền nào đang chờ duyệt chi.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {payouts.map((p) => (
                  <div
                    key={p.payoutRequestId}
                    className="py-3 flex items-center justify-between gap-4 flex-wrap"
                  >
                    <div>
                      <p className="text-sm font-medium text-ink">{p.requester.fullName}</p>
                      <p className="text-xs text-ink-muted">
                        {p.bankCode} · {p.bankAccountNo} ({p.bankAccountName})
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-ink">
                        {formatVnd(p.amountVnd)}
                      </span>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setPayoutBankRef("");
                          setPayoutNote("");
                          setPayoutModal(p);
                        }}
                      >
                        Duyệt chi
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-border flex items-center justify-between text-xs text-ink-muted">
            <span>
              Tổng bút toán đối ứng: {reconcile?.totalLedgerEntries ?? 0} dòng
            </span>
            <Link
              to="/admin/payments"
              className="font-semibold text-terracotta-cta hover:underline"
            >
              Mở trang Đối soát Sổ cái →
            </Link>
          </div>
        </div>

        {/* Right: Cấu hình Phí sàn & Danh mục dịch vụ */}
        <div className="bg-canvas border border-border rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Cấu hình Phí sàn &amp; Danh mục dịch vụ
              </h2>
              <span className="text-xs text-ink-muted">Áp dụng tức thì</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <Input
                label="Phí hoa hồng Lab (%)"
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={labFeePercent}
                onChange={(e) => setLabFeePercent(e.target.value)}
              />
              <Input
                label="Phí bảo chứng Escrow Chợ (%)"
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={escrowFeePercent}
                onChange={(e) => setEscrowFeePercent(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-between gap-4 flex-wrap pt-3 border-t border-border">
              <div className="flex items-center gap-4 flex-wrap">
                {(
                  [
                    ["DEVELOPING", "Tráng phim (Developing)"],
                    ["SCANNING", "Scan phim (Scanning)"],
                    ["PRINTING", "In ảnh (Printing)"],
                  ] as Array<[ServiceCategoryGroupCode, string]>
                ).map(([groupCode, label]) => (
                  <label
                    key={groupCode}
                    className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={enabledGroups[groupCode]}
                      onChange={(e) =>
                        setEnabledGroups((prev) => ({
                          ...prev,
                          [groupCode]: e.target.checked,
                        }))
                      }
                      className="rounded border-border-strong text-terracotta-cta focus:ring-terracotta"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setConfigReason("");
                  setConfigModalOpen(true);
                }}
              >
                Lưu cấu hình
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Modal xem nhanh hồ sơ */}
      <Modal
        isOpen={Boolean(previewApp)}
        onClose={() => setPreviewApp(null)}
        title="Chi tiết hồ sơ đăng ký vai trò"
        description={previewApp?.applicant.fullName}
        maxWidth="lg"
        footer={
          <Button variant="outline" size="sm" onClick={() => setPreviewApp(null)}>
            Đóng
          </Button>
        }
      >
        {previewApp && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface border border-border">
              <div>
                <p className="text-xs text-ink-muted">Người nộp</p>
                <p className="font-semibold text-ink">{previewApp.applicant.fullName}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Vai trò yêu cầu</p>
                <p className="font-semibold text-terracotta-cta">
                  {ROLE_LABELS[previewApp.requestedRole] || previewApp.requestedRole}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Email</p>
                <p className="text-ink">{previewApp.applicant.email}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Số điện thoại</p>
                <p className="text-ink">{previewApp.applicant.phoneNumber || "Chưa cập nhật"}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-secondary mb-1.5">
                Hồ sơ năng lực &amp; thiết bị (Portfolio Payload)
              </p>
              <pre className="p-3.5 rounded-xl bg-surface border border-border text-xs text-ink overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(previewApp.portfolioPayload ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal xác nhận duyệt / từ chối hồ sơ */}
      <Modal
        isOpen={Boolean(approvalModal)}
        onClose={() => setApprovalModal(null)}
        title={
          approvalModal?.decision === "APPROVE"
            ? "Xác nhận phê duyệt hồ sơ"
            : "Xác nhận từ chối hồ sơ"
        }
        description="Bắt buộc nhập lý do thẩm định (tối thiểu 10 ký tự) để lưu vào Nhật ký kiểm toán."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setApprovalModal(null)}>
              Hủy
            </Button>
            <Button
              variant={approvalModal?.decision === "APPROVE" ? "primary" : "danger"}
              size="sm"
              isLoading={decideRoleMutation.isPending}
              disabled={approvalNote.trim().length < 10}
              onClick={() => {
                if (!approvalModal) return;
                decideRoleMutation.mutate({
                  appId: approvalModal.app.applicationId,
                  decision: approvalModal.decision,
                  note: approvalNote,
                });
              }}
            >
              Xác nhận
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do thẩm định"
          required
          placeholder="Nhập nhận xét pháp lý, chứng chỉ hoặc lý do từ chối..."
          value={approvalNote}
          onChange={(e) => setApprovalNote(e.target.value)}
          helperText={`Đã nhập ${approvalNote.trim().length}/10 ký tự tối thiểu`}
        />
      </Modal>

      {/* Modal xác nhận phán quyết nhanh tranh chấp */}
      <Modal
        isOpen={Boolean(disputeModal)}
        onClose={() => setDisputeModal(null)}
        title={
          disputeModal?.decision === "REFUND_BUYER"
            ? "Xác nhận hoàn tiền cho người mua"
            : "Xác nhận giải ngân cho đối tác"
        }
        description={`Mã tranh chấp #${disputeModal?.dispute.disputeCode ?? ""} — Bắt buộc nhập biên bản phán quyết (tối thiểu 20 ký tự).`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDisputeModal(null)}>
              Hủy
            </Button>
            <Button
              variant={disputeModal?.decision === "REFUND_BUYER" ? "danger" : "primary"}
              size="sm"
              isLoading={resolveDisputeMutation.isPending}
              disabled={disputeNote.trim().length < 20}
              onClick={() => {
                if (!disputeModal) return;
                resolveDisputeMutation.mutate({
                  disputeId: disputeModal.dispute.disputeId,
                  decision: disputeModal.decision,
                  note: disputeNote,
                });
              }}
            >
              Xác nhận phán quyết
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do phán quyết Escrow"
          required
          placeholder="Nêu rõ căn cứ bằng chứng hình ảnh, báo cáo AI Scan QC và quy định SafeTrade..."
          value={disputeNote}
          onChange={(e) => setDisputeNote(e.target.value)}
          helperText={`Đã nhập ${disputeNote.trim().length}/20 ký tự tối thiểu`}
        />
      </Modal>

      {/* Modal xác nhận duyệt chi Payout */}
      <Modal
        isOpen={Boolean(payoutModal)}
        onClose={() => setPayoutModal(null)}
        title="Xác nhận duyệt chi lệnh rút tiền"
        description={
          payoutModal
            ? `${payoutModal.requester.fullName} · ${formatVnd(payoutModal.amountVnd)}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPayoutModal(null)}>
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={decidePayoutMutation.isPending}
              disabled={payoutBankRef.trim().length < 5 || payoutNote.trim().length < 5}
              onClick={() => {
                if (!payoutModal) return;
                decidePayoutMutation.mutate({
                  payoutId: payoutModal.payoutRequestId,
                  bankRef: payoutBankRef,
                  note: payoutNote,
                });
              }}
            >
              Xác nhận đã chuyển khoản
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Mã giao dịch chuyển khoản ngân hàng (UNC / FT)"
            required
            placeholder="VD: FT26340981234"
            value={payoutBankRef}
            onChange={(e) => setPayoutBankRef(e.target.value)}
          />
          <Textarea
            label="Ghi chú đối soát"
            required
            rows={3}
            placeholder="Đã đối chiếu số dư khả dụng và chuyển khoản thành công..."
            value={payoutNote}
            onChange={(e) => setPayoutNote(e.target.value)}
          />
        </div>
      </Modal>

      {/* Modal xác nhận lưu cấu hình nhanh */}
      <Modal
        isOpen={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        title="Xác nhận cập nhật cấu hình sàn"
        description="Thay đổi tỷ lệ hoa hồng và nhóm dịch vụ sẽ được ghi lại vào Nhật ký kiểm toán."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setConfigModalOpen(false)}>
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={saveConfigMutation.isPending}
              disabled={configReason.trim().length < 5}
              onClick={() => saveConfigMutation.mutate()}
            >
              Xác nhận lưu cấu hình
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do điều chỉnh cấu hình"
          required
          rows={3}
          placeholder="Nhập căn cứ điều chỉnh biểu phí hoặc danh mục vận hành..."
          value={configReason}
          onChange={(e) => setConfigReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}
