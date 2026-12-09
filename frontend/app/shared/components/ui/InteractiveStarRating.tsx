import React, { useRef, useState } from "react";
import { Star } from "lucide-react";
import { cn } from "../../utils/cn";

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

export const STAR_RATING_DESCRIPTIONS: Record<number, string> = {
  1: "Rất chưa hài lòng",
  2: "Cần cải thiện",
  3: "Bình thường",
  4: "Hài lòng",
  5: "Tuyệt vời, rất đáng tin cậy",
};

export interface InteractiveStarRatingProps {
  value: number;
  onChange: (rating: number) => void;
  label?: string;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  showDescription?: boolean;
  className?: string;
}

export const InteractiveStarRating: React.FC<InteractiveStarRatingProps> = ({
  value,
  onChange,
  label,
  disabled = false,
  size = "md",
  showDescription = true,
  className,
}) => {
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const clampedValue = Math.min(5, Math.max(1, Math.round(value || 5)));
  const activeDisplay = hoveredStar ?? clampedValue;

  const iconSizes = {
    sm: "w-4 h-4",
    md: "w-6 h-6",
    lg: "w-7 h-7",
  };

  const focusAndSelect = (nextRating: number) => {
    const safeNext = Math.min(5, Math.max(1, nextRating));
    onChange(safeNext);
    buttonRefs.current[safeNext - 1]?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, star: number) => {
    if (disabled) return;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      focusAndSelect(star < 5 ? star + 1 : 5);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      focusAndSelect(star > 1 ? star - 1 : 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusAndSelect(1);
    } else if (e.key === "End") {
      e.preventDefault();
      focusAndSelect(5);
    }
  };

  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <span className="block text-xs font-medium text-ink-secondary">{label}</span>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="radiogroup"
          aria-label={label || "Chọn mức đánh giá sao"}
          onMouseLeave={() => setHoveredStar(null)}
          className="inline-flex items-center gap-1"
        >
          {STAR_VALUES.map((star, index) => {
            const isFilled = star <= activeDisplay;
            const isChecked = star === clampedValue;
            return (
              <button
                key={star}
                ref={(el) => {
                  buttonRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={isChecked}
                aria-label={`${star} sao — ${STAR_RATING_DESCRIPTIONS[star]}`}
                tabIndex={isChecked ? 0 : -1}
                disabled={disabled}
                onMouseEnter={() => !disabled && setHoveredStar(star)}
                onClick={() => !disabled && onChange(star)}
                onKeyDown={(e) => handleKeyDown(e, star)}
                className={cn(
                  "p-1 rounded-lg transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                  !disabled && "hover:scale-110"
                )}
              >
                <Star
                  className={cn(
                    iconSizes[size],
                    "transition-colors",
                    isFilled
                      ? "fill-terracotta text-terracotta"
                      : "fill-transparent text-border-strong"
                  )}
                />
              </button>
            );
          })}
        </div>

        {showDescription && (
          <span className="text-xs font-medium text-ink-secondary bg-pill border border-border px-2.5 py-1 rounded-full">
            {activeDisplay}/5 — {STAR_RATING_DESCRIPTIONS[activeDisplay]}
          </span>
        )}
      </div>
    </div>
  );
};
