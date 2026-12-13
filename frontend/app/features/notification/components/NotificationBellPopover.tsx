import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Settings } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { queryKeys } from "@/shared/api/queryKeys";
import { useStompTopic } from "@/shared/hooks/useStompTopic";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { cn } from "@/shared/utils/cn";
import { formatRelativeTimeVi } from "@/shared/utils/formatters";
import { notificationApi, type NotificationItem } from "../api/notificationApi";

export const NotificationBellPopover: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data } = useQuery({
    queryKey: queryKeys.notifications.list({ page: 0, size: 12 }),
    queryFn: () => notificationApi.listMyNotifications({ page: 0, size: 12 }),
    enabled: isAuthenticated,
  });

  useStompTopic<NotificationItem>(
    "/user/queue/notifications",
    () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
    isAuthenticated
  );

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationApi.markAsRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const unreadCount = data?.unreadCount ?? 0;
  const items = data?.items ?? [];

  const handleItemClick = (item: NotificationItem) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    const payload = item.actionPayload || {};
    const route = typeof payload.route === "string" ? payload.route : null;
    setIsOpen(false);
    if (route) {
      navigate(route);
    } else if (item.notificationType?.includes("MESSAGE")) {
      navigate("/messages");
    } else if (item.notificationType?.includes("ARCHIVE")) {
      navigate("/archive");
    } else {
      navigate("/orders-wallet");
    }
  };

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        aria-label="Thông báo"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full text-ink-secondary hover:text-ink hover:bg-pill transition-colors cursor-pointer"
      >
        <Bell className="w-[18px] h-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-terracotta-cta text-white text-[10px] font-semibold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-canvas border border-border rounded-[var(--radius-card)] shadow-[var(--shadow-editorial-float)] overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface">
            <span className="text-sm font-semibold text-ink">Thông báo</span>
            {items.length > 0 && unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                className="inline-flex items-center gap-1 text-xs font-medium text-terracotta-cta hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Đánh dấu đã đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border">
            {items.length === 0 ? (
              <div className="py-10 px-6 text-center text-sm text-ink-muted">
                Chưa có thông báo mới nào. Mọi cập nhật về cuộn phim và đơn hàng sẽ hiện tại đây.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={cn(
                    "w-full text-left px-4 py-3.5 hover:bg-surface transition-colors flex items-start gap-3 cursor-pointer",
                    !item.isRead && "bg-terracotta-subtle/45"
                  )}
                >
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full mt-1.5 shrink-0",
                      item.isRead ? "bg-border-strong" : "bg-terracotta-cta"
                    )}
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-sm font-medium text-ink leading-snug">{item.title}</p>
                    <p className="text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                      {item.body}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {formatRelativeTimeVi(item.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-border bg-surface flex items-center justify-end">
            <Link
              to="/profile"
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Xem cài đặt thông báo</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
