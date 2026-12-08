import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Building2,
  ChevronDown,
  Film,
  Images,
  LogOut,
  Menu,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
  Wallet,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { iamApi, mapProfileToAuthUser, resolveAvatarUrl } from "@/features/iam/api/iamApi";
import { NotificationBellPopover } from "@/features/notification/components/NotificationBellPopover";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { AnalogLogo } from "@/shared/components/ui/AnalogLogo";
import { Button } from "@/shared/components/ui/Button";
import { useAuthStore, type RoleCode } from "@/shared/stores/useAuthStore";
import { useBookingDraftStore } from "@/shared/stores/useBookingDraftStore";
import { cn } from "@/shared/utils/cn";

const NAV_ITEMS = [
  { to: "/labs", label: "Phòng Lab" },
  { to: "/marketplace", label: "Chợ máy ảnh" },
  { to: "/archive", label: "Kho ảnh số" },
  { to: "/community", label: "Cộng đồng" },
];

const PORTAL_SWITCHER_ITEMS: Array<{
  role: RoleCode;
  to: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    role: "LAB_OWNER",
    to: "/lab-portal",
    label: "Cổng Phòng Lab",
    description: "Kanban buồng tối & trả ảnh",
    icon: Building2,
  },
  {
    role: "ADMIN",
    to: "/admin",
    label: "Quản trị hệ thống",
    description: "Duyệt hồ sơ & đối soát",
    icon: ShieldCheck,
  },
  {
    role: "EXPERT",
    to: "/expert",
    label: "Góc Chuyên gia",
    description: "Cẩm nang & Workshop",
    icon: BookOpen,
  },
  {
    role: "DELIVERY_PARTNER",
    to: "/delivery",
    label: "Cổng Giao nhận",
    description: "Chuyến lấy & trả phim",
    icon: Truck,
  },
];

