import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Clock,
  Filter,
  MapPin,
  Scale,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { LabCard } from "@/features/filmlab/components/LabCard";
import { LabCompareDrawer } from "@/features/filmlab/components/LabCompareDrawer";
import type { LabSearchHitDto, LabSortBy } from "@/features/filmlab/types";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { ClientLightMap, type LightMapMarker } from "@/shared/components/ui/ClientLightMap";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { PaginationBar } from "@/shared/components/ui/PaginationBar";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { StarRating } from "@/shared/components/ui/StarRating";
import { notifyInfo } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatVnd } from "@/shared/utils/formatters";
import { VN_PROVINCES } from "@/shared/utils/vnLocations";

export function meta() {
  return [
    { title: "Khám phá Phòng Lab & Bảng giá — AnalogHub" },
    {
      name: "description",
      content: "Tìm phòng Lab tráng scan C-41, ECN-2, đen trắng trên bản đồ sáng trực quan.",
    },
  ];
}

const FORMAT_CHIPS = [
  { value: "FMT_135", label: "Phim 35mm" },
  { value: "FMT_120", label: "Khổ trung 120" },
];

const PROCESS_CHIPS = [
  { value: "C41", label: "Phim màu C-41" },
  { value: "ECN2", label: "Điện ảnh ECN-2" },
  { value: "BW", label: "Đen trắng" },
];

const SCANNER_CHIPS = [
  { value: "NORITSU_HS1800", label: "Noritsu HS-1800" },
  { value: "FRONTIER_SP3000", label: "Fuji Frontier" },
];

const SORT_OPTIONS: Array<{ value: LabSortBy; label: string }> = [
  { value: "RATING", label: "Đánh giá cao nhất" },
  { value: "PRICE_ASC", label: "Giá từ thấp đến cao" },
  { value: "TURNAROUND_ASC", label: "Trả ảnh nhanh nhất" },
];

const VALID_SORTS = new Set<LabSortBy>(["RATING", "PRICE_ASC", "TURNAROUND_ASC", "DISTANCE"]);
const PAGE_SIZE = 6;
const MAX_COMPARE_LABS = 3;

function parseMultiParam(params: URLSearchParams, key: string): string[] {
  const raw = params.getAll(key);
  const split = raw.flatMap((entry) => entry.split(",")).map((s) => s.trim()).filter(Boolean);
  return Array.from(new Set(split));
}

function parseSortBy(raw: string | null): LabSortBy {
  if (raw && VALID_SORTS.has(raw as LabSortBy)) {
    return raw as LabSortBy;
  }
  return "RATING";
}

