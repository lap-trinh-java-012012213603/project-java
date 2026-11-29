import React from "react";
import { cn } from "../../utils/cn";

export interface AnalogLogoProps {
  className?: string;
  showText?: boolean;
  size?: "sm" | "md" | "lg";
}

export const AnalogMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className={cn("w-6 h-6 text-terracotta shrink-0", className)}
  >
    <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <line x1="16" y1="3" x2="16" y2="10" />
      <line x1="16" y1="22" x2="16" y2="29" />
      <line x1="3" y1="16" x2="10" y2="16" />
      <line x1="22" y1="16" x2="29" y2="16" />
      <line x1="6.8" y1="6.8" x2="11.8" y2="11.8" />
      <line x1="20.2" y1="20.2" x2="25.2" y2="25.2" />
      <line x1="25.2" y1="6.8" x2="20.2" y2="11.8" />
      <line x1="11.8" y1="20.2" x2="6.8" y2="25.2" />
    </g>
    <circle cx="16" cy="16" r="2.3" fill="currentColor" />
  </svg>
);

export const AnalogLogo: React.FC<AnalogLogoProps> = ({
  className,
  showText = true,
  size = "md",
}) => {
  const iconSizes = {
    sm: "w-5 h-5",
    md: "w-6 h-6",
    lg: "w-8 h-8",
  };
  const textSizes = {
    sm: "text-base",
    md: "text-xl",
    lg: "text-2xl",
  };

  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <AnalogMark className={iconSizes[size]} />
      {showText && (
        <span className={cn("font-serif font-semibold tracking-tight text-ink", textSizes[size])}>
          AnalogHub
        </span>
      )}
    </span>
  );
};
