import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw, Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { marketplaceApi } from "@/features/marketplace/api/marketplaceApi";
import { CreateListingModal } from "@/features/marketplace/components/CreateListingModal";
import { ListingCard } from "@/features/marketplace/components/ListingCard";
import type { ListingSortBy } from "@/features/marketplace/types";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Tabs } from "@/shared/components/ui/Tabs";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyInfo } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { VN_PROVINCES } from "@/shared/utils/vnLocations";

const CATEGORY_TABS = [
  { value: "", label: "Tất cả thiết bị" },
  { value: "CAMERA_BODY", label: "Thân máy phim" },
  { value: "LENS", label: "Ống kính rời" },
  { value: "FILM_ROLL", label: "Cuộn phim lẻ" },
  { value: "FLASH_ACCESSORY", label: "Flash & Phụ kiện" },
  { value: "DARKROOM_GEAR", label: "Thiết bị buồng tối" },
];

const CONDITION_OPTIONS = [
  { value: "", label: "Mọi tình trạng" },
  { value: "MINT", label: "Sưu tầm như mới (99%)" },
  { value: "NEAR_MINT", label: "Rất đẹp (97–98%)" },
  { value: "EXCELLENT", label: "Ngoại hình đẹp (93–95%)" },
  { value: "USER_GOOD", label: "Hoạt động tốt, trầy nhẹ" },
  { value: "FOR_PARTS", label: "Lấy linh kiện / Trưng bày" },
];

const SORT_OPTIONS = [
  { value: "NEWEST", label: "Mới đăng gần đây" },
  { value: "PRICE_ASC", label: "Giá từ thấp tới cao" },
  { value: "PRICE_DESC", label: "Giá từ cao tới thấp" },
  { value: "RELEVANCE", label: "Phù hợp nhất" },
];

