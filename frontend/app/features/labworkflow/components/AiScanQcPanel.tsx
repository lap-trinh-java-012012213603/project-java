import React from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { cn } from "@/shared/utils/cn";
import { formatScannerLabel } from "@/shared/utils/formatters";
import type { ScanBatchQcReport, ScanQcFrameResult } from "../types";

export interface AiScanQcPanelProps {
  report: ScanBatchQcReport;
  isDelivering?: boolean;
  isDelivered?: boolean;
  onRescanFrame: (frame: ScanQcFrameResult) => void;
  onConfirmDeliverToCustomer: () => void;
}

export const AiScanQcPanel: React.FC<AiScanQcPanelProps> = ({
  report,
  isDelivering = false,
  isDelivered = false,
  onRescanFrame,
  onConfirmDeliverToCustomer,
}) => {
  const labDefectCount = report.frames.filter((f) => f.defectOwner === "LAB_SCANNER").length;
  const userDefectCount = report.frames.filter((f) => f.defectOwner === "USER_CAMERA").length;

  return (
    <section
      aria-label="Bảng kết quả kiểm định AI QC 2 tầng"
      className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-5"
    >
      {/* AI QC Summary Strip (Stitch UI-09) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl bg-canvas border border-border px-5 py-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sage">
              <ShieldCheck className="w-3 h-3 mr-1" />
              AI QC Đạt chuẩn
            </Badge>
            <Badge variant="outline">{formatScannerLabel(report.scannerModel)}</Badge>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-ink">
            {report.passedFrames}/{report.totalFrames} khung đạt chuẩn — {report.overallScore}/100
          </h2>
          <p className="text-xs text-ink-secondary">
            {labDefectCount > 0
              ? `Phát hiện ${labDefectCount} khung có lỗi Scanner Lab cần kiểm tra lại và ${userDefectCount} ghi chú từ máy chụp của khách.`
              : "Không phát hiện lỗi từ máy scan của Phòng Lab. Sẵn sàng bàn giao vào Kho ảnh số."}
          </p>
        </div>

        {isDelivered ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled
            className="bg-sage-bg text-sage-text border-sage-text/25 disabled:opacity-100"
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
          >
            Đã bàn giao vào Kho ảnh khách
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="lg"
            isLoading={isDelivering}
            leftIcon={<Send className="w-4 h-4" />}
            onClick={onConfirmDeliverToCustomer}
          >
            Xác nhận bàn giao vào Kho ảnh khách
          </Button>
        )}
      </div>

      {/* Attribution Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brick-bg text-brick-text border border-brick-text/20 font-medium">
          <AlertTriangle className="w-3.5 h-3.5" />
          Lỗi Scanner Lab ({labDefectCount}) — Cần scan lại
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-pill text-ink-secondary border border-border font-medium">
          <Camera className="w-3.5 h-3.5" />
          Lỗi người chụp ({userDefectCount}) — Trung tính
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sage-bg text-sage-text border border-sage-text/20 font-medium">
          <ShieldCheck className="w-3.5 h-3.5" />
          Đạt chuẩn ({report.passedFrames})
        </span>
      </div>

      {/* Frame Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {report.frames.map((frame) => {
          const isLabFault = frame.defectOwner === "LAB_SCANNER";
          const isUserFault = frame.defectOwner === "USER_CAMERA";
          return (
            <article
              key={`${frame.frameNumber}-${frame.fileName}`}
              className={cn(
                "rounded-[var(--radius-card)] bg-canvas border overflow-hidden flex flex-col justify-between",
                isLabFault
                  ? "border-brick-text/45 ring-1 ring-brick-text/15"
                  : isUserFault
                    ? "border-border-strong"
                    : "border-border"
              )}
            >
              <div>
                <div className="relative aspect-[3/2] bg-[#1F1D1B] flex items-center justify-center overflow-hidden">
                  {frame.previewUrl ? (
                    <img
                      src={frame.previewUrl}
                      alt={`Khung #${frame.frameNumber}`}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-white/50 font-mono">
                      Khung #{String(frame.frameNumber).padStart(2, "0")}
                    </span>
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[11px] font-mono">
                    #{String(frame.frameNumber).padStart(2, "0")}
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-canvas/95 text-ink text-[11px] font-semibold">
                    {frame.score}/100
                  </span>
                </div>

                <div className="p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isLabFault ? (
                      <Badge variant="red" size="sm">
                        Lỗi Scanner Lab
                      </Badge>
                    ) : isUserFault ? (
                      <Badge variant="neutral" size="sm">
                        Lỗi người chụp
                      </Badge>
                    ) : (
                      <Badge variant="sage" size="sm">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Đạt chuẩn
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs font-semibold text-ink">{frame.defectTitle}</p>
                  <p className="text-xs text-ink-secondary leading-relaxed">{frame.detailNote}</p>
                </div>
              </div>

              {isLabFault && (
                <div className="px-3.5 pb-3.5 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full border-brick-text/30 text-brick-text hover:bg-brick-bg/50"
                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                    onClick={() => onRescanFrame(frame)}
                  >
                    Scan lại khung lỗi
                  </Button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};
