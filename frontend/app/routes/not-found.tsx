import React from "react";
import { Camera, Film, Home } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/shared/components/ui/Button";

export function meta() {
  return [{ title: "Không tìm thấy trang — AnalogHub" }];
}

export default function NotFoundPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center space-y-6">
      <div className="inline-flex items-center px-3.5 py-1 rounded-full bg-terracotta-subtle text-terracotta-cta text-xs font-medium">
        AnalogHub · Trang không tồn tại
      </div>

      <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
        Có vẻ cuộn phim này không nằm ở đây
      </h1>

      <p className="text-sm sm:text-base text-ink-secondary max-w-lg mx-auto leading-relaxed">
        Đường dẫn bạn truy cập có thể đã thay đổi hoặc không còn khả dụng. Bạn có thể quay về Trang chủ hoặc tiếp tục khám phá bên dưới.
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link to="/">
          <Button variant="primary" leftIcon={<Home className="w-4 h-4" />}>
            Về Trang chủ
          </Button>
        </Link>
        <Link to="/labs">
          <Button variant="outline" leftIcon={<Film className="w-4 h-4" />}>
            Tìm Phòng Lab
          </Button>
        </Link>
        <Link to="/marketplace">
          <Button variant="secondary" leftIcon={<Camera className="w-4 h-4" />}>
            Chợ máy ảnh
          </Button>
        </Link>
      </div>
    </main>
  );
}
