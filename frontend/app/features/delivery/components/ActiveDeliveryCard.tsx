import React, { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  MessageCircle,
  Navigation,
  Phone,
  QrCode,
} from "lucide-react";
import { useNavigate } from "react-router";
import { parseApiError } from "@/shared/api/handleApiError";
import { Badge } from "@/shared/components/ui/Badge";
import { ClientLightMap, type LightMapMarker } from "@/shared/components/ui/ClientLightMap";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { deliveryApi } from "../api/deliveryApi";
import type { AvailableDeliveryTask } from "../types";
import { DeliveryQrProofModal } from "./DeliveryQrProofModal";

export interface ActiveDeliveryCardProps {
  task: AvailableDeliveryTask;
  onStatusChanged: (nextStatus: string) => void;
}

function getDeliveryStageMeta(status: string): {
  badgeLabel: string;
  nextStatus: string | null;
  ctaLabel: string;
} {
  const s = (status || "").toUpperCase();
  if (s === "PICKED_UP") {
    return {
      badgeLabel: "Đã lấy túi phim",
      nextStatus: "IN_TRANSIT",
      ctaLabel: "Bắt đầu di chuyển tới điểm giao",
    };
  }
  if (s === "IN_TRANSIT") {
    return {
      badgeLabel: "Đang giao tới điểm nhận",
      nextStatus: "DELIVERED",
      ctaLabel: "Xác nhận hoàn tất bàn giao cuộn phim",
    };
  }
  if (s === "DELIVERED" || s === "COMPLETED") {
    return {
      badgeLabel: "Đã hoàn tất chuyến giao",
      nextStatus: null,
      ctaLabel: "Đã bàn giao thành công",
    };
  }
  return {
    badgeLabel: "Đang đến lấy",
    nextStatus: "PICKED_UP",
    ctaLabel: "Xác nhận đã lấy cuộn phim",
  };
}

