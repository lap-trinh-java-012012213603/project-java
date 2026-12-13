import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, RefreshCw, TriangleAlert, Wallet } from "lucide-react";
import { adminApi } from "@/features/admin/api/adminApi";
import type {
  PayoutDecisionCode,
  PayoutRequestAdminItem,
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

type PaymentAdminTab = "payouts" | "ledger";

export default function AdminPaymentsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<PaymentAdminTab>("payouts");

  // Payouts state
  const [payoutStatus, setPayoutStatus] = useState("PENDING_APPROVAL");
  const [payoutPage, setPayoutPage] = useState(0);

  // Ledger state
  const [entryDirection, setEntryDirection] = useState("");
  const [ledgerPage, setLedgerPage] = useState(0);

  // Payout decision modal
  const [payoutDecisionTarget, setPayoutDecisionTarget] = useState<{
    payout: PayoutRequestAdminItem;
    decision: PayoutDecisionCode;
  } | null>(null);
  const [bankTransferRef, setBankTransferRef] = useState("");
  const [reviewNote, setReviewNote] = useState("");

  const reconcileQuery = useQuery({
    queryKey: queryKeys.admin.reconcile(),
    queryFn: () => adminApi.reconcileLedger(),
  });

  const payoutsQuery = useQuery({
    queryKey: queryKeys.admin.payouts({
      status: payoutStatus,
      page: payoutPage,
      size: 10,
    }),
    queryFn: () =>
      adminApi.listPayoutRequests({
        status: payoutStatus,
        page: payoutPage,
        size: 10,
      }),
    enabled: activeTab === "payouts",
  });

  const ledgerQuery = useQuery({
    queryKey: queryKeys.admin.ledger({
      entryDirection,
      page: ledgerPage,
      size: 15,
    }),
    queryFn: () =>
      adminApi.searchLedgerEntries({
        entryDirection: entryDirection || undefined,
        page: ledgerPage,
        size: 15,
      }),
    enabled: activeTab === "ledger",
  });

  const decidePayoutMutation = useMutation({
    mutationFn: () => {
      if (!payoutDecisionTarget) throw new Error("Chưa chọn lệnh rút tiền.");
      return adminApi.decidePayoutRequest(
        payoutDecisionTarget.payout.payoutRequestId,
        {
          decision: payoutDecisionTarget.decision,
          bankTransferRef:
            payoutDecisionTarget.decision === "APPROVE_COMPLETED"
              ? bankTransferRef
              : undefined,
          reviewNote,
        }
      );
    },
    onSuccess: () => {
      notifySuccess("Đã xử lý lệnh rút tiền thành công.");
      setPayoutDecisionTarget(null);
      setBankTransferRef("");
      setReviewNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const reconcile = reconcileQuery.data;
  const payouts = payoutsQuery.data?.items ?? [];
  const ledgerItems = ledgerQuery.data?.items ?? [];

  const isApproveValid =
    payoutDecisionTarget?.decision === "APPROVE_COMPLETED"
      ? bankTransferRef.trim().length >= 5 && reviewNote.trim().length >= 5
      : reviewNote.trim().length >= 5;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-ink">
            Đối soát Sổ cái kép &amp; Duyệt chi Rút tiền
          </h2>
          <p className="text-sm text-ink-secondary mt-0.5">
            Giám sát tính toàn vẹn bất biến Debit = Credit của hệ thống ví và xét duyệt lệnh rút tiền về ngân hàng.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          isLoading={reconcileQuery.isFetching}
          onClick={() => void reconcileQuery.refetch()}
        >
          Chạy đối soát lại
        </Button>
      </div>

      {/* Double-Entry Reconciliation Banner */}
      <div className="bg-canvas border border-border rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <Wallet className="w-5 h-5 text-terracotta-cta" />
            <h3 className="font-serif text-lg font-semibold text-ink">
              Báo cáo Đối soát Sổ cái kép (Double-Entry Reconciliation)
            </h3>
          </div>

          {reconcile?.balanced !== false ? (
            <Badge variant="sage" size="md" className="gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Sổ cái cân bằng (Balanced Ledger)
            </Badge>
          ) : (
            <Badge variant="red" size="md" className="gap-1.5">
              <TriangleAlert className="w-3.5 h-3.5" />
              Cảnh báo lệch sổ cái: {formatVnd(reconcile.discrepancyVnd)}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-xs text-ink-muted">Tổng phát sinh Nợ (Debit)</span>
            <p className="text-base font-semibold text-ink mt-0.5">
              {formatVnd(reconcile?.totalDebitVnd ?? 0)}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-xs text-ink-muted">Tổng phát sinh Có (Credit)</span>
            <p className="text-base font-semibold text-ink mt-0.5">
              {formatVnd(reconcile?.totalCreditVnd ?? 0)}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-xs text-ink-muted">Số dư Ví Ký quỹ Hệ thống</span>
            <p className="text-base font-semibold text-terracotta-cta mt-0.5">
              {formatVnd(reconcile?.systemEscrowBalanceVnd ?? 0)}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-xs text-ink-muted">Doanh thu Phí sàn Hệ thống</span>
            <p className="text-base font-semibold text-sage-text mt-0.5">
              {formatVnd(reconcile?.systemRevenueBalanceVnd ?? 0)}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl bg-pill p-1 border border-border">
        <button
          type="button"
          onClick={() => setActiveTab("payouts")}
          className={cn(
            "px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
            activeTab === "payouts"
              ? "bg-canvas text-terracotta-cta shadow-[var(--shadow-editorial-sm)]"
              : "text-ink-secondary hover:text-ink"
          )}
        >
          Lệnh rút tiền Payout
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("ledger")}
          className={cn(
            "px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
            activeTab === "ledger"
              ? "bg-canvas text-terracotta-cta shadow-[var(--shadow-editorial-sm)]"
              : "text-ink-secondary hover:text-ink"
          )}
        >
          Tra cứu bút toán Sổ cái kép
        </button>
      </div>

      {/* Tab 1: Payouts */}
      {activeTab === "payouts" && (
        <div className="bg-canvas border border-border rounded-2xl p-6 space-y-5">
          <div className="max-w-xs">
            <Select
              label="Trạng thái lệnh rút"
              value={payoutStatus}
              onChange={(e) => {
                setPayoutStatus(e.target.value);
                setPayoutPage(0);
              }}
              options={[
                { value: "PENDING_APPROVAL", label: "Chờ duyệt chi (PENDING_APPROVAL)" },
                { value: "COMPLETED", label: "Đã chuyển khoản (COMPLETED)" },
                { value: "REJECTED", label: "Đã từ chối & hoàn ví (REJECTED)" },
              ]}
            />
          </div>

          {payouts.length === 0 ? (
            <EmptyState
              title="Không có lệnh rút tiền nào"
              description="Chưa có yêu cầu rút tiền nào khớp với trạng thái đã chọn."
            />
          ) : (
            <div className="divide-y divide-border">
              {payouts.map((item) => (
                <div
                  key={item.payoutRequestId}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-base font-semibold text-ink">
                        {item.requester.fullName}
                      </span>
                      <span className="text-sm font-bold text-terracotta-cta">
                        {formatVnd(item.amountVnd)}
                      </span>
                      <Badge
                        variant={
                          item.status === "COMPLETED"
                            ? "sage"
                            : item.status === "REJECTED"
                            ? "red"
                            : "amber"
                        }
                        size="sm"
                      >
                        {item.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Ngân hàng: <strong>{item.bankCode}</strong> · STK:{" "}
                      <strong>{item.bankAccountNo}</strong> ({item.bankAccountName}) · Tạo
                      lúc: {formatDateTimeVi(item.createdAt)}
                    </p>
                  </div>

                  {item.status === "PENDING_APPROVAL" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setBankTransferRef("");
                          setReviewNote("");
                          setPayoutDecisionTarget({
                            payout: item,
                            decision: "APPROVE_COMPLETED",
                          });
                        }}
                      >
                        Duyệt chi
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setBankTransferRef("");
                          setReviewNote("");
                          setPayoutDecisionTarget({
                            payout: item,
                            decision: "REJECT_UNLOCK",
                          });
                        }}
                      >
                        Từ chối &amp; Mở khóa ví
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <PaginationBar
            page={payoutPage}
            totalPages={payoutsQuery.data?.totalPages ?? 0}
            totalElements={payoutsQuery.data?.totalElements}
            pageSize={10}
            itemLabel="lệnh rút tiền"
            onPageChange={setPayoutPage}
          />
        </div>
      )}

      {/* Tab 2: Ledger Search */}
      {activeTab === "ledger" && (
        <div className="bg-canvas border border-border rounded-2xl p-6 space-y-5">
          <div className="max-w-xs">
            <Select
              label="Chiều bút toán"
              value={entryDirection}
              onChange={(e) => {
                setEntryDirection(e.target.value);
                setLedgerPage(0);
              }}
              options={[
                { value: "", label: "Tất cả (DEBIT & CREDIT)" },
                { value: "DEBIT", label: "Ghi Nợ (DEBIT)" },
                { value: "CREDIT", label: "Ghi Có (CREDIT)" },
              ]}
            />
          </div>

          {ledgerItems.length === 0 ? (
            <EmptyState
              title="Chưa có bút toán sổ cái"
              description="Không tìm thấy dòng bút toán nào khớp với bộ lọc."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-ink-muted">
                    <th className="py-2.5 pr-3">Thời gian</th>
                    <th className="py-2.5 px-3">Chủ ví / Loại ví</th>
                    <th className="py-2.5 px-3">Loại nghiệp vụ</th>
                    <th className="py-2.5 px-3">Chiều</th>
                    <th className="py-2.5 px-3 text-right">Số tiền</th>
                    <th className="py-2.5 pl-3 text-right">Số dư sau GD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ledgerItems.map((entry) => (
                    <tr key={entry.ledgerEntryId}>
                      <td className="py-3 pr-3 text-ink-secondary whitespace-nowrap">
                        {formatDateTimeVi(entry.createdAt)}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-ink">
                          {entry.owner?.fullName || entry.walletType}
                        </p>
                        <p className="text-[11px] text-ink-muted">{entry.walletType}</p>
                      </td>
                      <td className="py-3 px-3 font-medium text-ink">{entry.entryType}</td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={entry.entryDirection === "CREDIT" ? "sage" : "amber"}
                          size="sm"
                        >
                          {entry.entryDirection}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink whitespace-nowrap">
                        {formatVnd(entry.amountVnd)}
                      </td>
                      <td className="py-3 pl-3 text-right text-ink-secondary whitespace-nowrap">
                        {formatVnd(entry.balanceAfterVnd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <PaginationBar
            page={ledgerPage}
            totalPages={ledgerQuery.data?.totalPages ?? 0}
            totalElements={ledgerQuery.data?.totalElements}
            pageSize={15}
            itemLabel="bút toán"
            onPageChange={setLedgerPage}
          />
        </div>
      )}

      {/* Modal xác nhận duyệt chi / từ chối Payout */}
      <Modal
        isOpen={Boolean(payoutDecisionTarget)}
        onClose={() => setPayoutDecisionTarget(null)}
        title={
          payoutDecisionTarget?.decision === "APPROVE_COMPLETED"
            ? "Xác nhận duyệt chi lệnh rút tiền"
            : "Xác nhận từ chối & mở khóa số dư ví"
        }
        description={
          payoutDecisionTarget
            ? `${payoutDecisionTarget.payout.requester.fullName} · ${formatVnd(
                payoutDecisionTarget.payout.amountVnd
              )}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPayoutDecisionTarget(null)}
            >
              Hủy
            </Button>
            <Button
              variant={
                payoutDecisionTarget?.decision === "APPROVE_COMPLETED"
                  ? "primary"
                  : "danger"
              }
              size="sm"
              isLoading={decidePayoutMutation.isPending}
              disabled={!isApproveValid}
              onClick={() => decidePayoutMutation.mutate()}
            >
              Xác nhận
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {payoutDecisionTarget?.decision === "APPROVE_COMPLETED" && (
            <Input
              label="Mã tham chiếu chuyển khoản ngân hàng (tối thiểu 5 ký tự)"
              required
              placeholder="VD: FT26340019283"
              value={bankTransferRef}
              onChange={(e) => setBankTransferRef(e.target.value)}
            />
          )}

          <Textarea
            label="Lý do / Ghi chú đối soát (tối thiểu 5 ký tự)"
            required
            rows={3}
            placeholder={
              payoutDecisionTarget?.decision === "APPROVE_COMPLETED"
                ? "Đã chuyển khoản qua ngân hàng đối tác và khớp lệnh..."
                : "Sai tên chủ tài khoản thụ hưởng, hoàn khóa số dư về ví khả dụng..."
            }
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
