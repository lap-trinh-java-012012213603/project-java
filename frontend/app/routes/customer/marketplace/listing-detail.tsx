import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowLeftRight,
  Camera,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  Flag,
  HandCoins,
  Lock,
  MapPin,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import { marketplaceApi } from "@/features/marketplace/api/marketplaceApi";
import { BuyNowEscrowModal } from "@/features/marketplace/components/BuyNowEscrowModal";
import { CreateListingModal } from "@/features/marketplace/components/CreateListingModal";
import { MakeOfferModal } from "@/features/marketplace/components/MakeOfferModal";
import {
  formatOfferStatusLabel,
  formatOfferTypeLabel,
} from "@/features/marketplace/data/curatedMarketplaceFallback";
import { messagingApi } from "@/features/messaging/api/messagingApi";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { StarRating } from "@/shared/components/ui/StarRating";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatCategoryLabel,
  formatConditionGradeLabel,
  formatDateVi,
  formatMonthYearVi,
  formatVnd,
} from "@/shared/utils/formatters";
import { formatLocationArea } from "@/shared/utils/vnLocations";

const LISTING_REPORT_REASONS = [
  { value: "FAKE_OR_COUNTERFEIT", label: "Nghi vấn thiết bị giả / sai đời máy" },
  { value: "MISLEADING_CONDITION", label: "Mô tả sai lệch tình trạng cơ tốc / ống kính" },
  { value: "OFF_PLATFORM_SCAM", label: "Yêu cầu chuyển khoản ngoài Bảo vệ 72h" },
  { value: "PROHIBITED_CONTENT", label: "Nội dung không phù hợp cộng đồng" },
];

