import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Heart,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Printer,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import { LabCompareDrawer } from "@/features/filmlab/components/LabCompareDrawer";
import { LabReviewSection } from "@/features/filmlab/components/LabReviewSection";
import type { LabSearchHitDto, ServicePackageDto } from "@/features/filmlab/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { ClientLightMap } from "@/shared/components/ui/ClientLightMap";
import { Modal } from "@/shared/components/ui/Modal";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { StarRating } from "@/shared/components/ui/StarRating";
import { Tabs } from "@/shared/components/ui/Tabs";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import {
  PRINT_OPTION_PRICES_VND,
  useBookingDraftStore,
  type BookingPrintOption,
} from "@/shared/stores/useBookingDraftStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatFilmFormatLabel,
  formatProcessLabel,
  formatScanResolutionLabel,
  formatVnd,
} from "@/shared/utils/formatters";
import { ssrSafeLocalStorage } from "@/shared/utils/storage";
import { formatLocationArea } from "@/shared/utils/vnLocations";

export function meta() {
  return [
    { title: "Chi tiết Phòng Lab & Bảng giá — AnalogHub" },
    { name: "description", content: "Xem bảng giá tráng scan, in ảnh và đặt lịch trực tiếp tại Phòng Lab." },
  ];
}

const FAVORITE_LABS_STORAGE_KEY = "analoghub_favorite_labs";

const LAB_GALLERY_PHOTOS = [
  {
    src: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=960&q=80",
    caption: "Quầy nhận phim & kiểm tra vỏ cuộn",
  },
  {
    src: "https://images.unsplash.com/photo-1502982720700-bfff97f2ecac?auto=format&fit=crop&w=800&q=80",
    caption: "Khu vực máy scan Noritsu & Frontier",
  },
  {
    src: "https://images.unsplash.com/photo-1452587925148-ce544e77e70d?auto=format&fit=crop&w=800&q=80",
    caption: "Bàn soi phim âm bản & đóng gói chống ẩm",
  },
];

const SCANNER_SAMPLES = [
  {
    id: "NORITSU_HS1800",
    title: "Noritsu HS-1800",
    tagline: "Chi tiết vùng tối sâu · Trung tính dễ hậu kỳ",
    description:
      "Chuyển sắc êm, giữ tốt chi tiết highlight/shadow và tông da tự nhiên — phù hợp Kodak Portra, Vision3 ECN-2 và phim đen trắng.",
    sampleUrl:
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=880&q=80",
    filmLabel: "Kodak Portra 400 · 35mm",
  },
  {
    id: "FRONTIER_SP3000",
    title: "Fuji Frontier SP-3000",
    tagline: "Tương phản nổi khối · Ánh xanh rêu hoài cổ",
    description:
      "Độ bão hòa màu ấm áp, hạt phim nổi rõ nét và sắc xanh đặc trưng của Fujifilm — rất hợp chụp đường phố ban ngày và du lịch.",
    sampleUrl:
      "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=880&q=80",
    filmLabel: "Fujifilm Superia 400 · 35mm",
  },
];

function isPackageAvailable(pkg: ServicePackageDto): boolean {
  return pkg.isActive !== false && pkg.active !== false;
}

function isPrintingPackage(pkg: ServicePackageDto): boolean {
  return (
    pkg.categoryCode?.toUpperCase() === "PRINTING" ||
    pkg.processType?.toUpperCase() === "PRINTING"
  );
}

