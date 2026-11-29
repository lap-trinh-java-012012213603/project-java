import React from "react";
import { ArrowRight, Calendar, Camera, Clock, Disc, Film, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/shared/components/ui/Badge";
import {
  formatDateVi,
  formatDaysRemainingVi,
  formatFileSizeVi,
  formatProcessLabel,
  formatScannerLabel,
} from "@/shared/utils/formatters";
import { cn } from "@/shared/utils/cn";
import { formatFrameNumber } from "../data/curatedArchiveFallback";
import type { ArchiveRoll } from "../types";

export interface RollCardProps {
  roll: ArchiveRoll;
  albumTitle?: string;
}

function getRemainingDays(iso?: string | null): number | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

export const RollCard: React.FC<RollCardProps> = ({ roll, albumTitle }) => {
  const previewFrames = roll.frames.slice(0, 4);
  const remainingDays = getRemainingDays(roll.rawExpiresAt);
  const expiresSoon = remainingDays !== null && remainingDays <= 5;
  const expiryLabel = formatDaysRemainingVi(roll.rawExpiresAt);
  const shotDateLabel = formatDateVi(roll.shotDate || roll.createdAt);

  return (
    <article className="group flex flex-col bg-canvas border border-border rounded-[var(--radius-card)] overflow-hidden transition-all duration-200 hover:border-border-strong hover:shadow-[var(--shadow-editorial-md)]">
      <Link
        to={`/archive/rolls/${roll.id}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
      >
        {/* Film Strip Preview */}
        <div className="bg-[#1F1D1B] p-3 border-b border-border/60">
          <div className="flex items-center justify-between text-[10px] font-medium tracking-wider text-white/65 mb-2">
            <span>{roll.frameCount || previewFrames.length} TẤM ẢNH SỐ</span>
            <span>{roll.shotIso ? `ISO ${roll.shotIso}` : "PHIM CUỘN"}</span>
          </div>

          {previewFrames.length > 0 ? (
            <div className="grid grid-cols-4 gap-1.5">
              {previewFrames.map((frame) => {
                const imgSrc = frame.thumbUrl || frame.webUrl;
                return (
                  <div
                    key={frame.id}
                    className="relative aspect-[3/4] rounded-[6px] overflow-hidden bg-[#2C2926]"
                  >
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={`${roll.rollTitle} ${formatFrameNumber(frame.frameNumber)}`}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/40">
                        <Film className="w-4 h-4" />
                      </div>
                    )}
                    <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-black/60 text-[9px] font-medium text-white">
                      {formatFrameNumber(frame.frameNumber)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : roll.contactSheetUrl ? (
            <div className="relative aspect-[16/9] rounded-[6px] overflow-hidden bg-[#2C2926]">
              <img
                src={roll.contactSheetUrl}
                alt={`Bảng Contact Sheet ${roll.rollTitle}`}
                loading="lazy"
                className="w-full h-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-105"
              />
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="aspect-[3/4] rounded-[6px] bg-[#2B2825] border border-white/10 flex flex-col items-center justify-center gap-1 text-white/45"
                >
                  <Film className="w-4 h-4" />
                  <span className="text-[9px]">{formatFrameNumber(idx)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Link>

      {/* Editorial Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="terracotta" size="sm">
              {formatProcessLabel(roll.processType)}
            </Badge>
            {albumTitle && (
              <Badge variant="neutral" size="sm">
                {albumTitle}
              </Badge>
            )}
            {roll.isDemo && (
              <Badge variant="outline" size="sm">
                <Sparkles className="w-3 h-3 mr-1 text-terracotta" />
                Mẫu minh họa
              </Badge>
            )}
          </div>

          <Link
            to={`/archive/rolls/${roll.id}`}
            className="block group-hover:text-terracotta-cta transition-colors"
          >
            <h3 className="font-serif text-lg font-semibold text-ink leading-snug line-clamp-2">
              {roll.rollTitle}
            </h3>
          </Link>

          <dl className="space-y-1.5 text-xs text-ink-secondary">
            {(roll.cameraModel || roll.lensModel) && (
              <div className="flex items-center gap-2">
                <Camera className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <dd className="truncate">
                  {[roll.cameraModel, roll.lensModel].filter(Boolean).join(" · ")}
                </dd>
              </div>
            )}
            {roll.scanScannerModel && (
              <div className="flex items-center gap-2">
                <Disc className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <dd className="truncate">
                  Quét bằng {formatScannerLabel(roll.scanScannerModel)}
                </dd>
              </div>
            )}
            {shotDateLabel && (
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <dd>Chụp ngày {shotDateLabel}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Footer Retention & CTA */}
        <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0 flex items-center gap-1.5">
            {expiryLabel ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 font-medium truncate",
                  expiresSoon ? "text-amber-text" : "text-sage-text"
                )}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{expiryLabel}</span>
              </span>
            ) : (
              <span className="text-ink-muted">
                {roll.totalSizeBytes ? formatFileSizeVi(roll.totalSizeBytes) : "Đã lưu trữ an toàn"}
              </span>
            )}
          </div>

          <Link
            to={`/archive/rolls/${roll.id}`}
            className="inline-flex items-center gap-1 font-medium text-terracotta-cta hover:underline shrink-0"
          >
            <span>Mở cuộn</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
};
