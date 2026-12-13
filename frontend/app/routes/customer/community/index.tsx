import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { archiveApi } from "@/features/archive/api/archiveApi";
import {
  CURATED_ARCHIVE_ROLLS,
  formatFrameNumber,
} from "@/features/archive/data/curatedArchiveFallback";
import { communityApi } from "@/features/community/api/communityApi";
import {
  formatDiscussionTypeLabel,
  formatWorkshopTypeLabel,
} from "@/features/community/data/curatedCommunityFallback";
import type {
  DiscussionPostType,
  WorkshopItem,
  WorkshopRegistrationResult,
} from "@/features/community/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { PaginationBar } from "@/shared/components/ui/PaginationBar";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Tabs } from "@/shared/components/ui/Tabs";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatArticleCategoryLabel,
  formatDateTimeVi,
  formatDateVi,
  formatVnd,
} from "@/shared/utils/formatters";

const ARTICLE_CATEGORIES = [
  { value: "", label: "Tất cả chuyên mục" },
  { value: "BEGINNER_GUIDE", label: "Nhập môn chụp phim" },
  { value: "DARKROOM_TECHNIQUE", label: "Buồng tối & Hóa chất" },
  { value: "FILM_REVIEW", label: "Đánh giá dòng phim" },
  { value: "CAMERA_REPAIR", label: "Bảo dưỡng & Cơ tốc máy" },
];

