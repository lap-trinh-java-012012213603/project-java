import React from "react";
import { ArrowLeft, Home, Lock, ShieldAlert, User } from "lucide-react";
import { Link, Outlet, useLocation } from "react-router";
import { Button } from "@/shared/components/ui/Button";
import { useAuthStore, type RoleCode } from "@/shared/stores/useAuthStore";

export interface RoleGuardProps {
  allowedRoles?: RoleCode[];
  children?: React.ReactNode;
  unauthenticatedTitle?: string;
  unauthenticatedDescription?: string;
  forbiddenTitle?: string;
  forbiddenDescription?: string;
}

/**
 * Tạo đường dẫn đăng nhập luôn giữ nguyên URL hiện tại (pathname + search)
 * để sau khi đăng nhập xong người dùng quay về đúng trang đang xem.
 */
export function buildLoginRedirectUrl(pathname: string, search = ""): string {
  if (!pathname || pathname.startsWith("/auth/")) {
    return "/auth/login";
  }
  const target = `${pathname}${search}`;
  return `/auth/login?redirect=${encodeURIComponent(target)}`;
}

/**
 * Bảo vệ các route yêu cầu đăng nhập hoặc yêu cầu vai trò cụ thể.
 * - Chưa đăng nhập: hiển thị màn mời đăng nhập kèm `?redirect=` của URL hiện tại.
 * - Sai vai trò: hiển thị trang 403 thân thiện kèm nút về Trang chủ.
 */
export const RoleGuard: React.FC<RoleGuardProps> = ({
  allowedRoles,
  children,
  unauthenticatedTitle = "Đăng nhập để tiếp tục",
  unauthenticatedDescription = "Vui lòng đăng nhập tài khoản AnalogHub để truy cập nội dung và tiếp tục thao tác của bạn.",
  forbiddenTitle = "Bạn chưa có quyền truy cập khu vực này",
  forbiddenDescription = "Tài khoản hiện tại chưa được cấp quyền sử dụng cổng làm việc này. Nếu bạn là đối tác Phòng Lab, Chuyên gia hoặc Giao nhận, hãy gửi hồ sơ nâng cấp trong trang Hồ sơ.",
}) => {
  const { isAuthenticated, hasRole } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated) {
    const loginUrl = buildLoginRedirectUrl(location.pathname, location.search);

    return (
      <section
        aria-label="Yêu cầu đăng nhập"
        className="flex-1 flex items-center justify-center px-4 py-16 sm:py-24 bg-canvas"
      >
        <div className="w-full max-w-md rounded-[var(--radius-card)] bg-surface border border-border p-8 text-center shadow-[var(--shadow-editorial-card)] space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-terracotta-subtle text-terracotta-cta flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="font-serif text-2xl font-semibold text-ink">
              {unauthenticatedTitle}
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {unauthenticatedDescription}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <Link to={loginUrl} className="w-full sm:w-auto">
              <Button variant="primary" size="md" className="w-full sm:w-auto">
                Đăng nhập ngay
              </Button>
            </Link>
            <Link to="/" className="w-full sm:w-auto">
              <Button
                variant="outline"
                size="md"
                className="w-full sm:w-auto"
                leftIcon={<ArrowLeft className="w-4 h-4" />}
              >
                Về trang chủ
              </Button>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (allowedRoles && allowedRoles.length > 0 && !hasRole(allowedRoles)) {
    return (
      <section
        aria-label="Không có quyền truy cập"
        className="flex-1 flex items-center justify-center px-4 py-16 sm:py-24 bg-canvas"
      >
        <div className="w-full max-w-md rounded-[var(--radius-card)] bg-surface border border-border p-8 text-center shadow-[var(--shadow-editorial-card)] space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-amber-bg text-amber-text flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-text">
              Lỗi 403 · Không có quyền truy cập
            </p>
            <h1 className="font-serif text-2xl font-semibold text-ink">
              {forbiddenTitle}
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {forbiddenDescription}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <Link to="/" className="w-full sm:w-auto">
              <Button
                variant="primary"
                size="md"
                className="w-full sm:w-auto"
                leftIcon={<Home className="w-4 h-4" />}
              >
                Về trang chủ
              </Button>
            </Link>
            <Link to="/profile" className="w-full sm:w-auto">
              <Button
                variant="outline"
                size="md"
                className="w-full sm:w-auto"
                leftIcon={<User className="w-4 h-4" />}
              >
                Hồ sơ của tôi
              </Button>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return <>{children ?? <Outlet />}</>;
};
