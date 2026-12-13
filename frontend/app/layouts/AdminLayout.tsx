import React, { useState } from "react";
import {
  ArrowLeftRight,
  Camera,
  FileClock,
  Gavel,
  LayoutDashboard,
  Menu,
  ShieldAlert,
  Sliders,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { NotificationBellPopover } from "@/features/notification/components/NotificationBellPopover";
import { RoleGuard } from "@/shared/components/auth/RoleGuard";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { cn } from "@/shared/utils/cn";

const ADMIN_NAV_ITEMS = [
  {
    to: "/admin",
    end: true,
    label: "Tổng quan hệ thống",
    icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/admin/approvals",
    label: "Phê duyệt Lab & Vai trò",
    icon: <UserCheck className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/admin/users",
    label: "Người dùng & Phân quyền",
    icon: <Users className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/admin/moderation",
    label: "Kiểm duyệt Chợ & Cộng đồng",
    icon: <ShieldAlert className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/admin/disputes",
    label: "Tranh chấp Escrow",
    icon: <Gavel className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/admin/payments",
    label: "Đối soát Sổ cái & Rút tiền",
    icon: <Wallet className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/admin/config",
    label: "Danh mục & Phí giao dịch",
    icon: <Sliders className="w-4 h-4 shrink-0" />,
  },
  {
    to: "/admin/audit-logs",
    label: "Nhật ký kiểm toán (Audit Log)",
    icon: <FileClock className="w-4 h-4 shrink-0" />,
  },
];

export default function AdminLayout() {
  const user = useAuthStore((s) => s.user);
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderSidebarBody = () => (
    <div className="flex flex-col justify-between h-full px-3.5 py-5">
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2">
          <Link to="/admin" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-terracotta-cta text-white flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-lg font-semibold text-ink leading-tight">
                AnalogHub
              </span>
              <span className="text-[11px] font-semibold text-terracotta-cta tracking-wide">
                Admin Backoffice
              </span>
            </div>
          </Link>

          <button
            type="button"
            aria-label="Đóng thanh điều hướng"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 8 Admin Navigation Items */}
        <nav aria-label="Điều hướng quản trị" className="space-y-1">
          {ADMIN_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors",
                  isActive
                    ? "bg-canvas text-terracotta-cta font-semibold border border-border shadow-[var(--shadow-editorial-sm)]"
                    : "text-ink-secondary hover:bg-pill hover:text-ink"
                )
              }
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Bottom Role Switcher & System Status */}
      <div className="pt-4 border-t border-border space-y-2.5">
        <Link
          to="/"
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink-secondary hover:bg-canvas hover:text-terracotta-cta border border-transparent hover:border-border transition-colors"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-terracotta-cta shrink-0" />
          <span className="truncate">Chuyển về Cổng Khách hàng</span>
        </Link>

        <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-canvas border border-border">
          <span className="w-2 h-2 rounded-full bg-sage-text shrink-0" />
          <div className="flex flex-col">
            <span className="text-xs font-medium text-ink">Hệ thống ổn định</span>
            <span className="text-[11px] text-ink-muted">Sổ cái kép trực tuyến</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <RoleGuard allowedRoles={["ADMIN"]}>
      <div className="min-h-screen bg-surface text-ink flex">
        {/* Desktop 240px (#FAFAFA) Sidebar */}
        <aside className="hidden lg:block fixed left-0 top-0 h-screen w-60 bg-[#FAFAFA] border-r border-border z-30">
          {renderSidebarBody()}
        </aside>

        {/* Mobile Sidebar Drawer */}
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-ink/30"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative w-64 max-w-[85vw] h-full bg-[#FAFAFA] border-r border-border z-10">
              {renderSidebarBody()}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 lg:ml-60 min-h-screen flex flex-col min-w-0">
          <header className="sticky top-0 z-20 h-16 bg-canvas border-b border-border px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Mở thanh điều hướng"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg text-ink-secondary hover:bg-pill cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-serif text-lg sm:text-xl font-semibold text-ink truncate">
                  Điều hành Hệ sinh thái AnalogHub
                </h1>
                <p className="text-xs text-ink-muted hidden md:block truncate">
                  Giám sát vận hành Phòng Lab, Chợ máy ảnh &amp; Ký quỹ Escrow
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <NotificationBellPopover />
              <div className="pl-3 border-l border-border flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-terracotta-subtle text-terracotta-cta text-xs font-bold flex items-center justify-center">
                  {(user?.fullName || "AD").slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-xs font-semibold text-ink leading-tight">
                    {user?.fullName || "Quản trị viên"}
                  </span>
                  <span className="text-[11px] text-ink-muted">Quản trị viên</span>
                </div>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </RoleGuard>
  );
}