export default function ListingDetailPage() {
  const { slugOrId = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuthStore();

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  const [buyNowOpen, setBuyNowOpen] = useState(false);
  const [makeOfferOpen, setMakeOfferOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState("MISLEADING_CONDITION");
  const [reportDetails, setReportDetails] = useState("");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    setSelectedImageIdx(0);
  }, [slugOrId]);

  const listingQuery = useQuery({
    queryKey: queryKeys.marketplace.listing(slugOrId),
    queryFn: () => marketplaceApi.getListingDetail(slugOrId),
    enabled: Boolean(slugOrId),
  });

  const listing = listingQuery.data || null;
  const isOwner = Boolean(
    user?.id && listing?.sellerProfile?.userId && user.id === listing.sellerProfile.userId
  );

  const sellerOffersQuery = useQuery({
    queryKey: queryKeys.marketplace.offers(listing?.id || ""),
    queryFn: () => marketplaceApi.getListingOffers(listing!.id),
    enabled: Boolean(listing?.id && isOwner && !listing.isDemo),
  });

  const openChatMutation = useMutation({
    mutationFn: async () => {
      if (!listing) throw new Error("Không tìm thấy tin đăng");
      if (listing.isDemo) {
        return { conversationId: "demo-conv-nikon-fm2n" };
      }
      return messagingApi.openOrGetConversation({
        contextType: "MARKET_LISTING",
        contextReferenceId: listing.id,
        recipientUserId: listing.sellerProfile.userId,
        contextTitleSnapshot: listing.title,
        initialMessage: `Chào ${listing.sellerProfile.fullName}, mình quan tâm tới thiết bị "${listing.title}" trên AnalogHub.`,
      });
    },
    onSuccess: (res) => {
      navigate(`/messages?conversation=${res.conversationId}`);
    },
    onError: (err) => {
      notifyError("Chưa thể mở hội thoại", parseApiError(err));
    },
  });

  const deleteListingMutation = useMutation({
    mutationFn: async () => {
      if (!listing) return;
      await marketplaceApi.deleteListing(listing.id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.all });
      notifySuccess("Đã gỡ tin đăng khỏi chợ");
      navigate("/marketplace");
    },
    onError: (err) => {
      notifyError("Không thể gỡ tin đăng", parseApiError(err));
    },
  });

  const respondOfferMutation = useMutation({
    mutationFn: ({ offerId, action }: { offerId: string; action: "ACCEPT" | "REJECT" }) =>
      marketplaceApi.respondToOffer(offerId, { action }),
    onSuccess: () => {
      if (listing?.id) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.marketplace.offers(listing.id),
        });
      }
      notifySuccess("Đã cập nhật phản hồi đề nghị thương lượng");
    },
    onError: (err) => {
      notifyError("Không thể cập nhật đề nghị", parseApiError(err));
    },
  });

  const reportListingMutation = useMutation({
    mutationFn: async () => {
      if (!listing) return;
      if (listing.isDemo) return;
      await marketplaceApi.reportListing({
        listingId: listing.id,
        reasonCode: reportReason,
        details: reportDetails.trim(),
      });
    },
    onSuccess: () => {
      setReportModalOpen(false);
      setReportDetails("");
      notifySuccess(
        "Đã ghi nhận báo cáo tin đăng",
        "Đội ngũ kiểm duyệt AnalogHub sẽ xác minh thông tin trong thời gian sớm nhất."
      );
    },
    onError: (err) => {
      notifyError("Không thể gửi báo cáo", parseApiError(err));
    },
  });

  const slides = useMemo(
    () =>
      (listing?.images || []).map((img, i) => ({
        src: img.imageUrl,
        alt: `${listing?.title || "Thiết bị phim"} — Ảnh ${i + 1}`,
      })),
    [listing]
  );

  const handleRequireAuthAction = (callback: () => void) => {
    if (!isAuthenticated && !listing?.isDemo) {
      notifyInfo("Vui lòng đăng nhập để thực hiện giao dịch an toàn");
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    callback();
  };

  const handleShareListing = async () => {
    try {
      const shareUrl =
        typeof window !== "undefined" ? window.location.href : `/marketplace/${slugOrId}`;
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      notifySuccess("Đã sao chép liên kết tin đăng", listing?.title);
    } catch {
      notifyInfo("Hãy sao chép đường dẫn trên thanh địa chỉ trình duyệt");
    }
  };

  if (listingQuery.isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <Skeleton className="lg:col-span-7 aspect-[4/3] w-full" />
          <Skeleton className="lg:col-span-5 h-96 w-full" />
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <EmptyState
          icon={<Camera className="w-5 h-5" />}
          title="Không tìm thấy thiết bị này"
          description="Tin đăng có thể đã được bán hoặc chủ máy đã gỡ khỏi chợ."
          action={
            <Link to="/marketplace">
              <Button variant="primary">Quay lại Chợ máy ảnh</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const statusUpper = (listing.status || "ACTIVE").toUpperCase();
  const isSold = statusUpper === "SOLD";
  const isReserved =
    statusUpper === "RESERVED" ||
    statusUpper === "LOCKED" ||
    statusUpper === "ESCROW_LOCKED";
  const isUnavailableForPurchase = isSold || isReserved;

  const activeImg = listing.images[selectedImageIdx] || listing.images[0];
  const locationText = formatLocationArea(listing.provinceCode, listing.districtCode);
  const specs = listing.technicalSpecs || {};
  const mechanicalRows = [
    {
      label: "Tốc độ màn trập (Cơ tốc)",
      value: specs.shutterSpeedAccuracy || "Hoạt động ổn định theo kiểm tra thực tế",
    },
    {
      label: "Hệ thống đo sáng",
      value: specs.lightMeterStatus || "Đo sáng chuẩn / Cơ hoàn toàn",
    },
    {
      label: "Thấu kính & Khung ngắm",
      value: specs.opticsCondition || "Sạch đẹp, không mốc rễ tre",
    },
    {
      label: "Mút chắn sáng & Buồng phim",
      value: specs.lightSealCondition || "Đảm bảo kín sáng tốt",
    },
    {
      label: "Ngàm ống kính",
      value: specs.mountType || listing.brand,
    },
    {
      label: "Đánh giá ngoại hình",
      value: formatConditionGradeLabel(listing.conditionGrade),
    },
  ];

  const sellerInitials = listing.sellerProfile.fullName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const sellerReviews = listing.sellerReviews || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Back link + Share & Report actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/marketplace"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Chợ máy ảnh</span>
        </Link>

        <div className="flex items-center gap-2.5">
          {listing.createdAt && (
            <span className="text-xs text-ink-muted hidden sm:inline">
              Đăng ngày {formatDateVi(listing.createdAt)}
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            leftIcon={<Share2 className="w-3.5 h-3.5" />}
            onClick={() => void handleShareListing()}
          >
            Chia sẻ
          </Button>
          {!isOwner && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              leftIcon={<Flag className="w-3.5 h-3.5" />}
              onClick={() =>
                handleRequireAuthAction(() => {
                  setReportDetails("");
                  setReportModalOpen(true);
                })
              }
            >
              Báo cáo tin vi phạm
            </Button>
          )}
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Photo Gallery + Specs + Description */}
        <div className="lg:col-span-7 space-y-8">
          {/* Interactive Gallery */}
          <div className="space-y-3">
            <div className="relative aspect-[4/3] rounded-[var(--radius-card)] overflow-hidden bg-surface border border-border">
              {activeImg ? (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="w-full h-full block cursor-zoom-in focus-visible:outline-none"
                  aria-label="Phóng to ảnh thiết bị"
                >
                  <img
                    src={activeImg.imageUrl}
                    alt={listing.title}
                    className="w-full h-full object-cover"
                  />
                </button>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-ink-muted">
                  <Camera className="w-10 h-10" />
                </div>
              )}

              {activeImg && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-canvas/95 text-ink text-xs font-medium shadow-[var(--shadow-editorial-sm)] cursor-pointer hover:bg-canvas"
                >
                  <Eye className="w-3.5 h-3.5 text-terracotta-cta" />
                  <span>Phóng to bộ ảnh ({listing.images.length})</span>
                </button>
              )}
            </div>

            {listing.images.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {listing.images.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={cn(
                      "w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer",
                      selectedImageIdx === idx
                        ? "border-terracotta-cta shadow-sm"
                        : "border-border opacity-75 hover:opacity-100"
                    )}
                  >
                    <img
                      src={img.imageUrl}
                      alt={`${listing.title} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 2-Column Mechanical Inspection Table */}
          <section className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-serif text-xl font-semibold text-ink">
                Bảng kiểm tra cơ học &amp; Tình trạng thực tế
              </h2>
              <p className="text-xs text-ink-secondary">
                Thông tin do chủ máy cung cấp và làm căn cứ đối chiếu trong 72h nhận hàng.
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {mechanicalRows.map((row) => (
                <div
                  key={row.label}
                  className="rounded-xl bg-canvas border border-border p-3.5 space-y-1"
                >
                  <dt className="text-xs font-medium text-ink-muted">{row.label}</dt>
                  <dd className="text-sm font-medium text-ink leading-snug">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Description */}
          <section className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 sm:p-6 space-y-3">
            <h2 className="font-serif text-xl font-semibold text-ink">
              Mô tả chi tiết từ người bán
            </h2>
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed whitespace-pre-line">
              {listing.description}
            </p>
          </section>
        </div>

        {/* Right: Price, Buyer Actions, Seller Trust Card & Reviews */}
        <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          <div className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 sm:p-6 shadow-[var(--shadow-editorial-sm)] space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {isSold && (
                  <Badge variant="red" size="sm">
                    Đã bán
                  </Badge>
                )}
                {isReserved && (
                  <Badge variant="amber" size="sm">
                    Đang giữ chỗ giao dịch
                  </Badge>
                )}
                <Badge variant="neutral" size="sm">
                  {formatCategoryLabel(listing.category)}
                </Badge>
                <Badge variant="outline" size="sm">
                  {formatConditionGradeLabel(listing.conditionGrade)}
                </Badge>
                {listing.allowSwap && (
                  <Badge variant="terracotta" size="sm">
                    <RefreshCw className="w-3 h-3 mr-1" />
                    Nhận giao lưu / đổi máy
                  </Badge>
                )}
              </div>

              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink leading-tight">
                {listing.title}
              </h1>

              <div className="flex items-center gap-2 text-xs sm:text-sm text-ink-secondary">
                <span>
                  {listing.brand} · {listing.modelName}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-ink-muted" />
                  {locationText}
                </span>
              </div>

              <div className="pt-1">
                <p className="text-3xl font-semibold text-terracotta-cta">
                  {formatVnd(listing.priceVnd)}
                </p>
              </div>
            </div>

            {isUnavailableForPurchase && (
              <div
                className={cn(
                  "rounded-xl p-3.5 flex items-start gap-2.5 text-xs border",
                  isSold
                    ? "bg-brick-bg border-brick-text/25 text-brick-text"
                    : "bg-amber-bg border-amber-text/25 text-amber-text"
                )}
              >
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    {isSold
                      ? "Thiết bị này đã bán thành công"
                      : "Thiết bị đang được giữ chỗ thanh toán bảo vệ 72h"}
                  </p>
                  <p className="text-ink-secondary">
                    Chức năng Mua ngay và Trả giá đã được khóa để đảm bảo không trùng giao dịch.
                  </p>
                </div>
              </div>
            )}

            {listing.allowSwap && listing.preferredSwapItems && (
              <div className="rounded-xl bg-terracotta-subtle/60 border border-terracotta/25 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-terracotta-cta inline-flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Ưu tiên giao lưu / đổi máy
                </p>
                <p className="text-ink leading-relaxed">{listing.preferredSwapItems}</p>
              </div>
            )}

            {/* 72h Escrow Banner */}
            <div className="rounded-xl bg-sage-bg/80 border border-sage-text/20 p-3.5 flex items-start gap-2.5 text-xs">
              <ShieldCheck className="w-4 h-4 text-sage-text shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-ink">Bảo vệ giao dịch 72 giờ</p>
                <p className="text-ink-secondary leading-relaxed">
                  Tiền được giữ an toàn cho đến khi bạn nhận máy, kiểm tra cơ tốc &amp; hoàn tất xác nhận.
                </p>
              </div>
            </div>

            {/* 3 Primary Buyer Actions OR Seller Controls */}
            {isOwner ? (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditModalOpen(true)}
                    leftIcon={<Edit3 className="w-4 h-4" />}
                  >
                    Chỉnh sửa tin
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => setDeleteModalOpen(true)}
                    leftIcon={<Trash2 className="w-4 h-4" />}
                  >
                    Gỡ tin đăng
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={isUnavailableForPurchase}
                  onClick={() => handleRequireAuthAction(() => setBuyNowOpen(true))}
                  leftIcon={
                    isUnavailableForPurchase ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )
                  }
                >
                  {isSold
                    ? "Đã bán"
                    : isReserved
                      ? "Đang giữ chỗ"
                      : "Mua ngay (Bảo vệ 72h)"}
                </Button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(listing.allowPriceOffer || listing.allowSwap) && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isUnavailableForPurchase}
                      onClick={() =>
                        handleRequireAuthAction(() => setMakeOfferOpen(true))
                      }
                      leftIcon={<HandCoins className="w-4 h-4" />}
                    >
                      {listing.allowSwap
                        ? "Trả giá / Đổi máy"
                        : "Trả giá thiết bị"}
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="secondary"
                    className={
                      !(listing.allowPriceOffer || listing.allowSwap)
                        ? "sm:col-span-2"
                        : undefined
                    }
                    isLoading={openChatMutation.isPending}
                    onClick={() =>
                      handleRequireAuthAction(() => openChatMutation.mutate())
                    }
                    leftIcon={<MessageCircle className="w-4 h-4" />}
                  >
                    Nhắn tin người bán
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Seller Trust Card + Buyer Reviews */}
          <section className="rounded-[var(--radius-card)] bg-surface border border-border p-5 space-y-4">
            <div className="flex items-center gap-3.5">
              {listing.sellerProfile.avatarUrl ? (
                <img
                  src={listing.sellerProfile.avatarUrl}
                  alt={listing.sellerProfile.fullName}
                  className="w-12 h-12 rounded-full object-cover border border-border"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-terracotta-subtle text-terracotta-cta font-semibold flex items-center justify-center shrink-0">
                  {sellerInitials || "AH"}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-serif text-lg font-semibold text-ink truncate">
                  {listing.sellerProfile.fullName}
                </p>
                <p className="text-xs text-ink-muted">
                  {formatMonthYearVi(listing.sellerProfile.joinedAt)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border text-center">
              <div className="rounded-xl bg-canvas border border-border p-2.5">
                <div className="flex justify-center">
                  <StarRating rating={listing.sellerProfile.avgSellerRating} />
                </div>
                <p className="text-[11px] text-ink-muted mt-1">
                  Đánh giá uy tín
                </p>
              </div>

              <div className="rounded-xl bg-canvas border border-border p-2.5">
                <p className="text-sm font-semibold text-ink">
                  {listing.sellerProfile.totalCompletedSales}
                </p>
                <p className="text-[11px] text-ink-muted">Máy đã bán</p>
              </div>

              <div className="rounded-xl bg-canvas border border-border p-2.5">
                <p className="text-sm font-semibold text-sage-text">
                  {Math.round(listing.sellerProfile.itemAsDescribedRate)}%
                </p>
                <p className="text-[11px] text-ink-muted">Đúng mô tả</p>
              </div>
            </div>

            {/* Seller Reviews List */}
            <div className="pt-3 border-t border-border space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Nhận xét từ người mua ({sellerReviews.length})
                </h3>
              </div>

              {sellerReviews.length === 0 ? (
                <p className="text-xs text-ink-muted py-2">
                  Chưa có nhận xét công khai nào cho người bán này.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {sellerReviews.map((rev) => (
                    <div
                      key={rev.reviewId}
                      className="rounded-xl bg-canvas border border-border p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {rev.buyerFullName}
                        </span>
                        <div className="inline-flex items-center gap-2">
                          {rev.itemAsDescribed && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-sage-text font-medium">
                              <CheckCircle2 className="w-3 h-3" />
                              Đúng mô tả
                            </span>
                          )}
                          <StarRating rating={rev.rating} />
                        </div>
                      </div>
                      <p className="text-ink-secondary leading-relaxed">
                        {rev.comment}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {formatDateVi(rev.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Seller Incoming Offers Box */}
          {isOwner && (sellerOffersQuery.data?.items?.length || 0) > 0 && (
            <section className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 space-y-3">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Đề nghị thương lượng đang nhận ({sellerOffersQuery.data?.items?.length ?? 0})
              </h2>
              <div className="space-y-3">
                {(sellerOffersQuery.data?.items || []).map((offer) => (
                  <div
                    key={offer.offerId}
                    className="rounded-xl bg-surface border border-border p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        {offer.buyer.fullName}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {formatOfferStatusLabel(offer.status)}
                      </Badge>
                    </div>
                    <p className="text-ink-secondary">
                      {formatOfferTypeLabel(offer.offerType)}
                      {offer.offeredPriceVnd
                        ? ` · ${formatVnd(offer.offeredPriceVnd)}`
                        : ""}
                    </p>
                    {offer.swapItemDescription && (
                      <p className="text-ink">{offer.swapItemDescription}</p>
                    )}
                    {offer.status === "PENDING" && (
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          isLoading={respondOfferMutation.isPending}
                          onClick={() =>
                            respondOfferMutation.mutate({
                              offerId: offer.offerId,
                              action: "ACCEPT",
                            })
                          }
                          leftIcon={<Check className="w-3.5 h-3.5" />}
                        >
                          Đồng ý
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          isLoading={respondOfferMutation.isPending}
                          onClick={() =>
                            respondOfferMutation.mutate({
                              offerId: offer.offerId,
                              action: "REJECT",
                            })
                          }
                          leftIcon={<X className="w-3.5 h-3.5" />}
                        >
                          Từ chối
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* Modals & Lightbox */}
      <BuyNowEscrowModal
        isOpen={buyNowOpen}
        onClose={() => setBuyNowOpen(false)}
        listing={listing}
      />

      <MakeOfferModal
        isOpen={makeOfferOpen}
        onClose={() => setMakeOfferOpen(false)}
        listing={listing}
      />

      <CreateListingModal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        initialListing={listing}
        onSuccess={() => {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.marketplace.listing(slugOrId),
          });
        }}
      />

      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Gỡ tin đăng thiết bị?"
        description="Tin đăng sẽ không còn hiển thị trên Chợ máy ảnh."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteModalOpen(false)}
            >
              Giữ lại
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deleteListingMutation.isPending}
              onClick={() => deleteListingMutation.mutate()}
            >
              Xác nhận gỡ tin
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary">
          Nếu bạn đã bán xong máy hoặc tạm dừng giao lưu, hãy xác nhận gỡ tin bên dưới.
        </p>
      </Modal>

      <Modal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title="Báo cáo tin đăng vi phạm"
        description={listing.title}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reportDetails.trim().length < 15) {
              notifyError("Vui lòng mô tả lý do báo cáo tối thiểu 15 ký tự.");
              return;
            }
            reportListingMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Lý do báo cáo *"
            options={LISTING_REPORT_REASONS}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
          />
          <Textarea
            label="Chi tiết vi phạm (tối thiểu 15 ký tự) *"
            required
            rows={3}
            placeholder="Nêu rõ điểm nghi vấn hoặc hành vi vi phạm quy định giao dịch an toàn..."
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setReportModalOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="danger"
              isLoading={reportListingMutation.isPending}
            >
              Gửi báo cáo
            </Button>
          </div>
        </form>
      </Modal>

      {isMounted && lightboxOpen && slides.length > 0 && (
        <Lightbox
          open={lightboxOpen}
          close={() => setLightboxOpen(false)}
          index={selectedImageIdx}
          slides={slides}
        />
      )}
    </div>
  );
}
