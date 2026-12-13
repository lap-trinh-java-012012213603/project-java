import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, MessageSquarePlus, Star } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { InteractiveStarRating } from "@/shared/components/ui/InteractiveStarRating";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatDateVi } from "@/shared/utils/formatters";
import { filmlabApi } from "../api/filmlabApi";
import type { LabReviewDto } from "../types";

export interface LabReviewSectionProps {
  labId: string;
  labName: string;
  avgRating?: number | null;
  reviewCount?: number | null;
}

type ReviewFilter = "ALL" | "WITH_PHOTOS" | "5_STAR" | "4_STAR";

function getAuthorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const LabReviewSection: React.FC<LabReviewSectionProps> = ({
  labId,
  labName,
  avgRating,
  reviewCount,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuthStore();

  const [filter, setFilter] = useState<ReviewFilter>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [filmStockLabel, setFilmStockLabel] = useState("");
  const [scannerLabel, setScannerLabel] = useState("Noritsu HS-1800");
  const [comment, setComment] = useState("");
  const [localReviews, setLocalReviews] = useState<LabReviewDto[]>([]);
  const [showAll, setShowAll] = useState(false);

  const reviewsQuery = useQuery({
    queryKey: queryKeys.labs.reviews(labId),
    queryFn: () => filmlabApi.getLabReviews(labId),
    enabled: Boolean(labId),
  });

  const allReviews = useMemo(() => {
    const serverItems = reviewsQuery.data || [];
    const seen = new Set(serverItems.map((r) => r.id));
    return [...localReviews.filter((r) => !seen.has(r.id)), ...serverItems];
  }, [localReviews, reviewsQuery.data]);

  const distribution = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    allReviews.forEach((rev) => {
      const bucket = Math.min(5, Math.max(1, Math.round(rev.rating)));
      counts[bucket] += 1;
    });
    const total = Math.max(1, allReviews.length);
    return [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: counts[star],
      percent: Math.round((counts[star] / total) * 100),
    }));
  }, [allReviews]);

  const computedAverage = useMemo(() => {
    if (allReviews.length === 0) return avgRating ?? 4.9;
    const sum = allReviews.reduce((acc, r) => acc + r.rating, 0);
    return Number((sum / allReviews.length).toFixed(1));
  }, [allReviews, avgRating]);

  const filteredReviews = useMemo(() => {
    return allReviews.filter((rev) => {
      if (filter === "WITH_PHOTOS") {
        return Boolean(rev.samplePhotoUrls && rev.samplePhotoUrls.length > 0);
      }
      if (filter === "5_STAR") return Math.round(rev.rating) === 5;
      if (filter === "4_STAR") return Math.round(rev.rating) === 4;
      return true;
    });
  }, [allReviews, filter]);

  const createReviewMutation = useMutation({
    mutationFn: () =>
      filmlabApi.createLabReview(
        labId,
        {
          rating,
          comment: comment.trim(),
          filmStockLabel: filmStockLabel.trim() || undefined,
          scannerLabel: scannerLabel || undefined,
        },
        user?.fullName || "Thành viên AnalogHub"
      ),
    onSuccess: (created) => {
      setLocalReviews((prev) => [created, ...prev]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.labs.reviews(labId) });
      setModalOpen(false);
      setRating(5);
      setFilmStockLabel("");
      setComment("");
      notifySuccess("Đã gửi đánh giá Phòng Lab", "Cảm ơn bạn đã chia sẻ trải nghiệm thực tế!");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi đánh giá", parseApiError(err));
    },
  });

  const handleOpenReviewModal = () => {
    if (!isAuthenticated) {
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    setModalOpen(true);
  };

  const FILTER_CHIPS: Array<{ id: ReviewFilter; label: string }> = [
    { id: "ALL", label: `Tất cả (${allReviews.length})` },
    {
      id: "WITH_PHOTOS",
      label: `Có ảnh scan thực tế (${allReviews.filter((r) => (r.samplePhotoUrls?.length ?? 0) > 0).length})`,
    },
    { id: "5_STAR", label: "5 sao" },
    { id: "4_STAR", label: "4 sao" },
  ];

  return (
    <section className="bg-canvas border border-border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-[var(--shadow-editorial-sm)] space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold font-serif text-ink">
            Đánh giá từ người chơi phim
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Trải nghiệm màu scan, tốc độ trả ảnh và độ an toàn phim gốc tại {labName}.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<MessageSquarePlus className="w-4 h-4" />}
          onClick={handleOpenReviewModal}
        >
          Viết đánh giá Phòng Lab
        </Button>
      </div>

      {/* Rating Summary + 5->1 Bar Chart */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-5 rounded-[var(--radius-card)] bg-surface border border-border items-center">
        <div className="md:col-span-4 text-center md:text-left md:border-r md:border-border md:pr-6 space-y-1.5">
          <div className="flex items-baseline justify-center md:justify-start gap-2">
            <span className="font-serif text-4xl font-semibold text-ink">{computedAverage}</span>
            <span className="text-sm text-ink-muted">/ 5.0</span>
          </div>
          <div className="flex items-center justify-center md:justify-start gap-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={cn(
                  "w-4 h-4",
                  s <= Math.round(computedAverage)
                    ? "fill-terracotta text-terracotta"
                    : "text-border-strong"
                )}
              />
            ))}
          </div>
          <p className="text-xs text-ink-secondary">
            Dựa trên {Math.max(reviewCount ?? 0, allReviews.length)} đánh giá đã xác thực
          </p>
        </div>

        <div className="md:col-span-8 space-y-2">
          {distribution.map((row) => (
            <div key={row.star} className="flex items-center gap-3 text-xs">
              <span className="w-11 text-right font-medium text-ink-secondary shrink-0">
                {row.star} sao
              </span>
              <div className="flex-1 h-2 rounded-full bg-pill overflow-hidden">
                <div
                  className="h-full rounded-full bg-terracotta transition-all duration-300"
                  style={{ width: `${row.percent}%` }}
                />
              </div>
              <span className="w-16 text-right text-ink-muted tabular-nums shrink-0">
                {row.percent}% ({row.count})
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_CHIPS.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                active
                  ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                  : "bg-canvas border-border text-ink-secondary hover:text-ink"
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Review List */}
      {filteredReviews.length === 0 ? (
        <p className="text-sm text-ink-muted py-6 text-center bg-surface rounded-xl border border-border">
          Chưa có đánh giá nào khớp bộ lọc này.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(showAll ? filteredReviews : filteredReviews.slice(0, 4)).map((rev) => (
              <article
                key={rev.id}
                className="rounded-[var(--radius-card)] bg-surface border border-border p-4 sm:p-5 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-full bg-terracotta-subtle text-terracotta-cta text-xs font-semibold flex items-center justify-center shrink-0">
                        {getAuthorInitials(rev.authorName)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-ink truncate">
                            {rev.authorName}
                          </p>
                          {rev.verifiedOrder && (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-sage-text shrink-0"
                              aria-label="Đã gửi phim tại tiệm"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-ink-muted">{formatDateVi(rev.createdAt)}</p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-0.5 shrink-0">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={cn(
                            "w-3.5 h-3.5",
                            s <= Math.round(rev.rating)
                              ? "fill-terracotta text-terracotta"
                              : "text-border-strong"
                          )}
                        />
                      ))}
                    </div>
                  </div>

                  {(rev.filmStockLabel || rev.scannerLabel) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {rev.filmStockLabel && (
                        <Badge variant="neutral" size="sm">
                          <Camera className="w-3 h-3 mr-1" />
                          {rev.filmStockLabel}
                        </Badge>
                      )}
                      {rev.scannerLabel && (
                        <Badge variant="outline" size="sm">
                          {rev.scannerLabel}
                        </Badge>
                      )}
                    </div>
                  )}

                  <p className="text-sm text-ink-secondary leading-relaxed">{rev.comment}</p>
                </div>

                {rev.samplePhotoUrls && rev.samplePhotoUrls.length > 0 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-border/70">
                    {rev.samplePhotoUrls.map((photoUrl, idx) => (
                      <img
                        key={`${rev.id}-img-${idx}`}
                        src={photoUrl}
                        alt={`Ảnh scan mẫu từ ${rev.authorName}`}
                        loading="lazy"
                        className="w-20 h-14 object-cover rounded-lg border border-border bg-canvas"
                      />
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>

          {filteredReviews.length > 4 && (
            <div className="text-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAll((prev) => !prev)}
              >
                {showAll
                  ? "Thu gọn danh sách đánh giá"
                  : `Xem thêm ${filteredReviews.length - 4} đánh giá`}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Modal Viết đánh giá Phòng Lab */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Đánh giá ${labName}`}
        description="Chia sẻ chất lượng tráng scan thực tế giúp cộng đồng chọn tiệm dễ dàng hơn."
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={createReviewMutation.isPending}
              disabled={comment.trim().length < 5}
              onClick={() => createReviewMutation.mutate()}
            >
              Gửi đánh giá
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <InteractiveStarRating
            label="Mức độ hài lòng của bạn"
            value={rating}
            onChange={setRating}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Dòng phim bạn đã tráng (Tùy chọn)"
              placeholder="Ví dụ: Kodak Portra 400 · 35mm"
              value={filmStockLabel}
              onChange={(e) => setFilmStockLabel(e.target.value)}
            />
            <Select
              label="Máy scan đã chọn"
              value={scannerLabel}
              onChange={(e) => setScannerLabel(e.target.value)}
              options={[
                { value: "Noritsu HS-1800", label: "Noritsu HS-1800" },
                { value: "Fuji Frontier SP-3000", label: "Fuji Frontier SP-3000" },
                { value: "Khác / Không rõ", label: "Khác / Không rõ" },
              ]}
            />
          </div>

          <Textarea
            label="Nhận xét chi tiết"
            required
            rows={4}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Màu sắc file scan, độ sạch bụi, tốc độ trả ảnh và cách đóng gói phim gốc..."
          />
        </div>
      </Modal>
    </section>
  );
};
