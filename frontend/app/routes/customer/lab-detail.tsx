import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Film,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import type { ServicePackageDto } from "@/features/filmlab/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { StarRating } from "@/shared/components/ui/StarRating";
import { Tabs } from "@/shared/components/ui/Tabs";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useBookingDraftStore } from "@/shared/stores/useBookingDraftStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatFilmFormatLabel,
  formatProcessLabel,
  formatScanResolutionLabel,
  formatVnd,
} from "@/shared/utils/formatters";
import { formatLocationArea } from "@/shared/utils/vnLocations";

export function meta() {
  return [
    { title: "Chi tiết Phòng Lab & Bảng giá — AnalogHub" },
    { name: "description", content: "Xem bảng giá tráng scan và đặt lịch trực tiếp tại Phòng Lab." },
  ];
}

function isPackageAvailable(pkg: ServicePackageDto): boolean {
  return pkg.isActive !== false && pkg.active !== false;
}

export default function LabDetailPage() {
  const { slugOrId = "" } = useParams();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { setLabContext, addOrUpdateItem } = useBookingDraftStore();

  const [processFilter, setProcessFilter] = useState("ALL");
  const [selectedPkgId, setSelectedPkgId] = useState<string>("");
  const [rollQty, setRollQty] = useState(1);

  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [initialQuestion, setInitialQuestion] = useState(
    "Chào tiệm, mình muốn hỏi thời gian nhận phim và tư vấn gói scan phù hợp ạ."
  );

  const { data: detail, isLoading } = useQuery({
    queryKey: queryKeys.labs.detail(slugOrId),
    queryFn: () => filmlabApi.getLabDetail(slugOrId),
    enabled: Boolean(slugOrId),
  });

  const activePackages = useMemo(
    () => (detail?.packages || []).filter(isPackageAvailable),
    [detail?.packages]
  );

  useEffect(() => {
    if (activePackages.length > 0 && !activePackages.some((p) => p.id === selectedPkgId)) {
      setSelectedPkgId(activePackages[0].id);
    }
  }, [activePackages, selectedPkgId]);

  const processTabs = useMemo(() => {
    const uniqueProcs = Array.from(new Set(activePackages.map((p) => p.processType)));
    return [
      { id: "ALL", label: "Tất cả gói", count: activePackages.length },
      ...uniqueProcs.map((proc) => ({
        id: proc,
        label: formatProcessLabel(proc),
        count: activePackages.filter((p) => p.processType === proc).length,
      })),
    ];
  }, [activePackages]);

  const filteredPackages = useMemo(() => {
    if (processFilter === "ALL") return activePackages;
    return activePackages.filter((p) => p.processType === processFilter);
  }, [activePackages, processFilter]);

  const selectedPackage =
    activePackages.find((p) => p.id === selectedPkgId) || activePackages[0];

  const startBooking = () => {
    if (!detail?.lab || !selectedPackage) return;
    setLabContext({
      labId: detail.lab.id,
      labSlug: detail.lab.slug,
      labName: detail.lab.name,
      labAddress: detail.lab.fullAddress,
      labOwnerUserId: detail.lab.ownerUserId,
    });
    addOrUpdateItem({
      servicePackageId: selectedPackage.id,
      packageName: selectedPackage.name,
      filmFormat: selectedPackage.filmFormat,
      processType: selectedPackage.processType,
      scanResolution: selectedPackage.scanResolution,
      unitPriceVnd: Number(selectedPackage.unitPriceVnd),
      rollQuantity: rollQty,
      pushPullStops: 0,
    });
    navigate("/bookings/new");
  };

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
          <StarRating rating={lab.avgRating} reviewCount={lab.reviewCount} />
        </div>

        <div className="space-y-2.5">
          <h1 className="text-2xl sm:text-4xl font-semibold font-serif text-ink">
            {lab.name}
          </h1>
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

      {/* Main Split: Service Packages Pricing Table + Sticky Quick Booking Card */}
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
                Bảng giá dịch vụ tráng &amp; scan
              </h2>
              {processTabs.length > 1 && (
                <Tabs items={processTabs} value={processFilter} onChange={setProcessFilter} />
              )}
            </div>

            <div className="space-y-3">
              {filteredPackages.map((pkg) => {
                const isSelected = selectedPackage?.id === pkg.id;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedPkgId(pkg.id)}
                    className={cn(
                      "w-full text-left p-4 sm:p-5 rounded-[var(--radius-card)] border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer",
                      isSelected
                        ? "bg-terracotta-subtle/45 border-terracotta ring-1 ring-terracotta/25"
                        : "bg-canvas border-border hover:border-border-strong"
                    )}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2">
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-terracotta-cta shrink-0" />
                        )}
                        <span className="font-semibold text-sm sm:text-base text-ink">
                          {pkg.name}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                        <Badge variant="neutral" size="sm">
                          {formatFilmFormatLabel(pkg.filmFormat)}
                        </Badge>
                        <Badge variant="amber" size="sm">
                          {formatProcessLabel(pkg.processType)}
                        </Badge>
                        <span>· {formatScanResolutionLabel(pkg.scanResolution)}</span>
                        <span>· Trả ảnh ~{pkg.estimatedHours} giờ</span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <span className="text-lg font-semibold text-ink">
                        {formatVnd(pkg.unitPriceVnd)}
                      </span>
                      <span className="block text-[11px] text-ink-muted">/ cuộn phim</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Quick Booking Summary Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-surface border border-border rounded-[var(--radius-card)] p-6 shadow-[var(--shadow-editorial-card)] space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold font-serif text-ink">
              Đặt lịch gửi phim tại tiệm này
            </h2>
            <p className="text-xs text-ink-secondary">
              Bạn có thể thêm nhiều cuộn phim khác nhau ở bước tiếp theo.
            </p>
          </div>

          {selectedPackage ? (
            <div className="bg-canvas border border-border rounded-[var(--radius-control)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-ink">{selectedPackage.name}</p>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {formatFilmFormatLabel(selectedPackage.filmFormat)} ·{" "}
                    {formatScanResolutionLabel(selectedPackage.scanResolution)}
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

          {selectedPackage && (
            <div className="flex items-center justify-between text-sm pt-1">
              <span className="text-ink-secondary">Tạm tính dịch vụ</span>
              <span className="text-xl font-semibold text-ink">
                {formatVnd(Number(selectedPackage.unitPriceVnd) * rollQty)}
              </span>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!selectedPackage}
              leftIcon={<Film className="w-4 h-4" />}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              onClick={startBooking}
            >
              Tiếp tục đặt lịch
            </Button>

            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              leftIcon={<MessageCircle className="w-4 h-4" />}
              onClick={() => {
                if (!isAuthenticated) {
                  navigate(`/auth/login?redirect=${encodeURIComponent(`/labs/${slugOrId}`)}`);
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
