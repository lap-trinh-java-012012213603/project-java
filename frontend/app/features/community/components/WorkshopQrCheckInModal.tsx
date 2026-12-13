import React, { useEffect, useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, QrCode } from "lucide-react";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatDateTimeVi } from "@/shared/utils/formatters";
import { communityApi } from "../api/communityApi";
import type { WorkshopCheckInResult, WorkshopItem } from "../types";

export interface WorkshopQrCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  workshop: WorkshopItem | null;
}

export const WorkshopQrCheckInModal: React.FC<WorkshopQrCheckInModalProps> = ({
  isOpen,
  onClose,
  workshop,
}) => {
  const queryClient = useQueryClient();
  const rawId = useId().replace(/:/g, "");
  const scannerRegionId = `workshop-qr-region-${rawId}`;

  const [manualCode, setManualCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastCheckedIn, setLastCheckedIn] = useState<WorkshopCheckInResult | null>(
    null
  );

  const checkInMutation = useMutation({
    mutationFn: async (code: string) => {
      if (!workshop) throw new Error("Chưa chọn sự kiện Workshop");
      if (workshop.isDemo) {
        return {
          registrationId: `demo-checkin-${Date.now()}`,
          workshopId: workshop.id,
          participant: {
            userId: "demo-user",
            fullName: "Thành viên tham dự Photowalk",
            phone: "0909123456",
          },
          checkinCode: code.trim(),
          status: "CHECKED_IN",
          checkedInAt: new Date().toISOString(),
        } satisfies WorkshopCheckInResult;
      }
      return communityApi.checkInWorkshopParticipant(workshop.id, code);
    },
    onSuccess: (res) => {
      setLastCheckedIn(res);
      setManualCode("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.community.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.expert.all });
      notifySuccess(
        `Check-in thành công: ${res.participant.fullName}`,
        `Mã vé ${res.checkinCode}`
      );
    },
    onError: (err) => {
      notifyError("Không thể check-in mã vé này", parseApiError(err));
    },
  });

  useEffect(() => {
    if (!isOpen) {
      setCameraActive(false);
      setCameraError(null);
      setLastCheckedIn(null);
      return;
    }
    if (!cameraActive || typeof window === "undefined") return;

    let cancelled = false;
    let scannerInstance: { stop: () => Promise<void>; clear: () => void } | null =
      null;

    const startScanner = async () => {
      try {
        const mod = await import("html5-qrcode");
        if (cancelled) return;
        const Html5QrcodeClass = mod.Html5Qrcode;
        const qr = new Html5QrcodeClass(scannerRegionId);
        scannerInstance = qr as unknown as {
          stop: () => Promise<void>;
          clear: () => void;
        };

        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText: string) => {
            const normalized = decodedText
              .replace(/^ANALOGHUB:WORKSHOP:/i, "")
              .trim();
            if (normalized.length >= 6 && !checkInMutation.isPending) {
              checkInMutation.mutate(normalized);
            }
          },
          () => {
            // ignore frame scan misses
          }
        );
      } catch {
        if (!cancelled) {
          setCameraError(
            "Không truy cập được camera trên thiết bị này. Vui lòng nhập mã vé thủ công bên dưới."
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
  }, [isOpen, cameraActive, scannerRegionId]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quét QR Check-in vé Workshop"
      description={workshop?.title}
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Camera Scanner Box */}
        <div className="rounded-xl bg-surface border border-border p-4 space-y-3 text-center">
          {cameraActive ? (
            <div className="space-y-2">
              <div
                id={scannerRegionId}
                className="w-full min-h-[240px] rounded-xl overflow-hidden bg-ink/5 mx-auto"
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setCameraActive(false)}
              >
                Tắt camera quét
              </Button>
            </div>
          ) : (
            <div className="py-4 space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-terracotta-subtle text-terracotta-cta flex items-center justify-center mx-auto">
                <QrCode className="w-5 h-5" />
              </div>
              <p className="text-xs text-ink-secondary">
                Đưa mã QR trên điện thoại người tham dự vào khung camera hoặc nhập mã vé trực tiếp.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<Camera className="w-3.5 h-3.5" />}
                onClick={() => {
                  setCameraError(null);
                  setCameraActive(true);
                }}
              >
                Bật camera quét mã QR
              </Button>
            </div>
          )}

          {cameraError && (
            <p className="text-xs text-amber-text bg-amber-bg border border-amber-text/25 rounded-lg px-3 py-2">
              {cameraError}
            </p>
          )}
        </div>

        {/* Manual Code Check-in Fallback */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim().length < 6) {
              notifyError("Mã check-in cần từ 6 ký tự trở lên.");
              return;
            }
            checkInMutation.mutate(manualCode.trim());
          }}
          className="space-y-3"
        >
          <Input
            label="Nhập mã vé check-in thủ công"
            placeholder="Ví dụ: AH-WALK-2026"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Đóng
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={checkInMutation.isPending}
              disabled={manualCode.trim().length < 6}
            >
              Xác nhận Check-in
            </Button>
          </div>
        </form>

        {/* Latest Check-in Confirmation Banner */}
        {lastCheckedIn && (
          <div className="rounded-xl bg-sage-bg border border-sage-text/25 p-3.5 flex items-start gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-sage-text shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold text-ink">
                Đã check-in: {lastCheckedIn.participant.fullName}
              </p>
              <p className="text-ink-secondary">
                Mã vé <span className="font-mono">{lastCheckedIn.checkinCode}</span> ·{" "}
                {formatDateTimeVi(lastCheckedIn.checkedInAt)}
              </p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
