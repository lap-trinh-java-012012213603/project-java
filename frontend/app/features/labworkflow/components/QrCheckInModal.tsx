import React, { useEffect, useId, useRef, useState } from "react";
import { Camera, CameraOff, CheckCircle2, QrCode } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";

export interface QrCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSubmitting?: boolean;
  onSubmitQrCode: (qrPayload: string) => Promise<void> | void;
}

export const QrCheckInModal: React.FC<QrCheckInModalProps> = ({
  isOpen,
  onClose,
  isSubmitting = false,
  onSubmitQrCode,
}) => {
  const scannerRegionId = useId().replace(/:/g, "");
  const [manualCode, setManualCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  useEffect(() => {
    if (!isOpen || !cameraActive || typeof window === "undefined") {
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      setCameraError(null);
      try {
        const mod = await import("html5-qrcode");
        if (cancelled) return;
        const Html5QrcodeCtor = mod.Html5Qrcode;
        const instance = new Html5QrcodeCtor(`qr-reader-${scannerRegionId}`);
        scannerRef.current = instance;

        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText: string) => {
            setLastScanned(decodedText);
            setManualCode(decodedText);
            setCameraActive(false);
            void onSubmitQrCode(decodedText);
          },
          () => {
            // Bỏ qua frame chưa nhận diện được QR
          }
        );
      } catch {
        if (!cancelled) {
          setCameraError(
            "Không thể truy cập camera trên thiết bị này. Bạn hãy nhập mã cuộn phim thủ công bên dưới."
          );
          setCameraActive(false);
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      const current = scannerRef.current;
      scannerRef.current = null;
      if (current) {
        void current
          .stop()
          .catch(() => undefined)
          .finally(() => {
            try {
              current.clear();
            } catch {
              // ignore cleanup errors
            }
          });
      }
    };
  }, [isOpen, cameraActive, scannerRegionId, onSubmitQrCode]);

  useEffect(() => {
    if (!isOpen) {
      setCameraActive(false);
      setCameraError(null);
      setLastScanned(null);
      setManualCode("");
    }
  }, [isOpen]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    void onSubmitQrCode(manualCode.trim());
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quét QR Check-in cuộn phim"
      description="Quét mã QR dán trên túi phim khách gửi hoặc nhập mã cuộn/mã đơn thủ công để đưa vào buồng tối."
      maxWidth="md"
    >
      <div className="space-y-5">
        {/* Camera Scanner Region (SSR-safe) */}
        <div className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-terracotta-cta" />
              <span>Máy quét camera trực tiếp</span>
            </span>
            <Button
              type="button"
              size="sm"
              variant={cameraActive ? "outline" : "secondary"}
              leftIcon={
                cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />
              }
              onClick={() => setCameraActive((prev) => !prev)}
            >
              {cameraActive ? "Tắt camera" : "Bật camera quét QR"}
            </Button>
          </div>

          {cameraActive ? (
            <div
              id={`qr-reader-${scannerRegionId}`}
              className="w-full min-h-[220px] rounded-xl overflow-hidden bg-ink/90"
            />
          ) : (
            <div className="h-32 rounded-xl border border-dashed border-border-strong bg-canvas flex flex-col items-center justify-center text-center px-4 gap-1.5">
              <QrCode className="w-7 h-7 text-ink-muted" />
              <p className="text-xs text-ink-secondary">
                Bấm &quot;Bật camera quét QR&quot; hoặc nhập mã bên dưới để check-in ngay.
              </p>
            </div>
          )}

          {cameraError && (
            <p className="text-xs text-amber-text bg-amber-bg border border-amber-text/20 rounded-lg px-3 py-2">
              {cameraError}
            </p>
          )}

          {lastScanned && (
            <p className="text-xs text-sage-text bg-sage-bg border border-sage-text/20 rounded-lg px-3 py-2 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Đã nhận mã QR: {lastScanned}</span>
            </p>
          )}
        </div>

        {/* Manual Fallback Form */}
        <form onSubmit={handleManualSubmit} className="space-y-3">
          <Input
            label="Nhập mã QR / mã cuộn phim thủ công"
            placeholder="Ví dụ: RL-2612-011 hoặc LAB-20261210-011"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            required
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={!manualCode.trim()}
            >
              Xác nhận Check-in cuộn phim
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
