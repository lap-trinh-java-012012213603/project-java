import React, { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  ClipboardList,
  Film,
  KanbanSquare,
  Menu,
  MessageCircle,
  Package,
  QrCode,
  UploadCloud,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { iamApi, mapProfileToAuthUser } from "@/features/iam/api/iamApi";
import { labWorkflowApi } from "@/features/labworkflow/api/labWorkflowApi";
import { useActiveLab } from "@/features/labworkflow/hooks/useActiveLab";
import { NotificationBellPopover } from "@/features/notification/components/NotificationBellPopover";
import { RoleGuard } from "@/shared/components/auth/RoleGuard";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";

const LAB_PORTAL_NAV_ITEMS = [
  {
    to: "/lab-portal",
    end: true,
    label: "Tổng quan & Kanban",
    icon: <KanbanSquare className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/lab-portal/orders",
    label: "Đơn hàng đến",
    icon: <ClipboardList className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/lab-portal?checkin=1",
    end: false,
    isCheckInShortcut: true,
    label: "Quét QR Check-in",
    icon: <QrCode className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/lab-portal/scan-upload",
    label: "Upload ảnh Scan & AI QC",
    icon: <UploadCloud className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/lab-portal/packages",
    label: "Gói dịch vụ & Công suất",
    icon: <Package className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/lab-portal/analytics",
    label: "Doanh thu & Hồ sơ Lab",
    icon: <BarChart3 className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/messages",
    label: "Tin nhắn khách hàng",
    icon: <MessageCircle className="w-4 h-4 shrink-0" />,
  },
];

export default function LabOwnerLayout() {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { labId, memberships, setSelectedLabId } = useActiveLab();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isAcceptingOrders, setIsAcceptingOrders] = useState(true);
  const [togglingAccept, setTogglingAccept] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !user || user.labMemberships !== undefined) {
      return;
    }
    let cancelled = false;
    void iamApi
      .getMyProfile()
      .then((profile) => {
        if (cancelled) return;
        const mapped = mapProfileToAuthUser(profile);
        useAuthStore.getState().updateUser({
          labMemberships: mapped.labMemberships ?? [],
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user]);

  const handleToggleAccepting = async () => {
    const next = !isAcceptingOrders;
    setTogglingAccept(true);
    try {
      await labWorkflowApi.updateDailyCapacity(labId, 40, next);
      setIsAcceptingOrders(next);
      if (next) {
        notifySuccess("Phòng Lab đang mở nhận cuộn phim", "Khách hàng có thể đặt lịch ngay.");
      } else {
        notifyInfo("Đã tạm ngưng nhận cuộn phim mới", "Các đơn đang tráng vẫn tiếp tục xử lý bình thường.");
      }
    } finally {
      setTogglingAccept(false);
    }
  };

  const renderSidebarBody = () => (
    <div className="flex flex-col justify-between h-full px-3.5 py-5">
      <div className="space-y-5">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2">
          <Link to="/lab-portal" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-terracotta-cta text-white flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-lg font-semibold text-ink leading-tight">
                AnalogHub Lab
              </span>
              <span className="text-[11px] font-semibold text-terracotta-cta tracking-wide">
                Film Lab Owner Portal
              </span>
            </div>
          </Link>

          <button
            type="button"
            aria-label="Đóng thanh điều hướng Lab"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-pill cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Chọn cơ sở Phòng Lab đang vận hành */}
        {memberships.length > 0 && (
          <div className="rounded-xl bg-canvas border border-border p-3 space-y-1.5">
            <label
              htmlFor="lab-portal-branch-select"
              className="block text-[11px] font-semibold text-ink-muted uppercase tracking-wide"
            >
              Cơ sở đang vận hành
            </label>
            <select
              id="lab-portal-branch-select"
              aria-label="Chọn cơ sở Phòng Lab"
              value={labId}
              onChange={(e) => setSelectedLabId(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-terracotta/30"
            >
              {memberships.map((m) => (
                <option key={m.labId} value={m.labId}>
                  {(m.labName || m.labSlug || m.labId) + ` (${m.memberRole})`}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Toggle Trạng thái đang nhận cuộn phim (Stitch UI-08) */}
        <div className="rounded-xl bg-canvas border border-border p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  "w-2 h-2 rounded-full shrink-0",
                  isAcceptingOrders ? "bg-sage-text" : "bg-ink-muted"
                )}
              />
              <span className="text-xs font-semibold text-ink truncate">
                {isAcceptingOrders ? "Đang nhận cuộn phim" : "Tạm ngưng nhận phim"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isAcceptingOrders}
              aria-label="Công tắc trạng thái đang nhận cuộn phim"
              disabled={togglingAccept}
              onClick={() => void handleToggleAccepting()}
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50",
                isAcceptingOrders ? "bg-sage-text" : "bg-border-strong"
              )}
            >
              <span
                className={cn(
                  "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform",
                  isAcceptingOrders ? "translate-x-4.5" : "translate-x-1"
                )}
              />
            </button>
          </div>
          <p className="text-[11px] text-ink-secondary">
            {isAcceptingOrders
              ? "Hiển thị đang mở cửa trên bản đồ Phòng Lab."
              : "Tạm ẩn nút đặt mới trên trang Khám phá."}
          </p>
        </div>

        {/* 7 Navigation Items */}
        <nav className="space-y-1" aria-label="Điều hướng Cổng Phòng Lab">
          {LAB_PORTAL_NAV_ITEMS.map((item) =>
            item.isCheckInShortcut ? (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-ink-secondary hover:text-ink hover:bg-canvas/90 transition-colors"
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </Link>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                    isActive
                      ? "bg-terracotta-subtle text-terracotta-cta border border-terracotta/25"
                      : "text-ink-secondary hover:text-ink hover:bg-canvas/90"
                  )
                }
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </NavLink>
            )
          )}
        </nav>
      </div>

      {/* Bottom: Account & Switch back to Consumer */}
      <div className="pt-4 border-t border-border space-y-2">
        {user && (
          <div className="px-2.5 py-1.5">
            <p className="text-xs font-semibold text-ink truncate">{user.fullName}</p>
            <p className="text-[11px] text-ink-muted truncate">{user.email}</p>
          </div>
        )}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-ink-secondary hover:text-terracotta-cta hover:bg-canvas border border-border transition-colors"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
          <span>Chuyển về giao diện Khách hàng</span>
        </Link>
      </div>
    </div>
  );

  return (
    <RoleGuard
      allowedRoles={["LAB_OWNER"]}
      unauthenticatedTitle="Đăng nhập Cổng Phòng Lab"
      unauthenticatedDescription="Vui lòng đăng nhập bằng tài khoản chủ Phòng Lab để vận hành Kanban buồng tối và trả ảnh scan."
      forbiddenTitle="Khu vực dành riêng cho đối tác Phòng Lab"
      forbiddenDescription="Tài khoản của bạn chưa được cấp quyền chủ Phòng Lab. Nếu bạn muốn mở phòng Lab trên AnalogHub, hãy gửi hồ sơ đăng ký trong mục Hồ sơ cá nhân."
    >
      <div className="min-h-screen flex bg-canvas text-ink">
        {/* Desktop Sidebar (#FAFAFA 240px) */}
        <aside className="hidden lg:flex w-[240px] shrink-0 bg-[#FAFAFA] border-r border-border flex-col sticky top-0 h-screen">
          {renderSidebarBody()}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-ink/35 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative z-10 w-[260px] max-w-[85vw] bg-[#FAFAFA] border-r border-border h-full shadow-[var(--shadow-editorial-float)]">
              {renderSidebarBody()}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile Topbar */}
          <header className="lg:hidden sticky top-0 z-30 h-14 bg-canvas/95 backdrop-blur border-b border-border px-4 flex items-center justify-between">
            <button
              type="button"
              aria-label="Mở menu Phòng Lab"
              onClick={() => setMobileOpen(true)}
              className="inline-flex items-center gap-2 text-sm font-medium text-ink cursor-pointer"
            >
              <Menu className="w-5 h-5" />
              <span className="font-serif font-semibold">AnalogHub Lab</span>
            </button>
            <NotificationBellPopover />
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </RoleGuard>
  );
}
