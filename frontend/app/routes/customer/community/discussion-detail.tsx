import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, MessageSquare, Send, ThumbsUp } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { buildLoginRedirectUrl } from "@/shared/components/auth/RoleGuard";
import { communityApi } from "@/features/community/api/communityApi";
import {
  CURATED_COMMENTS_BY_TARGET,
  formatDiscussionTypeLabel,
} from "@/features/community/data/curatedCommunityFallback";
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
import { formatDateVi } from "@/shared/utils/formatters";

export default function CommunityDiscussionDetailPage() {
  const { id = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuthStore();

  const [replyText, setReplyText] = useState("");
  const [demoAcceptedCommentId, setDemoAcceptedCommentId] = useState<string | null>(
    null
  );
  const [demoComments, setDemoComments] = useState<
    Array<{ id: string; authorName: string; content: string; createdAt: string; helpfulCount: number }>
  >([]);

  const detailQuery = useQuery({
    queryKey: queryKeys.community.discussion(id),
    queryFn: () => communityApi.getDiscussionDetail(id),
    enabled: Boolean(id),
  });

  const post = detailQuery.data || null;

  const commentsQuery = useQuery({
    queryKey: queryKeys.community.comments("DISCUSSION_POST", post?.id || ""),
    queryFn: () => communityApi.listComments("DISCUSSION_POST", post!.id),
    enabled: Boolean(post?.id && !post.isDemo),
  });

  const acceptAnswerMutation = useMutation({
    mutationFn: async (commentId: string) => {
      if (!post) return;
      if (post.isDemo) {
        setDemoAcceptedCommentId(commentId);
        return;
      }
      await communityApi.acceptAnswer(post.id, commentId);
    },
    onSuccess: () => {
      if (!post?.isDemo) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.community.discussion(id),
        });
      }
      notifySuccess("Đã đánh dấu câu trả lời là lời giải");
    },
    onError: (err) => {
      notifyError("Không thể đánh dấu lời giải", parseApiError(err));
    },
  });

  const helpfulMutation = useMutation({
    mutationFn: async (commentId: string) => {
      if (post?.isDemo) return;
      await communityApi.toggleReaction({
        targetType: "COMMENT",
        targetId: commentId,
        reactionType: "HELPFUL",
        active: true,
      });
    },
    onSuccess: () => {
      if (post?.id && !post.isDemo) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.community.comments("DISCUSSION_POST", post.id),
        });
      }
      notifySuccess("Đã cảm ơn câu trả lời hữu ích");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi đánh giá hữu ích", parseApiError(err));
    },
  });

  const createCommentMutation = useMutation({
    mutationFn: async () => {
      if (!post) throw new Error("Không tìm thấy bài thảo luận");
      if (post.isDemo) {
        setDemoComments((prev) => [
          ...prev,
          {
            id: `demo-ans-${Date.now()}`,
            authorName: user?.fullName || "Thành viên AnalogHub",
            content: replyText.trim(),
            createdAt: new Date().toISOString(),
            helpfulCount: 0,
          },
        ]);
        return;
      }
      await communityApi.createComment({
        targetType: "DISCUSSION_POST",
        targetId: post.id,
        content: replyText.trim(),
      });
    },
    onSuccess: () => {
      setReplyText("");
      if (post?.id && !post.isDemo) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.community.comments("DISCUSSION_POST", post.id),
        });
      }
      notifySuccess("Đã gửi phản hồi của bạn");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi phản hồi", parseApiError(err));
    },
  });

  if (detailQuery.isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-36 w-full" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          icon={<MessageSquare className="w-5 h-5" />}
          title="Không tìm thấy bài thảo luận"
          description="Bài viết có thể đã được tác giả gỡ bỏ."
          action={
            <Link to="/community">
              <Button variant="primary">Quay lại Cộng đồng</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const acceptedId = demoAcceptedCommentId || post.acceptedAnswerCommentId;
  const isPostOwner = Boolean(user?.id && post.author.userId === user.id);
  const rawComments = post.isDemo
    ? [
        ...(CURATED_COMMENTS_BY_TARGET[post.id] || []),
        ...demoComments.map((c) => ({
          id: c.id,
          author: { userId: "me", fullName: c.authorName },
          content: c.content,
          helpfulCount: c.helpfulCount,
          createdAt: c.createdAt,
        })),
      ]
    : commentsQuery.data?.items || [];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
      <Link
        to="/community"
        className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại Cộng đồng</span>
      </Link>

      <article className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{formatDiscussionTypeLabel(post.postType)}</Badge>
          {acceptedId && (
            <Badge variant="sage">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
              Đã có lời giải
            </Badge>
          )}
        </div>

        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink leading-snug">
          {post.title}
        </h1>

        <p className="text-xs text-ink-muted">
          Đăng bởi <strong className="text-ink">{post.author.fullName}</strong>
          {post.createdAt ? ` · ${formatDateVi(post.createdAt)}` : ""}
        </p>

        {post.attachedFrame?.previewUrl && (
          <div className="rounded-xl overflow-hidden border border-border bg-canvas">
            <img
              src={post.attachedFrame.previewUrl}
              alt={post.title}
              className="w-full max-h-[420px] object-contain mx-auto"
            />
          </div>
        )}

        <p className="text-sm sm:text-base text-ink leading-relaxed whitespace-pre-line">
          {post.bodyMarkdown}
        </p>
      </article>

      {/* Replies & Solutions */}
      <section className="space-y-4">
        <h2 className="font-serif text-xl font-semibold text-ink">
          Câu trả lời &amp; Góp ý ({rawComments.length})
        </h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!replyText.trim()) return;
            if (!isAuthenticated && !post.isDemo) {
              notifyInfo("Vui lòng đăng nhập để tham gia thảo luận");
              navigate(buildLoginRedirectUrl(location.pathname, location.search));
              return;
            }
            createCommentMutation.mutate();
          }}
          className="space-y-3"
        >
          <Textarea
            rows={3}
            placeholder="Chia sẻ giải pháp hoặc kinh nghiệm thực tế của bạn..."
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              isLoading={createCommentMutation.isPending}
              disabled={!replyText.trim()}
              rightIcon={<Send className="w-3.5 h-3.5" />}
            >
              Gửi câu trả lời
            </Button>
          </div>
        </form>

        <div className="space-y-3">
          {rawComments.map((cmt) => {
            const isAccepted = acceptedId === cmt.id;
            return (
              <div
                key={cmt.id}
                className={cn(
                  "rounded-[var(--radius-card)] p-4 sm:p-5 border space-y-3",
                  isAccepted
                    ? "bg-sage-bg/50 border-sage-text/40"
                    : "bg-canvas border-border"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-ink">
                      {cmt.author.fullName}
                    </span>
                    {cmt.createdAt && (
                      <span className="text-ink-muted">
                        · {formatDateVi(cmt.createdAt)}
                      </span>
                    )}
                  </div>
                  {isAccepted && (
                    <Badge variant="sage" size="sm">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Lời giải được chọn
                    </Badge>
                  )}
                </div>

                <p className="text-sm text-ink leading-relaxed">{cmt.content}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
                  <button
                    type="button"
                    onClick={() => helpfulMutation.mutate(cmt.id)}
                    className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-terracotta-cta cursor-pointer"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Hữu ích ({cmt.helpfulCount || 0})</span>
                  </button>

                  {isPostOwner &&
                    post.postType === "QUESTION_QA" &&
                    !isAccepted && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        isLoading={acceptAnswerMutation.isPending}
                        onClick={() => acceptAnswerMutation.mutate(cmt.id)}
                      >
                        Đánh dấu là lời giải
                      </Button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