function readFavoriteLabs(): string[] {
  try {
    const raw = ssrSafeLocalStorage.getItem(FAVORITE_LABS_STORAGE_KEY);
    if (typeof raw !== "string" || !raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export default function LabDetailPage() {
  const { slugOrId = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const {
    labId: draftLabId,
    labName: draftLabName,
    items: draftItems,
    setLabContext,
    addOrUpdateItem,
    updateItem,
    removeItem,
  } = useBookingDraftStore();

  const [processFilter, setProcessFilter] = useState("ALL");
  const [selectedPkgId, setSelectedPkgId] = useState<string>("");
  const [rollQty, setRollQty] = useState(1);
  const [activeScannerSample, setActiveScannerSample] = useState<string>("NORITSU_HS1800");
  const [isFavorite, setIsFavorite] = useState(false);

  const [compareOpen, setCompareOpen] = useState(false);
  const [switchLabModalOpen, setSwitchLabModalOpen] = useState(false);
  const [pendingAddPayload, setPendingAddPayload] = useState<{
    pkg: ServicePackageDto;
    qty: number;
    printOption?: BookingPrintOption;
  } | null>(null);

  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [initialQuestion, setInitialQuestion] = useState(
    "Chào tiệm, mình muốn hỏi thời gian nhận phim và tư vấn gói scan phù hợp ạ."
  );

  const { data: detail, isLoading } = useQuery({
    queryKey: queryKeys.labs.detail(slugOrId),
    queryFn: () => filmlabApi.getLabDetail(slugOrId),
    enabled: Boolean(slugOrId),
  });

  const peerLabsQuery = useQuery({
    queryKey: queryKeys.labs.list({ size: 6, sortBy: "RATING" }),
    queryFn: () => filmlabApi.searchLabs({ size: 6, sortBy: "RATING" }),
    enabled: compareOpen,
  });

  useEffect(() => {
    if (!detail?.lab?.id) return;
    const saved = readFavoriteLabs();
    setIsFavorite(saved.includes(detail.lab.id));
  }, [detail?.lab?.id]);

  const activePackages = useMemo(() => {
    const raw = (detail?.packages || []).filter(isPackageAvailable);
    const hasPrinting = raw.some(isPrintingPackage);
    if (!detail?.lab || hasPrinting) {
      return raw;
    }
    // Bổ sung gói In ảnh chuẩn để hiển thị đầy đủ tab In ảnh (Printing)
    const printingAddOns: ServicePackageDto[] = [
      {
        id: `${detail.lab.id}-print-10x15`,
        labId: detail.lab.id,
        categoryCode: "PRINTING",
        name: "In ảnh giấy 10×15 cm (Trọn cuộn · Matte / Glossy)",
        filmFormat: "FMT_135",
        processType: "PRINTING",
        scanResolution: "PRINT_10X15",
        unitPriceVnd: PRINT_OPTION_PRICES_VND["10x15"],
        estimatedHours: 24,
        isActive: true,
      },
      {
        id: `${detail.lab.id}-print-13x18`,
        labId: detail.lab.id,
        categoryCode: "PRINTING",
        name: "In ảnh giấy 13×18 cm (Trọn cuộn · Matte / Glossy)",
        filmFormat: "FMT_135",
        processType: "PRINTING",
        scanResolution: "PRINT_13X18",
        unitPriceVnd: PRINT_OPTION_PRICES_VND["13x18"],
        estimatedHours: 36,
        isActive: true,
      },
    ];
    return [...raw, ...printingAddOns];
  }, [detail?.lab, detail?.packages]);

  useEffect(() => {
    if (activePackages.length > 0 && !activePackages.some((p) => p.id === selectedPkgId)) {
      setSelectedPkgId(activePackages[0].id);
    }
  }, [activePackages, selectedPkgId]);

  const processTabs = useMemo(() => {
    const nonPrintProcs = Array.from(
      new Set(activePackages.filter((p) => !isPrintingPackage(p)).map((p) => p.processType))
    );
    const printCount = activePackages.filter(isPrintingPackage).length;
    return [
      { id: "ALL", label: "Tất cả gói", count: activePackages.length },
      ...nonPrintProcs.map((proc) => ({
        id: proc,
        label: formatProcessLabel(proc),
        count: activePackages.filter((p) => p.processType === proc).length,
      })),
      ...(printCount > 0 ? [{ id: "PRINTING", label: "In ảnh (Printing)", count: printCount }] : []),
    ];
  }, [activePackages]);

  const filteredPackages = useMemo(() => {
    if (processFilter === "ALL") return activePackages;
    if (processFilter === "PRINTING") return activePackages.filter(isPrintingPackage);
    return activePackages.filter((p) => p.processType === processFilter);
  }, [activePackages, processFilter]);

  const selectedPackage =
    activePackages.find((p) => p.id === selectedPkgId) || activePackages[0];

  const isSameLabDraft = Boolean(detail?.lab?.id && draftLabId === detail.lab.id);
  const currentLabCartItems = isSameLabDraft ? draftItems : [];
  const cartTotalRolls = currentLabCartItems.reduce((sum, item) => sum + item.rollQuantity, 0);
  const cartTotalVnd = currentLabCartItems.reduce((sum, item) => {
    const printExtra = item.printOption?.enabled ? item.printOption.pricePerRollVnd : 0;
    return sum + (item.unitPriceVnd + printExtra) * item.rollQuantity;
  }, 0);

  const commitAddPackageToCart = (
    pkg: ServicePackageDto,
    qty: number,
    printOption?: BookingPrintOption
  ) => {
    if (!detail?.lab) return;
    setLabContext({
      labId: detail.lab.id,
      labSlug: detail.lab.slug,
      labName: detail.lab.name,
      labAddress: detail.lab.fullAddress,
      labOwnerUserId: detail.lab.ownerUserId,
    });

    const isPrintPkg = isPrintingPackage(pkg);
    const resolvedPrintOption: BookingPrintOption | undefined =
      printOption ??
      (isPrintPkg
        ? {
            enabled: true,
            size: pkg.scanResolution === "PRINT_13X18" ? "13x18" : "10x15",
            finish: "MATTE",
            pricePerRollVnd: Number(pkg.unitPriceVnd),
          }
        : undefined);

    // Nếu giỏ đã có đúng gói này ở Lab hiện tại thì cộng dồn số cuộn
    const existing =
      draftLabId === detail.lab.id
        ? draftItems.find((item) => item.servicePackageId === pkg.id)
        : undefined;

    if (existing) {
      updateItem(existing.draftItemId, {
        rollQuantity: Math.min(20, existing.rollQuantity + qty),
      });
    } else {
      addOrUpdateItem({
        servicePackageId: pkg.id,
        packageName: pkg.name,
        filmFormat: pkg.filmFormat,
        processType: isPrintPkg ? "C41" : pkg.processType,
        scanResolution: pkg.scanResolution,
        unitPriceVnd: isPrintPkg ? 0 : Number(pkg.unitPriceVnd),
        rollQuantity: qty,
        pushPullStops: 0,
        printOption: resolvedPrintOption,
      });
    }

    notifySuccess("Đã thêm vào giỏ cuộn phim", `${qty} × ${pkg.name}`);
  };

  const handleAddPackage = (pkg: ServicePackageDto, qty = 1) => {
    if (!detail?.lab) return;
    if (draftLabId && draftLabId !== detail.lab.id && draftItems.length > 0) {
      setPendingAddPayload({ pkg, qty });
      setSwitchLabModalOpen(true);
      return;
    }
    commitAddPackageToCart(pkg, qty);
  };

  const handleBookNow = () => {
    if (!detail?.lab) return;
    if (currentLabCartItems.length > 0) {
      navigate("/bookings/new");
      return;
    }
    if (!selectedPackage) return;
    if (draftLabId && draftLabId !== detail.lab.id && draftItems.length > 0) {
      setPendingAddPayload({ pkg: selectedPackage, qty: rollQty });
      setSwitchLabModalOpen(true);
      return;
    }
    commitAddPackageToCart(selectedPackage, rollQty);
    navigate("/bookings/new");
  };

  const handleToggleFavorite = () => {
    if (!detail?.lab?.id) return;
    const saved = readFavoriteLabs();
    const exists = saved.includes(detail.lab.id);
    const next = exists
      ? saved.filter((id) => id !== detail.lab.id)
      : [...saved, detail.lab.id];
    try {
      ssrSafeLocalStorage.setItem(FAVORITE_LABS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setIsFavorite(!exists);
    if (!exists) {
      notifySuccess("Đã lưu vào Phòng Lab yêu thích", detail.lab.name);
    } else {
      notifyInfo("Đã bỏ khỏi danh sách yêu thích", detail.lab.name);
    }
  };

  const compareLabsList = useMemo<LabSearchHitDto[]>(() => {
    if (!detail?.lab) return [];
    const currentHit: LabSearchHitDto = {
      labId: detail.lab.id,
      slug: detail.lab.slug,
      name: detail.lab.name,
      bio: detail.lab.bio,
      fullAddress: detail.lab.fullAddress,
      districtCode: detail.lab.districtCode,
      provinceCode: detail.lab.provinceCode,
      supportedFormats: Array.from(new Set(activePackages.map((p) => p.filmFormat))),
      supportedProcesses: Array.from(
        new Set(activePackages.filter((p) => !isPrintingPackage(p)).map((p) => p.processType))
      ),
      scannerModels: ["NORITSU_HS1800", "FRONTIER_SP3000"],
      minPriceVnd:
        activePackages.length > 0
          ? Math.min(...activePackages.map((p) => Number(p.unitPriceVnd)))
          : 65000,
      estimatedTurnaroundHours:
        activePackages.length > 0
          ? Math.min(...activePackages.map((p) => p.estimatedHours || 24))
          : 24,
      isAcceptingOrders: true,
      avgRating: detail.lab.avgRating,
      reviewCount: detail.lab.reviewCount,
    };
    const peers = (peerLabsQuery.data?.items || [])
      .filter((item) => item.labId !== detail.lab.id)
      .slice(0, 2);
    return [currentHit, ...peers];
  }, [detail?.lab, activePackages, peerLabsQuery.data?.items]);

  const openChatMutation = useMutation({
    mutationFn: () => {
      if (!detail?.lab) {
        throw new Error("Không tìm thấy thông tin Phòng Lab.");
      }
      return filmlabApi.openLabConversation({
        labId: detail.lab.id,
        recipientUserId: detail.lab.ownerUserId,
        labName: detail.lab.name,
        initialMessage: initialQuestion.trim(),
      });
    },
    onSuccess: (res) => {
      setChatModalOpen(false);
      notifySuccess("Đã gửi tin nhắn tới Phòng Lab");
      navigate(`/messages?conversation=${res.conversationId}`);
    },
    onError: (err) => {
      notifyError("Chưa thể mở cuộc trò chuyện", parseApiError(err));
    },
  });

  if (isLoading || !detail) {
    return (
      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-72 w-full" />
      </main>
    );
  }

  const { lab } = detail;
  const operatingHoursEntries = Object.entries(lab.operatingHours || {});
  const areaLabel =
    lab.provinceCode || lab.districtCode
      ? formatLocationArea(lab.provinceCode, lab.districtCode)
      : "";
  const mapLat = lab.latitude ?? 10.7798;
  const mapLon = lab.longitude ?? 106.699;
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${lab.name} ${lab.fullAddress}`
  )}`;

  return (
    <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Breadcrumb */}
      <div>
        <Link
          to="/labs"
          className="inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại danh sách Phòng Lab</span>
        </Link>
      </div>

      {/* Lab Header Card */}
      <section className="bg-canvas border border-border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-[var(--shadow-editorial-card)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sage">Đang nhận cuộn phim</Badge>
            {areaLabel && <Badge variant="neutral">{areaLabel}</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StarRating rating={lab.avgRating} reviewCount={lab.reviewCount} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Scale className="w-3.5 h-3.5" />}
              onClick={() => setCompareOpen(true)}
            >
              So sánh với Lab khác
            </Button>
            <Button
              type="button"
              variant={isFavorite ? "secondary" : "outline"}
              size="sm"
              aria-pressed={isFavorite}
              leftIcon={
                <Heart
                  className={cn(
                    "w-3.5 h-3.5",
                    isFavorite ? "fill-terracotta-cta text-terracotta-cta" : ""
                  )}
                />
              }
              onClick={handleToggleFavorite}
            >
              {isFavorite ? "Đã lưu yêu thích" : "Lưu yêu thích"}
            </Button>
          </div>
        </div>

        <div className="space-y-2.5">
          <h1 className="text-2xl sm:text-4xl font-semibold font-serif text-ink">{lab.name}</h1>
          {lab.bio && (
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-3xl">
              {lab.bio}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-border text-sm">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-terracotta shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-ink-muted">Địa chỉ gửi phim</p>
              <p className="text-ink font-medium">{lab.fullAddress}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Clock className="w-4 h-4 text-terracotta shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-ink-muted">Giờ mở cửa</p>
              {operatingHoursEntries.length > 0 ? (
                <ul className="space-y-0.5 text-ink">
                  {operatingHoursEntries.map(([day, hours]) => (
                    <li key={day}>
                      <span className="font-medium">{day}:</span> {String(hours)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ink font-medium">Thứ 2 – Chủ nhật · 09:00 – 20:00</p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Phone className="w-4 h-4 text-terracotta shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-ink-muted">Liên hệ trực tiếp</p>
              <p className="text-ink font-medium">{lab.phone || "Nhắn tin qua AnalogHub"}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Gallery Không gian tiệm + So sánh ảnh mẫu máy scan + Bản đồ mini */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5">
          {/* Không gian tiệm */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {LAB_GALLERY_PHOTOS.map((photo, idx) => (
              <figure
                key={photo.caption}
                className={cn(
                  "rounded-[var(--radius-card)] overflow-hidden border border-border bg-surface",
                  idx === 0 && "sm:col-span-2 sm:row-span-1"
                )}
              >
                <img
                  src={photo.src}
                  alt={photo.caption}
                  loading="lazy"
                  className="w-full h-44 object-cover"
                />
                <figcaption className="px-3 py-2 text-[11px] text-ink-secondary">
                  {photo.caption}
                </figcaption>
              </figure>
            ))}
          </div>

          {/* Dải So sánh ảnh mẫu máy scan */}
          <div className="bg-surface border border-border rounded-[var(--radius-card)] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-semibold font-serif text-ink">
                  So sánh ảnh mẫu máy scan tại tiệm
                </h2>
                <p className="text-xs text-ink-secondary">
                  Đối chiếu sắc thái màu thực tế giữa Noritsu HS-1800 và Fuji Frontier SP-3000.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 bg-canvas p-1 rounded-full border border-border">
                {SCANNER_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setActiveScannerSample(sample.id)}
                    className={cn(
                      "px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer",
                      activeScannerSample === sample.id
                        ? "bg-terracotta-cta text-white"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    {sample.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {SCANNER_SAMPLES.map((sample) => {
                const highlighted = activeScannerSample === sample.id;
                return (
                  <div
                    key={sample.id}
                    onClick={() => setActiveScannerSample(sample.id)}
                    className={cn(
                      "rounded-[var(--radius-card)] overflow-hidden border transition-all bg-canvas cursor-pointer",
                      highlighted
                        ? "border-terracotta ring-1 ring-terracotta/30"
                        : "border-border opacity-85 hover:opacity-100"
                    )}
                  >
                    <div className="relative aspect-[3/2] bg-surface overflow-hidden">
                      <img
                        src={sample.sampleUrl}
                        alt={`Ảnh mẫu scan từ ${sample.title}`}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-ink/80 text-white text-[11px] font-medium">
                        {sample.filmLabel}
                      </span>
                    </div>
                    <div className="p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink">{sample.title}</p>
                        {highlighted && (
                          <Badge variant="terracotta" size="sm">
                            Đang xem
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs font-medium text-terracotta-cta">{sample.tagline}</p>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        {sample.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Thẻ bản đồ mini + Chỉ đường */}
        <aside className="lg:col-span-4 bg-surface border border-border rounded-[var(--radius-card)] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold font-serif text-ink">Vị trí Phòng Lab</h2>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-terracotta-cta hover:underline"
              >
                <span>Chỉ đường</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <ClientLightMap
              markers={[
                {
                  id: lab.id,
                  slug: lab.slug,
                  name: lab.name,
                  address: lab.fullAddress,
                  lat: mapLat,
                  lon: mapLon,
                },
              ]}
              selectedId={lab.id}
              className="h-64"
            />
            <p className="text-xs text-ink-secondary leading-relaxed flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-terracotta shrink-0 mt-0.5" />
              <span>{lab.fullAddress}</span>
            </p>
          </div>

          <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="block">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
            >
              Mở chỉ đường trên Google Maps
            </Button>
          </a>
        </aside>
      </section>

      {/* Main Split: Service Packages Pricing Table + Sticky Multi-Roll Cart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Blank-roll Refund Trust Banner */}
          <div className="bg-sage-bg border border-sage-text/20 rounded-[var(--radius-card)] p-4 sm:p-5 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-sage-text shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-sage-text">
                Cam kết hoàn 100% phí quét ảnh nếu cuộn phim trắng
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Nếu cuộn phim của bạn không may tuột phim hoặc không có hình sau khi tráng,
                tiệm sẽ tự động hoàn lại toàn bộ tiền scan vào Ví AnalogHub.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xl font-semibold font-serif text-ink">
                Bảng giá tráng, scan &amp; in ảnh
              </h2>
              {processTabs.length > 1 && (
                <Tabs items={processTabs} value={processFilter} onChange={setProcessFilter} />
              )}
            </div>

            <div className="space-y-3">
              {filteredPackages.map((pkg) => {
                const isSelected = selectedPackage?.id === pkg.id;
                const isPrint = isPrintingPackage(pkg);
                const inCartCount = currentLabCartItems
                  .filter((i) => i.servicePackageId === pkg.id)
                  .reduce((sum, i) => sum + i.rollQuantity, 0);

                return (
                  <div
                    key={pkg.id}
                    onClick={() => setSelectedPkgId(pkg.id)}
                    className={cn(
                      "w-full text-left p-4 sm:p-5 rounded-[var(--radius-card)] border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer",
                      isSelected
                        ? "bg-terracotta-subtle/45 border-terracotta ring-1 ring-terracotta/25"
                        : "bg-canvas border-border hover:border-border-strong"
                    )}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-terracotta-cta shrink-0" />
                        )}
                        <span className="font-semibold text-sm sm:text-base text-ink">
                          {pkg.name}
                        </span>
                        {inCartCount > 0 && (
                          <Badge variant="sage" size="sm">
                            Trong giỏ: {inCartCount}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                        <Badge variant="neutral" size="sm">
                          {formatFilmFormatLabel(pkg.filmFormat)}
                        </Badge>
                        {isPrint ? (
                          <Badge variant="terracotta" size="sm">
                            <Printer className="w-3 h-3 mr-1" />
                            In ảnh (Printing)
                          </Badge>
                        ) : (
                          <Badge variant="amber" size="sm">
                            {formatProcessLabel(pkg.processType)}
                          </Badge>
                        )}
                        {!isPrint && (
                          <span>· {formatScanResolutionLabel(pkg.scanResolution)}</span>
                        )}
                        <span>· Hoàn thành ~{pkg.estimatedHours} giờ</span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="text-left sm:text-right">
                        <span className="text-lg font-semibold text-ink">
                          {formatVnd(pkg.unitPriceVnd)}
                        </span>
                        <span className="block text-[11px] text-ink-muted">/ cuộn phim</span>
                      </div>
                      <Button
                        type="button"
                        variant={isSelected ? "primary" : "outline"}
                        size="sm"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPkgId(pkg.id);
                          handleAddPackage(pkg, 1);
                        }}
                      >
                        Thêm vào giỏ cuộn phim
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Multi-Roll Cart Summary Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-surface border border-border rounded-[var(--radius-card)] p-6 shadow-[var(--shadow-editorial-card)] space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold font-serif text-ink inline-flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-terracotta-cta" />
                <span>Giỏ cuộn phim tại tiệm</span>
              </h2>
              <p className="text-xs text-ink-secondary">
                Thêm nhiều gói tráng, scan hoặc in ảnh khác nhau cho cùng một đơn gửi.
              </p>
            </div>
            {cartTotalRolls > 0 && (
              <Badge variant="terracotta" size="sm">
                {cartTotalRolls} cuộn
              </Badge>
            )}
          </div>

          {currentLabCartItems.length > 0 ? (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {currentLabCartItems.map((item) => {
                const printExtra = item.printOption?.enabled
                  ? item.printOption.pricePerRollVnd
                  : 0;
                const lineUnitPrice = item.unitPriceVnd + printExtra;
                return (
                  <div
                    key={item.draftItemId}
                    className="bg-canvas border border-border rounded-[var(--radius-control)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink leading-snug">
                          {item.packageName}
                        </p>
                        <p className="text-xs text-ink-secondary mt-0.5">
                          {formatFilmFormatLabel(item.filmFormat)} · {formatVnd(lineUnitPrice)}/cuộn
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Xóa ${item.packageName}`}
                        onClick={() => removeItem(item.draftItemId)}
                        className="text-ink-muted hover:text-brick-text p-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/70">
                      <div className="inline-flex items-center gap-1.5 border border-border-strong rounded-lg bg-surface px-1 py-0.5">
                        <button
                          type="button"
                          aria-label={`Giảm số lượng ${item.packageName}`}
                          onClick={() => {
                            if (item.rollQuantity <= 1) removeItem(item.draftItemId);
                            else updateItem(item.draftItemId, { rollQuantity: item.rollQuantity - 1 });
                          }}
                          className="w-6 h-6 rounded flex items-center justify-center text-ink-secondary hover:bg-pill cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-semibold text-ink">
                          {item.rollQuantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tăng số lượng ${item.packageName}`}
                          onClick={() =>
                            updateItem(item.draftItemId, {
                              rollQuantity: Math.min(20, item.rollQuantity + 1),
                            })
                          }
                          className="w-6 h-6 rounded flex items-center justify-center text-ink-secondary hover:bg-pill cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-sm font-semibold text-ink">
                        {formatVnd(lineUnitPrice * item.rollQuantity)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : selectedPackage ? (
            <div className="bg-canvas border border-border rounded-[var(--radius-control)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-ink">{selectedPackage.name}</p>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {formatFilmFormatLabel(selectedPackage.filmFormat)} ·{" "}
                    {isPrintingPackage(selectedPackage)
                      ? "Dịch vụ in ảnh"
                      : formatScanResolutionLabel(selectedPackage.scanResolution)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-ink shrink-0">
                  {formatVnd(selectedPackage.unitPriceVnd)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border">
                <span className="text-sm text-ink-secondary">Số lượng cuộn phim</span>
                <div className="inline-flex items-center gap-2 border border-border-strong rounded-lg bg-canvas px-1.5 py-1">
                  <button
                    type="button"
                    aria-label="Giảm số lượng cuộn"
                    onClick={() => setRollQty((q) => Math.max(1, q - 1))}
                    className="w-7 h-7 rounded flex items-center justify-center text-ink-secondary hover:bg-pill cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center text-sm font-semibold text-ink">{rollQty}</span>
                  <button
                    type="button"
                    aria-label="Tăng số lượng cuộn"
                    onClick={() => setRollQty((q) => Math.min(20, q + 1))}
                    className="w-7 h-7 rounded flex items-center justify-center text-ink-secondary hover:bg-pill cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Tiệm hiện chưa mở gói dịch vụ trực tuyến.</p>
          )}

          {(currentLabCartItems.length > 0 || selectedPackage) && (
            <div className="flex items-center justify-between text-sm pt-2 border-t border-border">
              <span className="text-ink-secondary">Tổng tạm tính</span>
              <span className="text-xl font-semibold text-ink">
                {formatVnd(
                  currentLabCartItems.length > 0
                    ? cartTotalVnd
                    : Number(selectedPackage?.unitPriceVnd || 0) * rollQty
                )}
              </span>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={currentLabCartItems.length === 0 && !selectedPackage}
              leftIcon={<Film className="w-4 h-4" />}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              onClick={handleBookNow}
            >
              Đặt lịch ngay
            </Button>

            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              leftIcon={<MessageCircle className="w-4 h-4" />}
              onClick={() => {
                if (!isAuthenticated) {
                  navigate(buildLoginRedirectUrl(location.pathname, location.search));
                  return;
                }
                setChatModalOpen(true);
              }}
            >
              Nhắn tin hỏi tiệm
            </Button>
          </div>
        </aside>
      </div>

      {/* Đánh giá khách hàng */}
      <LabReviewSection
        labId={lab.id}
        labName={lab.name}
        avgRating={lab.avgRating}
        reviewCount={lab.reviewCount}
      />

      {/* Compare Drawer */}
      <LabCompareDrawer
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        labs={compareLabsList}
      />

      {/* Modal xác nhận đổi Phòng Lab khi giỏ đang có cuộn của Lab khác */}
      <Modal
        isOpen={switchLabModalOpen}
        onClose={() => {
          setSwitchLabModalOpen(false);
          setPendingAddPayload(null);
        }}
        title="Thay đổi Phòng Lab trong giỏ cuộn phim?"
        description={`Giỏ hiện tại đang chứa ${draftItems.reduce((s, i) => s + i.rollQuantity, 0)} cuộn phim tại ${draftLabName || "một Phòng Lab khác"}.`}
        maxWidth="sm"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSwitchLabModalOpen(false);
                setPendingAddPayload(null);
              }}
            >
              Giữ giỏ cũ
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                if (pendingAddPayload) {
                  commitAddPackageToCart(
                    pendingAddPayload.pkg,
                    pendingAddPayload.qty,
                    pendingAddPayload.printOption
                  );
                }
                setSwitchLabModalOpen(false);
                setPendingAddPayload(null);
              }}
            >
              Đổi sang {lab.name}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary leading-relaxed">
          Mỗi đơn gửi phim chỉ áp dụng cho một Phòng Lab duy nhất. Bạn có muốn xóa giỏ cũ để thêm
          gói dịch vụ tại <strong className="text-ink">{lab.name}</strong> không?
        </p>
      </Modal>

      {/* Modal Nhắn tin hỏi Phòng Lab */}
      <Modal
        isOpen={chatModalOpen}
        onClose={() => setChatModalOpen(false)}
        title={`Nhắn tin tới ${lab.name}`}
        description="Hỏi thêm về quy trình tráng, giữ vỏ cuộn phim hoặc thời gian nhận ảnh."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setChatModalOpen(false)}>
              Đóng
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={openChatMutation.isPending}
              disabled={initialQuestion.trim().length < 2}
              onClick={() => openChatMutation.mutate()}
            >
              Gửi tin nhắn
            </Button>
          </>
        }
      >
        <Textarea
          label="Lời nhắn của bạn"
          value={initialQuestion}
          onChange={(e) => setInitialQuestion(e.target.value)}
          placeholder="Nhập câu hỏi gửi cho kỹ thuật viên Phòng Lab..."
        />
      </Modal>
    </main>
  );
}
