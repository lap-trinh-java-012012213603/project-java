import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, FileImage, Gavel, Search, ShieldAlert } from "lucide-react";
import { adminApi } from "@/features/admin/api/adminApi";
import type {
  DisputeDetailAdminItem,
  DisputeResolutionDecisionCode,
} from "@/features/admin/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { PaginationBar } from "@/shared/components/ui/PaginationBar";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatDateTimeVi, formatVnd } from "@/shared/utils/formatters";

export default function AdminDisputesPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [codeKeyword, setCodeKeyword] = useState("");
  const [page, setPage] = useState(0);
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);

  // Verdict modal state
  const [verdictModal, setVerdictModal] = useState<{
    detail: DisputeDetailAdminItem;
    decision: DisputeResolutionDecisionCode;
  } | null>(null);
  const [refundBuyerAmount, setRefundBuyerAmount] = useState("0");
  const [releaseSellerAmount, setReleaseSellerAmount] = useState("0");
  const [waiveCommission, setWaiveCommission] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");

  const disputesQuery = useQuery({
    queryKey: queryKeys.admin.disputes({
      status: statusFilter,
      disputeType: typeFilter,
      disputeCode: codeKeyword,
      page,
      size: 10,
    }),
    queryFn: () =>
      adminApi.listDisputes({
        status: statusFilter || undefined,
        disputeType: typeFilter || undefined,
        disputeCode: codeKeyword.trim() || undefined,
        page,
        size: 10,
      }),
  });

  const disputeItems = disputesQuery.data?.items ?? [];

  useEffect(() => {
    if (disputeItems.length > 0 && !selectedDisputeId) {
      setSelectedDisputeId(disputeItems[0].disputeId);
    } else if (
      disputeItems.length > 0 &&
      selectedDisputeId &&
      !disputeItems.some((d) => d.disputeId === selectedDisputeId)
    ) {
      setSelectedDisputeId(disputeItems[0].disputeId);
    }
  }, [disputeItems, selectedDisputeId]);

  const detailQuery = useQuery({
    queryKey: queryKeys.admin.dispute(selectedDisputeId ?? "none"),
    queryFn: () => adminApi.getDisputeDetail(selectedDisputeId!),
    enabled: Boolean(selectedDisputeId),
  });

  const openVerdictModal = (
    detail: DisputeDetailAdminItem,
    decision: DisputeResolutionDecisionCode
  ) => {
    const remaining = detail.escrowSnapshot?.disputableRemainingAmountVnd ?? 0;
    if (decision === "REFUND_BUYER") {
      setRefundBuyerAmount(String(remaining));
      setReleaseSellerAmount("0");
      setWaiveCommission(true);
    } else if (decision === "RELEASE_SELLER") {
      setRefundBuyerAmount("0");
      setReleaseSellerAmount(String(remaining));
      setWaiveCommission(false);
    } else {
      const half = Math.floor(remaining / 2);
      setRefundBuyerAmount(String(half));
      setReleaseSellerAmount(String(remaining - half));
      setWaiveCommission(false);
    }
    setResolutionNote("");
    setVerdictModal({ detail, decision });
  };

  const resolveMutation = useMutation({
    mutationFn: () => {
      if (!verdictModal) throw new Error("Chưa chọn vụ việc tranh chấp.");
      return adminApi.resolveDispute(verdictModal.detail.disputeId, {
        resolutionDecision: verdictModal.decision,
        refundToBuyerVnd: Math.max(0, Number(refundBuyerAmount) || 0),
        releaseToSellerVnd: Math.max(0, Number(releaseSellerAmount) || 0),
        waivePlatformCommission: waiveCommission,
        resolutionNote,
      });
    },
    onSuccess: () => {
      notifySuccess("Đã ban hành phán quyết tranh chấp Escrow thành công.");
      setVerdictModal(null);
      setResolutionNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const detail = detailQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-ink">
          Trọng tài Tranh chấp Ký quỹ Escrow
        </h2>
        <p className="text-sm text-ink-secondary mt-0.5">
          Thẩm định bằng chứng SafeLab / SafeTrade 72h, đối chiếu báo cáo AI Scan QC và giải ngân hoặc hoàn tiền ký quỹ.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-canvas border border-border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label="Tìm mã tranh chấp"
          placeholder="VD: DIS-2041"
          leftIcon={<Search className="w-4 h-4" />}
          value={codeKeyword}
          onChange={(e) => {
            setCodeKeyword(e.target.value);
            setPage(0);
          }}
        />
        <Select
          label="Loại tranh chấp"
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(0);
          }}
          options={[
            { value: "", label: "Tất cả phân hệ" },
            { value: "LAB_ORDER_DISPUTE", label: "Đơn tráng / scan Film Lab" },
            { value: "MARKETPLACE_ORDER_DISPUTE", label: "Đơn Chợ máy ảnh SafeTrade 72h" },
          ]}
        />
        <Select
          label="Trạng thái xử lý"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
          options={[
            { value: "", label: "Tất cả trạng thái" },
            { value: "OPEN", label: "Mới mở (OPEN)" },
            { value: "UNDER_REVIEW", label: "Đang thẩm định (UNDER_REVIEW)" },
            { value: "RESOLVED", label: "Đã phán quyết (RESOLVED)" },
          ]}
        />
      </div>

      {disputeItems.length === 0 ? (
        <div className="bg-canvas border border-border rounded-2xl p-8">
          <EmptyState
            title="Không tìm thấy hồ sơ tranh chấp"
            description="Hiện không có tranh chấp Escrow nào khớp với điều kiện tra cứu."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left Master List */}
          <div className="xl:col-span-5 bg-canvas border border-border rounded-2xl p-5 space-y-4">
            <div className="space-y-2.5">
              {disputeItems.map((item) => {
                const isSelected = item.disputeId === selectedDisputeId;
                const isLab = item.disputeType === "LAB_ORDER_DISPUTE";
                return (
                  <button
                    key={item.disputeId}
                    type="button"
                    onClick={() => setSelectedDisputeId(item.disputeId)}
                    className={cn(
                      "w-full text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2",
                      isSelected
                        ? "bg-terracotta-subtle/50 border-terracotta shadow-[var(--shadow-editorial-sm)]"
                        : "bg-surface border-border hover:border-border-strong"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-brick-text">
                        #{item.disputeCode}
                      </span>
                      <Badge
                        variant={item.status === "RESOLVED" ? "sage" : "amber"}
                        size="sm"
                      >
                        {item.status}
                      </Badge>
                    </div>
                    <p className="text-sm font-semibold text-ink">
                      {isLab
                        ? "Khiếu nại chất lượng Tráng & Scan Lab"
                        : "Khiếu nại máy ảnh / ống kính SafeTrade 72h"}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-ink-muted flex-wrap gap-2">
                      <span>{item.evidenceCount} tệp bằng chứng</span>
                      <span>{formatDateTimeVi(item.createdAt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <PaginationBar
              page={page}
              totalPages={disputesQuery.data?.totalPages ?? 0}
              totalElements={disputesQuery.data?.totalElements}
              pageSize={10}
              itemLabel="vụ việc"
              onPageChange={setPage}
            />
          </div>

          {/* Right Detail Inspector */}
          <div className="xl:col-span-7 bg-canvas border border-border rounded-2xl p-6 space-y-5">
            {!detail ? (
              <p className="text-sm text-ink-muted py-10 text-center">
                Đang tải hồ sơ chi tiết tranh chấp...
              </p>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-border">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-brick-text">
                        #{detail.disputeCode}
                      </span>
                      <Badge variant="outline" size="sm">
                        Đơn hàng: {detail.orderCode}
                      </Badge>
                      <Badge
                        variant={detail.status === "RESOLVED" ? "sage" : "amber"}
                        size="sm"
                      >
                        {detail.status}
                      </Badge>
                    </div>
                    <h3 className="font-serif text-xl font-semibold text-ink mt-1.5">
                      Nội dung khiếu nại từ {detail.complainant.fullName}
                    </h3>
                  </div>

                  {(detail.disputeType === "LAB_ORDER_DISPUTE" ||
                    Boolean(detail.aiScanQcExcerpt)) && (
                    <Badge variant="terracotta" size="md" className="gap-1.5 shrink-0">
                      <Bot className="w-3.5 h-3.5" />
                      AI Scan QC Report
                    </Badge>
                  )}
                </div>

                {/* Parties & Claim */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-surface border border-border">
                    <span className="text-ink-muted">Nguyên đơn (Người mua / Khách tráng)</span>
                    <p className="text-sm font-semibold text-ink mt-0.5">
                      {detail.complainant.fullName}
                    </p>
                    <p className="text-ink-secondary">{detail.complainant.email}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-surface border border-border">
                    <span className="text-ink-muted">Bị đơn (Đối tác Lab / Người bán)</span>
                    <p className="text-sm font-semibold text-ink mt-0.5">
                      {detail.respondent.fullName}
                    </p>
                    <p className="text-ink-secondary">{detail.respondent.email}</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-surface border border-border space-y-1.5">
                  <span className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-brick-text" />
                    Mô tả khiếu nại
                  </span>
                  <p className="text-sm text-ink leading-relaxed">
                    {detail.claimDescription}
                  </p>
                </div>

                {/* AI Scan QC Report Excerpt */}
                {(detail.aiScanQcExcerpt ||
                  detail.disputeType === "LAB_ORDER_DISPUTE") && (
                  <div className="p-4 rounded-xl bg-terracotta-subtle/40 border border-terracotta/30 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-terracotta-cta" />
                      <span className="text-xs font-semibold text-terracotta-cta">
                        Trích dẫn Báo cáo Kiểm định AI Scan QC 2 tầng
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-ink leading-relaxed">
                      {detail.aiScanQcExcerpt ||
                        "Hệ thống AI Scan QC đã gắn cờ nghi vấn lỗi đường sọc cảm biến máy scan trên lô khung ảnh của đơn hàng này để Quản trị viên đối chiếu."}
                    </p>
                  </div>
                )}

                {/* Escrow Financial Snapshot */}
                <div className="p-4 rounded-xl bg-surface border border-border">
                  <p className="text-xs font-semibold text-ink-secondary mb-3">
                    Số dư Ký quỹ Escrow đang phong tỏa ({detail.escrowSnapshot.status})
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-ink-muted">Tổng giá trị</span>
                      <p className="text-sm font-semibold text-ink">
                        {formatVnd(detail.escrowSnapshot.grossAmountVnd)}
                      </p>
                    </div>
                    <div>
                      <span className="text-ink-muted">Còn tranh chấp</span>
                      <p className="text-sm font-bold text-terracotta-cta">
                        {formatVnd(detail.escrowSnapshot.disputableRemainingAmountVnd)}
                      </p>
                    </div>
                    <div>
                      <span className="text-ink-muted">Phí hoa hồng sàn</span>
                      <p className="text-sm font-semibold text-ink">
                        {formatVnd(detail.escrowSnapshot.commissionFeeVnd)}
                      </p>
                    </div>
                    <div>
                      <span className="text-ink-muted">Thực nhận đối tác</span>
                      <p className="text-sm font-semibold text-ink">
                        {formatVnd(detail.escrowSnapshot.netPayoutAmountVnd)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Evidence Gallery */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-ink-secondary">
                    Bằng chứng hình ảnh hai bên cung cấp ({detail.evidences.length})
                  </p>
                  {detail.evidences.length === 0 ? (
                    <p className="text-xs text-ink-muted italic">
                      Chưa có tệp hình ảnh bằng chứng nào được tải lên.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {detail.evidences.map((ev) => (
                        <div
                          key={ev.evidenceId}
                          className="p-3 rounded-xl border border-border bg-surface flex items-start gap-3"
                        >
                          {ev.presignedViewUrl ? (
                            <img
                              src={ev.presignedViewUrl}
                              alt={ev.description}
                              className="w-16 h-16 rounded-lg object-cover border border-border shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-lg bg-pill border border-border flex items-center justify-center text-ink-muted shrink-0">
                              <FileImage className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 space-y-1">
                            <Badge variant="neutral" size="sm">
                              {ev.partyRole}
                            </Badge>
                            <p className="text-xs text-ink line-clamp-2">
                              {ev.description}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {formatDateTimeVi(ev.uploadedAt)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Existing Resolution or Verdict Buttons */}
                {detail.resolution ? (
                  <div className="p-4 rounded-xl bg-sage-bg border border-sage-text/25 space-y-1.5">
                    <p className="text-xs font-semibold text-sage-text">
                      Vụ việc đã được phán quyết ({formatDateTimeVi(detail.resolution.resolvedAt)})
                    </p>
                    <p className="text-xs text-ink">
                      Hoàn người mua:{" "}
                      <strong>{formatVnd(detail.resolution.refundToBuyerVnd)}</strong> · Giải
                      ngân đối tác:{" "}
                      <strong>{formatVnd(detail.resolution.releaseToSellerVnd)}</strong>
                    </p>
                    <p className="text-xs text-ink-secondary italic">
                      &ldquo;{detail.resolution.resolutionNote}&rdquo;
                    </p>
                  </div>
                ) : (
                  <div className="pt-4 border-t border-border flex flex-wrap items-center gap-3">
                    <Button
                      variant="danger"
                      size="md"
                      leftIcon={<Gavel className="w-4 h-4" />}
                      onClick={() => openVerdictModal(detail, "REFUND_BUYER")}
                    >
                      Hoàn tiền người mua
                    </Button>
                    <Button
                      variant="primary"
                      size="md"
                      leftIcon={<Gavel className="w-4 h-4" />}
                      onClick={() => openVerdictModal(detail, "RELEASE_SELLER")}
                    >
                      Giải ngân đối tác
                    </Button>
                    <Button
                      variant="outline"
                      size="md"
                      onClick={() => openVerdictModal(detail, "SPLIT")}
                    >
                      Chia tỷ lệ (Split)
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal xác nhận phán quyết Escrow */}
      <Modal
        isOpen={Boolean(verdictModal)}
        onClose={() => setVerdictModal(null)}
        title={
          verdictModal?.decision === "REFUND_BUYER"
            ? "Xác nhận phán quyết: Hoàn tiền người mua"
            : verdictModal?.decision === "RELEASE_SELLER"
            ? "Xác nhận phán quyết: Giải ngân đối tác"
            : "Xác nhận phán quyết: Chia tỷ lệ ký quỹ"
        }
        description={
          verdictModal
            ? `Mã vụ việc #${verdictModal.detail.disputeCode} — Bắt buộc nhập biên bản phán quyết (tối thiểu 20 ký tự).`
            : undefined
        }
        maxWidth="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setVerdictModal(null)}>
              Hủy
            </Button>
            <Button
              variant={verdictModal?.decision === "REFUND_BUYER" ? "danger" : "primary"}
              size="sm"
              isLoading={resolveMutation.isPending}
              disabled={resolutionNote.trim().length < 20}
              onClick={() => resolveMutation.mutate()}
            >
              Ban hành phán quyết
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Số tiền hoàn cho người mua (VNĐ)"
              type="number"
              min="0"
              disabled={verdictModal?.decision !== "SPLIT"}
              value={refundBuyerAmount}
              onChange={(e) => setRefundBuyerAmount(e.target.value)}
            />
            <Input
              label="Số tiền giải ngân cho đối tác (VNĐ)"
              type="number"
              min="0"
              disabled={verdictModal?.decision !== "SPLIT"}
              value={releaseSellerAmount}
              onChange={(e) => setReleaseSellerAmount(e.target.value)}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={waiveCommission}
              onChange={(e) => setWaiveCommission(e.target.checked)}
              className="rounded border-border-strong text-terracotta-cta focus:ring-terracotta"
            />
            <span>Miễn thu phí hoa hồng sàn cho giao dịch này</span>
          </label>

          <Textarea
            label="Biên bản & Lý do phán quyết"
            required
            rows={4}
            placeholder="Nêu rõ căn cứ bằng chứng hình ảnh, log AI Scan QC và điều khoản bảo vệ người mua..."
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            helperText={`Đã nhập ${resolutionNote.trim().length}/20 ký tự tối thiểu`}
          />
        </div>
      </Modal>
    </div>
  );
}