export default function ConsumerLayout() {
  const { user, isAuthenticated, refreshToken, hasRole, updateUser, logout } = useAuthStore();
  const bookingItems = useBookingDraftStore((s) => s.items);
  const totalDraftRolls = bookingItems.reduce((sum, item) => sum + item.rollQuantity, 0);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const location = useLocation();
  const navigate = useNavigate();

  const profileQuery = useQuery({
    queryKey: queryKeys.iam.me(),
    queryFn: () => iamApi.getMyProfile(),
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  useEffect(() => {
    if (!profileQuery.data) return;
    const synced = mapProfileToAuthUser(profileQuery.data);
    const currentRolesKey = (user?.roles || []).join(",");
    const syncedRolesKey = (synced.roles || []).join(",");
    if (
      synced.avatarUrl !== user?.avatarUrl ||
      synced.fullName !== user?.fullName ||
      syncedRolesKey !== currentRolesKey
    ) {
      updateUser(synced);
    }
  }, [profileQuery.data, user?.avatarUrl, user?.fullName, user?.roles, updateUser]);

  const avatarSrc = resolveAvatarUrl(user?.avatarUrl);

  useEffect(() => {
    setAvatarError(false);
  }, [avatarSrc]);

  const isFullscreenWorkspace =
    location.pathname.startsWith("/ai-assistant") ||
    location.pathname.startsWith("/messages");

  useEffect(() => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [userMenuOpen]);

  const handleLogout = async () => {
    try {
      await iamApi.logout(refreshToken);
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất cục bộ
    } finally {
      logout();
      setUserMenuOpen(false);
      navigate("/");
    }
  };

  const loginUrl = buildLoginRedirectUrl(location.pathname, location.search);
  const registerUrl =
    location.pathname && !location.pathname.startsWith("/auth/") && location.pathname !== "/"
      ? `/auth/register?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`
      : "/auth/register";
  const availablePortals = isAuthenticated
    ? PORTAL_SWITCHER_ITEMS.filter((portal) => hasRole(portal.role))
    : [];

  const initials =
    user?.fullName
      ?.split(" ")
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "AH";

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Sticky Minimal Top Navigation */}
      <header className="sticky top-0 z-40 h-16 bg-canvas/95 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="shrink-0 focus-visible:outline-none">
              <AnalogLogo />
            </Link>

            <nav className="hidden md:flex items-center gap-1" aria-label="Điều hướng chính">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      "px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors",
                      isActive
                        ? "bg-pill text-ink"
                        : "text-ink-secondary hover:text-ink hover:bg-surface"
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <Link
              to="/ai-assistant"
              className={cn(
                "hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium border transition-colors",
                location.pathname.startsWith("/ai-assistant")
                  ? "bg-terracotta-subtle border-terracotta/30 text-terracotta-cta"
                  : "bg-pill border-border text-ink hover:bg-terracotta-subtle/70 hover:border-terracotta/25"
              )}
            >
              <Sparkles className="w-3.5 h-3.5 text-terracotta" />
              <span>Trợ lý AI</span>
            </Link>

            {totalDraftRolls > 0 && (
              <Link
                to="/bookings/new"
                title="Đơn đặt tráng phim đang chọn"
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-full text-ink-secondary hover:text-ink hover:bg-pill transition-colors"
              >
                <ShoppingBag className="w-[18px] h-[18px]" />
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-terracotta-cta text-white text-[10px] font-semibold flex items-center justify-center">
                  {totalDraftRolls}
                </span>
              </Link>
            )}

            {isAuthenticated && (
              <>
                <Link
                  to="/messages"
                  aria-label="Tin nhắn"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full text-ink-secondary hover:text-ink hover:bg-pill transition-colors"
                >
                  <MessageCircle className="w-[18px] h-[18px]" />
                </Link>
                <NotificationBellPopover />
              </>
            )}

            {isAuthenticated && user ? (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-border bg-canvas hover:bg-surface transition-colors cursor-pointer"
                >
                  {avatarSrc && !avatarError ? (
                    <img
                      src={avatarSrc}
                      alt={user.fullName}
                      onError={() => setAvatarError(true)}
                      className="w-7 h-7 rounded-full object-cover shrink-0 border border-border/60"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-terracotta-subtle text-terracotta-cta text-xs font-semibold flex items-center justify-center shrink-0">
                      {initials}
                    </span>
                  )}
                  <span className="hidden lg:inline text-sm font-medium text-ink max-w-[130px] truncate">
                    {user.fullName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-canvas border border-border rounded-[var(--radius-card)] shadow-[var(--shadow-editorial-float)] py-1.5 z-50">
                    <div className="px-4 py-2.5 border-b border-border">
                      <p className="text-sm font-medium text-ink truncate">{user.fullName}</p>
                      <p className="text-xs text-ink-muted truncate">{user.email}</p>
                    </div>
                    <Link
                      to="/profile"
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink-secondary hover:text-ink hover:bg-surface"
                    >
                      <User className="w-4 h-4" />
                      <span>Hồ sơ & Sổ địa chỉ</span>
                    </Link>
                    <Link
                      to="/orders-wallet"
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink-secondary hover:text-ink hover:bg-surface"
                    >
                      <Wallet className="w-4 h-4" />
                      <span>Đơn hàng & Ví AnalogHub</span>
                    </Link>
                    <Link
                      to="/archive"
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink-secondary hover:text-ink hover:bg-surface"
                    >
                      <Images className="w-4 h-4" />
                      <span>Kho ảnh số cá nhân</span>
                    </Link>
                    <Link
                      to="/bookings/new"
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink-secondary hover:text-ink hover:bg-surface"
                    >
                      <Film className="w-4 h-4" />
                      <span>Đặt lịch tráng scan</span>
                    </Link>
                    {availablePortals.length > 0 && (
                      <>
                        <div className="my-1 border-t border-border" />
                        <div className="px-4 pt-1.5 pb-1">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Chuyển cổng làm việc
                          </p>
                        </div>
                        {availablePortals.map((portal) => {
                          const PortalIcon = portal.icon;
                          return (
                            <Link
                              key={portal.to}
                              to={portal.to}
                              className="flex items-start gap-2.5 px-4 py-2 text-sm text-ink hover:bg-terracotta-subtle/60 transition-colors"
                            >
                              <PortalIcon className="w-4 h-4 mt-0.5 text-terracotta-cta shrink-0" />
                              <span className="min-w-0">
                                <span className="block font-medium leading-snug">
                                  {portal.label}
                                </span>
                                <span className="block text-[11px] text-ink-muted truncate">
                                  {portal.description}
                                </span>
                              </span>
                            </Link>
                          );
                        })}
                      </>
                    )}
                    <div className="my-1 border-t border-border" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-brick-text hover:bg-brick-bg/50 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link to={loginUrl}>
                  <Button variant="ghost" size="sm">
                    Đăng nhập
                  </Button>
                </Link>
                <Link to={registerUrl}>
                  <Button variant="primary" size="sm">
                    Bắt đầu ngay
                  </Button>
                </Link>
              </div>
            )}

            <button
              type="button"
              aria-label="Mở menu điều hướng"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-secondary hover:bg-pill"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-canvas border-b border-border px-4 py-4 space-y-2 shadow-[var(--shadow-editorial-card)]">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "block px-3.5 py-2.5 rounded-lg text-sm font-medium",
                    isActive ? "bg-pill text-ink" : "text-ink-secondary hover:bg-surface"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to="/ai-assistant"
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium bg-terracotta-subtle text-terracotta-cta"
            >
              <Sparkles className="w-4 h-4" />
              <span>Trợ lý Nhiếp ảnh AI</span>
            </Link>
            {availablePortals.length > 0 && (
              <div className="pt-2 mt-2 border-t border-border space-y-1">
                <p className="px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Chuyển cổng làm việc
                </p>
                {availablePortals.map((portal) => {
                  const PortalIcon = portal.icon;
                  return (
                    <Link
                      key={portal.to}
                      to={portal.to}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-ink hover:bg-terracotta-subtle/60"
                    >
                      <PortalIcon className="w-4 h-4 text-terracotta-cta shrink-0" />
                      <span>{portal.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
            {!isAuthenticated && (
              <div className="pt-2 flex items-center gap-2">
                <Link to={loginUrl} className="flex-1">
                  <Button variant="outline" className="w-full" size="sm">
                    Đăng nhập
                  </Button>
                </Link>
                <Link to={registerUrl} className="flex-1">
                  <Button variant="primary" className="w-full" size="sm">
                    Đăng ký
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      <div className="flex-1 flex flex-col">
        <Outlet />
      </div>

      {!isFullscreenWorkspace && (
        <footer className="bg-surface border-t border-border mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <AnalogLogo />
              <p className="text-sm text-ink-secondary max-w-md leading-relaxed">
                Không gian dành riêng cho người yêu nhiếp ảnh phim tại Việt Nam — nơi gửi gắm
                từng cuộn phim, lưu giữ ký ức nguyên bản và giao lưu thiết bị an toàn.
              </p>
            </div>
            <div className="space-y-2.5 text-sm">
              <p className="font-semibold text-ink">Khám phá</p>
              <ul className="space-y-2 text-ink-secondary">
                <li>
                  <Link to="/labs" className="hover:text-ink">
                    Tìm Phòng Lab gần bạn
                  </Link>
                </li>
                <li>
                  <Link to="/marketplace" className="hover:text-ink">
                    Chợ máy ảnh bảo vệ 72h
                  </Link>
                </li>
                <li>
                  <Link to="/archive" className="hover:text-ink">
                    Kho ảnh số cá nhân
                  </Link>
                </li>
              </ul>
            </div>
            <div className="space-y-2.5 text-sm">
              <p className="font-semibold text-ink">Cộng đồng & Hỗ trợ</p>
              <ul className="space-y-2 text-ink-secondary">
                <li>
                  <Link to="/ai-assistant" className="hover:text-ink">
                    Trợ lý chọn phim AI
                  </Link>
                </li>
                <li>
                  <Link to="/community" className="hover:text-ink">
                    Cẩm nang & Workshop
                  </Link>
                </li>
                <li>
                  <Link to="/orders-wallet" className="hover:text-ink">
                    Theo dõi đơn hàng & Ví
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-border py-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between text-xs text-ink-muted gap-2">
            <span>© 2026 AnalogHub Việt Nam. Giữ trọn nhịp chậm của nhiếp ảnh phim.</span>
            <span>Hoàn 100% phí scan phim trắng · Bảo vệ mua máy 72 giờ</span>
          </div>
        </footer>
      )}
    </div>
  );
}
