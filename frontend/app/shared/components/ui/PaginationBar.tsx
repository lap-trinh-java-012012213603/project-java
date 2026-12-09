import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../utils/cn";

export interface PaginationBarProps {
  page?: number;
  currentPage?: number;
  totalPages: number;
  totalElements?: number;
  pageSize?: number;
  size?: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

function buildPageSlots(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx);
  }

  const slots: Array<number | "ellipsis"> = [0];
  const start = Math.max(1, currentPage - 1);
  const end = Math.min(totalPages - 2, currentPage + 1);

  if (start > 1) {
    slots.push("ellipsis");
  }
  for (let p = start; p <= end; p += 1) {
    slots.push(p);
  }
  if (end < totalPages - 2) {
    slots.push("ellipsis");
  }
  slots.push(totalPages - 1);
  return slots;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  currentPage,
  totalPages,
  totalElements,
  pageSize,
  size,
  itemLabel = "kết quả",
  onPageChange,
  className,
}) => {
  if (!Number.isFinite(totalPages) || totalPages <= 1) {
    return null;
  }

  const resolvedPage = page ?? currentPage ?? 0;
  const resolvedPageSize = pageSize ?? size;
  const safePage = Math.min(totalPages - 1, Math.max(0, resolvedPage));
  const slots = buildPageSlots(safePage, totalPages);

  const renderSummary = () => {
    if (typeof totalElements === "number" && totalElements >= 0) {
      if (typeof resolvedPageSize === "number" && resolvedPageSize > 0 && totalElements > 0) {
        const from = safePage * resolvedPageSize + 1;
        const to = Math.min(totalElements, (safePage + 1) * resolvedPageSize);
        return (
          <span>
            Hiển thị <strong className="font-semibold text-ink">{from}–{to}</strong> trong tổng số{" "}
            <strong className="font-semibold text-ink">{totalElements}</strong> {itemLabel}
          </span>
        );
      }
      return (
        <span>
          Tổng cộng <strong className="font-semibold text-ink">{totalElements}</strong> {itemLabel}
        </span>
      );
    }
    return (
      <span>
        Trang <strong className="font-semibold text-ink">{safePage + 1}</strong> / {totalPages}
      </span>
    );
  };

  return (
    <nav
      aria-label="Phân trang"
      className={cn(
        "flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border",
        className
      )}
    >
      <div className="text-xs text-ink-secondary">{renderSummary()}</div>

      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 0}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex items-center gap-1 h-9 px-3 rounded-[var(--radius-control)] border border-border-strong bg-canvas text-xs font-medium text-ink hover:border-terracotta hover:text-terracotta-cta disabled:opacity-45 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>

        <div className="inline-flex items-center gap-1">
          {slots.map((slot, idx) =>
            slot === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="w-8 h-9 inline-flex items-center justify-center text-xs text-ink-muted select-none"
              >
                …
              </span>
            ) : (
              <button
                key={slot}
                type="button"
                aria-current={slot === safePage ? "page" : undefined}
                onClick={() => onPageChange(slot)}
                className={cn(
                  "min-w-[36px] h-9 px-2.5 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer",
                  slot === safePage
                    ? "bg-terracotta-cta text-white shadow-[var(--shadow-editorial-sm)]"
                    : "border border-border bg-canvas text-ink-secondary hover:border-terracotta hover:text-ink"
                )}
              >
                {slot + 1}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={safePage >= totalPages - 1}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex items-center gap-1 h-9 px-3 rounded-[var(--radius-control)] border border-border-strong bg-canvas text-xs font-medium text-ink hover:border-terracotta hover:text-terracotta-cta disabled:opacity-45 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </nav>
  );
};