function parsePage(raw: string | null): number {
  const parsed = Number.parseInt(raw || "0", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export default function LabsDiscoveryPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlKeyword = searchParams.get("q") || "";
  const provinceCode = searchParams.get("province") || "";
  const selectedFormats = useMemo(() => parseMultiParam(searchParams, "format"), [searchParams]);
  const selectedProcesses = useMemo(() => parseMultiParam(searchParams, "process"), [searchParams]);
  const selectedScanners = useMemo(() => parseMultiParam(searchParams, "scanner"), [searchParams]);
  const onlyAccepting = searchParams.get("onlyAccepting") !== "false";
  const sortBy = parseSortBy(searchParams.get("sortBy"));
  const page = parsePage(searchParams.get("page"));

  const [keywordInput, setKeywordInput] = useState(urlKeyword);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [comparedLabs, setComparedLabs] = useState<LabSearchHitDto[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    setKeywordInput(urlKeyword);
  }, [urlKeyword]);

  const updateUrlParams = useCallback(
    (mutator: (next: URLSearchParams) => void, resetPage = true) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          mutator(next);
          if (resetPage) {
            next.delete("page");
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Debounce syncing search keyword into URL
  useEffect(() => {
    const trimmed = keywordInput.trim();
    if (trimmed === urlKeyword) return;
    const timer = window.setTimeout(() => {
      updateUrlParams((next) => {
        if (trimmed) next.set("q", trimmed);
        else next.delete("q");
      });
    }, 240);
    return () => window.clearTimeout(timer);
  }, [keywordInput, urlKeyword, updateUrlParams]);

  const queryParams = useMemo(
    () => ({
      q: urlKeyword || undefined,
      provinceCode: provinceCode || undefined,
      formats: selectedFormats.length > 0 ? selectedFormats : undefined,
      processes: selectedProcesses.length > 0 ? selectedProcesses : undefined,
      scannerModels: selectedScanners.length > 0 ? selectedScanners : undefined,
      onlyAccepting,
      sortBy,
      page,
      size: PAGE_SIZE,
    }),
    [
      urlKeyword,
      provinceCode,
      selectedFormats,
      selectedProcesses,
      selectedScanners,
      onlyAccepting,
      sortBy,
      page,
    ]
  );

  const { data: searchResult, isLoading } = useQuery({
    queryKey: queryKeys.labs.list(queryParams),
    queryFn: () => filmlabApi.searchLabs(queryParams),
  });

  const autocompletePrefix = keywordInput.trim();
  const { data: suggestions = [] } = useQuery({
    queryKey: ["labs", "autocomplete", autocompletePrefix, provinceCode],
    queryFn: () => filmlabApi.autocompleteLabs(autocompletePrefix, provinceCode || undefined, 6),
    enabled: autocompletePrefix.length >= 2,
  });

  const labs = searchResult?.items ?? [];
  const totalPages = searchResult?.totalPages ?? 1;
  const totalElements = searchResult?.totalElements ?? labs.length;

  const mapMarkers: LightMapMarker[] = useMemo(
    () =>
      labs
        .filter((l) => l.location?.lat && l.location?.lon)
        .map((l) => ({
          id: l.labId,
          slug: l.slug,
          name: l.name,
          address: l.fullAddress,
          lat: l.location!.lat,
          lon: l.location!.lon,
          priceVnd: l.minPriceVnd ?? undefined,
        })),
    [labs]
  );

  const selectedLab: LabSearchHitDto | undefined = useMemo(
    () => labs.find((l) => l.labId === selectedLabId) || labs[0],
    [labs, selectedLabId]
  );

  const toggleMultiParam = (paramKey: string, currentValues: string[], value: string) => {
    const nextValues = currentValues.includes(value)
      ? currentValues.filter((item) => item !== value)
      : [...currentValues, value];
    updateUrlParams((next) => {
      if (nextValues.length > 0) next.set(paramKey, nextValues.join(","));
      else next.delete(paramKey);
    });
  };

  const resetFilters = () => {
    setKeywordInput("");
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const handleToggleCompare = (lab: LabSearchHitDto) => {
    setComparedLabs((prev) => {
      if (prev.some((item) => item.labId === lab.labId)) {
        return prev.filter((item) => item.labId !== lab.labId);
      }
      if (prev.length >= MAX_COMPARE_LABS) {
        notifyInfo(
          "Đã đủ 3 Phòng Lab để so sánh",
          "Hãy bỏ bớt 1 tiệm trước khi thêm Phòng Lab khác vào bảng đối chiếu."
        );
        return prev;
      }
      return [...prev, lab];
    });
  };

  const hasActiveFilter =
    Boolean(keywordInput.trim()) ||
    Boolean(provinceCode) ||
    selectedFormats.length > 0 ||
    selectedProcesses.length > 0 ||
    selectedScanners.length > 0 ||
    !onlyAccepting ||
    sortBy !== "RATING";

  return (
    <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
            Tìm Phòng Lab tráng &amp; scan phim
          </h1>
          <p className="text-sm text-ink-secondary">
            So sánh bảng giá, máy scan, thời gian trả ảnh và chọn tiệm hợp gu màu của bạn.
          </p>
        </div>

        <div className="w-full md:w-56">
          <Select
            aria-label="Sắp xếp kết quả"
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={(e) => {
              const nextSort = e.target.value as LabSortBy;
              updateUrlParams((next) => {
                if (nextSort === "RATING") next.delete("sortBy");
                else next.set("sortBy", nextSort);
              });
            }}
          />
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="bg-surface border border-border rounded-[var(--radius-card)] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input with Instant Autocomplete */}
          <div className="md:col-span-6 relative">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-ink-muted absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={keywordInput}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => {
                  window.setTimeout(() => setShowSuggestions(false), 180);
                }}
                onChange={(e) => {
                  setKeywordInput(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Tìm theo tên Phòng Lab, quận hoặc tên đường..."
                aria-label="Tìm theo tên Phòng Lab"
                className="w-full h-10 pl-9 pr-9 bg-canvas border border-border-strong rounded-[var(--radius-control)] text-sm text-ink placeholder-ink-muted focus:outline-none focus:border-terracotta"
              />
              {keywordInput && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa"
                  onClick={() => {
                    setKeywordInput("");
                    updateUrlParams((next) => next.delete("q"));
                  }}
                  className="absolute right-3 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {showSuggestions && autocompletePrefix.length >= 2 && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-canvas border border-border rounded-[var(--radius-card)] shadow-[var(--shadow-editorial-float)] overflow-hidden z-30">
                {suggestions.map((s) => (
                  <Link
                    key={s.labId}
                    to={`/labs/${s.slug || s.labId}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-surface border-b last:border-b-0 border-border text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink truncate">{s.name}</p>
                      {s.shortAddress && (
                        <p className="text-xs text-ink-muted truncate">{s.shortAddress}</p>
                      )}
                    </div>
                    {s.minPriceVnd && (
                      <span className="text-xs font-semibold text-terracotta-cta shrink-0">
                        Từ {formatVnd(s.minPriceVnd)}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-3">
            <Select
              aria-label="Chọn khu vực"
              value={provinceCode}
              onChange={(e) => {
                const nextProvince = e.target.value;
                updateUrlParams((next) => {
                  if (nextProvince) next.set("province", nextProvince);
                  else next.delete("province");
                });
              }}
              options={[
                { value: "", label: "Tất cả tỉnh / thành phố" },
                ...VN_PROVINCES.map((p) => ({ value: p.code, label: p.name })),
              ]}
            />
          </div>

          <div className="md:col-span-3 flex items-center justify-between gap-2 px-3.5 h-10 bg-canvas border border-border-strong rounded-[var(--radius-control)]">
            <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyAccepting}
                onChange={(e) => {
                  const checked = e.target.checked;
                  updateUrlParams((next) => {
                    if (checked) next.delete("onlyAccepting");
                    else next.set("onlyAccepting", "false");
                  });
                }}
                className="w-4 h-4 accent-terracotta-cta rounded"
              />
              <span>Chỉ hiện Lab đang nhận phim</span>
            </label>
          </div>
        </div>

        {/* Chips Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Lọc nhanh:
          </span>

          {FORMAT_CHIPS.map((chip) => {
            const active = selectedFormats.includes(chip.value);
            return (
              <button
                key={chip.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleMultiParam("format", selectedFormats, chip.value)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs border transition-colors cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                    : "bg-canvas border-border text-ink-secondary hover:text-ink"
                )}
              >
                {chip.label}
              </button>
            );
          })}

          <span className="text-border-strong">|</span>

          {PROCESS_CHIPS.map((chip) => {
            const active = selectedProcesses.includes(chip.value);
            return (
              <button
                key={chip.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleMultiParam("process", selectedProcesses, chip.value)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs border transition-colors cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                    : "bg-canvas border-border text-ink-secondary hover:text-ink"
                )}
              >
                {chip.label}
              </button>
            );
          })}

          <span className="text-border-strong">|</span>

          {SCANNER_CHIPS.map((chip) => {
            const active = selectedScanners.includes(chip.value);
            return (
              <button
                key={chip.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleMultiParam("scanner", selectedScanners, chip.value)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs border transition-colors cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                    : "bg-canvas border-border text-ink-secondary hover:text-ink"
                )}
              >
                {chip.label}
              </button>
            );
          })}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto text-xs font-medium text-terracotta-cta hover:underline cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </section>

      {/* Main Split View: List + Sticky Light Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between text-xs text-ink-secondary px-1">
            <span>
              Tìm thấy <strong className="text-ink">{totalElements}</strong> phòng Lab phù hợp
            </span>
            {comparedLabs.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                className="inline-flex items-center gap-1.5 font-medium text-terracotta-cta hover:underline cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Đang chọn so sánh ({comparedLabs.length}/3)</span>
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-44 w-full" />
              <Skeleton className="h-44 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          ) : labs.length === 0 ? (
            <EmptyState
              icon={<Filter className="w-5 h-5" />}
              title="Chưa tìm thấy Phòng Lab khớp bộ lọc"
              description="Bạn thử bỏ bớt điều kiện về quy trình hóa chất hoặc chọn khu vực lân cận xem sao nhé."
              action={
                <Button type="button" variant="outline" onClick={resetFilters}>
                  Hiển thị tất cả Phòng Lab
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {labs.map((lab) => (
                <LabCard
                  key={lab.labId}
                  lab={lab}
                  isSelected={selectedLab?.labId === lab.labId}
                  onSelect={(clicked) => setSelectedLabId(clicked.labId)}
                  isCompared={comparedLabs.some((item) => item.labId === lab.labId)}
                  onToggleCompare={handleToggleCompare}
                />
              ))}

              <PaginationBar
                page={page}
                totalPages={totalPages}
                totalElements={totalElements}
                pageSize={PAGE_SIZE}
                itemLabel="Phòng Lab"
                onPageChange={(nextPage) => {
                  updateUrlParams((next) => {
                    if (nextPage <= 0) next.delete("page");
                    else next.set("page", String(nextPage));
                  }, false);
                }}
              />
            </div>
          )}
        </div>

        {/* Right Sticky Light Map */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <ClientLightMap
            markers={mapMarkers}
            selectedId={selectedLab?.labId}
            onSelectMarker={(marker) => setSelectedLabId(marker.id)}
            className="h-[440px] lg:h-[500px]"
          />

          {selectedLab && (
            <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-4 shadow-[var(--shadow-editorial-card)] space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <Badge variant="sage" size="sm">
                    Đang chọn trên bản đồ
                  </Badge>
                  <h3 className="text-base font-semibold font-serif text-ink truncate">
                    {selectedLab.name}
                  </h3>
                  <p className="text-xs text-ink-secondary flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <span className="truncate">{selectedLab.fullAddress}</span>
                  </p>
                </div>
                <StarRating rating={selectedLab.avgRating} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div className="flex items-center gap-3 text-xs text-ink-secondary">
                  <span className="font-semibold text-sm text-ink">
                    Từ {formatVnd(selectedLab.minPriceVnd ?? 65000)}
                  </span>
                  {selectedLab.estimatedTurnaroundHours && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-terracotta" />~
                      {selectedLab.estimatedTurnaroundHours} giờ
                    </span>
                  )}
                </div>

                <Link to={`/labs/${selectedLab.slug || selectedLab.labId}`}>
                  <Button
                    variant="primary"
                    size="sm"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Đặt lịch
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Floating Bottom Compare Bar */}
      {comparedLabs.length > 0 && (
        <div
          role="region"
          aria-label="Thanh so sánh Phòng Lab"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-4xl bg-ink text-white rounded-[var(--radius-card)] shadow-[var(--shadow-editorial-float)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-terracotta-subtle shrink-0">
              <Scale className="w-4 h-4" />
              So sánh ({comparedLabs.length}/{MAX_COMPARE_LABS}):
            </span>
            {comparedLabs.map((lab) => (
              <span
                key={lab.labId}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-xs text-white max-w-[180px]"
              >
                <span className="truncate">{lab.name}</span>
                <button
                  type="button"
                  aria-label={`Bỏ ${lab.name}`}
                  onClick={() => handleToggleCompare(lab)}
                  className="hover:text-terracotta-subtle cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setComparedLabs([])}
              className="text-xs text-white/75 hover:text-white px-2 py-1 cursor-pointer"
            >
              Xóa hết
            </button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setCompareOpen(true)}
            >
              So sánh ngay ({comparedLabs.length})
            </Button>
          </div>
        </div>
      )}

      <LabCompareDrawer
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        labs={comparedLabs}
        onRemoveLab={(labId) =>
          setComparedLabs((prev) => prev.filter((item) => item.labId !== labId))
        }
        onClearAll={() => {
          setComparedLabs([]);
          setCompareOpen(false);
        }}
      />
    </main>
  );
}
