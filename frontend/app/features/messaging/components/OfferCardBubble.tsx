import React, { useState } from "react";
import { ArrowLeftRight, Check, HandCoins, ShieldCheck, X } from "lucide-react";
import { Link } from "react-router";
import {
  formatOfferStatusLabel,
  formatOfferTypeLabel,
} from "@/features/marketplace/data/curatedMarketplaceFallback";
import type { RespondOfferInput } from "@/features/marketplace/types";
import type { ChatMessage } from "@/features/messaging/types";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { cn } from "@/shared/utils/cn";
import { formatDateTimeVi, formatVnd } from "@/shared/utils/formatters";

export interface OfferCardBubbleProps {
  message: ChatMessage;
  isOwnMessage: boolean;
  isResponding?: boolean;
  onRespondOffer?: (offerId: string, input: RespondOfferInput) => Promise<void> | void;
}

function getStatusBadgeVariant(
  status?: string | null
): "amber" | "sage" | "red" | "neutral" | "terracotta" {
  const normalized = (status || "").toUpperCase();
  if (normalized === "ACCEPTED") return "sage";
  if (normalized === "REJECTED" || normalized === "CANCELLED" || normalized === "EXPIRED") {
    return "red";
  }
  if (normalized === "COUNTERED") return "terracotta";
  return "amber";
}

export const OfferCardBubble: React.FC<OfferCardBubbleProps> = ({
  message,
  isOwnMessage,
  isResponding = false,
  onRespondOffer,
}) => {
  const meta = message.metadataPayload || {};
  const offerId = typeof meta.offerId === "string" ? meta.offerId : "";
  const listingId = typeof meta.listingId === "string" ? meta.listingId : "";
  const offerType = typeof meta.offerType === "string" ? meta.offerType : "PRICE";
  const offerStatus = String(meta.offerStatus || meta.status || "PENDING").toUpperCase();

  const rawPrice = meta.offeredPriceVnd ?? meta.counterAmountVnd;
  const offeredPrice =
    typeof rawPrice === "number" || typeof rawPrice === "string"
      ? Number(rawPrice)
      : null;

  const swapDesc =
    typeof meta.swapItemDescription === "string"
      ? meta.swapItemDescription
      : typeof meta.swapDescription === "string"
        ? meta.swapDescription
        : "";

  const rawTopup = meta.cashTopupVnd;
  const cashTopup =
    typeof rawTopup === "number" || typeof rawTopup === "string"
      ? Number(rawTopup)
      : null;

  const [counterMode, setCounterMode] = useState(false);
  const [counterInput, setCounterInput] = useState(
    offeredPrice ? String(Math.round(offeredPrice)) : ""
  );

  const canActPendingAsRecipient =
    offerStatus === "PENDING" && !isOwnMessage && Boolean(offerId) && Boolean(onRespondOffer);
  const canAcceptCounterAsBuyer =
    offerStatus === "COUNTERED" && isOwnMessage && Boolean(offerId) && Boolean(onRespondOffer);
  const canCancelAsSender =
    offerStatus === "PENDING" && isOwnMessage && Boolean(offerId) && Boolean(onRespondOffer);

  const handleCounterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerId || !onRespondOffer) return;
    const parsed = Number(counterInput);
    if (!Number.isFinite(parsed) || parsed < 10000) return;
    await onRespondOffer(offerId, {
      action: "COUNTER",
      counterAmountVnd: parsed,
    });
    setCounterMode(false);
  };

  return (
    <div
      className={cn(
        "flex w-full",
        isOwnMessage ? "justify-end" : "justify-start"
      )}
    >
      <div className="w-full max-w-md rounded-[var(--radius-card)] bg-surface border border-border-strong p-4 shadow-[var(--shadow-editorial-sm)] space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-terracotta-cta">
            {offerType === "PRICE" ? (
              <HandCoins className="w-4 h-4 shrink-0" />
            ) : (
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
            )}
            <span>{formatOfferTypeLabel(offerType)}</span>
          </div>

          <Badge variant={getStatusBadgeVariant(offerStatus)} size="sm">
            {formatOfferStatusLabel(offerStatus)}
          </Badge>
        </div>

        <div className="rounded-xl bg-canvas border border-border p-3 space-y-1.5">
          {offeredPrice !== null && Number.isFinite(offeredPrice) && offeredPrice > 0 && (
            <p className="text-lg font-semibold text-ink">
              {formatVnd(offeredPrice)}
            </p>
          )}

          {swapDesc && (
            <p className="text-sm text-ink leading-relaxed">
              {offerType === "PRICE" ? "Lời nhắn:" : "Thiết bị giao lưu:"}{" "}
              <span className="font-medium">{swapDesc}</span>
            </p>
          )}

          {cashTopup !== null && Number.isFinite(cashTopup) && cashTopup > 0 && (
            <p className="text-xs font-medium text-terracotta-cta">
              Kèm bù thêm: {formatVnd(cashTopup)}
            </p>
          )}

          {message.content && (
            <p className="text-xs text-ink-secondary">{message.content}</p>
          )}
        </div>

        {canActPendingAsRecipient && !counterMode && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isResponding}
              onClick={() => onRespondOffer?.(offerId, { action: "ACCEPT" })}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              Đồng ý
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isResponding}
              onClick={() => onRespondOffer?.(offerId, { action: "REJECT" })}
              leftIcon={<X className="w-3.5 h-3.5" />}
            >
              Từ chối
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCounterMode(true)}
            >
              Đề xuất mức khác
            </Button>
          </div>
        )}

        {canActPendingAsRecipient && counterMode && (
          <form onSubmit={handleCounterSubmit} className="space-y-2 pt-1">
            <Input
              label="Mức giá bạn đề xuất lại (VNĐ)"
              type="number"
              min={10000}
              step={50000}
              required
              value={counterInput}
              onChange={(e) => setCounterInput(e.target.value)}
            />
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setCounterMode(false)}
              >
                Hủy
              </Button>
              <Button type="submit" size="sm" isLoading={isResponding}>
                Gửi mức đề xuất
              </Button>
            </div>
          </form>
        )}

        {canAcceptCounterAsBuyer && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isResponding}
              onClick={() => onRespondOffer?.(offerId, { action: "ACCEPT" })}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              Đồng ý mức giá mới
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isResponding}
              onClick={() => onRespondOffer?.(offerId, { action: "REJECT" })}
              leftIcon={<X className="w-3.5 h-3.5" />}
            >
              Từ chối
            </Button>
          </div>
        )}

        {canCancelAsSender && (
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              isLoading={isResponding}
              onClick={() => onRespondOffer?.(offerId, { action: "CANCEL" })}
            >
              Rút lại đề nghị
            </Button>
          </div>
        )}

        {offerStatus === "ACCEPTED" && listingId && (
          <div className="rounded-xl bg-sage-bg border border-sage-text/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-sage-text font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Hai bên đã chốt thỏa thuận!
            </span>
            <Link
              to={`/marketplace/${listingId}`}
              className="font-semibold text-terracotta-cta hover:underline shrink-0"
            >
              Thanh toán Bảo vệ 72h →
            </Link>
          </div>
        )}

        <p className="text-[11px] text-ink-muted text-right">
          {formatDateTimeVi(message.createdAt)}
        </p>
      </div>
    </div>
  );
};
