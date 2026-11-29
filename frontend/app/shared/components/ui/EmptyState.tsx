import React from "react";
import { cn } from "../../utils/cn";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className,
}) => {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center py-12 px-6 bg-surface border border-border rounded-[var(--radius-card)] space-y-3",
        className
      )}
    >
      {icon && (
        <div className="w-12 h-12 rounded-full bg-canvas border border-border flex items-center justify-center text-terracotta">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-semibold font-serif text-ink">{title}</h3>
      <p className="text-sm text-ink-secondary max-w-md leading-relaxed">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
};
