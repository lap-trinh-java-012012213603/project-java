import React, { useMemo } from "react";
import {
  closestCorners,
  DndContext,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Film,
  GripVertical,
  UploadCloud,
} from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { cn } from "@/shared/utils/cn";
import { formatFilmFormatLabel, formatProcessLabel } from "@/shared/utils/formatters";
import {
  KANBAN_STAGES,
  type KanbanRollCardDto,
  type KanbanStageCode,
  type KanbanStageColumnMeta,
} from "../types";

export interface DarkroomKanbanBoardProps {
  rolls: KanbanRollCardDto[];
  isUpdatingRollId?: string | null;
  onMoveRollStage: (roll: KanbanRollCardDto, nextStage: KanbanStageCode) => void;
  onReportBlankRoll: (roll: KanbanRollCardDto) => void;
}

const STAGE_ORDER: KanbanStageCode[] = [
  "AWAITING_FILM",
  "CHECKED_IN",
  "DEVELOPING",
  "SCANNING",
  "QC_READY",
];

function getNextStage(current: KanbanStageCode): KanbanStageCode | null {
  const idx = STAGE_ORDER.indexOf(current);
  if (idx < 0 || idx >= STAGE_ORDER.length - 1) return null;
  return STAGE_ORDER[idx + 1];
}

interface SortableRollCardProps {
  roll: KanbanRollCardDto;
  isBusy: boolean;
  onMoveNext: (roll: KanbanRollCardDto, nextStage: KanbanStageCode) => void;
  onReportBlank: (roll: KanbanRollCardDto) => void;
}

