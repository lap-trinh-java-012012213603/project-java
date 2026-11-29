import React from "react";
import { CheckCircle2, Film, ShieldCheck, Sparkles } from "lucide-react";
import { Link, Outlet } from "react-router";
import { AnalogLogo } from "@/shared/components/ui/AnalogLogo";

export default function AuthLayout() {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-canvas text-ink">
      {/* Left Warm Editorial Showcase */}
      <aside className="hidden lg:flex flex-col justify-between p-12 bg-surface border-r border-border">
        <Link to="/">
          <AnalogLogo size="lg" />
        </Link>

        <div className="max-w-md space-y-6">
          <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-terracotta-subtle text-terracotta-cta text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            Hệ sinh thái nhiếp ảnh phim
          </p>
          <h2 className="text-3xl font-semibold font-serif text-ink leading-tight">
            Mỗi cuộn phim là một câu chuyện xứng đáng được nâng niu.
          </h2>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Tìm phòng lab tráng scan hợp gu, lưu giữ bản ảnh chất lượng cao trọn vẹn và trao đổi
            máy ảnh cổ điển an tâm tuyệt đối.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-ink-secondary">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-sage-text shrink-0 mt-0.5" />
              <span>Hoàn 100% phí quét ảnh vào ví nếu cuộn phim bị trắng không lên hình.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-sage-text shrink-0 mt-0.5" />
              <span>Giữ tiền bảo vệ người mua suốt 72 giờ kiểm tra cơ tốc máy ảnh.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Film className="w-4 h-4 text-terracotta shrink-0 mt-0.5" />
              <span>Kho ảnh số lưu giữ ghi chú máy chụp, ống kính và lời khuyên từ AI.</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-ink-muted">
          AnalogHub — Dành cho cộng đồng chơi phim Việt Nam.
        </p>
      </aside>

      {/* Right Clean Auth Form Container */}
      <main className="flex flex-col justify-center items-center p-6 sm:p-10 bg-canvas">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="lg:hidden flex justify-center">
            <Link to="/">
              <AnalogLogo size="lg" />
            </Link>
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
