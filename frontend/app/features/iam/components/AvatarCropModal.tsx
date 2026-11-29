import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";

export interface AvatarCropModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  isUploading?: boolean;
  onClose: () => void;
  onConfirmCrop: (croppedFile: File) => Promise<void> | void;
  onReselectFile?: () => void;
}

const CROP_STAGE_SIZE = 280;
const OUTPUT_AVATAR_SIZE = 512;

interface NaturalSize {
  width: number;
  height: number;
}

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  isOpen,
  imageSrc,
  isUploading = false,
  onClose,
  onConfirmCrop,
  onReselectFile,
}) => {
  const imgRef = useRef<HTMLImageElement>(null);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  const [naturalSize, setNaturalSize] = useState<NaturalSize | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNaturalSize(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setIsDragging(false);
  }, [isOpen, imageSrc]);

  const baseScale = useMemo(() => {
    if (!naturalSize || naturalSize.width <= 0 || naturalSize.height <= 0) {
      return 1;
    }
    return Math.max(
      CROP_STAGE_SIZE / naturalSize.width,
      CROP_STAGE_SIZE / naturalSize.height
    );
  }, [naturalSize]);

  const effectiveScale = baseScale * zoom;

  const clampOffset = useCallback(
    (nextX: number, nextY: number, scale: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const scaledW = naturalSize.width * scale;
      const scaledH = naturalSize.height * scale;
      const maxX = Math.max(0, (scaledW - CROP_STAGE_SIZE) / 2);
      const maxY = Math.max(0, (scaledH - CROP_STAGE_SIZE) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nextX)),
        y: Math.min(maxY, Math.max(-maxY, nextY)),
      };
    },
    [naturalSize]
  );

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    const nextScale = baseScale * clampedZoom;
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextScale));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDragging(true);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.pointerX;
    const dy = e.clientY - dragOriginRef.current.pointerY;
    setOffset(
      clampOffset(
        dragOriginRef.current.startOffsetX + dx,
        dragOriginRef.current.startOffsetY + dy,
        effectiveScale
      )
    );
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + step);
  };

  const handleConfirm = async () => {
    if (!imgRef.current || !naturalSize) return;
    setIsProcessing(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_AVATAR_SIZE;
      canvas.height = OUTPUT_AVATAR_SIZE;
      const ctx = canvas.getContext("2d");

      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, OUTPUT_AVATAR_SIZE, OUTPUT_AVATAR_SIZE);

        const scaledW = naturalSize.width * effectiveScale;
        const scaledH = naturalSize.height * effectiveScale;
        const imgTopLeftX = (CROP_STAGE_SIZE - scaledW) / 2 + offset.x;
        const imgTopLeftY = (CROP_STAGE_SIZE - scaledH) / 2 + offset.y;

        const srcX = Math.max(0, -imgTopLeftX / effectiveScale);
        const srcY = Math.max(0, -imgTopLeftY / effectiveScale);
        const srcSize = Math.min(
          CROP_STAGE_SIZE / effectiveScale,
          naturalSize.width - srcX,
          naturalSize.height - srcY
        );

        ctx.drawImage(
          imgRef.current,
          srcX,
          srcY,
          srcSize,
          srcSize,
          0,
          0,
          OUTPUT_AVATAR_SIZE,
          OUTPUT_AVATAR_SIZE
        );
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        if (typeof canvas.toBlob === "function") {
          canvas.toBlob(
            (b) => {
              if (b) resolve(b);
              else reject(new Error("Không thể xuất ảnh đã cắt."));
            },
            "image/jpeg",
            0.92
          );
        } else {
          resolve(new Blob(["avatar"], { type: "image/jpeg" }));
        }
      });

      const croppedFile = new File([blob], "avatar-cropped.jpg", {
        type: "image/jpeg",
      });
      await onConfirmCrop(croppedFile);
    } finally {
      setIsProcessing(false);
    }
  };

  const displayWidth = naturalSize ? naturalSize.width * effectiveScale : CROP_STAGE_SIZE;
  const displayHeight = naturalSize ? naturalSize.height * effectiveScale : CROP_STAGE_SIZE;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Chỉnh khung ảnh đại diện"
      description="Kéo để căn chỉnh vị trí và phóng to để chọn vùng hiển thị đẹp nhất."
      maxWidth="lg"
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-4">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: CROP_STAGE_SIZE, height: CROP_STAGE_SIZE }}
            className="relative overflow-hidden rounded-2xl bg-[#1A1816] border border-border select-none touch-none cursor-grab active:cursor-grabbing"
          >
            {imageSrc && (
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Xem trước ảnh đại diện"
                draggable={false}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setNaturalSize({
                    width: target.naturalWidth || CROP_STAGE_SIZE,
                    height: target.naturalHeight || CROP_STAGE_SIZE,
                  });
                }}
                style={{
                  width: `${displayWidth}px`,
                  height: `${displayHeight}px`,
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                }}
                className="absolute left-1/2 top-1/2 max-w-none pointer-events-none select-none"
              />
            )}

            {/* Circular Crop Mask */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90"
              style={{
                boxShadow: "0 0 0 9999px rgba(18, 16, 14, 0.56)",
              }}
            />
          </div>

          <div className="w-full max-w-[280px] space-y-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Thu nhỏ"
                onClick={() => handleZoomChange(zoom - 0.15)}
                className="p-1.5 rounded-full text-ink-secondary hover:text-ink hover:bg-surface cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                aria-label="Tỷ lệ phóng to ảnh đại diện"
                min={1}
                max={3}
                step={0.02}
                value={zoom}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                className="flex-1 accent-terracotta-cta cursor-pointer"
              />
              <button
                type="button"
                aria-label="Phóng to"
                onClick={() => handleZoomChange(zoom + 0.15)}
                className="p-1.5 rounded-full text-ink-secondary hover:text-ink hover:bg-surface cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Kéo ảnh để đổi vị trí</span>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="inline-flex items-center gap-1 text-ink-secondary hover:text-ink cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
          {onReselectFile ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={onReselectFile}
              disabled={isUploading || isProcessing}
              leftIcon={<ImagePlus className="w-4 h-4" />}
            >
              Chọn ảnh khác
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              className="whitespace-nowrap shrink-0"
              onClick={onClose}
              disabled={isUploading || isProcessing}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              className="whitespace-nowrap shrink-0 min-w-[184px]"
              isLoading={isUploading || isProcessing}
              onClick={handleConfirm}
              disabled={!naturalSize}
            >
              Lưu làm ảnh đại diện
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
