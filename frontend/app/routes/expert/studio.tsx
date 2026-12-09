import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Calendar,
  ChevronRight,
  ExternalLink,
  Heart,
  MapPin,
  MessageSquare,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Link } from "react-router";
import { communityApi } from "@/features/community/api/communityApi";
import { ExpertMarkdownEditor } from "@/features/community/components/ExpertMarkdownEditor";
import { WorkshopManagerTab } from "@/features/community/components/WorkshopManagerTab";
import { WorkshopQrCheckInModal } from "@/features/community/components/WorkshopQrCheckInModal";
import type { WorkshopItem } from "@/features/community/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { RoleGuard } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Modal } from "@/shared/components/ui/Modal";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatArticleCategoryLabel,
  formatDateTimeVi,
  formatDateVi,
} from "@/shared/utils/formatters";

type StudioTab = "editor" | "workshops" | "my-articles";

function ExpertStudioContent() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [activeTab, setActiveTab] = useState<StudioTab>("editor");
  const [quickQrWorkshop, setQuickQrWorkshop] = useState<WorkshopItem | null>(null);
  const [deleteArticleTarget, setDeleteArticleTarget] = useState<{
    id: string;
    title: string;
    isDemo?: boolean;
  } | null>(null);

  const upcomingWorkshopsQuery = useQuery({
    queryKey: queryKeys.expert.myWorkshops({ preview: true }),
    queryFn: () => communityApi.listWorkshops({ status: "UPCOMING", page: 0, size: 4 }),
  });

  const myArticlesQuery = useQuery({
    queryKey: queryKeys.expert.myArticles({ authorId: user?.id }),
    queryFn: () =>
      communityApi.listArticles({
        authorExpertId: user?.id,
        page: 0,
        size: 20,
      }),
    enabled: activeTab === "my-articles",
  });

  const deleteArticleMutation = useMutation({
    mutationFn: async () => {
      if (!deleteArticleTarget || deleteArticleTarget.isDemo) return;
      await communityApi.deleteArticle(deleteArticleTarget.id);
    },
    onSuccess: () => {
      setDeleteArticleTarget(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.expert.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.community.all });
      notifySuccess(
        "Đã gỡ bài viết chuyên môn",
        "Hệ thống đã thu hồi các đoạn trích dẫn liên quan khỏi kho tri thức AI RAG."
      );
    },
    onError: (err) => {
      notifyError("Không thể gỡ bài viết", parseApiError(err));
    },
  });

  const nextWorkshop = upcomingWorkshopsQuery.data?.items?.[0] || null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">
      {/* Breadcrumb + Header */}
      <header className="space-y-4">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs text-ink-secondary"
        >
          <Link to="/" className="hover:text-ink transition-colors">
            Trang chủ
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-ink-muted" />
          <Link to="/community" className="hover:text-ink transition-colors">
            Cộng đồng
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-ink-muted" />
          <span className="font-medium text-ink">Góc Chuyên gia (Expert Studio)</span>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2">
              <Badge variant="terracotta" size="sm">
                Expert Studio
              </Badge>
              <span className="text-xs text-ink-secondary inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-sage-text" />
                Kết nối kho tri thức AI RAG
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
              Góc Chuyên gia (Expert Studio)
            </h1>
            <p className="text-sm sm:text-base text-ink-secondary max-w-2xl">
              Soạn thảo cẩm nang chuyên sâu, đồng bộ tri thức AI và tổ chức Workshop nhiếp ảnh phim.
            </p>
          </div>
        </div>

        {/* Studio Navigation Tabs */}
        <div
          role="tablist"
          className="pt-2 border-b border-border flex items-center gap-6 overflow-x-auto"
        >
          {(
            [
              { id: "editor", label: "Soạn Cẩm nang & Đồng bộ AI RAG" },
              { id: "workshops", label: "Quản lý Workshop & Photowalk" },
              { id: "my-articles", label: "Bài viết & Review của tôi" },
            ] as Array<{ id: StudioTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "pb-3 text-sm whitespace-nowrap border-b-2 transition-colors cursor-pointer",
                  active
                    ? "border-terracotta-cta text-terracotta-cta font-semibold"
                    : "border-transparent text-ink-secondary hover:text-ink"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* TAB 1: 50/50 Markdown Editor + Docked Workshop Strip */}
      {activeTab === "editor" && (
        <div className="space-y-8">
          <ExpertMarkdownEditor />

          {nextWorkshop && (
            <section className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <Badge variant="terracotta" size="sm">
                    Sắp diễn ra
                  </Badge>
                  <span className="text-xs font-medium text-ink-secondary">
                    Workshop &amp; Photowalk của tôi
                  </span>
                </div>
                <h3 className="font-serif text-xl font-semibold text-ink">
                  {nextWorkshop.title} —{" "}
                  {nextWorkshop.currentParticipants ??
                    Math.max(
                      0,
                      nextWorkshop.maxParticipants - nextWorkshop.remainingSlots
                    )}
                  /{nextWorkshop.maxParticipants} người đăng ký
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-terracotta-cta" />
                    {formatDateTimeVi(nextWorkshop.startTime)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-terracotta-cta" />
                    {nextWorkshop.locationAddress}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  leftIcon={<Plus className="w-4 h-4" />}
                  onClick={() => setActiveTab("workshops")}
                >
                  Tạo Workshop mới
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  leftIcon={<QrCode className="w-4 h-4" />}
                  onClick={() => setQuickQrWorkshop(nextWorkshop)}
                >
                  Mở máy quét QR Check-in vé
                </Button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: Workshop Manager */}
      {activeTab === "workshops" && <WorkshopManagerTab />}

      {/* TAB 3: My Published Articles & Reviews */}
      {activeTab === "my-articles" && (
        <section className="space-y-4">
          {myArticlesQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2].map((idx) => (
                <Skeleton key={idx} className="h-28 w-full" />
              ))}
            </div>
          ) : (myArticlesQuery.data?.items || []).length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" />}
              title="Bạn chưa xuất bản bài cẩm nang nào"
              description="Chuyển sang tab Soạn Cẩm nang & Đồng bộ AI RAG để viết bài chia sẻ đầu tiên của bạn."
              action={
                <Button variant="primary" onClick={() => setActiveTab("editor")}>
                  Soạn bài cẩm nang mới
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border rounded-[var(--radius-card)] bg-canvas border border-border overflow-hidden">
              {(myArticlesQuery.data?.items || []).map((art) => (
                <div
                  key={art.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface/60 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="terracotta" size="sm">
                        {formatArticleCategoryLabel(art.category)}
                      </Badge>
                      <Badge variant="sage" size="sm">
                        Đã đồng bộ AI RAG
                      </Badge>
                      {art.createdAt && (
                        <span className="text-xs text-ink-muted">
                          {formatDateVi(art.createdAt)}
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-ink truncate">
                      {art.title}
                    </h3>
                    <div className="flex items-center gap-4 text-xs text-ink-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5" />
                        {art.likeCount} lượt thích
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {art.commentCount} thảo luận
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link to={`/community/articles/${art.slug || art.id}`}>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        Xem bài
                      </Button>
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      leftIcon={<Trash2 className="w-3.5 h-3.5 text-brick-text" />}
                      onClick={() =>
                        setDeleteArticleTarget({
                          id: art.id,
                          title: art.title,
                          isDemo: art.isDemo,
                        })
                      }
                    >
                      Thu hồi
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <WorkshopQrCheckInModal
        isOpen={Boolean(quickQrWorkshop)}
        onClose={() => setQuickQrWorkshop(null)}
        workshop={quickQrWorkshop}
      />

      <Modal
        isOpen={Boolean(deleteArticleTarget)}
        onClose={() => setDeleteArticleTarget(null)}
        title="Thu hồi bài viết chuyên môn?"
        description={deleteArticleTarget?.title}
      >
        <div className="space-y-4 text-sm text-ink-secondary">
          <p>
            Bài viết sẽ được gỡ khỏi Tạp chí Cộng đồng và thu hồi khỏi kho tri thức Trợ lý AI RAG.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteArticleTarget(null)}
            >
              Giữ lại
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deleteArticleMutation.isPending}
              onClick={() => deleteArticleMutation.mutate()}
            >
              Xác nhận thu hồi
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function ExpertStudioPage() {
  return (
    <RoleGuard allowedRoles={["EXPERT", "LAB_OWNER"]}>
      <ExpertStudioContent />
    </RoleGuard>
  );
}
