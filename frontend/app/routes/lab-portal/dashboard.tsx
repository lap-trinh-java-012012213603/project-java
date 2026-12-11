import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ClipboardList,
  Film,
  QrCode,
  Search,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useSearchParams } from "react-router";
import {
  DEFAULT_DEMO_LAB_ID,
  labWorkflowApi,
} from "@/features/labworkflow/api/labWorkflowApi";
import { BlankRollModal } from "@/features/labworkflow/components/BlankRollModal";
import { DarkroomKanbanBoard } from "@/features/labworkflow/components/DarkroomKanbanBoard";
import { QrCheckInModal } from "@/features/labworkflow/components/QrCheckInModal";
import type {
  BlankRollReportInput,
  KanbanRollCardDto,
  KanbanStageCode,
} from "@/features/labworkflow/types";
import { NotificationBellPopover } from "@/features/notification/components/NotificationBellPopover";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { useStompTopic } from "@/shared/hooks/useStompTopic";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatVnd } from "@/shared/utils/formatters";

export function meta() {
  return [
    { title: "Tổng quan & Kanban Buồng tối — AnalogHub Lab" },
    { name: "description", content: "Vận hành cuộn phim buồng tối, quét QR Check-in và theo dõi SLA." },
  ];
}

export default function LabPortalDashboardPage() {
  const labId = DEFAULT_DEMO_LAB_ID;
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState("");
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [blankRollTarget, setBlankRollTarget] = useState<KanbanRollCardDto | null>(null);
  const [updatingRollId, setUpdatingRollId] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get("checkin") === "1") {
      setQrModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("checkin");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const kpiQuery = useQuery({
    queryKey: queryKeys.labPortal.kpis(labId),
    queryFn: () => labWorkflowApi.getKpiSummary(labId),
  });

  const kanbanQuery = useQuery({
    queryKey: queryKeys.labPortal.kanban(labId),
    queryFn: () => labWorkflowApi.getKanbanRolls(labId),
  });

  // Đồng bộ Kanban realtime qua STOMP WebSocket
  useStompTopic(
    `/topic/labs/${labId}/kanban`,
    () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.labPortal.kanban(labId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.labPortal.kpis(labId) });
    },
    true
  );

  const moveStageMutation = useMutation({
    mutationFn: ({ roll, nextStage }: { roll: KanbanRollCardDto; nextStage: KanbanStageCode }) => {
      setUpdatingRollId(roll.rollId);
      return labWorkflowApi.updateRollStage(labId, roll.rollId, nextStage);
    },
    onSuccess: ({ rollId, stage }) => {
      queryClient.setQueryData<KanbanRollCardDto[]>(queryKeys.labPortal.kanban(labId), (old) =>
        (old || []).map((item) => (item.rollId === rollId ? { ...item, stage } : item))
      );
      notifySuccess("Đã cập nhật tiến độ cuộn phim");
    },
    onError: (err) => {
      notifyError("Không thể chuyển trạng thái cuộn phim", parseApiError(err));
    },
    onSettled: () => {
      setUpdatingRollId(null);
    },
  });

  const qrCheckInMutation = useMutation({
    mutationFn: (qrPayload: string) => labWorkflowApi.qrCheckIn(labId, qrPayload),
    onSuccess: (res) => {
      queryClient.setQueryData<KanbanRollCardDto[]>(queryKeys.labPortal.kanban(labId), (old) => {
        const list = old || [];
        const matched = list.find(
          (item) =>
            item.rollCode.toUpperCase() === res.rollCode.toUpperCase() ||
            item.orderCode.toUpperCase() === res.orderCode.toUpperCase()
        );
        if (matched) {
          return list.map((item) =>
            item.rollId === matched.rollId ? { ...item, stage: "CHECKED_IN" } : item
          );
        }
        return [
          {
            rollId: res.rollId,
            rollCode: res.rollCode,
            orderId: res.orderCode,
            orderCode: res.orderCode,
            customerName: "Khách vừa check-in",
            filmStockLabel: "Kodak 35mm",
            filmFormat: "FMT_135",
            processType: "C41",
            pushPullStops: 0,
            scanResolution: "STD_JPEG",
            stage: "CHECKED_IN",
            slaDeadlineAt: new Date(Date.now() + 18 * 3600_000).toISOString(),
            slaHoursRemaining: 18,
          },
          ...list,
        ];
      });
      setQrModalOpen(false);
      notifySuccess("Check-in cuộn phim thành công", res.message);
    },
    onError: (err) => {
      notifyError("Không thể check-in mã QR này", parseApiError(err));
    },
  });

  const blankRollMutation = useMutation({
    mutationFn: ({
      roll,
      input,
    }: {
      roll: KanbanRollCardDto;
      input: BlankRollReportInput;
    }) => labWorkflowApi.reportBlankRoll(labId, roll.rollId, input),
    onSuccess: (res) => {
      queryClient.setQueryData<KanbanRollCardDto[]>(queryKeys.labPortal.kanban(labId), (old) =>
        (old || []).map((item) =>
          item.rollId === res.rollId ? { ...item, isBlankRoll: true, stage: "QC_READY" } : item
        )
      );
      setBlankRollTarget(null);
      notifySuccess("Đã xử lý cuộn phim trắng", res.message);
    },
    onError: (err) => {
      notifyError("Không thể báo cuộn phim trắng", parseApiError(err));
    },
  });

  const allRolls = kanbanQuery.data || [];
  const filteredRolls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allRolls;
    return allRolls.filter(
      (r) =>
        r.rollCode.toLowerCase().includes(q) ||
        r.orderCode.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.filmStockLabel.toLowerCase().includes(q)
    );
  }, [allRolls, searchQuery]);

  const kpi = kpiQuery.data;
  const capacityPct = kpi
    ? Math.min(100, Math.round((kpi.todayCapacityUsed / Math.max(1, kpi.todayCapacityMax)) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="sage" size="sm">
              Buồng tối trực tuyến
            </Badge>
            <span className="text-xs text-ink-muted">Đồng bộ realtime qua STOMP</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
            Xin chào, {kpi?.labName || "Saigon Analog Lab"}
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="w-full sm:w-72">
            <Input
              placeholder="Tìm mã cuộn, mã đơn hoặc tên khách..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
              aria-label="Tìm mã cuộn phim trên Kanban"
            />
          </div>

          <Button
            type="button"
            variant="primary"
            leftIcon={<QrCode className="w-4 h-4" />}
            onClick={() => setQrModalOpen(true)}
          >
            Quét QR Check-in cuộn phim
          </Button>

          <div className="hidden lg:block">
            <NotificationBellPopover />
          </div>
        </div>
      </header>

      {/* 4 KPI Cards */}
      <section aria-label="Chỉ số vận hành Phòng Lab" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiQuery.isLoading || !kpi ? (
          <>
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </>
        ) : (
          <>
            <article className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Doanh thu tháng</span>
                <Wallet className="w-4 h-4 text-terracotta-cta" />
              </div>
              <p className="font-serif text-2xl font-semibold text-ink">
                {formatVnd(kpi.monthlyRevenueVnd)}
              </p>
              <p className="text-xs text-sage-text font-medium inline-flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />+{kpi.monthlyRevenueDeltaPct}% so với tháng trước
              </p>
            </article>

            <article className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Công suất hôm nay</span>
                <Film className="w-4 h-4 text-terracotta-cta" />
              </div>
              <p className="font-serif text-2xl font-semibold text-ink">
                {kpi.todayCapacityUsed} / {kpi.todayCapacityMax}{" "}
                <span className="text-xs font-sans font-normal text-ink-muted">cuộn</span>
              </p>
              <div className="w-full h-2 rounded-full bg-pill overflow-hidden">
                <div
                  className="h-full rounded-full bg-terracotta-cta transition-all"
                  style={{ width: `${capacityPct}%` }}
                />
              </div>
            </article>

            <article className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Đơn mới chờ xác nhận</span>
                <ClipboardList className="w-4 h-4 text-amber-text" />
              </div>
              <p className="font-serif text-2xl font-semibold text-ink">
                {kpi.pendingOrdersCount} đơn
              </p>
              <p className="text-xs text-amber-text font-medium">Cần duyệt trong 2 giờ tới</p>
            </article>

            <article className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Tỷ lệ đúng hẹn SLA</span>
                <CheckCircle2 className="w-4 h-4 text-sage-text" />
              </div>
              <p className="font-serif text-2xl font-semibold text-ink">{kpi.slaOnTimeRatePct}%</p>
              <p className="text-xs text-sage-text font-medium">Đạt chuẩn Phòng Lab ưu tiên</p>
            </article>
          </>
        )}
      </section>

      {/* Darkroom 5-Column Kanban Board */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">
              Bảng Kanban Buồng tối ({filteredRolls.length} cuộn)
            </h2>
            <p className="text-xs text-ink-secondary">
              Kéo-thả cuộn phim giữa 5 công đoạn hoặc bấm nút chuyển nhanh trên từng thẻ.
            </p>
          </div>
        </div>

        {kanbanQuery.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-96 w-full" />
            ))}
          </div>
        ) : (
          <DarkroomKanbanBoard
            rolls={filteredRolls}
            isUpdatingRollId={updatingRollId}
            onMoveRollStage={(roll, nextStage) =>
              moveStageMutation.mutate({ roll, nextStage })
            }
            onReportBlankRoll={(roll) => setBlankRollTarget(roll)}
          />
        )}
      </section>

      <QrCheckInModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        isSubmitting={qrCheckInMutation.isPending}
        onSubmitQrCode={(code) => qrCheckInMutation.mutate(code)}
      />

      <BlankRollModal
        roll={blankRollTarget}
        onClose={() => setBlankRollTarget(null)}
        isSubmitting={blankRollMutation.isPending}
        onConfirmBlankRoll={(roll, input) => blankRollMutation.mutate({ roll, input })}
      />
    </div>
  );
}
