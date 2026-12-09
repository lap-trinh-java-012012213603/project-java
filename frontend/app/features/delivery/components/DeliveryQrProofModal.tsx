import React, { useEffect, useId, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, QrCode } from "lucide-react";
import { parseApiError } from "@/shared/api/handleApiError";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { deliveryApi } from "../api/deliveryApi";

export interface DeliveryQrProofModalProps {
  isOpen: boolean;
  mode: "qr" | "photo";
  taskId: string;
  expectedCode?: string;
  onClose: () => void;
  onVerifiedQr?: (scannedCode: string) => void;
  onUploadedProof?: (objectKey: string, previewUrl: string) => void;
}

export const DeliveryQrProofModal: React.FC<DeliveryQrProofModalProps> = ({
  isOpen,
  mode,
  taskId,
  expectedCode,
  onClose,
  onVerifiedQr,
  onUploadedProof,
}) => {
  const rawId = useId().replace(/:/g, "");
  const scannerRegionId = `delivery-qr-region-${rawId}`;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [manualCode, setManualCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCameraActive(false);
      setCameraError(null);
      setManualCode("");
      setSelectedFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      return;
    }
    if (mode !== "qr" || !cameraActive || typeof window === "undefined") return;

    let cancelled = false;
    let scannerInstance: { stop: () => Promise<void>; clear: () => void } | null =
      null;

    const startScanner = async () => {
      try {
        const mod = await import("html5-qrcode");
        if (cancelled) return;
        const qr = new mod.Html5Qrcode(scannerRegionId);
        scannerInstance = qr as unknown as {
          stop: () => Promise<void>;
          clear: () => void;
        };

        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 210, height: 210 } },
          (decoded: string) => {
            const cleaned = decoded
              .replace(/^ANALOGHUB:LAB_ORDER:/i, "")
              .trim();
            if (cleaned) {
              notifySuccess("Đã quét mã túi phim", cleaned);
              onVerifiedQr?.(cleaned);
              onClose();
            }
          },
          () => {}
        );
      } catch {
        if (!cancelled) {
          setCameraError(
            "Không thể mở camera trên thiết bị này. Vui lòng nhập mã trên túi phim vào ô bên dưới."
          );
          setCameraActive(false);
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (scannerInstance) {
        void scannerInstance
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              scannerInstance?.clear();
            } catch {
              // ignore cleanup errors
            }
          });
      }
    };
  }, [isOpen, mode, cameraActive, scannerRegionId, onVerifiedQr, onClose, previewUrl]);

  const handleUploadPhoto = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    try {
      const res = await deliveryApi.uploadProofPhotoToS3(taskId, selectedFile);
      onUploadedProof?.(res.objectKey, res.previewUrl);
      notifySuccess("Đã tải ảnh bằng chứng bàn giao túi phim");
      onClose();
    } catch (err) {
      notifyError("Chưa tải được ảnh bàn giao", parseApiError(err));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        mode === "qr"
          ? "Quét mã QR niêm phong túi phim"
          : "Chụp ảnh bằng chứng bàn giao"
      }
      description={
        expectedCode ? `Đối chiếu vận đơn ${expectedCode}` : undefined
      }
    >
      {mode === "qr" ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-surface border border-border p-4 text-center space-y-3">
            {cameraActive ? (
              <div className="space-y-2">
                <div
                  id={scannerRegionId}
                  className="w-full min-h-[220px] rounded-xl overflow-hidden bg-ink/5"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setCameraActive(false)}
                >
                  Đóng khung camera
                </Button>
              </div>
            ) : (
              <div className="py-3 space-y-2.5">
                <div className="w-11 h-11 rounded-full bg-terracotta-subtle text-terracotta-cta flex items-center justify-center mx-auto">
                  <QrCode className="w-5 h-5" />
                </div>
                <p className="text-xs text-ink-secondary">
                  Quét mã QR trên màn hình khách hàng hoặc tem niêm phong quầy Phòng Lab.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Camera className="w-4 h-4" />}
                  onClick={() => {
                    setCameraError(null);
                    setCameraActive(true);
                  }}
                >
                  Mở camera quét QR
                </Button>
              </div>
            )}

            {cameraError && (
              <p className="text-xs text-amber-text bg-amber-bg border border-amber-text/25 rounded-lg p-2.5">
                {cameraError}
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualCode.trim().length < 4) {
                notifyError("Vui lòng nhập mã túi phim hợp lệ.");
                return;
              }
              notifySuccess("Đã xác thực mã túi phim", manualCode.trim());
              onVerifiedQr?.(manualCode.trim());
              onClose();
            }}
            className="space-y-3"
          >
            <Input
              label="Hoặc nhập mã đơn trên túi phim"
              placeholder={expectedCode || "LAB-20261205-018"}
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Hủy
              </Button>
              <Button type="submit" variant="primary">
                Xác nhận mã QR
              </Button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (previewUrl) URL.revokeObjectURL(previewUrl);
              setSelectedFile(file);
              setPreviewUrl(URL.createObjectURL(file));
            }}
            className="hidden"
          />

          {previewUrl ? (
            <div className="space-y-2.5">
              <img
                src={previewUrl}
                alt="Ảnh bàn giao túi phim"
                className="w-full h-52 object-cover rounded-xl border border-border"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full min-h-[44px]"
                onClick={() => fileInputRef.current?.click()}
              >
                Chụp lại ảnh khác
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-10 rounded-xl border-2 border-dashed border-border-strong bg-surface hover:border-terracotta flex flex-col items-center justify-center gap-2 text-ink-secondary cursor-pointer"
            >
              <ImagePlus className="w-7 h-7 text-terracotta-cta" />
              <span className="text-sm font-medium text-ink">
                Chạm để chụp ảnh túi phim bàn giao
              </span>
              <span className="text-xs text-ink-muted">
                Tải trực tiếp lên kho lưu trữ bảo chứng S3
              </span>
            </button>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Đóng
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!selectedFile}
              isLoading={isUploading}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={() => void handleUploadPhoto()}
            >
              Lưu ảnh bàn giao
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
