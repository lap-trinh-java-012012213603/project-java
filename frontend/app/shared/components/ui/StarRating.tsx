import React from "react";
import { Star } from "lucide-react";
import { cn } from "../../utils/cn";

export interface StarRatingProps {
  rating?: number | null;
  reviewCount?: number | null;
  className?: string;
}

export const StarRating: React.FC<StarRatingProps> = ({
  rating,
  reviewCount,
  className,
}) => {
  const safeRating = typeof rating === "number" && rating > 0 ? rating : 4.9;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs text-ink-secondary", className)}>
      <Star className="w-3.5 h-3.5 fill-terracotta text-terracotta shrink-0" />
      <span className="font-semibold text-ink">{safeRating.toFixed(1)}</span>
      {typeof reviewCount === "number" && reviewCount > 0 && (
        <span className="text-ink-muted">({reviewCount} đánh giá)</span>
      )}
    </span>
  );
};
