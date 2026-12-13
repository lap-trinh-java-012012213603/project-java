import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { notifySuccess } from "../../stores/useToastStore";
import { cn } from "../../utils/cn";

export interface QrCodeBoxProps {
  value: string;
  codeLabel?: string;
  code?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  size?: number;
  className?: string;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({
  value,
  codeLabel,
  code,
  title,
  subtitle,
  description,
  size = 164,
  className,
}) => {
  const [copied, setCopied] = useState(false);
  const displayCode = codeLabel ?? code ?? value;
  const resolvedSubtitle = subtitle ?? description;

  const handleCopy = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(displayCode);
      }
      setCopied(true);
      notifySuccess("Đã sao chép mã", displayCode);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] bg-canvas border border-border p-4 sm:p-5 flex flex-col items-center text-center space-y-3 shadow-[var(--shadow-editorial-sm)]",
        className
      )}
    >
      {title && <h3 className="text-base font-semibold font-serif text-ink">{title}</h3>}
      {resolvedSubtitle && (
        <p className="text-xs text-ink-secondary max-w-xs leading-relaxed">
          {resolvedSubtitle}
        </p>
      )}

      <div className="p-3.5 rounded-2xl bg-white border border-border-strong shadow-[var(--shadow-editorial-sm)]">
        <QRCodeSVG
          value={value || displayCode}
          size={size}
          bgColor="#FFFFFF"
          fgColor="#191919"
          level="M"
        />
      </div>

      <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface border border-border">
        <code className="font-mono text-xs sm:text-sm font-semibold tracking-wider text-ink truncate">
          {displayCode}
        </code>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-canvas border border-border-strong text-xs font-medium text-ink hover:border-terracotta hover:text-terracotta-cta transition-colors shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-sage-text" />
              <span className="text-sage-text">Đã sao chép</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Sao chép mã</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
