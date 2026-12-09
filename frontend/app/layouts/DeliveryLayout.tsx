import React, { useState } from "react";
import { Camera, Compass, Truck, User, Wallet } from "lucide-react";
import { Link, Outlet, useSearchParams } from "react-router";
import type { DeliveryTabKey } from "@/features/delivery/types";
import { RoleGuard } from "@/shared/components/auth/RoleGuard";
import { cn } from "@/shared/utils/cn";
import { formatVnd } from "@/shared/utils/formatters";

const BOTTOM_NAV_ITEMS: Array<{
  id: DeliveryTabKey;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: "nearby", label: "Đơn quanh đây", icon: <Compass className="w-5 h-5" /> },
  { id: "active", label: "Đang giao", icon: <Truck className="w-5 h-5" /> },
  { id: "earnings", label: "Thu nhập", icon: <Wallet className="w-5 h-5" /> },
  { id: "account", label: "Tài khoản", icon: <User className="w-5 h-5" /> },
];

export default function DeliveryLayout() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isOnline, setIsOnline] = useState(true);

  const rawTab = searchParams.get("tab") as DeliveryTabKey | null;
  const activeTab: DeliveryTabKey =
    rawTab && ["nearby", "active", "earnings", "account"].includes(rawTab)
      ? rawTab
      : "active";

  return (
    <RoleGuard allowedRoles={["DELIVERY_PARTNER"]}>
      <div className="min-h-screen bg-surface flex justify-center">
        <div className="w-full max-w-md min-h-screen bg-canvas sm:border-x border-border flex flex-col relative pb-24 shadow-[var(--shadow-editorial-card)] overflow-x-hidden">
          {/* Mobile PWA Sticky Header */}
          <header className="sticky top-0 z-30 bg-canvas/95 backdrop-blur-sm border-b border-border px-4 pt-3 pb-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-terracotta-subtle text-terracotta-cta flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h1 className="font-serif text-lg font-bold text-ink tracking-tight leading-none truncate">
                    Đối tác Giao nhận
                  </h1>
                  <p className="text-[11px] font-medium text-ink-secondary mt-1 truncate">
                    AnalogHub · Chuyên chở cuộn phim an toàn
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-pressed={isOnline}
                onClick={() => setIsOnline((prev) => !prev)}
                className={cn(
                  "min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors shrink-0 cursor-pointer",
                  isOnline
                    ? "bg-sage-bg text-sage-text border-sage-text/25"
                    : "bg-pill text-ink-secondary border-border-strong"
                )}
              >
                <span
                  className={cn(
                    "w-2 h-2 rounded-full",
                    isOnline ? "bg-sage-text animate-pulse" : "bg-ink-muted"
                  )}
                />
                <span>{isOnline ? "Đang nhận đơn" : "Tạm nghỉ"}</span>
              </button>
            </div>

            <div className="flex items-center justify-between bg-surface border border-border rounded-xl px-3.5 py-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-ink-secondary font-medium">
                  Thu nhập hôm nay:
                </span>
                <strong className="text-sm font-bold text-ink">
                  {formatVnd(320000)}
                </strong>
              </div>
              <Link
                to="/"
                className="text-[11px] font-medium text-terracotta-cta hover:underline"
              >
                Cổng Khách hàng →
              </Link>
            </div>
          </header>

          {/* Main Mobile Viewport Body */}
          <main className="flex-1 px-4 pt-4">
            <Outlet context={{ isOnline }} />
          </main>

          {/* 4-Tab Bottom Navigation Bar (touch targets >= 44px) */}
          <nav
            aria-label="Điều hướng đối tác giao nhận"
            className="fixed bottom-0 left-0 right-0 z-40 max-w-md mx-auto bg-canvas border-t border-border px-2 py-1.5 grid grid-cols-4 gap-1 shadow-[0_-4px_16px_rgba(0,0,0,0.04)]"
          >
            {BOTTOM_NAV_ITEMS.map((item) => {
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => setSearchParams({ tab: item.id }, { replace: true })}
                  className={cn(
                    "min-h-[48px] rounded-xl px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                    isCurrent
                      ? "bg-terracotta-subtle text-terracotta-cta font-semibold"
                      : "text-ink-secondary hover:bg-surface hover:text-ink"
                  )}
                >
                  {item.icon}
                  <span className="truncate max-w-full">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </RoleGuard>
  );
}
