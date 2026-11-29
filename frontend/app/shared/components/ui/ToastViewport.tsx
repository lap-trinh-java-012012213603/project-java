import React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useToastStore, type ToastTone } from "../../stores/useToastStore";
import { cn } from "../../utils/cn";

const TONE_ICON: Record<ToastTone, React.ReactNode> = {
  success: <CheckCircle2 className="w-4 h-4 text-sage-text shrink-0 mt-0.5" />,
  info: <Info className="w-4 h-4 text-link-blue shrink-0 mt-0.5" />,
  warning: <AlertCircle className="w-4 h-4 text-amber-text shrink-0 mt-0.5" />,
  error: <AlertCircle className="w-4 h-4 text-brick-text shrink-0 mt-0.5" />,
};

export const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            "pointer-events-auto flex items-start gap-3 p-3.5 bg-canvas border border-border rounded-[var(--radius-card)] shadow-[var(--shadow-editorial-float)] transition-all"
          )}
        >
          {TONE_ICON[toast.tone]}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-ink">{toast.title}</p>
            {toast.description && (
              <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => dismissToast(toast.id)}
            className="text-ink-muted hover:text-ink p-0.5 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
