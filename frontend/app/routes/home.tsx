import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Camera,
  CheckCircle2,
  Images,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/home";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { LabCard } from "@/features/filmlab/components/LabCard";
import { queryKeys } from "@/shared/api/queryKeys";
import { AnalogMark } from "@/shared/components/ui/AnalogLogo";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { cn } from "@/shared/utils/cn";
import {
  formatArticleCategoryLabel,
  formatConditionGradeLabel,
  formatVnd,
} from "@/shared/utils/formatters";
import { getProvinceName } from "@/shared/utils/vnLocations";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "AnalogHub — Nền tảng Nhiếp ảnh Phim" },
    {
      name: "description",
      content:
        "Tìm phòng Lab tráng scan uy tín, lưu trữ kho ảnh số cá nhân, mua bán máy ảnh phim bảo vệ 72 giờ và hỏi đáp cùng Trợ lý AI.",
    },
  ];
}

type SearchIntent = "labs" | "marketplace" | "ai";

const INTENT_CONFIG: Record<
  SearchIntent,
  { label: string; placeholder: string; ctaLabel: string }
> = {
  labs: {
    label: "Phòng Lab",
    placeholder: "Tìm tiệm tráng scan ở Quận 1, Hà Nội, tráng C-41 hay ECN-2...",
    ctaLabel: "Tìm Lab",
  },
  marketplace: {
    label: "Chợ máy ảnh",
    placeholder: "Tìm Nikon FM2, Olympus Mju II, ống kính 35mm, máy ngắm thẳng...",
    ctaLabel: "Tìm máy",
  },
  ai: {
    label: "Hỏi Trợ lý AI",
    placeholder: "Ví dụ: Chụp Đà Lạt trời râm nên chọn cuộn phim màu gì nhẹ nhàng?",
    ctaLabel: "Hỏi AI",
  },
};

