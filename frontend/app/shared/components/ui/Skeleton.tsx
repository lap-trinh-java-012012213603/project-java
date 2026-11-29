import React from "react";
import { cn } from "../../utils/cn";

export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => {
  return (
    <div
      className={cn("animate-pulse rounded-[var(--radius-control)] bg-pill", className)}
      {...props}
    />
  );
};