export const ActiveDeliveryCard: React.FC<ActiveDeliveryCardProps> = ({
  task,
  onStatusChanged,
}) => {
  const navigate = useNavigate();
  const [modalMode, setModalMode] = useState<"qr" | "photo" | null>(null);
  const [scannedQrCode, setScannedQrCode] = useState<string | null>(null);
  const [proofS3Key, setProofS3Key] = useState<string | null>(null);

  const stageMeta = getDeliveryStageMeta(task.status);
  const routeKm = task.estimatedRouteDistanceKm ?? 3.2;
  const etaMinutes = Math.max(6, Math.round(routeKm * 4.4));
  const codeDisplay =
    task.orderCodeLabel || task.externalTrackingId || task.taskId.slice(0, 12);

  const mapMarkers = useMemo<LightMapMarker[]>(() => {
    const markers: LightMapMarker[] = [];
    if (
      typeof task.pickupContactAddress.latitude === "number" &&
      typeof task.pickupContactAddress.longitude === "number"
    ) {
      markers.push({
        id: "pickup-pin",
        name: `Điểm lấy: ${task.pickupContactAddress.contactName || "Khách hàng"}`,
        address: task.pickupContactAddress.fullAddress || "",
        lat: task.pickupContactAddress.latitude,
        lon: task.pickupContactAddress.longitude,
        slug: "pickup-pin",
      });
    }
    if (
      typeof task.dropoffContactAddress.latitude === "number" &&
      typeof task.dropoffContactAddress.longitude === "number"
    ) {
      markers.push({
        id: "dropoff-pin",
        name: `Điểm giao: ${task.dropoffContactAddress.contactName || "Film Lab"}`,
        address: task.dropoffContactAddress.fullAddress || "",
        lat: task.dropoffContactAddress.latitude,
        lon: task.dropoffContactAddress.longitude,
        slug: "dropoff-pin",
      });
    }
    return markers;
  }, [task]);

  const advanceStatusMutation = useMutation({
    mutationFn: async (targetStatus: string) => {
      const lat = task.pickupContactAddress.latitude ?? 10.7769;
      const lon = task.pickupContactAddress.longitude ?? 106.7009;

      await deliveryApi.reportLocation(
        task.taskId,
        {
          latitude: lat,
          longitude: lon,
          headingDegrees: 95,
          speedKmh: 24,
        },
        task.isPreviewFallback
      );

      return deliveryApi.updateTaskStatus(
        task.taskId,
        {
          targetStatus,
          latitude: lat,
          longitude: lon,
          proofOfDeliveryS3Key: proofS3Key || undefined,
          note: scannedQrCode
            ? `Đã đối soát QR ${scannedQrCode}`
            : "Bàn giao túi phim nguyên niêm phong",
        },
        task.isPreviewFallback
      );
    },
    onSuccess: (_, targetStatus) => {
      onStatusChanged(targetStatus);
      notifySuccess("Đã cập nhật trạng thái chuyến giao & gửi tọa độ GPS");
    },
    onError: (err) => {
      notifyError("Chưa thể cập nhật trạng thái chuyến giao", parseApiError(err));
    },
  });

  const handleCallContact = () => {
    const phone =
      task.status === "IN_TRANSIT"
        ? task.dropoffContactAddress.contactPhone
        : task.pickupContactAddress.contactPhone;
    if (phone && typeof window !== "undefined") {
      window.location.href = `tel:${phone}`;
      return;
    }
    notifyInfo("Số liên hệ đang được bảo mật qua tổng đài AnalogHub");
  };

  return (
    <div className="space-y-4">
      {/* 1. Route Map & Film Care Warning Card */}
      <section
        aria-label="Bản đồ chuyến giao hiện tại"
        className="rounded-2xl bg-canvas border border-border overflow-hidden shadow-[var(--shadow-editorial-sm)]"
      >
        <div className="relative">
          <ClientLightMap markers={mapMarkers} className="h-44 rounded-none border-0" />
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-canvas/95 border border-border text-[11px] font-semibold text-ink shadow-[var(--shadow-editorial-sm)]">
            <span className="w-2 h-2 rounded-full bg-terracotta-cta" />
            <span>
              {routeKm.toFixed(1)} km · ETA {etaMinutes} phút
            </span>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="space-y-2">
            {/* Pickup Point */}
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 w-5 h-5 rounded-full bg-terracotta-subtle flex items-center justify-center shrink-0">
                <span className="w-2 h-2 rounded-full bg-terracotta-cta" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">
                  Điểm lấy phim
                </p>
                <p className="text-sm font-semibold text-ink truncate">
                  {task.pickupContactAddress.contactName || "Khách hàng"} —{" "}
                  {task.pickupContactAddress.fullAddress || "TP. Hồ Chí Minh"}
                </p>
              </div>
            </div>

            <div className="ml-2.5 h-3 border-l border-dashed border-border-strong" />

            {/* Drop-off Point */}
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 w-5 h-5 rounded-full bg-sage-bg text-sage-text flex items-center justify-center shrink-0">
                <Navigation className="w-3 h-3" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">
                  {task.direction === "LAB_TO_CUSTOMER"
                    ? "Điểm trả khách"
                    : "Điểm giao Lab"}
                </p>
                <p className="text-sm font-semibold text-ink truncate">
                  {task.dropoffContactAddress.contactName || "Phòng Lab"} —{" "}
                  {task.dropoffContactAddress.fullAddress || "TP. Hồ Chí Minh"}
                </p>
              </div>
            </div>
          </div>

          {/* Mandatory Amber Warning Badge for Light & Heat Sensitive Film */}
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-bg border border-amber-text/25 text-amber-text px-3.5 py-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="text-xs font-medium leading-relaxed">
              <p className="font-semibold">
                Hàng nhạy sáng &amp; nhiệt — Tránh nắng trực tiếp
              </p>
              {task.itemSummaryVi && (
                <p className="text-ink-secondary font-normal mt-0.5">
                  {task.itemSummaryVi}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Verification & Status Transition Action Card */}
      <section
        aria-label="Thao tác chuyến giao"
        className="rounded-2xl bg-canvas border border-border p-4 space-y-3.5 shadow-[var(--shadow-editorial-sm)]"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-medium text-ink-muted">Mã vận đơn</span>
            <h2 className="font-serif text-base font-bold text-ink tracking-tight">
              {codeDisplay}
            </h2>
          </div>
          <Badge variant={stageMeta.nextStatus ? "terracotta" : "sage"}>
            {stageMeta.badgeLabel}
          </Badge>
        </div>

        {(scannedQrCode || proofS3Key) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {scannedQrCode && (
              <Badge variant="sage" size="sm">
                Đã quét QR: {scannedQrCode}
              </Badge>
            )}
            {proofS3Key && (
              <Badge variant="sage" size="sm">
                Đã đính kèm ảnh bàn giao
              </Badge>
            )}
          </div>
        )}

        {/* Contact Buttons (>= 44px touch targets) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCallContact}
            className="min-h-[44px] px-3 rounded-xl border border-border-strong bg-canvas hover:bg-surface text-xs font-semibold text-ink inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Phone className="w-4 h-4 text-terracotta-cta" />
            <span>Gọi điện</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/messages")}
            className="min-h-[44px] px-3 rounded-xl border border-border-strong bg-canvas hover:bg-surface text-xs font-semibold text-ink inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-terracotta-cta" />
            <span>Nhắn tin</span>
          </button>
        </div>

        {/* QR & Proof Photo Verification Buttons (>= 44px touch targets) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setModalMode("qr")}
            className="min-h-[44px] px-3 rounded-xl bg-surface border border-border hover:border-terracotta text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-ink-secondary" />
            <span>Quét QR túi phim</span>
          </button>
          <button
            type="button"
            onClick={() => setModalMode("photo")}
            className="min-h-[44px] px-3 rounded-xl bg-surface border border-border hover:border-terracotta text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 text-ink-secondary" />
            <span>Chụp ảnh bàn giao</span>
          </button>
        </div>

        {/* Primary CTA Button (>= 48px height) */}
        <button
          type="button"
          disabled={!stageMeta.nextStatus || advanceStatusMutation.isPending}
          onClick={() => {
            if (stageMeta.nextStatus) {
              advanceStatusMutation.mutate(stageMeta.nextStatus);
            }
          }}
          className="w-full min-h-[48px] px-4 rounded-xl bg-terracotta-cta hover:bg-terracotta-hover disabled:opacity-55 disabled:pointer-events-none text-white text-sm font-semibold shadow-[var(--shadow-editorial-sm)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          {stageMeta.nextStatus ? (
            <>
              <span>
                {advanceStatusMutation.isPending ? "Đang cập nhật..." : stageMeta.ctaLabel}
              </span>
              <ArrowRight className="w-4 h-4" />
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>{stageMeta.ctaLabel}</span>
            </>
          )}
        </button>
      </section>

      <DeliveryQrProofModal
        isOpen={modalMode !== null}
        mode={modalMode || "qr"}
        taskId={task.taskId}
        expectedCode={codeDisplay}
        onClose={() => setModalMode(null)}
        onVerifiedQr={(code) => setScannedQrCode(code)}
        onUploadedProof={(key) => setProofS3Key(key)}
      />
    </div>
  );
};