export default function Home() {
  const [intent, setIntent] = useState<SearchIntent>("labs");
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const { data: labsData, isLoading: loadingLabs } = useQuery({
    queryKey: queryKeys.labs.list({ featured: true, size: 3 }),
    queryFn: () => filmlabApi.searchLabs({ size: 3, sortBy: "RATING" }),
  });

  const { data: featuredListings = [], isLoading: loadingListings } = useQuery({
    queryKey: queryKeys.marketplace.listings({ featured: true, size: 4 }),
    queryFn: () => filmlabApi.getFeaturedListings(4),
  });

  const { data: featuredArticles = [], isLoading: loadingArticles } = useQuery({
    queryKey: queryKeys.community.articles({ featured: true, size: 3 }),
    queryFn: () => filmlabApi.getFeaturedArticles(3),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (intent === "labs") {
      navigate(trimmed ? `/labs?q=${encodeURIComponent(trimmed)}` : "/labs");
    } else if (intent === "marketplace") {
      navigate(trimmed ? `/marketplace?q=${encodeURIComponent(trimmed)}` : "/marketplace");
    } else {
      navigate(trimmed ? `/ai-assistant?q=${encodeURIComponent(trimmed)}` : "/ai-assistant");
    }
  };

  const featuredLabs = labsData?.items?.slice(0, 3) ?? [];

  return (
    <main className="bg-canvas text-ink">
      {/* Editorial Light Hero + Claude-style Floating Search Composer */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-16 sm:pt-20 sm:pb-20 text-center space-y-8">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-surface border border-border text-xs font-medium text-ink-secondary">
            <AnalogMark className="w-4 h-4" />
            <span>Dành cho cộng đồng chơi ảnh phim Việt Nam</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-semibold font-serif tracking-tight text-ink leading-[1.15] max-w-3xl mx-auto">
            Gửi gắm từng cuộn phim, giữ trọn ký ức nguyên bản.
          </h1>

          <p className="text-base sm:text-lg text-ink-secondary max-w-2xl mx-auto leading-relaxed">
            Khám phá phòng Lab tráng scan hợp gu, lưu trữ khung ảnh số sắc nét, trao đổi máy
            ảnh cổ điển an tâm trong 72 giờ và nhận gợi ý chọn phim từ Trợ lý AI.
          </p>
        </div>

        {/* Floating Composer Box */}
        <form
          onSubmit={handleSubmit}
          className="max-w-2xl mx-auto bg-canvas border border-border-strong rounded-2xl p-3 sm:p-4 shadow-[var(--shadow-editorial-float)] text-left space-y-3"
        >
          <div className="flex items-center gap-3 px-1">
            <Search className="w-4 h-4 text-ink-muted shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={INTENT_CONFIG[intent].placeholder}
              aria-label="Tìm kiếm trên AnalogHub"
              className="w-full text-sm sm:text-base text-ink placeholder-ink-muted bg-transparent focus:outline-none py-1.5"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-pill">
              {(Object.keys(INTENT_CONFIG) as SearchIntent[]).map((key) => {
                const active = intent === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setIntent(key)}
                    className={cn(
                      "px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer inline-flex items-center gap-1.5",
                      active
                        ? "bg-canvas text-ink shadow-[var(--shadow-editorial-sm)]"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    {key === "ai" && <Sparkles className="w-3 h-3 text-terracotta" />}
                    <span>{INTENT_CONFIG[key].label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              aria-label={INTENT_CONFIG[intent].ctaLabel}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-terracotta-cta text-white text-xs font-medium hover:bg-terracotta-hover transition-colors cursor-pointer"
            >
              <span>{INTENT_CONFIG[intent].ctaLabel}</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        {/* Quick Consumer Shortcuts */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-ink-secondary">
          <span>Gợi ý nhanh:</span>
          <Link
            to="/labs?process=ECN2"
            className="px-3 py-1 rounded-full bg-surface border border-border hover:border-border-strong text-ink transition-colors"
          >
            Lab tráng điện ảnh ECN-2
          </Link>
          <Link
            to="/labs?province=79"
            className="px-3 py-1 rounded-full bg-surface border border-border hover:border-border-strong text-ink transition-colors"
          >
            Phòng Lab tại TP.HCM
          </Link>
          <Link
            to="/marketplace?allowSwap=true"
            className="px-3 py-1 rounded-full bg-surface border border-border hover:border-border-strong text-ink transition-colors"
          >
            Máy ảnh nhận giao lưu
          </Link>
          <Link
            to="/ai-assistant"
            className="px-3 py-1 rounded-full bg-terracotta-subtle border border-terracotta/25 text-terracotta-cta font-medium"
          >
            Tư vấn cuộn phim đầu tiên
          </Link>
        </div>
      </section>

      {/* Consumer Trust Guarantees */}
      <section className="bg-surface border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-5 space-y-2 shadow-[var(--shadow-editorial-sm)]">
            <div className="inline-flex items-center gap-2 text-sage-text text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>An tâm gửi cuộn phim</span>
            </div>
            <h2 className="text-base font-semibold text-ink">Hoàn 100% phí scan nếu phim trắng</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Nếu cuộn phim không may bị tuột hoặc không lên hình sau khi tráng, chi phí quét ảnh
              được hoàn thẳng về Ví AnalogHub của bạn.
            </p>
          </div>

          <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-5 space-y-2 shadow-[var(--shadow-editorial-sm)]">
            <div className="inline-flex items-center gap-2 text-sage-text text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Bảo vệ mua máy cũ</span>
            </div>
            <h2 className="text-base font-semibold text-ink">72 giờ kiểm tra cơ tốc &amp; quang học</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Tiền thanh toán chỉ chuyển cho người bán sau khi bạn nhận máy, kiểm tra tốc độ màn
              trập, đo sáng và bấm xác nhận hài lòng.
            </p>
          </div>

          <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-5 space-y-2 shadow-[var(--shadow-editorial-sm)]">
            <div className="inline-flex items-center gap-2 text-terracotta-cta text-xs font-semibold">
              <Images className="w-4 h-4" />
              <span>Lưu giữ gọn gàng</span>
            </div>
            <h2 className="text-base font-semibold text-ink">Kho ảnh số &amp; nhật ký cuộn phim</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Nhận ảnh scan ngay khi phòng Lab hoàn thiện, phân loại theo bộ sưu tập và lưu ghi
              chú thân máy, ống kính cho từng khung hình.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Film Labs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-terracotta-cta">Được đánh giá cao</p>
            <h2 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
              Phòng Lab tiêu biểu gần bạn
            </h2>
          </div>
          <Link to="/labs">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Xem tất cả trên bản đồ
            </Button>
          </Link>
        </div>

        {loadingLabs ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        ) : (
          <div className="space-y-4">
            {featuredLabs.map((lab) => (
              <LabCard key={lab.labId} lab={lab} />
            ))}
          </div>
        )}
      </section>

      {/* Curated Marketplace Gear */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-sage-text">Bảo vệ đồng kiểm 72 giờ</p>
            <h2 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
              Máy ảnh phim tuyển chọn
            </h2>
          </div>
          <Link to="/marketplace">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Khám phá Chợ máy ảnh
            </Button>
          </Link>
        </div>

        {loadingListings ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-72 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredListings.map((item) => (
              <Link
                key={item.listingId}
                to={`/marketplace/${item.slug || item.listingId}`}
                className="group bg-canvas border border-border hover:border-border-strong rounded-[var(--radius-card)] overflow-hidden shadow-[var(--shadow-editorial-sm)] hover:shadow-[var(--shadow-editorial-card)] transition-all flex flex-col"
              >
                <div className="aspect-[4/3] bg-surface overflow-hidden relative">
                  <img
                    src={
                      item.thumbnailUrl ||
                      "https://images.unsplash.com/photo-1510127034890-ba27508e9f1c?auto=format&fit=crop&w=800&q=80"
                    }
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  {item.allowSwap && (
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-canvas/95 text-terracotta-cta border border-terracotta/25">
                      Nhận giao lưu
                    </span>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <Badge variant="neutral" size="sm">
                      {formatConditionGradeLabel(item.conditionGrade)}
                    </Badge>
                    <h3 className="text-sm font-semibold text-ink line-clamp-2 group-hover:text-terracotta-cta transition-colors leading-snug">
                      {item.title}
                    </h3>
                  </div>
                  <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                    <span className="text-base font-semibold text-ink">
                      {formatVnd(item.priceVnd)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                      <MapPin className="w-3 h-3" />
                      {getProvinceName(item.provinceCode)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Editorial Guides + AI Assistant Callout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-ink-muted">Góc chia sẻ kinh nghiệm</p>
            <h2 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
              Cẩm nang chụp phim &amp; buồng tối
            </h2>
          </div>
          <Link to="/community">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Đọc thêm tại Cộng đồng
            </Button>
          </Link>
        </div>

        {loadingArticles ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {featuredArticles.map((art) => (
              <Link
                key={art.id}
                to={`/community/articles/${art.slug || art.id}`}
                className="bg-surface border border-border hover:border-border-strong rounded-[var(--radius-card)] p-5 flex flex-col justify-between space-y-4 transition-colors"
              >
                <div className="space-y-2.5">
                  <Badge variant="outline" size="sm">
                    {formatArticleCategoryLabel(art.category)}
                  </Badge>
                  <h3 className="text-lg font-semibold font-serif text-ink leading-snug">
                    {art.title}
                  </h3>
                  <p className="text-sm text-ink-secondary line-clamp-3 leading-relaxed">
                    {art.excerpt}
                  </p>
                </div>
                <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    {art.authorExpert?.fullName || "Chuyên gia AnalogHub"}
                  </span>
                  <span className="text-terracotta-cta font-medium">Đọc bài →</span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Claude-style AI Assistant Warm Banner */}
        <div className="mt-4 bg-surface border border-border rounded-[var(--radius-card)] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-terracotta-cta">
              <Sparkles className="w-4 h-4" />
              <span>Trợ lý Nhiếp ảnh AI</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-semibold font-serif text-ink">
              Phân vân chưa biết chọn cuộn phim nào cho chuyến đi sắp tới?
            </h3>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Chỉ cần kể về bối cảnh ánh sáng, tông màu bạn thích và ngân sách mỗi cuộn — Trợ lý
              AI sẽ gợi ý dòng phim phù hợp cùng phòng Lab tráng đẹp nhất.
            </p>
          </div>
          <Link to="/ai-assistant" className="shrink-0">
            <Button variant="primary" size="lg" rightIcon={<Camera className="w-4 h-4" />}>
              Hỏi Trợ lý AI ngay
            </Button>
          </Link>
        </div>
      </section>
    </main>
  );
}
