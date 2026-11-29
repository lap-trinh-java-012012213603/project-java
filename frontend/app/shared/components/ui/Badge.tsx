import React from "react";
import { cn } from "../../utils/cn";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "terracotta" | "sage" | "amber" | "red" | "neutral" | "outline";
  size?: "sm" | "md";
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = "neutral",
  size = "md",
  children,
  ...props
}) => {
  const variants = {
    terracotta: "bg-terracotta-subtle text-terracotta-cta border border-terracotta/25",
    sage: "bg-sage-bg text-sage-text border border-sage-text/20",
    amber: "bg-amber-bg text-amber-text border border-amber-text/20",
    red: "bg-brick-bg text-brick-text border border-brick-text/20",
    neutral: "bg-pill text-ink-secondary border border-border",
    outline: "bg-canvas text-ink-secondary border border-border-strong",
  };

  const sizes = {
    sm: "text-[11px] px-2 py-0.5 font-medium",
    md: "text-xs px-2.5 py-0.5 font-medium",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full select-none whitespace-nowrap",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};