export default function CommunityHubPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuthStore();

  const [activeTab, setActiveTab] = useState<"articles" | "discussions" | "workshops">(
    "articles"
  );
  const [articleCategory, setArticleCategory] = useState("");
  const [articleKeyword, setArticleKeyword] = useState("");
  const [articlePage, setArticlePage] = useState(0);

  const [postTypeFilter, setPostTypeFilter] = useState("");
  const [unansweredOnly, setUnansweredOnly] = useState(false);
  const [discussionPage, setDiscussionPage] = useState(0);

  const [freeWorkshopsOnly, setFreeWorkshopsOnly] = useState(false);
  const [workshopPage, setWorkshopPage] = useState(0);

  const [ticketModalData, setTicketModalData] = useState<{
    workshop: WorkshopItem;
    registration: WorkshopRegistrationResult;
  } | null>(null);

  // Create Discussion Modal state
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [newPostType, setNewPostType] = useState<DiscussionPostType>("QUESTION_QA");
  const [newPostTitle, setNewPostTitle] = useState("");
  const [newPostBody, setNewPostBody] = useState("");
  const [attachedFrameId, setAttachedFrameId] = useState("");

  const canAccessExpertStudio = Boolean(
    user?.roles?.some((r) => r === "EXPERT" || r === "LAB_OWNER")
  );

  const articlesQuery = useQuery({
    queryKey: queryKeys.community.articles({
      category: articleCategory,
      keyword: articleKeyword,
      page: articlePage,
    }),
    queryFn: () =>
      communityApi.listArticles({
        category: articleCategory || undefined,
        keyword: articleKeyword.trim() || undefined,
        page: articlePage,
        size: 9,
      }),
    enabled: activeTab === "articles",
  });

  const discussionsQuery = useQuery({
    queryKey: queryKeys.community.discussions({
      postType: postTypeFilter,
      unansweredOnly,
      page: discussionPage,
    }),
    queryFn: () =>
      communityApi.listDiscussions({
        postType: postTypeFilter || undefined,
        unansweredOnly,
        page: discussionPage,
        size: 10,
      }),
    enabled: activeTab === "discussions",
  });

  const workshopsQuery = useQuery({
    queryKey: queryKeys.community.workshops({
      freeOnly: freeWorkshopsOnly,
      page: workshopPage,
    }),
    queryFn: () =>
      communityApi.listWorkshops({
        freeOnly: freeWorkshopsOnly,
        page: workshopPage,
        size: 8,
      }),
    enabled: activeTab === "workshops",
  });

  const archiveRollsQuery = useQuery({
    queryKey: queryKeys.archive.rolls(),
    queryFn: archiveApi.listRolls,
    enabled: newPostOpen && newPostType === "PHOTO_SHOWCASE" && isAuthenticated,
  });

  const selectableFrames = useMemo(() => {
    const realFrames = (archiveRollsQuery.data || []).flatMap((roll) =>
      roll.frames.map((f) => ({
        id: f.id,
        rollTitle: roll.rollTitle,
        frameLabel: formatFrameNumber(f.frameNumber),
        thumbUrl: f.thumbUrl || f.webUrl || roll.contactSheetUrl || null,
      }))
    );
    if (realFrames.length > 0) return realFrames;

    return CURATED_ARCHIVE_ROLLS.flatMap((r) =>
      r.frames.slice(0, 3).map((f) => ({
        id: f.id,
        rollTitle: r.rollTitle,
        frameLabel: formatFrameNumber(f.frameNumber),
        thumbUrl: f.thumbUrl || f.webUrl || null,
      }))
    );
  }, [archiveRollsQuery.data]);

  const registerWorkshopMutation = useMutation({
    mutationFn: async (workshop: WorkshopItem) => {
      if (workshop.isDemo) {
        return {
          workshop,
          registration: {
            registrationId: `demo-reg-${Date.now()}`,
            workshopId: workshop.id,
            status: "CONFIRMED",
            ticketPriceVnd: workshop.ticketPriceVnd,
            checkinCode: "AH-WALK-2026",
          },
        };
      }
      const registration = await communityApi.registerWorkshop(workshop.id);
      return { workshop, registration };
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.community.all });
      setTicketModalData(res);
      notifySuccess("Đã giữ chỗ tham gia sự kiện thành công");
    },
    onError: (err) => {
      notifyError("Chưa thể đăng ký sự kiện", parseApiError(err));
    },
  });

  const createDiscussionMutation = useMutation({
    mutationFn: () =>
      communityApi.createDiscussion({
        postType: newPostType,
        title: newPostTitle.trim(),
        bodyMarkdown: newPostBody.trim(),
        attachedArchiveFrameId:
          newPostType === "PHOTO_SHOWCASE" && attachedFrameId
            ? attachedFrameId
            : undefined,
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.community.all });
      setNewPostOpen(false);
      setNewPostTitle("");
      setNewPostBody("");
      setAttachedFrameId("");
      notifySuccess("Đã đăng bài lên cộng đồng");
      navigate(`/community/discussions/${created.id}`);
    },
    onError: (err) => {
      notifyError("Không thể đăng bài viết", parseApiError(err));
    },
  });

  const handleOpenNewDiscussion = () => {
    if (!isAuthenticated) {
      notifyInfo("Vui lòng đăng nhập để đặt câu hỏi hoặc khoe ảnh");
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    setNewPostOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Editorial Magazine Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-border">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-terracotta-cta">
            <BookOpen className="w-4 h-4" />
            <span>Tạp chí &amp; Cộng đồng nhiếp ảnh phim</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Cẩm nang, Khoe ảnh &amp; Workshop
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
            Đọc chia sẻ chuyên sâu từ kỹ thuật viên buồng tối, hỏi đáp kinh nghiệm thực tế và hẹn nhau đi photowalk cuối tuần.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canAccessExpertStudio && (
            <Link to="/expert">
              <Button
                type="button"
                variant="outline"
                leftIcon={<PenLine className="w-4 h-4 text-terracotta-cta" />}
              >
                Mở Expert Studio
              </Button>
            </Link>
          )}
          <Button
            type="button"
            variant="primary"
            onClick={handleOpenNewDiscussion}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Đăng bài / Đặt câu hỏi
          </Button>
        </div>
      </header>

      {/* Top Section Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <Tabs
          value={activeTab}
          onChange={(val) =>
            setActiveTab(val as "articles" | "discussions" | "workshops")
          }
          items={[
            { id: "articles", label: "Cẩm nang Chuyên gia" },
            { id: "discussions", label: "Góc Khoe Ảnh & Hỏi Đáp" },
            { id: "workshops", label: "Workshop & Photowalk" },
          ]}
        />

        {activeTab === "articles" && (
          <div className="w-full lg:max-w-xs">
            <Input
              placeholder="Tìm cẩm nang chụp phim..."
              value={articleKeyword}
              onChange={(e) => {
                setArticleKeyword(e.target.value);
                setArticlePage(0);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
        )}
      </div>

      {/* TAB 1: Expert Articles Magazine */}
      {activeTab === "articles" && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {ARTICLE_CATEGORIES.map((cat) => (
              <button
                key={cat.value || "all"}
                type="button"
                onClick={() => {
                  setArticleCategory(cat.value);
                  setArticlePage(0);
                }}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                  articleCategory === cat.value
                    ? "bg-terracotta-cta text-white border-terracotta-cta"
                    : "bg-canvas text-ink-secondary border-border hover:border-border-strong hover:text-ink"
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {articlesQuery.isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="h-72 w-full" />
              ))}
            </div>
          ) : (articlesQuery.data?.items || []).length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" />}
              title="Chưa có bài viết trong chuyên mục này"
              description="Bạn thử chọn chuyên mục khác hoặc xem tất cả cẩm nang chuyên gia nhé."
            />
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {(articlesQuery.data?.items || []).map((article) => (
                  <article
                    key={article.id}
                    className="group bg-canvas border border-border rounded-[var(--radius-card)] overflow-hidden flex flex-col hover:border-border-strong hover:shadow-[var(--shadow-editorial-card)] transition-all"
                  >
                    <Link
                      to={`/community/articles/${article.slug || article.id}`}
                      className="aspect-[16/10] bg-surface overflow-hidden block"
                    >
                      {article.coverImageUrl ? (
                        <img
                          src={article.coverImageUrl}
                          alt={article.title}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-ink-muted">
                          <BookOpen className="w-7 h-7" />
                        </div>
                      )}
                    </Link>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2.5">
                        <Badge variant="terracotta" size="sm">
                          {formatArticleCategoryLabel(article.category)}
                        </Badge>
                        <Link
                          to={`/community/articles/${article.slug || article.id}`}
                          className="block group-hover:text-terracotta-cta transition-colors"
                        >
                          <h2 className="font-serif text-xl font-semibold text-ink leading-snug line-clamp-2">
                            {article.title}
                          </h2>
                        </Link>
                        <p className="text-sm text-ink-secondary line-clamp-3 leading-relaxed">
                          {article.excerpt}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-ink-muted">
                        <span className="truncate font-medium text-ink-secondary">
                          {article.authorExpert.fullName}
                        </span>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5" />
                            {article.likeCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5" />
                            {article.commentCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              <PaginationBar
                page={articlePage}
                totalPages={articlesQuery.data?.totalPages ?? 1}
                totalElements={articlesQuery.data?.totalElements}
                pageSize={9}
                itemLabel="cẩm nang"
                onPageChange={setArticlePage}
              />
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Discussions, Photo Showcase & Q&A */}
      {activeTab === "discussions" && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { value: "", label: "Tất cả chủ đề" },
                { value: "QUESTION_QA", label: "Hỏi đáp kỹ thuật" },
                { value: "PHOTO_SHOWCASE", label: "Góc khoe ảnh phim" },
                { value: "DISCUSSION", label: "Thảo luận" },
              ].map((opt) => (
                <button
                  key={opt.value || "all"}
                  type="button"
                  onClick={() => {
                    setPostTypeFilter(opt.value);
                    setDiscussionPage(0);
                  }}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                    postTypeFilter === opt.value
                      ? "bg-terracotta-cta text-white border-terracotta-cta"
                      : "bg-canvas text-ink-secondary border-border hover:border-border-strong hover:text-ink"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setUnansweredOnly((prev) => !prev);
                setDiscussionPage(0);
              }}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                unansweredOnly
                  ? "bg-amber-bg border-amber-text/30 text-amber-text"
                  : "bg-canvas border-border text-ink-secondary hover:text-ink"
              )}
            >
              Chỉ xem câu hỏi chưa có lời giải
            </button>
          </div>

          {discussionsQuery.isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="h-36 w-full" />
              ))}
            </div>
          ) : (discussionsQuery.data?.items || []).length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="w-5 h-5" />}
              title="Chưa có bài thảo luận nào"
              description="Hãy là người đầu tiên đặt câu hỏi hoặc chia sẻ ảnh chụp phim của bạn!"
            />
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4">
                {(discussionsQuery.data?.items || []).map((post) => (
                  <article
                    key={post.id}
                    className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 hover:border-border-strong hover:shadow-[var(--shadow-editorial-sm)] transition-all flex flex-col sm:flex-row gap-5"
                  >
                    {post.previewImageUrl && (
                      <Link
                        to={`/community/discussions/${post.id}`}
                        className="sm:w-44 aspect-[4/3] rounded-xl overflow-hidden bg-surface shrink-0"
                      >
                        <img
                          src={post.previewImageUrl}
                          alt={post.title}
                          className="w-full h-full object-cover"
                        />
                      </Link>
                    )}

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="neutral" size="sm">
                            {formatDiscussionTypeLabel(post.postType)}
                          </Badge>
                          {post.hasAcceptedAnswer && (
                            <Badge variant="sage" size="sm">
                              <CheckCircle2 className="w-3 h-3 mr-1" />
                              Đã có lời giải
                            </Badge>
                          )}
                        </div>

                        <Link
                          to={`/community/discussions/${post.id}`}
                          className="block hover:text-terracotta-cta transition-colors"
                        >
                          <h2 className="font-serif text-xl font-semibold text-ink leading-snug">
                            {post.title}
                          </h2>
                        </Link>

                        <p className="text-sm text-ink-secondary line-clamp-2 leading-relaxed">
                          {post.excerpt}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-xs text-ink-muted pt-2 border-t border-border/70">
                        <span>
                          {post.author.fullName}
                          {post.createdAt ? ` · ${formatDateVi(post.createdAt)}` : ""}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5" />
                            {post.likeCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5" />
                            {post.commentCount} phản hồi
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              <PaginationBar
                page={discussionPage}
                totalPages={discussionsQuery.data?.totalPages ?? 1}
                totalElements={discussionsQuery.data?.totalElements}
                pageSize={10}
                itemLabel="bài thảo luận"
                onPageChange={setDiscussionPage}
              />
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Workshops & Weekend Photowalks */}
      {activeTab === "workshops" && (
        <section className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-ink-secondary">
              Các buổi dạo phố chụp phim và thực hành buồng tối cuối tuần cùng cộng đồng.
            </p>
            <button
              type="button"
              onClick={() => {
                setFreeWorkshopsOnly((prev) => !prev);
                setWorkshopPage(0);
              }}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                freeWorkshopsOnly
                  ? "bg-sage-bg border-sage-text/30 text-sage-text"
                  : "bg-canvas border-border text-ink-secondary hover:text-ink"
              )}
            >
              Chỉ xem sự kiện miễn phí
            </button>
          </div>

          {workshopsQuery.isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2].map((idx) => (
                <Skeleton key={idx} className="h-56 w-full" />
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {(workshopsQuery.data?.items || []).map((ws) => (
                  <article
                    key={ws.id}
                    className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="terracotta" size="sm">
                          {formatWorkshopTypeLabel(ws.workshopType)}
                        </Badge>
                        <Badge
                          variant={ws.ticketPriceVnd === 0 ? "sage" : "outline"}
                          size="sm"
                        >
                          {formatVnd(ws.ticketPriceVnd, { freeLabel: "Miễn phí" })}
                        </Badge>
                      </div>

                      <h2 className="font-serif text-xl sm:text-2xl font-semibold text-ink leading-snug">
                        {ws.title}
                      </h2>

                      <p className="text-sm text-ink-secondary leading-relaxed">
                        {ws.descriptionMarkdown}
                      </p>

                      <dl className="space-y-1.5 text-xs text-ink-secondary pt-1">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-terracotta-cta shrink-0" />
                          <dd>{formatDateTimeVi(ws.startTime)}</dd>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-terracotta-cta shrink-0" />
                          <dd>{ws.locationAddress}</dd>
                        </div>
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-ink-muted shrink-0" />
                          <dd>
                            Dẫn dắt bởi <strong>{ws.organizer.fullName}</strong> · Còn{" "}
                            <strong>{ws.remainingSlots}</strong>/{ws.maxParticipants} chỗ
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="pt-3 border-t border-border flex items-center justify-end">
                      <Button
                        type="button"
                        variant="primary"
                        disabled={ws.remainingSlots <= 0}
                        isLoading={registerWorkshopMutation.isPending}
                        onClick={() => {
                          if (!isAuthenticated && !ws.isDemo) {
                            notifyInfo("Vui lòng đăng nhập để giữ chỗ tham gia Workshop");
                            navigate(
                              buildLoginRedirectUrl(location.pathname, location.search)
                            );
                            return;
                          }
                          registerWorkshopMutation.mutate(ws);
                        }}
                      >
                        {ws.remainingSlots <= 0 ? "Đã đủ chỗ" : "Giữ chỗ tham gia"}
                      </Button>
                    </div>
                  </article>
                ))}
              </div>

              <PaginationBar
                page={workshopPage}
                totalPages={workshopsQuery.data?.totalPages ?? 1}
                totalElements={workshopsQuery.data?.totalElements}
                pageSize={8}
                itemLabel="sự kiện"
                onPageChange={setWorkshopPage}
              />
            </div>
          )}
        </section>
      )}

      {/* Create Discussion / Photo Showcase Modal with Visual Thumbnail Grid */}
      <Modal
        isOpen={newPostOpen}
        onClose={() => setNewPostOpen(false)}
        title="Đăng bài viết cộng đồng"
        description="Đặt câu hỏi kỹ thuật, chia sẻ cảm nhận hoặc khoe khung hình phim ưng ý của bạn."
        maxWidth="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newPostTitle.trim().length < 10 || newPostBody.trim().length < 20) {
              notifyError("Tiêu đề cần từ 10 ký tự và nội dung từ 20 ký tự trở lên.");
              return;
            }
            if (newPostType === "PHOTO_SHOWCASE" && !attachedFrameId) {
              notifyError("Vui lòng bấm chọn một khung hình từ lưới ảnh bên dưới.");
              return;
            }
            createDiscussionMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Chủ đề bài viết"
            options={[
              { value: "QUESTION_QA", label: "Hỏi đáp kỹ thuật" },
              { value: "DISCUSSION", label: "Thảo luận cộng đồng" },
              { value: "PHOTO_SHOWCASE", label: "Góc khoe ảnh phim" },
            ]}
            value={newPostType}
            onChange={(e) => setNewPostType(e.target.value as DiscussionPostType)}
          />

          <Input
            label="Tiêu đề"
            required
            placeholder="Ví dụ: Kinh nghiệm chụp Kodak Portra 400 vào ngày trời râm..."
            value={newPostTitle}
            onChange={(e) => setNewPostTitle(e.target.value)}
          />

          {newPostType === "PHOTO_SHOWCASE" && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-ink-secondary">
                Chọn khung hình từ Kho ảnh số *
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto p-1">
                {selectableFrames.map((frame) => {
                  const isSelected = attachedFrameId === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => setAttachedFrameId(frame.id)}
                      className={cn(
                        "relative rounded-xl overflow-hidden border-2 text-left transition-all cursor-pointer group bg-surface",
                        isSelected
                          ? "border-terracotta-cta ring-2 ring-terracotta/25"
                          : "border-border hover:border-border-strong"
                      )}
                    >
                      <div className="aspect-[3/2] bg-pill overflow-hidden">
                        {frame.thumbUrl ? (
                          <img
                            src={frame.thumbUrl}
                            alt={`${frame.rollTitle} ${frame.frameLabel}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-ink-muted">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        )}
                      </div>
                      <div className="p-2 space-y-0.5 bg-canvas">
                        <p className="text-[11px] font-semibold text-ink truncate">
                          {frame.rollTitle}
                        </p>
                        <p className="text-[10px] text-ink-muted">
                          Khung {frame.frameLabel}
                        </p>
                      </div>
                      {isSelected && (
                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-terracotta-cta text-white flex items-center justify-center shadow-sm">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Textarea
            label="Nội dung chi tiết (hỗ trợ Markdown)"
            required
            rows={4}
            placeholder="Chia sẻ bối cảnh chụp, dòng máy, ống kính và câu hỏi của bạn..."
            value={newPostBody}
            onChange={(e) => setNewPostBody(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setNewPostOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" isLoading={createDiscussionMutation.isPending}>
              Đăng bài
            </Button>
          </div>
        </form>
      </Modal>

      {/* Workshop Registration Confirmation Modal */}
      <Modal
        isOpen={Boolean(ticketModalData)}
        onClose={() => setTicketModalData(null)}
        title="Đã giữ chỗ tham gia Workshop"
        description={ticketModalData?.workshop.title}
        footer={
          <Button type="button" onClick={() => setTicketModalData(null)}>
            Đã hiểu
          </Button>
        }
      >
        {ticketModalData && (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl bg-sage-bg border border-sage-text/25 p-4 text-center space-y-1">
              <p className="text-xs text-sage-text font-medium inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Mã xác nhận khi đến điểm hẹn
              </p>
              <p className="text-2xl font-mono font-bold text-ink tracking-wider">
                {ticketModalData.registration.checkinCode}
              </p>
            </div>
            <p className="text-xs text-ink-secondary">
              Thời gian: <strong>{formatDateTimeVi(ticketModalData.workshop.startTime)}</strong>
              <br />
              Địa điểm: <strong>{ticketModalData.workshop.locationAddress}</strong>
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
