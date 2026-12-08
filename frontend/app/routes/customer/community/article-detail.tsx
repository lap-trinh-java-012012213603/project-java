import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bookmark, BookOpen, Heart, MessageSquare, Send } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { communityApi } from "@/features/community/api/communityApi";
import { CURATED_COMMENTS_BY_TARGET } from "@/features/community/data/curatedCommunityFallback";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Textarea } from "@/shared/components/ui/Textarea";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifyInfo, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatArticleCategoryLabel, formatDateVi } from "@/shared/utils/formatters";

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
        queryClient.invalidateQueries({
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
        queryClient.invalidateQueries({
          queryKey: queryKeys.community.comments("EXPERT_ARTICLE", article.id),
        });
      }
      notifySuccess("Đã gửi bình luận");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi bình luận", parseApiError(err));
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

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <Link
        to="/community"
        className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại Tạp chí &amp; Cộng đồng</span>
      </Link>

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

      {/* Magazine Editorial Body */}
      <div className="space-y-4 font-serif text-base sm:text-lg text-ink leading-relaxed whitespace-pre-line">
        {article.contentMarkdown}
      </div>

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
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span className="font-semibold text-ink">{cmt.author.fullName}</span>
                {cmt.createdAt && <span>{formatDateVi(cmt.createdAt)}</span>}
              </div>
              <p className="text-sm text-ink leading-relaxed">{cmt.content}</p>
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}
