import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  CheckCircle2,
  ShieldCheck,
  ThermometerSun,
  Truck,
  Wallet,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";
import {
  deliveryApi,
  PREVIEW_ACTIVE_DELIVERY_TASK,
} from "@/features/delivery/api/deliveryApi";
import { ActiveDeliveryCard } from "@/features/delivery/components/ActiveDeliveryCard";
import type { AvailableDeliveryTask, DeliveryTabKey } from "@/features/delivery/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatVnd } from "@/shared/utils/formatters";

export default function DeliveryPartnerPwaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const rawTab = searchParams.get("tab") as DeliveryTabKey | null;
  const activeTab: DeliveryTabKey =
    rawTab && ["nearby", "active", "earnings", "account"].includes(rawTab)
      ? rawTab
      : "active";

  const [activeTask, setActiveTask] = useState<AvailableDeliveryTask>(
    PREVIEW_ACTIVE_DELIVERY_TASK
  );
  const [acceptedIds, setAcceptedIds] = useState<Record<string, boolean>>({});
  const [completedEarningsBonus, setCompletedEarningsBonus] = useState(0);

  const availableTasksQuery = useQuery({
    queryKey: queryKeys.delivery.available({ radiusKm: 10 }),
    queryFn: () => deliveryApi.getAvailableTasks({ radiusKm: 10, page: 0, size: 20 }),
  });

  const acceptTaskMutation = useMutation({
    mutationFn: async (task: AvailableDeliveryTask) => {
      const res = await deliveryApi.acceptTask(
        task.taskId,
        {
          currentLatitude: 10.7769,
          currentLongitude: 106.7009,
          estimatedArrivalMinutes: 12,
        },
        task.isPreviewFallback
      );
      return { task, res };
    },
    onSuccess: ({ task, res }) => {
      setAcceptedIds((prev) => ({ ...prev, [task.taskId]: true }));
      setActiveTask({
        ...task,
        externalTrackingId: res.externalTrackingId || task.orderCodeLabel,
        status: res.status || "DRIVER_ASSIGNED",
      });
      setSearchParams({ tab: "active" }, { replace: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.delivery.all });
      notifySuccess("Đã nhận chuyến giao cuộn phim mới");
    },
    onError: (err) => {
      notifyError("Không thể nhận chuyến giao này", parseApiError(err));
    },
  });

  const nearbyTasks = (availableTasksQuery.data?.items || []).filter(
    (item) => !acceptedIds[item.taskId] && item.taskId !== activeTask.taskId
  );

  const renderNearbyList = () => (
    <section aria-label="Đơn lấy trả phim gần bạn" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-serif text-base font-bold text-ink">
          Đơn lấy/trả phim gần bạn ({nearbyTasks.length})
        </h3>
        <Badge variant="neutral" size="sm">
          Bán kính 10 km
        </Badge>
      </div>

      {availableTasksQuery.isLoading ? (
        <div className="space-y-2.5">
          {[1, 2].map((idx) => (
            <Skeleton key={idx} className="h-20 w-full" />
          ))}
        </div>
      ) : nearbyTasks.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-border p-5 text-center text-xs text-ink-secondary">
          Hiện chưa có thêm chuyến lấy/trả cuộn phim nào mới quanh vị trí của bạn.
        </div>
      ) : (
        <div className="space-y-2.5">
          {nearbyTasks.map((item) => {
            const distKm = item.distanceToPickupKm ?? 1.5;
            const pickupShort =
              item.pickupContactAddress.contactName ||
              item.pickupContactAddress.fullAddress ||
              "Điểm lấy";
            const dropoffShort =
              item.dropoffContactAddress.contactName ||
              item.dropoffContactAddress.fullAddress ||
              "Điểm giao";

            return (
              <article
                key={item.taskId}
                className="rounded-2xl bg-canvas border border-border p-3.5 flex items-center justify-between gap-3 shadow-[var(--shadow-editorial-sm)]"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-terracotta-cta">
                      {formatVnd(item.shippingFeeVnd)}
                    </span>
                    <span className="text-[11px] text-ink-secondary">
                      · Cách {distKm.toFixed(1)} km
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-ink truncate">
                    {pickupShort} → {dropoffShort}
                  </p>
                  <p className="text-[11px] text-ink-secondary truncate">
                    {item.itemSummaryVi ||
                      (item.direction === "LAB_TO_CUSTOMER"
                        ? "Giao trả cuộn phim âm bản"
                        : "Lấy cuộn phim gửi Phòng Lab")}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={acceptTaskMutation.isPending}
                  onClick={() => acceptTaskMutation.mutate(item)}
                  className="min-h-[44px] px-4 rounded-xl bg-terracotta-subtle border border-terracotta/30 hover:bg-terracotta-cta hover:text-white text-terracotta-cta text-xs font-semibold shrink-0 transition-colors cursor-pointer"
                >
                  Nhận đơn
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );

  if (activeTab === "nearby") {
    return <div className="space-y-5 pb-4">{renderNearbyList()}</div>;
  }

  if (activeTab === "earnings") {
    const todayTotal = 320000 + completedEarningsBonus;
    return (
      <div className="space-y-4 pb-4">
        <div className="rounded-2xl bg-canvas border border-border p-5 space-y-3 shadow-[var(--shadow-editorial-sm)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">
              Tổng thu nhập hôm nay
            </span>
            <Wallet className="w-4 h-4 text-terracotta-cta" />
          </div>
          <p className="font-serif text-3xl font-bold text-ink">
            {formatVnd(todayTotal)}
          </p>
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-border text-xs">
            <div className="p-2.5 rounded-xl bg-surface">
              <span className="text-ink-muted block">Chuyến hoàn tất</span>
              <strong className="text-sm text-ink">
                {9 + (completedEarningsBonus > 0 ? 1 : 0)} chuyến
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-surface">
              <span className="text-ink-muted block">Tỷ lệ nguyên tem QR</span>
              <strong className="text-sm text-sage-text">100%</strong>
            </div>
          </div>
          <Link to="/orders-wallet" className="block pt-1">
            <Button variant="primary" className="w-full min-h-[44px]">
              Rút thu nhập về ngân hàng
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (activeTab === "account") {
    return (
      <div className="space-y-4 pb-4">
        <div className="rounded-2xl bg-canvas border border-border p-5 space-y-4 shadow-[var(--shadow-editorial-sm)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-bold text-ink">
                {user?.fullName || "Đối tác Giao nhận AnalogHub"}
              </h2>
              <p className="text-xs text-ink-secondary">{user?.email}</p>
            </div>
            <Badge variant="sage">Đã xác minh</Badge>
          </div>

          <div className="rounded-xl bg-surface border border-border p-3.5 space-y-2 text-xs text-ink-secondary">
            <p className="font-semibold text-ink inline-flex items-center gap-1.5">
              <ThermometerSun className="w-4 h-4 text-amber-text" />
              Quy chuẩn bảo quản cuộn phim AnalogHub
            </p>
            <ul className="space-y-1.5">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-sage-text shrink-0" />
                <span>Luôn đặt túi phim trong ngăn cách nhiệt, tránh cốp xe nóng.</span>
              </li>
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-sage-text shrink-0" />
                <span>Quét QR niêm phong &amp; chụp ảnh bàn giao tại cả 2 đầu.</span>
              </li>
            </ul>
          </div>

          <Link to="/" className="block">
            <Button
              type="button"
              variant="outline"
              className="w-full min-h-[44px]"
              leftIcon={<ArrowLeftRight className="w-4 h-4" />}
            >
              Chuyển về giao diện Khách hàng
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  // Default: "active" tab (Active Delivery Card + Nearby Orders Strip matching Stitch)
  return (
    <div className="space-y-5 pb-4">
      {activeTask ? (
        <ActiveDeliveryCard
          task={activeTask}
          onStatusChanged={(nextStatus) => {
            setActiveTask((prev) => ({ ...prev, status: nextStatus }));
            if (nextStatus === "DELIVERED") {
              setCompletedEarningsBonus((prev) => prev + activeTask.shippingFeeVnd);
            }
          }}
        />
      ) : (
        <div className="rounded-2xl bg-surface border border-border p-6 text-center space-y-2">
          <Truck className="w-7 h-7 text-terracotta-cta mx-auto" />
          <p className="text-sm font-semibold text-ink">Chưa có chuyến đang giao</p>
          <p className="text-xs text-ink-secondary">
            Hãy chọn nhận một đơn lấy/trả phim gần bạn bên dưới.
          </p>
        </div>
      )}

      {renderNearbyList()}
    </div>
  );
}
