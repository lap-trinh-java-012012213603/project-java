import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock, MapPin, Palette, Shield, User } from "lucide-react";
import { Link } from "react-router";
import { iamApi } from "@/features/iam/api/iamApi";
import { AddressBookSection } from "@/features/iam/components/AddressBookSection";
import { FilmTasteSection } from "@/features/iam/components/FilmTasteSection";
import { PersonalInfoCard } from "@/features/iam/components/PersonalInfoCard";
import { SecurityAndPartnerSection } from "@/features/iam/components/SecurityAndPartnerSection";
import type { UserProfileDto } from "@/features/iam/types";
import { queryKeys } from "@/shared/api/queryKeys";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { cn } from "@/shared/utils/cn";

export function meta() {
  return [
    { title: "Hồ sơ & Cài đặt — AnalogHub" },
    {
      name: "description",
      content: "Quản lý thông tin cá nhân, gu chụp phim và sổ địa chỉ nhận hàng của bạn.",
    },
  ];
}

type ProfileSectionKey = "personal" | "taste" | "addresses" | "security";

const PROFILE_TABS: Array<{
  key: ProfileSectionKey;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: "personal", label: "Thông tin cá nhân", icon: <User className="w-4 h-4" /> },
  { key: "taste", label: "Gu chụp phim", icon: <Palette className="w-4 h-4" /> },
  { key: "addresses", label: "Sổ địa chỉ nhận phim", icon: <MapPin className="w-4 h-4" /> },
  { key: "security", label: "Bảo mật & Đối tác", icon: <Shield className="w-4 h-4" /> },
];

export default function ProfilePage() {
  const { isAuthenticated, user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<ProfileSectionKey>("personal");

  const { data: profile, isLoading } = useQuery({
    queryKey: queryKeys.iam.me(),
    queryFn: () => iamApi.getMyProfile(),
    enabled: isAuthenticated,
  });

  if (!isAuthenticated) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <EmptyState
          icon={<Lock className="w-5 h-5" />}
          title="Đăng nhập để xem hồ sơ của bạn"
          description="Quản lý thông tin cá nhân, lưu gu chụp phim yêu thích và sổ địa chỉ giao nhận cuộn phim."
          action={
            <div className="flex items-center gap-3">
              <Link to="/auth/login?redirect=/profile">
                <Button variant="primary">Đăng nhập</Button>
              </Link>
              <Link to="/auth/register?redirect=/profile">
                <Button variant="outline">Tạo tài khoản</Button>
              </Link>
            </div>
          }
        />
      </main>
    );
  }

  const effectiveProfile: UserProfileDto | undefined =
    profile ??
    (user
      ? {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phoneNumber: user.phoneNumber,
          avatarUrl: user.avatarUrl,
          stylePreferences: user.stylePreferences,
        }
      : undefined);

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
          Hồ sơ &amp; Cài đặt
        </h1>
        <p className="text-sm text-ink-secondary">
          Chỉnh sửa thông tin liên hệ, sở thích chụp ảnh phim và sổ địa chỉ nhận hàng của bạn.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Calm #FAFAFA Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 bg-surface border border-border rounded-[var(--radius-card)] p-2.5 space-y-1">
          {PROFILE_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-control)] text-sm font-medium transition-colors text-left cursor-pointer",
                  isActive
                    ? "bg-canvas text-ink shadow-[var(--shadow-editorial-sm)] border border-border"
                    : "text-ink-secondary hover:text-ink hover:bg-canvas/60"
                )}
              >
                <span className={isActive ? "text-terracotta-cta" : "text-ink-muted"}>
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Right Editorial Content Area */}
        <div className="flex-1 w-full min-w-0">
          {isLoading && !effectiveProfile ? (
            <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-8 space-y-4">
              <Skeleton className="h-16 w-64" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : effectiveProfile ? (
            <>
              {activeTab === "personal" && <PersonalInfoCard profile={effectiveProfile} />}
              {activeTab === "taste" && <FilmTasteSection profile={effectiveProfile} />}
              {activeTab === "addresses" && <AddressBookSection />}
              {activeTab === "security" && <SecurityAndPartnerSection />}
            </>
          ) : null}
        </div>
      </div>
    </main>
  );
}