const SortableRollCard: React.FC<SortableRollCardProps> = ({
  roll,
  isBusy,
  onMoveNext,
  onReportBlank,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: roll.rollId,
    data: { stage: roll.stage, roll },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const nextStage = getNextStage(roll.stage);
  const nextStageMeta = nextStage
    ? KANBAN_STAGES.find((s) => s.code === nextStage)
    : null;
  const isUrgentSla = roll.slaHoursRemaining <= 4;

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-[var(--radius-card)] bg-canvas border p-3.5 shadow-[var(--shadow-editorial-sm)] space-y-2.5 transition-shadow",
        isDragging
          ? "border-terracotta shadow-[var(--shadow-editorial-float)] opacity-90 z-20"
          : "border-border hover:border-border-strong",
        roll.isBlankRoll && "opacity-70 bg-surface"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xs font-semibold text-ink">{roll.rollCode}</span>
            {roll.isBlankRoll && (
              <Badge variant="red" size="sm">
                Phim trắng
              </Badge>
            )}
          </div>
          <p className="text-xs font-medium text-ink-secondary truncate mt-0.5">
            {roll.customerName}
          </p>
        </div>

        <button
          type="button"
          aria-label={`Kéo cuộn phim ${roll.rollCode}`}
          {...attributes}
          {...listeners}
          className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-pill cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
          <Film className="w-3.5 h-3.5 text-terracotta shrink-0" />
          <span className="truncate">{roll.filmStockLabel}</span>
        </p>

        <div className="flex flex-wrap items-center gap-1">
          <Badge variant="neutral" size="sm">
            {formatFilmFormatLabel(roll.filmFormat)}
          </Badge>
          <Badge variant="amber" size="sm">
            {formatProcessLabel(roll.processType)}
          </Badge>
          {roll.pushPullStops !== 0 && (
            <Badge variant="terracotta" size="sm">
              {roll.pushPullStops > 0 ? `Push +${roll.pushPullStops}` : `Pull ${roll.pushPullStops}`}
            </Badge>
          )}
        </div>

        {roll.specialInstructions && (
          <p className="text-[11px] text-ink-secondary bg-surface border border-border/80 rounded-lg px-2 py-1 line-clamp-2">
            {roll.specialInstructions}
          </p>
        )}
      </div>

      {/* SLA Countdown */}
      <div
        className={cn(
          "flex items-center justify-between text-[11px] px-2.5 py-1 rounded-lg border",
          roll.stage === "QC_READY"
            ? "bg-sage-bg border-sage-text/25 text-sage-text font-medium"
            : isUrgentSla
              ? "bg-brick-bg border-brick-text/20 text-brick-text font-medium"
              : "bg-surface border-border text-ink-secondary"
        )}
      >
        <span className="inline-flex items-center gap-1">
          <Clock className="w-3 h-3 shrink-0" />
          {roll.stage === "QC_READY" ? "Hoàn tất SLA" : `SLA còn ${roll.slaHoursRemaining}h`}
        </span>
        <span className="font-mono text-[10px] opacity-80">{roll.orderCode}</span>
      </div>

      {/* Quick Actions */}
      {!roll.isBlankRoll && (
        <div className="pt-2 border-t border-border/70 flex flex-wrap items-center gap-1.5">
          {nextStage && nextStageMeta && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isBusy}
              onClick={() => onMoveNext(roll, nextStage)}
              rightIcon={<ArrowRight className="w-3 h-3" />}
              className="flex-1 h-7 text-[11px] px-2"
            >
              {nextStageMeta.shortLabel}
            </Button>
          )}

          {(roll.stage === "SCANNING" || roll.stage === "QC_READY") && (
            <Link
              to={`/lab-portal/scan-upload?rollId=${encodeURIComponent(roll.rollId)}&rollCode=${encodeURIComponent(roll.rollCode)}`}
              className="flex-1"
            >
              <Button
                type="button"
                size="sm"
                variant="primary"
                leftIcon={<UploadCloud className="w-3 h-3" />}
                className="w-full h-7 text-[11px] px-2"
              >
                Upload scan
              </Button>
            </Link>
          )}

          {(roll.stage === "DEVELOPING" || roll.stage === "SCANNING") && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onReportBlank(roll)}
              title="Báo cuộn phim trắng (hoàn 100% phí scan)"
              className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-brick-text/25 bg-brick-bg/60 text-brick-text text-[11px] font-medium hover:bg-brick-bg transition-colors cursor-pointer disabled:opacity-50"
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>Cuộn trắng</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
};

interface KanbanColumnProps {
  meta: KanbanStageColumnMeta;
  rolls: KanbanRollCardDto[];
  isUpdatingRollId?: string | null;
  onMoveRollStage: (roll: KanbanRollCardDto, nextStage: KanbanStageCode) => void;
  onReportBlankRoll: (roll: KanbanRollCardDto) => void;
}

const KanbanColumn: React.FC<KanbanColumnProps> = ({
  meta,
  rolls,
  isUpdatingRollId,
  onMoveRollStage,
  onReportBlankRoll,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: meta.code,
    data: { stage: meta.code },
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={`Cột ${meta.label}`}
      className={cn(
        "rounded-[var(--radius-card)] bg-surface border p-3 flex flex-col gap-3 min-h-[420px] min-w-[260px] transition-colors",
        isOver ? "border-terracotta bg-terracotta-subtle/20" : "border-border"
      )}
    >
      <header className="flex items-center justify-between gap-2 pb-2 border-b border-border">
        <span
          className={cn(
            "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border",
            meta.accentClass
          )}
        >
          {meta.label}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-canvas border border-border text-xs font-semibold text-ink-secondary tabular-nums">
          {rolls.length}
        </span>
      </header>

      <SortableContext
        items={rolls.map((r) => r.rollId)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-2.5 flex-1">
          {rolls.length === 0 ? (
            <div className="h-24 rounded-xl border border-dashed border-border flex items-center justify-center text-xs text-ink-muted text-center px-3">
              Kéo thẻ cuộn phim vào cột này
            </div>
          ) : (
            rolls.map((roll) => (
              <SortableRollCard
                key={roll.rollId}
                roll={roll}
                isBusy={isUpdatingRollId === roll.rollId}
                onMoveNext={onMoveRollStage}
                onReportBlank={onReportBlankRoll}
              />
            ))
          )}
        </div>
      </SortableContext>
    </section>
  );
};

export const DarkroomKanbanBoard: React.FC<DarkroomKanbanBoardProps> = ({
  rolls,
  isUpdatingRollId,
  onMoveRollStage,
  onReportBlankRoll,
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const groupedByStage = useMemo(() => {
    const map: Record<KanbanStageCode, KanbanRollCardDto[]> = {
      AWAITING_FILM: [],
      CHECKED_IN: [],
      DEVELOPING: [],
      SCANNING: [],
      QC_READY: [],
    };
    rolls.forEach((roll) => {
      if (map[roll.stage]) {
        map[roll.stage].push(roll);
      } else {
        map.AWAITING_FILM.push(roll);
      }
    });
    return map;
  }, [rolls]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const draggedRoll = rolls.find((r) => r.rollId === String(active.id));
    if (!draggedRoll) return;

    const overId = String(over.id);
    let targetStage: KanbanStageCode | undefined;

    if (STAGE_ORDER.includes(overId as KanbanStageCode)) {
      targetStage = overId as KanbanStageCode;
    } else {
      const targetCard = rolls.find((r) => r.rollId === overId);
      targetStage = targetCard?.stage;
    }

    if (targetStage && targetStage !== draggedRoll.stage) {
      onMoveRollStage(draggedRoll, targetStage);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragEnd={handleDragEnd}
    >
      <div className="overflow-x-auto pb-2">
        <div className="grid grid-cols-5 gap-3.5 min-w-[1320px]">
          {KANBAN_STAGES.map((stageMeta) => (
            <KanbanColumn
              key={stageMeta.code}
              meta={stageMeta}
              rolls={groupedByStage[stageMeta.code]}
              isUpdatingRollId={isUpdatingRollId}
              onMoveRollStage={onMoveRollStage}
              onReportBlankRoll={onReportBlankRoll}
            />
          ))}
        </div>
      </div>
    </DndContext>
  );
};