export default function MarketplaceFeedPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [urlParams] = useSearchParams();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();

  const [feedMode, setFeedMode] = useState<"all" | "mine">("all");
  const [searchInput, setSearchInput] = useState(() => urlParams.get("q") || "");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [conditionGrade, setConditionGrade] = useState("");
  const [provinceCode, setProvinceCode] = useState("");
  const [allowSwapOnly, setAllowSwapOnly] = useState(
    () => urlParams.get("allowSwap") === "true"
  );
  const [sortBy, setSortBy] = useState<ListingSortBy>("NEWEST");

  const [createModalOpen, setCreateModalOpen] = useState(false);

  const searchParams = useMemo(
    () => ({
      q: searchInput.trim() || undefined,
      category: category || undefined,
      brand: brand.trim() || undefined,
      conditionGrades: conditionGrade ? [conditionGrade] : undefined,
      provinceCode: provinceCode || undefined,
      allowSwap: allowSwapOnly || undefined,
      sortBy,
      page: 0,
      size: 18,
    }),
    [searchInput, category, brand, conditionGrade, provinceCode, allowSwapOnly, sortBy]
  );

  const listingsQuery = useQuery({
    queryKey: queryKeys.marketplace.listings(searchParams),
    queryFn: () => marketplaceApi.searchListings(searchParams),
    enabled: feedMode === "all",
  });

  const myListingsQuery = useQuery({
    queryKey: queryKeys.marketplace.myListings(),
    queryFn: () => marketplaceApi.getMyListings(0, 30),
    enabled: isAuthenticated && feedMode === "mine",
  });

  const provinceOptions = useMemo(
    () => [
      { value: "", label: "Toàn quốc" },
      ...VN_PROVINCES.map((p) => ({ value: p.code, label: p.name })),
    ],
    []
  );

  const handleOpenCreateModal = () => {
    if (!isAuthenticated) {
      notifyInfo("Vui lòng đăng nhập để đăng bán thiết bị");
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    setCreateModalOpen(true);
  };

  const activeItems =
    feedMode === "mine"
      ? (myListingsQuery.data?.items || []).map((item) => ({
          ...item,
          listingId: item.listingId || item.id || "",
        }))
      : listingsQuery.data?.items || [];

  const isLoading =
    feedMode === "mine" ? myListingsQuery.isLoading : listingsQuery.isLoading;

  const hasActiveFilters = Boolean(
    searchInput || category || brand || conditionGrade || provinceCode || allowSwapOnly
  );

  const resetFilters = () => {
    setSearchInput("");
    setCategory("");
    setBrand("");
    setConditionGrade("");
    setProvinceCode("");
    setAllowSwapOnly(false);
    setSortBy("NEWEST");
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Editorial Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-border">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-sage-text bg-sage-bg border border-sage-text/20 px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Bảo vệ người mua 72h — An tâm test cuộn phim đầu tiên</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Chợ máy ảnh &amp; ống kính phim
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
            Tìm kiếm thân máy cơ, ống kính và giao lưu thiết bị cùng cộng đồng người chơi phim trên toàn quốc.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={handleOpenCreateModal}
          leftIcon={<Plus className="w-4 h-4" />}
        >
          Đăng bán thiết bị
        </Button>
      </header>

      {/* Search & Mode Tabs */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {isAuthenticated ? (
            <Tabs
              value={feedMode}
              onChange={(val) => setFeedMode(val as "all" | "mine")}
              items={[
                { id: "all", label: "Đang rao bán" },
                { id: "mine", label: "Tin đăng của tôi" },
              ]}
            />
          ) : (
            <div />
          )}

          {feedMode === "all" && (
            <div className="flex-1 lg:max-w-2xl">
              <Input
                placeholder="Tìm máy ảnh, ống kính (có dấu hoặc không dấu: nikon fm2, may ngam thang, 50mm...)"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
              />
            </div>
          )}
        </div>

        {/* Category Pills + Facet Filters */}
        {feedMode === "all" && (
          <div className="space-y-3 rounded-[var(--radius-card)] bg-surface border border-border p-4">
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORY_TABS.map((cat) => {
                const active = category === cat.value;
                return (
                  <button
                    key={cat.value || "all"}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={cn(
                      "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                      active
                        ? "bg-terracotta-cta text-white border-terracotta-cta"
                        : "bg-canvas text-ink-secondary border-border hover:border-border-strong hover:text-ink"
                    )}
                  >
                    {cat.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setAllowSwapOnly((prev) => !prev)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5",
                  allowSwapOnly
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                    : "bg-canvas border-border text-ink-secondary hover:border-border-strong hover:text-ink"
                )}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Nhận giao lưu / đổi máy</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <Input
                placeholder="Thương hiệu (Nikon, Leica, Canon...)"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
              />
              <Select
                options={CONDITION_OPTIONS}
                value={conditionGrade}
                onChange={(e) => setConditionGrade(e.target.value)}
                aria-label="Lọc tình trạng máy"
              />
              <Select
                options={provinceOptions}
                value={provinceCode}
                onChange={(e) => setProvinceCode(e.target.value)}
                aria-label="Lọc theo khu vực"
              />
              <Select
                options={SORT_OPTIONS}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ListingSortBy)}
                aria-label="Sắp xếp kết quả"
              />
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-1 text-xs text-ink-secondary">
                <span>
                  Tìm thấy{" "}
                  <strong className="text-ink">{activeItems.length}</strong> thiết bị phù hợp
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-terracotta-cta font-medium hover:underline cursor-pointer"
                >
                  Xóa bộ lọc
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Grid Results */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="rounded-[var(--radius-card)] border border-border bg-canvas overflow-hidden p-4 space-y-4"
            >
              <Skeleton className="aspect-[4/3] w-full" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : activeItems.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title={
            feedMode === "mine"
              ? "Bạn chưa đăng thiết bị nào"
              : "Không tìm thấy thiết bị phù hợp"
          }
          description={
            feedMode === "mine"
              ? "Đăng tin những chiếc máy hoặc ống kính ít dùng để giao lưu cùng cộng đồng AnalogHub."
              : "Thử rút gọn từ khóa tìm kiếm hoặc nới lỏng bộ lọc khu vực và tình trạng máy."
          }
          action={
            feedMode === "mine" ? (
              <Button type="button" onClick={handleOpenCreateModal}>
                Đăng bán thiết bị ngay
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={resetFilters}>
                Xem tất cả thiết bị
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {activeItems.map((listing) => (
            <ListingCard key={listing.listingId} listing={listing} />
          ))}
        </div>
      )}

      {/* Trust Strip */}
      <footer className="rounded-[var(--radius-card)] bg-surface border border-border p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs sm:text-sm text-ink-secondary">
        <div className="flex items-center gap-3">
          <Badge variant="sage">Bảo vệ 72h</Badge>
          <span>
            Mọi giao dịch thanh toán qua AnalogHub đều được tạm giữ tiền 72 giờ để bạn an tâm kiểm tra cơ tốc thực tế.
          </span>
        </div>
      </footer>

      <CreateListingModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.all });
          setFeedMode("mine");
        }}
      />
    </div>
  );
}
