import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Heart,
  MapPin,
  Palette,
  Sparkles,
  Sun,
  Wand2,
} from "lucide-react";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Drawer } from "@/shared/components/ui/Drawer";
import { Input } from "@/shared/components/ui/Input";
import { Textarea } from "@/shared/components/ui/Textarea";
import { cn } from "@/shared/utils/cn";
import { formatArchiveQcLabel, formatFileSizeVi } from "@/shared/utils/formatters";
import { formatFrameNumber } from "../data/curatedArchiveFallback";
import type {
  ArchiveFrame,
  ArchiveRoll,
  ConsumerAiFeedback,
  FrameExifNotes,
} from "../types";

export interface FrameInspectorDrawerProps {
  roll: ArchiveRoll;
  frame: ArchiveFrame | null;
  frames: ArchiveFrame[];
  isOpen: boolean;
  onClose: () => void;
  onSelectFrame: (frame: ArchiveFrame) => void;
  onToggleFavorite: (frame: ArchiveFrame) => void;
  isTogglingFavorite?: boolean;
  onDownloadFrame: (frame: ArchiveFrame) => void;
  isDownloadingFrame?: boolean;
  onSaveExifNotes: (frameId: string, notes: FrameExifNotes) => Promise<void> | void;
  isSavingNotes?: boolean;
  aiFeedback?: ConsumerAiFeedback | null;
  isAnalyzingAi?: boolean;
  onAnalyzeFrame?: (frame: ArchiveFrame, symptomNote?: string) => Promise<void> | void;
  lightboxOpen: boolean;
  onLightboxOpenChange: (open: boolean) => void;
}

