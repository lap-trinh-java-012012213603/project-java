import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardList, Phone, Search, XCircle } from "lucide-react";
import { labWorkflowApi } from "@/features/labworkflow/api/labWorkflowApi";
import { useActiveLab } from "@/features/labworkflow/hooks/useActiveLab";
import type { LabIncomingOrderDto } from "@/features/labworkflow/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatDateTimeVi,
  formatFulfillmentInLabel,
  formatFulfillmentOutLabel,
  formatVnd,
} from "@/shared/utils/formatters";

export function meta() {
  return [
    { title: "Đơn hàng đến — AnalogHub Lab" },
    { name: "description", content: "Tiếp nhận, xác nhận hoặc từ chối đơn đặt tráng scan phim." },
  ];
}

const STATUS_FILTERS = [
  { id: "ALL", label: "Tất cả đơn" },
  { id: "PAID_WAITING_FILM", label: "Chờ xác nhận" },
  { id: "IN_LAB_PROCESSING", label: "Đang xử lý" },
  { id: "COMPLETED", label: "Hoàn thành" },
  { id: "REJECTED", label: "Đã từ chối" },
];

function getOrderBadge(status: string): { label: string; variant: "amber" | "sage" | "red" | "neutral" } {
  const s = status.toUpperCase();
  if (s === "PAID_WAITING_FILM") return { label: "Chờ xác nhận", variant: "amber" };
  if (s === "IN_LAB_PROCESSING" || s === "CONFIRMED") return { label: "Đang xử lý", variant: "sage" };
  if (s === "COMPLETED") return { label: "Hoàn thành", variant: "sage" };
  if (s === "REJECTED") return { label: "Đã từ chối", variant: "red" };
  return { label: status, variant: "neutral" };
}

export default function LabPortalOrdersPage() {
  const { labId } = useActiveLab();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [rejectTarget, setRejectTarget] = useState<LabIncomingOrderDto | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const ordersQuery = useQuery({
    queryKey: queryKeys.labPortal.orders(labId, { status: statusFilter }),
    queryFn: () => labWorkflowApi.getIncomingOrders(labId, statusFilter),
  });

  const confirmMutation = useMutation({
    mutationFn: (order: LabIncomingOrderDto) => labWorkflowApi.confirmOrder(labId, order.orderId),
    onSuccess: (res) => {
      queryClient.setQueryData<LabIncomingOrderDto[]>(
        queryKeys.labPortal.orders(labId, { status: statusFilter }),
        (old) =>
          (old || []).map((o) => (o.orderId === res.orderId ? { ...o, status: res.status } : o))
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.labPortal.kpis(labId) });
      notifySuccess("Đã xác nhận đơn hàng", "Các cuộn phim đã sẵn sàng để check-in vào Kanban.");
    },
    onError: (err) => {
      notifyError("Không thể xác nhận đơn hàng", parseApiError(err));
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ order, reason }: { order: LabIncomingOrderDto; reason: string }) =>
      labWorkflowApi.rejectOrder(labId, order.orderId, reason),
    onSuccess: (res) => {
      queryClient.setQueryData<LabIncomingOrderDto[]>(
        queryKeys.labPortal.orders(labId, { status: statusFilter }),
        (old) =>
          (old || []).map((o) => (o.orderId === res.orderId ? { ...o, status: res.status } : o))
      );
      setRejectTarget(null);
      setRejectReason("");
      notifySuccess("Đã từ chối đơn hàng", "Tiền ký quỹ sẽ được tự động hoàn lại cho khách.");
    },
    onError: (err) => {
      notifyError("Không thể từ chối đơn hàng", parseApiError(err));
    },
  });

  const orders = ordersQuery.data || [];
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.itemsSummary.toLowerCase().includes(q)
    );
  }, [orders, searchQuery]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
            Đơn hàng đến Phòng Lab
          </h1>
          <p className="text-sm text-ink-secondary">
            Xác nhận tiếp nhận đơn đặt tráng scan mới hoặc từ chối kèm lý do nếu quá tải hóa chất.
          </p>
        </div>

        <div className="w-full md:w-72">
          <Input
            placeholder="Tìm mã đơn, tên khách, gói tráng..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </header>

      {/* Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setStatusFilter(chip.id)}
            className={cn(
              "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
              statusFilter === chip.id
                ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                : "bg-canvas border-border text-ink-secondary hover:text-ink"
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Orders List */}
      {ordersQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-5 h-5" />}
          title="Chưa có đơn hàng nào trong mục này"
          description="Khi khách đặt tráng/scan tại Phòng Lab, đơn hàng mới sẽ xuất hiện tại đây."
        />
      ) : (
        <div className="space-y-3.5">
          {filteredOrders.map((order) => {
            const badge = getOrderBadge(order.status);
            const canDecide = order.status === "PAID_WAITING_FILM";
            return (
              <article
                key={order.orderId}
                className="rounded-[var(--radius-card)] bg-surface border border-border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-ink">
                      {order.orderCode}
                    </span>
                    <Badge variant={badge.variant} size="sm">
                      {badge.label}
                    </Badge>
                    <span className="text-xs text-ink-muted">
                      · {formatDateTimeVi(order.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-ink">{order.itemsSummary}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                    <span>
                      Khách: <strong className="text-ink">{order.customerName}</strong>
                    </span>
                    {order.customerPhone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-ink-muted" />
                        {order.customerPhone}
                      </span>
                    )}
                    <span>Gửi: {formatFulfillmentInLabel(order.fulfillmentIn)}</span>
                    <span>Nhận phim gốc: {formatFulfillmentOutLabel(order.fulfillmentOut)}</span>
                  </div>

                  {order.specialInstructions && (
                    <p className="text-xs text-ink-secondary bg-canvas border border-border rounded-lg px-3 py-1.5">
                      Ghi chú khách: {order.specialInstructions}
                    </p>
                  )}
                </div>

                <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-border">
                  <div className="text-left lg:text-right">
                    <p className="text-xs text-ink-muted">{order.totalRolls} cuộn phim</p>
                    <p className="text-lg font-semibold text-ink">
                      {formatVnd(order.totalAmountVnd)}
                    </p>
                  </div>

                  {canDecide && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={<XCircle className="w-3.5 h-3.5 text-brick-text" />}
                        onClick={() => {
                          setRejectTarget(order);
                          setRejectReason("");
                        }}
                      >
                        Từ chối đơn
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        isLoading={confirmMutation.isPending}
                        leftIcon={<Check className="w-3.5 h-3.5" />}
                        onClick={() => confirmMutation.mutate(order)}
                      >
                        Xác nhận
                      </Button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Từ chối đơn */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={rejectTarget ? `Từ chối đơn ${rejectTarget.orderCode}` : "Từ chối đơn hàng"}
        description="Vui lòng nêu rõ lý do từ chối để thông báo tới khách hàng và hoàn tiền ký quỹ tự động."
        maxWidth="sm"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setRejectTarget(null)}>
              Hủy
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={rejectMutation.isPending}
              disabled={rejectReason.trim().length < 5}
              onClick={() =>
                rejectTarget &&
                rejectMutation.mutate({ order: rejectTarget, reason: rejectReason.trim() })
              }
            >
              Xác nhận từ chối
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do từ chối"
          required
          rows={3}
          placeholder="Ví dụ: Bể hóa chất ECN-2 đang bảo trì định kỳ đến sáng mai..."
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}
