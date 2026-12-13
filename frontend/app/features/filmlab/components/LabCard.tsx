import React from "react";
import { ArrowRight, Check, Clock, MapPin, Scale } from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { StarRating } from "@/shared/components/ui/StarRating";
import { cn } from "@/shared/utils/cn";
import {
  formatFilmFormatLabel,
  formatProcessLabel,
  formatScannerLabel,
  formatVnd,
} from "@/shared/utils/formatters";
import { formatLocationArea } from "@/shared/utils/vnLocations";
import type { LabSearchHitDto } from "../types";

export interface LabCardProps {
  lab: LabSearchHitDto;
  isSelected?: boolean;
  onSelect?: (lab: LabSearchHitDto) => void;
  isCompared?: boolean;
  onToggleCompare?: (lab: LabSearchHitDto) => void;
  compact?: boolean;
}

export const LabCard: React.FC<LabCardProps> = ({
  lab,
  isSelected = false,
  onSelect,
  isCompared = false,
  onToggleCompare,
  compact = false,
}) => {
  const areaText =
    lab.provinceCode || lab.districtCode
      ? formatLocationArea(lab.provinceCode, lab.districtCode)
      : lab.fullAddress;

  return (
    <article
      onClick={() => onSelect?.(lab)}
      className={cn(
        "group bg-canvas border rounded-[var(--radius-card)] overflow-hidden transition-all shadow-[var(--shadow-editorial-sm)] hover:shadow-[var(--shadow-editorial-card)]",
        isSelected
          ? "border-terracotta ring-1 ring-terracotta/30"
          : "border-border hover:border-border-strong",
        onSelect && "cursor-pointer"
      )}
    >
      <div className={cn("flex flex-col", !compact && "sm:flex-row")}>
        {!compact && (
          <div className="sm:w-52 h-44 sm:h-auto bg-surface shrink-0 overflow-hidden relative">
            <img
              src={
                lab.coverImageUrl ||
                "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80"
              }
              alt={lab.name}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
            {lab.isAcceptingOrders !== false && (
              <div className="absolute top-3 left-3">
                <Badge variant="sage" size="sm" className="shadow-sm">
                  Đang nhận phim
                </Badge>
              </div>
            )}
          </div>
        )}

        <div className="flex-1 p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h3 className="text-lg font-semibold font-serif text-ink group-hover:text-terracotta-cta transition-colors truncate">
                  <Link
                    to={`/labs/${lab.slug || lab.labId}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {lab.name}
                  </Link>
                </h3>
                <p className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                  <MapPin className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  <span className="truncate">{areaText}</span>
                </p>
              </div>

              <StarRating rating={lab.avgRating} reviewCount={lab.reviewCount} className="shrink-0" />
            </div>

            {lab.bio && !compact && (
              <p className="text-sm text-ink-secondary line-clamp-2 leading-relaxed">{lab.bio}</p>
            )}

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {(lab.supportedFormats || []).slice(0, 3).map((fmt) => (
                <Badge key={fmt} variant="neutral" size="sm">
                  {formatFilmFormatLabel(fmt)}
                </Badge>
              ))}
              {(lab.supportedProcesses || []).slice(0, 3).map((proc) => (
                <Badge key={proc} variant="amber" size="sm">
                  {formatProcessLabel(proc)}
                </Badge>
              ))}
              {(lab.scannerModels || []).slice(0, 1).map((scanner) => (
                <Badge key={scanner} variant="outline" size="sm">
                  {formatScannerLabel(scanner)}
                </Badge>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <div>
                <span className="block text-[11px] text-ink-muted">Giá tráng &amp; scan từ</span>
                <span className="text-base font-semibold text-ink">
                  {formatVnd(lab.minPriceVnd ?? 65000)}
                </span>
              </div>
              {lab.estimatedTurnaroundHours && (
                <div className="inline-flex items-center gap-1 text-xs text-ink-secondary bg-surface px-2.5 py-1 rounded-full border border-border">
                  <Clock className="w-3.5 h-3.5 text-terracotta" />
                  <span>Trả ảnh ~{lab.estimatedTurnaroundHours} giờ</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {onToggleCompare && (
                <Button
                  type="button"
                  variant={isCompared ? "secondary" : "ghost"}
                  size="sm"
                  aria-pressed={isCompared}
                  leftIcon={
                    isCompared ? (
                      <Check className="w-3.5 h-3.5 text-terracotta-cta" />
                    ) : (
                      <Scale className="w-3.5 h-3.5" />
                    )
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCompare(lab);
                  }}
                  className={cn(
                    isCompared && "border-terracotta/40 bg-terracotta-subtle/60 text-terracotta-cta"
                  )}
                >
                  {isCompared ? "Đang so sánh" : "So sánh"}
                </Button>
              )}

              <Link
                to={`/labs/${lab.slug || lab.labId}`}
                onClick={(e) => e.stopPropagation()}
              >
                <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                  Xem bảng giá
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
