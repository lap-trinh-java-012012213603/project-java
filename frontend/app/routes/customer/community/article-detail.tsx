import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bookmark, BookOpen, Flag, Heart, MessageSquare, Send } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { communityApi } from "@/features/community/api/communityApi";
import { CURATED_COMMENTS_BY_TARGET } from "@/features/community/data/curatedCommunityFallback";
import type { ReportTargetType } from "@/features/community/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { MarkdownContent } from "@/shared/components/ui/MarkdownContent";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatArticleCategoryLabel, formatDateVi } from "@/shared/utils/formatters";

const REPORT_REASONS = [
  { value: "INACCURATE_CHEMICAL_GUIDE", label: "Hướng dẫn hóa chất / kỹ thuật thiếu an toàn" },
  { value: "SPAM_OR_PROMOTION", label: "Quảng cáo trá hình hoặc nội dung rác" },
  { value: "HARASSMENT", label: "Ngôn từ công kích không phù hợp" },
  { value: "COPYRIGHT_VIOLATION", label: "Sao chép bài viết / hình ảnh chưa xin phép" },
];

export default function CommunityArticleDetailPage() {
  const { slugOrId = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useAuthStore();

  const [commentText, setCommentText] = useState("");
  const [demoLiked, setDemoLiked] = useState(false);
  const [demoBookmarked, setDemoBookmarked] = useState(false);
  const [demoComments, setDemoComments] = useState<
    Array<{ id: string; authorName: string; content: string; createdAt: string }>
  >([]);

  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("SPAM_OR_PROMOTION");
  const [reportDetails, setReportDetails] = useState("");

  const articleQuery = useQuery({
    queryKey: queryKeys.community.article(slugOrId),
    queryFn: () => communityApi.getArticleDetail(slugOrId),
    enabled: Boolean(slugOrId),
  });

  const article = articleQuery.data || null;

  const commentsQuery = useQuery({
    queryKey: queryKeys.community.comments("EXPERT_ARTICLE", article?.id || ""),
    queryFn: () => communityApi.listComments("EXPERT_ARTICLE", article!.id),
    enabled: Boolean(article?.id && !article.isDemo),
  });

  const reactionMutation = useMutation({
    mutationFn: ({
      reactionType,
      active,
    }: {
      reactionType: "LIKE" | "BOOKMARK";
      active: boolean;
    }) => {
      if (!article) throw new Error("Không tìm thấy bài viết");
      if (article.isDemo) {
        if (reactionType === "LIKE") setDemoLiked(active);
        if (reactionType === "BOOKMARK") setDemoBookmarked(active);
        return Promise.resolve({ active });
      }
      return communityApi.toggleReaction({
        targetType: "EXPERT_ARTICLE",
        targetId: article.id,
        reactionType,
        active,
      });
    },
    onSuccess: () => {
      if (!article?.isDemo) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.community.article(slugOrId),
        });
      }
    },
    onError: (err) => {
      notifyError("Không thể cập nhật tương tác", parseApiError(err));
    },
  });

  const createCommentMutation = useMutation({
    mutationFn: async () => {
      if (!article) throw new Error("Không tìm thấy bài viết");
      if (article.isDemo) {
        setDemoComments((prev) => [
          ...prev,
          {
            id: `demo-cmt-${Date.now()}`,
            authorName: user?.fullName || "Thành viên AnalogHub",
            content: commentText.trim(),
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }
      await communityApi.createComment({
        targetType: "EXPERT_ARTICLE",
        targetId: article.id,
        content: commentText.trim(),
      });
    },
    onSuccess: () => {
      setCommentText("");
      if (!article?.isDemo && article?.id) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.community.comments("EXPERT_ARTICLE", article.id),
        });
      }
      notifySuccess("Đã gửi bình luận");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi bình luận", parseApiError(err));
    },
  });

  const reportMutation = useMutation({
    mutationFn: async () => {
      if (!reportTarget) return;
      if (article?.isDemo) return;
      await communityApi.submitReport({
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        reasonCode: reportReason,
        details: reportDetails.trim(),
      });
    },
    onSuccess: () => {
      setReportTarget(null);
      setReportDetails("");
      notifySuccess(
        "Đã ghi nhận báo cáo vi phạm",
        "Đội ngũ kiểm duyệt AnalogHub sẽ xem xét nội dung này."
      );
    },
    onError: (err) => {
      notifyError("Không thể gửi báo cáo", parseApiError(err));
    },
  });

  if (articleQuery.isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-12 w-4/5" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="Không tìm thấy bài viết chuyên gia"
          description="Bài viết có thể đã được gỡ hoặc đường dẫn không còn hợp lệ."
          action={
            <Link to="/community">
              <Button variant="primary">Quay lại Cộng đồng</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const liked = article.isDemo ? demoLiked : article.stats.likedByMe;
  const bookmarked = article.isDemo ? demoBookmarked : article.stats.bookmarkedByMe;
  const likeCount = article.stats.likeCount + (article.isDemo && demoLiked ? 1 : 0);
  const bookmarkCount =
    article.stats.bookmarkCount + (article.isDemo && demoBookmarked ? 1 : 0);

  const rawComments = article.isDemo
    ? [
        ...(CURATED_COMMENTS_BY_TARGET[article.id] || []),
        ...demoComments.map((c) => ({
          id: c.id,
          author: { userId: "me", fullName: c.authorName },
          content: c.content,
          createdAt: c.createdAt,
        })),
      ]
    : commentsQuery.data?.items || [];

  const handleToggle = (type: "LIKE" | "BOOKMARK", nextState: boolean) => {
    if (!isAuthenticated && !article.isDemo) {
      notifyInfo("Vui lòng đăng nhập để thả tim hoặc lưu bài viết");
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    reactionMutation.mutate({ reactionType: type, active: nextState });
  };

  const handleOpenReport = (target: {
    targetType: ReportTargetType;
    targetId: string;
    label: string;
  }) => {
    if (!isAuthenticated && !article.isDemo) {
      notifyInfo("Vui lòng đăng nhập để gửi báo cáo vi phạm");
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    setReportDetails("");
    setReportTarget(target);
  };

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/community"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Tạp chí &amp; Cộng đồng</span>
        </Link>

        <button
          type="button"
          onClick={() =>
            handleOpenReport({
              targetType: "EXPERT_ARTICLE",
              targetId: article.id,
              label: article.title,
            })
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brick-text transition-colors cursor-pointer"
        >
          <Flag className="w-3.5 h-3.5" />
          <span>Báo cáo vi phạm</span>
        </button>
      </div>

      <header className="space-y-4">
        <Badge variant="terracotta">
          {formatArticleCategoryLabel(article.category)}
        </Badge>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink leading-tight">
          {article.title}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 pb-4 border-b border-border text-sm text-ink-secondary">
          <span>
            Tác giả: <strong className="text-ink">{article.authorExpert.fullName}</strong>
            {article.createdAt ? ` · ${formatDateVi(article.createdAt)}` : ""}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggle("LIKE", !liked)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer transition-colors",
                liked
                  ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                  : "bg-canvas border-border text-ink-secondary hover:text-ink"
              )}
            >
              <Heart className={cn("w-3.5 h-3.5", liked && "fill-current")} />
              <span>{likeCount}</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggle("BOOKMARK", !bookmarked)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer transition-colors",
                bookmarked
                  ? "bg-sage-bg border-sage-text/40 text-sage-text"
                  : "bg-canvas border-border text-ink-secondary hover:text-ink"
              )}
            >
              <Bookmark className={cn("w-3.5 h-3.5", bookmarked && "fill-current")} />
              <span>Lưu ({bookmarkCount})</span>
            </button>
          </div>
        </div>
      </header>

      {article.coverImageUrl && (
        <div className="rounded-[var(--radius-card)] overflow-hidden border border-border bg-surface">
          <img
            src={article.coverImageUrl}
            alt={article.title}
            className="w-full max-h-[440px] object-cover"
          />
        </div>
      )}

      {/* Safe Editorial Markdown Body */}
      <MarkdownContent content={article.contentMarkdown} />

      {/* Comments Section */}
      <section className="pt-8 border-t border-border space-y-5">
        <h2 className="font-serif text-xl font-semibold text-ink inline-flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-terracotta-cta" />
          <span>Thảo luận bài viết ({rawComments.length})</span>
        </h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!commentText.trim()) return;
            if (!isAuthenticated && !article.isDemo) {
              navigate(buildLoginRedirectUrl(location.pathname, location.search));
              return;
            }
            createCommentMutation.mutate();
          }}
          className="space-y-3"
        >
          <Textarea
            rows={2}
            placeholder="Chia sẻ suy nghĩ hoặc đặt thêm câu hỏi về bài viết này..."
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              isLoading={createCommentMutation.isPending}
              disabled={!commentText.trim()}
              rightIcon={<Send className="w-3.5 h-3.5" />}
            >
              Gửi bình luận
            </Button>
          </div>
        </form>

        <div className="space-y-3">
          {rawComments.map((cmt) => (
            <div
              key={cmt.id}
              className="rounded-xl bg-surface border border-border p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                <span className="font-semibold text-ink">{cmt.author.fullName}</span>
                <div className="inline-flex items-center gap-3">
                  {cmt.createdAt && <span>{formatDateVi(cmt.createdAt)}</span>}
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenReport({
                        targetType: "COMMENT",
                        targetId: cmt.id,
                        label: `Bình luận của ${cmt.author.fullName}`,
                      })
                    }
                    className="text-ink-muted hover:text-brick-text cursor-pointer inline-flex items-center gap-1"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Báo cáo</span>
                  </button>
                </div>
              </div>
              <p className="text-sm text-ink leading-relaxed">{cmt.content}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Content Violation Report Modal */}
      <Modal
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Báo cáo nội dung vi phạm"
        description={reportTarget?.label}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reportDetails.trim().length < 15) {
              notifyError("Vui lòng mô tả chi tiết tối thiểu 15 ký tự.");
              return;
            }
            reportMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Lý do báo cáo *"
            options={REPORT_REASONS}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
          />
          <Textarea
            label="Chi tiết vi phạm (tối thiểu 15 ký tự) *"
            required
            rows={3}
            placeholder="Mô tả cụ thể nội dung chưa chuẩn xác hoặc vi phạm tiêu chuẩn cộng đồng..."
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setReportTarget(null)}>
              Hủy
            </Button>
            <Button type="submit" variant="danger" isLoading={reportMutation.isPending}>
              Gửi báo cáo
            </Button>
          </div>
        </form>
      </Modal>
    </article>
  );
}
