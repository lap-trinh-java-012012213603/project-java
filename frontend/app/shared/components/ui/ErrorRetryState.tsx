import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "../../utils/cn";
import { Button } from "./Button";

export interface ErrorRetryStateProps {
  title?: string;
  description?: string;
  message?: string;
  retryLabel?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}

export const ErrorRetryState: React.FC<ErrorRetryStateProps> = ({
  title = "Không thể tải dữ liệu lúc này",
  description,
  message,
  retryLabel = "Thử tải lại",
  onRetry,
  isRetrying = false,
  className,
}) => {
  const resolvedDescription =
    description ??
    message ??
    "Kết nối tới máy chủ đang tạm gián đoạn. Vui lòng kiểm tra đường truyền mạng và thử tải lại.";

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center text-center py-10 px-6 bg-surface border border-brick-text/25 rounded-[var(--radius-card)] space-y-3",
        className
      )}
    >
      <div className="w-11 h-11 rounded-full bg-brick-bg border border-brick-text/20 flex items-center justify-center text-brick-text">
        <AlertTriangle className="w-5 h-5" />
      </div>
      <h3 className="text-base sm:text-lg font-semibold font-serif text-ink">{title}</h3>
      <p className="text-xs sm:text-sm text-ink-secondary max-w-md leading-relaxed">
        {resolvedDescription}
      </p>
      {onRetry && (
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isRetrying}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={onRetry}
          >
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
};
