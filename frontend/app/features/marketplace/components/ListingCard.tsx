import React from "react";
import { ArrowRight, Camera, MapPin, RefreshCw, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/shared/components/ui/Badge";
import {
  formatCategoryLabel,
  formatConditionGradeLabel,
  formatVnd,
} from "@/shared/utils/formatters";
import { formatLocationArea } from "@/shared/utils/vnLocations";
import type { ListingSummary } from "../types";

export interface ListingCardProps {
  listing: ListingSummary;
}

export const ListingCard: React.FC<ListingCardProps> = ({ listing }) => {
  const detailPath = `/marketplace/${listing.slug || listing.listingId}`;
  const locationText = formatLocationArea(listing.provinceCode, listing.districtCode);

  return (
    <article className="group bg-canvas border border-border rounded-[var(--radius-card)] overflow-hidden flex flex-col transition-all duration-200 hover:border-border-strong hover:shadow-[var(--shadow-editorial-md)]">
      <Link
        to={detailPath}
        className="relative aspect-[4/3] bg-surface overflow-hidden block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
      >
        {listing.thumbnailUrl ? (
          <img
            src={listing.thumbnailUrl}
            alt={listing.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-ink-muted gap-2">
            <Camera className="w-7 h-7" />
            <span className="text-xs">Đang cập nhật ảnh</span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge variant="neutral" size="sm" className="bg-canvas/95 backdrop-blur-sm">
            {formatConditionGradeLabel(listing.conditionGrade)}
          </Badge>
          {listing.allowSwap && (
            <Badge variant="terracotta" size="sm" className="shadow-sm">
              <RefreshCw className="w-3 h-3 mr-1" />
              Nhận giao lưu / đổi máy
            </Badge>
          )}
        </div>
      </Link>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
            <span>
              {formatCategoryLabel(listing.category)} · {listing.brand}
            </span>
            {listing.isDemo && (
              <span className="inline-flex items-center gap-1 text-[11px] text-terracotta-cta">
                <Sparkles className="w-3 h-3" />
                Mẫu chọn lọc
              </span>
            )}
          </div>

          <Link
            to={detailPath}
            className="block group-hover:text-terracotta-cta transition-colors"
          >
            <h3 className="font-serif text-lg font-semibold text-ink leading-snug line-clamp-2">
              {listing.title}
            </h3>
          </Link>

          <p className="text-xs text-ink-secondary truncate">{listing.modelName}</p>
        </div>

        <div className="pt-3 border-t border-border space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-semibold text-terracotta-cta">
              {formatVnd(listing.priceVnd)}
            </span>
            {listing.allowPriceOffer && (
              <span className="text-[11px] text-ink-muted">Có thể thương lượng</span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="w-3.5 h-3.5 text-ink-muted shrink-0" />
              <span className="truncate">{locationText}</span>
            </span>

            <Link
              to={detailPath}
              className="inline-flex items-center gap-1 font-medium text-terracotta-cta hover:underline shrink-0"
            >
              <span>Xem máy</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
};