export const FrameInspectorDrawer: React.FC<FrameInspectorDrawerProps> = ({
  roll,
  frame,
  frames,
  isOpen,
  onClose,
  onSelectFrame,
  onToggleFavorite,
  isTogglingFavorite = false,
  onDownloadFrame,
  isDownloadingFrame = false,
  onSaveExifNotes,
  isSavingNotes = false,
  aiFeedback,
  isAnalyzingAi = false,
  onAnalyzeFrame,
  lightboxOpen,
  onLightboxOpenChange,
}) => {
  const [isMounted, setIsMounted] = useState(false);
  const [symptomNote, setSymptomNote] = useState("");
  const [aperture, setAperture] = useState("");
  const [shutterSpeed, setShutterSpeed] = useState("");
  const [locationNote, setLocationNote] = useState("");
  const [personalNote, setPersonalNote] = useState("");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!frame) return;
    setAperture(String(frame.exifMetadata?.aperture || ""));
    setShutterSpeed(String(frame.exifMetadata?.shutterSpeed || ""));
    setLocationNote(String(frame.exifMetadata?.locationNote || ""));
    setPersonalNote(String(frame.exifMetadata?.personalNote || ""));
    setSymptomNote("");
  }, [frame?.id]);

  const currentIndex = useMemo(() => {
    if (!frame) return 0;
    const idx = frames.findIndex((item) => item.id === frame.id);
    return idx >= 0 ? idx : 0;
  }, [frame, frames]);

  const prevFrame = currentIndex > 0 ? frames[currentIndex - 1] : null;
  const nextFrame = currentIndex < frames.length - 1 ? frames[currentIndex + 1] : null;

  const lightboxSlides = useMemo(
    () =>
      frames
        .map((item) => ({
          src: item.webUrl || item.thumbUrl || "",
          alt: `${roll.rollTitle} — Khung ${formatFrameNumber(item.frameNumber)}`,
        }))
        .filter((slide) => Boolean(slide.src)),
    [frames, roll.rollTitle]
  );

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frame) return;
    await onSaveExifNotes(frame.id, {
      ...(frame.exifMetadata || {}),
      aperture: aperture.trim(),
      shutterSpeed: shutterSpeed.trim(),
      locationNote: locationNote.trim(),
      personalNote: personalNote.trim(),
    });
  };

  const drawerTitle = frame
    ? `Khung phim ${formatFrameNumber(frame.frameNumber)}`
    : "Xem chi tiết khung hình";

  const previewUrl = frame?.webUrl || frame?.thumbUrl;
  const resolutionLabel =
    frame?.widthPx && frame?.heightPx ? `${frame.widthPx} × ${frame.heightPx} px` : null;

  return (
    <>
      <Drawer
        isOpen={isOpen && Boolean(frame)}
        onClose={onClose}
        title={drawerTitle}
        side="right"
        className="sm:w-[540px]"
      >
        {frame && (
          <div className="space-y-6">
            {/* Frame Preview + Navigation */}
            <div className="space-y-3">
              <div className="relative rounded-[var(--radius-card)] overflow-hidden bg-[#1F1D1B] border border-border">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`${roll.rollTitle} ${formatFrameNumber(frame.frameNumber)}`}
                    className="w-full max-h-[340px] object-contain mx-auto"
                  />
                ) : (
                  <div className="h-56 flex items-center justify-center text-white/60 text-sm">
                    Ảnh xem trước đang được cập nhật
                  </div>
                )}

                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-xs font-medium">
                    {formatFrameNumber(frame.frameNumber)} / {frames.length}
                  </span>
                </div>

                {previewUrl && (
                  <button
                    type="button"
                    onClick={() => onLightboxOpenChange(true)}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-canvas/95 text-ink text-xs font-medium shadow-[var(--shadow-editorial-sm)] hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-terracotta-cta" />
                    <span>Xem ảnh lớn</span>
                  </button>
                )}
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!prevFrame}
                    onClick={() => prevFrame && onSelectFrame(prevFrame)}
                    leftIcon={<ChevronLeft className="w-4 h-4" />}
                  >
                    Tấm trước
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!nextFrame}
                    onClick={() => nextFrame && onSelectFrame(nextFrame)}
                    rightIcon={<ChevronRight className="w-4 h-4" />}
                  >
                    Tấm sau
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant={frame.isFavorite ? "primary" : "outline"}
                    size="sm"
                    isLoading={isTogglingFavorite}
                    onClick={() => onToggleFavorite(frame)}
                    leftIcon={
                      <Heart
                        className={cn(
                          "w-3.5 h-3.5",
                          frame.isFavorite ? "fill-current" : ""
                        )}
                      />
                    }
                  >
                    {frame.isFavorite ? "Đã thích" : "Yêu thích"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    isLoading={isDownloadingFrame}
                    onClick={() => onDownloadFrame(frame)}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                  >
                    Tải ảnh gốc
                  </Button>
                </div>
              </div>

              {/* Consumer-friendly file specs */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary bg-surface border border-border rounded-xl px-3.5 py-2.5">
                <Badge variant="neutral" size="sm">
                  {formatArchiveQcLabel(frame.qcStatus)}
                </Badge>
                {resolutionLabel && <span>· {resolutionLabel}</span>}
                {frame.sizeBytes ? <span>· {formatFileSizeVi(frame.sizeBytes)}</span> : null}
              </div>
            </div>

            {/* AI Diagnostics Consumer Card */}
            <section
              aria-labelledby="ai-feedback-heading"
              className="rounded-[var(--radius-card)] bg-surface border border-border p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-terracotta-cta">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Trợ lý nhiếp ảnh AnalogHub</span>
                  </div>
                  <h4
                    id="ai-feedback-heading"
                    className="font-serif text-lg font-semibold text-ink"
                  >
                    Gợi ý từ Trợ lý AI
                  </h4>
                </div>
                {aiFeedback?.analyzedAtLabel && (
                  <span className="text-[11px] text-ink-muted shrink-0">
                    {aiFeedback.analyzedAtLabel}
                  </span>
                )}
              </div>

              {onAnalyzeFrame && (
                <div className="space-y-2.5">
                  <Textarea
                    label="Ghi chú thêm cho AI (tùy chọn)"
                    rows={2}
                    placeholder="Ví dụ: Vùng da hơi ngả vàng hoặc mép trái ảnh hơi tối..."
                    value={symptomNote}
                    onChange={(e) => setSymptomNote(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={isAnalyzingAi}
                    onClick={() => onAnalyzeFrame(frame, symptomNote)}
                    leftIcon={<Wand2 className="w-3.5 h-3.5 text-terracotta-cta" />}
                  >
                    {aiFeedback ? "Nhận xét lại khung hình" : "Nhận xét khung hình bằng AI"}
                  </Button>
                </div>
              )}

              {aiFeedback ? (
                <div className="space-y-3.5 pt-1">
                  <div className="rounded-xl bg-canvas border border-border p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">
                        Đánh giá tổng quan
                      </span>
                      <Badge variant="sage" size="sm">
                        {aiFeedback.summaryLabel}
                      </Badge>
                    </div>
                    <p className="text-sm text-ink leading-relaxed">
                      {aiFeedback.visionCritiqueVi}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 text-xs">
                    <div className="flex items-start gap-2.5 rounded-xl bg-canvas/70 border border-border/80 p-3">
                      <Eye className="w-4 h-4 text-terracotta-cta shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-ink">Độ nét</p>
                        <p className="text-ink-secondary leading-relaxed">
                          {aiFeedback.sharpnessSummaryVi}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-xl bg-canvas/70 border border-border/80 p-3">
                      <Sun className="w-4 h-4 text-amber-text shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-ink">Phơi sáng</p>
                        <p className="text-ink-secondary leading-relaxed">
                          {aiFeedback.exposureSummaryVi}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-xl bg-canvas/70 border border-border/80 p-3">
                      <Palette className="w-4 h-4 text-sage-text shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-ink">Màu sắc &amp; Bề mặt phim</p>
                        <p className="text-ink-secondary leading-relaxed">
                          {aiFeedback.colorSummaryVi} {aiFeedback.surfaceSummaryVi}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-terracotta-subtle/60 border border-terracotta/25 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-terracotta-cta">
                      Gợi ý cho bạn
                    </p>
                    <p className="text-xs text-ink leading-relaxed">
                      {aiFeedback.recommendedActionVi}
                    </p>
                    {aiFeedback.originHintVi && (
                      <p className="text-xs text-ink-secondary leading-relaxed pt-1">
                        {aiFeedback.originHintVi}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Bấm nút bên trên để Trợ lý AI xem qua độ nét, ánh sáng và sắc độ màu của tấm ảnh này bằng ngôn ngữ dễ hiểu.
                </p>
              )}
            </section>

            {/* Personal Frame EXIF Notes */}
            <form
              onSubmit={handleSaveNotes}
              className="rounded-[var(--radius-card)] bg-canvas border border-border p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-serif text-base font-semibold text-ink">
                  Ghi chú khung hình cá nhân
                </h4>
                <MapPin className="w-4 h-4 text-ink-muted" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Khẩu độ"
                  placeholder="Ví dụ: f/2.8"
                  value={aperture}
                  onChange={(e) => setAperture(e.target.value)}
                />
                <Input
                  label="Tốc độ màn trập"
                  placeholder="Ví dụ: 1/250s"
                  value={shutterSpeed}
                  onChange={(e) => setShutterSpeed(e.target.value)}
                />
              </div>

              <Input
                label="Địa điểm hoặc bối cảnh"
                placeholder="Ví dụ: Dốc Nhà Bò lúc 6h sáng"
                value={locationNote}
                onChange={(e) => setLocationNote(e.target.value)}
              />

              <Textarea
                label="Cảm nhận riêng về tấm ảnh"
                rows={2}
                placeholder="Ghi lại khoảnh khắc hoặc cách đo sáng để nhớ cho lần chụp sau..."
                value={personalNote}
                onChange={(e) => setPersonalNote(e.target.value)}
              />

              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={isSavingNotes}>
                  Lưu ghi chú khung hình
                </Button>
              </div>
            </form>
          </div>
        )}
      </Drawer>

      {isMounted && lightboxOpen && lightboxSlides.length > 0 && (
        <Lightbox
          open={lightboxOpen}
          close={() => onLightboxOpenChange(false)}
          index={currentIndex}
          slides={lightboxSlides}
        />
      )}
    </>
  );
};
