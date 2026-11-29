import React from "react";
import { cn } from "../../utils/cn";

export interface TabOption {
  id: string;
  label: string;
  count?: number;
}

export interface TabsProps {
  items: TabOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({ items, value, onChange, className }) => {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 p-1 bg-pill border border-border rounded-xl",
        className
      )}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={cn(
              "px-3.5 py-1.5 text-sm font-medium rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5",
              isActive
                ? "bg-canvas text-ink shadow-[var(--shadow-editorial-sm)]"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" && (
              <span
                className={cn(
                  "text-xs px-1.5 py-0.2 rounded-full",
                  isActive ? "bg-terracotta-subtle text-terracotta-cta" : "bg-border/70 text-ink-muted"
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
