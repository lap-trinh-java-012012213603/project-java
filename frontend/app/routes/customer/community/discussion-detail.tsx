import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Flag, MessageSquare, Send, ThumbsUp } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { communityApi } from "@/features/community/api/communityApi";
import {
  CURATED_COMMENTS_BY_TARGET,
  formatDiscussionTypeLabel,
} from "@/features/community/data/curatedCommunityFallback";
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
import { formatDateVi } from "@/shared/utils/formatters";

const REPORT_REASONS = [
  { value: "SPAM_OR_PROMOTION", label: "Quảng cáo hoặc spam không phù hợp" },
  { value: "HARASSMENT", label: "Ngôn từ thiếu tôn trọng cộng đồng" },
  { value: "MISINFORMATION", label: "Chia sẻ sai lệch gây hư hại thiết bị / hóa chất" },
  { value: "PROHIBITED_CONTENT", label: "Hình ảnh hoặc nội dung vi phạm quy định" },
];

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
    Array<{
      id: string;
      authorName: string;
      content: string;
      createdAt: string;
      helpfulCount: number;
    }>
  >([]);

  // Toggleable "Hữu ích" state per commentId
  const [helpfulByMeMap, setHelpfulByMeMap] = useState<Record<string, boolean>>({});
  const [helpfulDeltaMap, setHelpfulDeltaMap] = useState<Record<string, number>>({});

  // Content report modal state
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("SPAM_OR_PROMOTION");
  const [reportDetails, setReportDetails] = useState("");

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
        void queryClient.invalidateQueries({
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
    mutationFn: async ({
      commentId,
      nextActive,
    }: {
      commentId: string;
      nextActive: boolean;
    }) => {
      if (!post?.isDemo) {
        await communityApi.toggleReaction({
          targetType: "COMMENT",
          targetId: commentId,
          reactionType: "HELPFUL",
          active: nextActive,
        });
      }
      return { commentId, nextActive };
    },
    onSuccess: ({ commentId, nextActive }) => {
      setHelpfulByMeMap((prev) => ({ ...prev, [commentId]: nextActive }));
      setHelpfulDeltaMap((prev) => ({
        ...prev,
        [commentId]: (prev[commentId] || 0) + (nextActive ? 1 : -1),
      }));
      if (post?.id && !post.isDemo) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.community.comments("DISCUSSION_POST", post.id),
        });
      }
    },
    onError: (err) => {
      notifyError("Chưa thể cập nhật đánh giá hữu ích", parseApiError(err));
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
        void queryClient.invalidateQueries({
          queryKey: queryKeys.community.comments("DISCUSSION_POST", post.id),
        });
      }
      notifySuccess("Đã gửi phản hồi của bạn");
    },
    onError: (err) => {
      notifyError("Chưa thể gửi phản hồi", parseApiError(err));
    },
  });

  const reportMutation = useMutation({
    mutationFn: async () => {
      if (!reportTarget) return;
      if (post?.isDemo) return;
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
        "Bộ phận kiểm duyệt sẽ rà soát nội dung vừa được báo cáo."
      );
    },
    onError: (err) => {
      notifyError("Không thể gửi báo cáo", parseApiError(err));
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

  const handleOpenReport = (target: {
    targetType: ReportTargetType;
    targetId: string;
    label: string;
  }) => {
    if (!isAuthenticated && !post.isDemo) {
      notifyInfo("Vui lòng đăng nhập để gửi báo cáo vi phạm");
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    setReportDetails("");
    setReportTarget(target);
  };

  const handleToggleHelpful = (commentId: string) => {
    if (!isAuthenticated && !post.isDemo) {
      notifyInfo("Vui lòng đăng nhập để đánh dấu hữu ích");
      navigate(buildLoginRedirectUrl(location.pathname, location.search));
      return;
    }
    const nextActive = !helpfulByMeMap[commentId];
    helpfulMutation.mutate({ commentId, nextActive });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/community"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-terracotta-cta transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Cộng đồng</span>
        </Link>

        <button
          type="button"
          onClick={() =>
            handleOpenReport({
              targetType: "DISCUSSION_POST",
              targetId: post.id,
              label: post.title,
            })
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brick-text transition-colors cursor-pointer"
        >
          <Flag className="w-3.5 h-3.5" />
          <span>Báo cáo vi phạm</span>
        </button>
      </div>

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

        <MarkdownContent content={post.bodyMarkdown} />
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
            placeholder="Chia sẻ giải pháp hoặc kinh nghiệm thực tế của bạn (hỗ trợ Markdown)..."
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
            const isHelpfulActive = Boolean(helpfulByMeMap[cmt.id]);
            const displayHelpfulCount = Math.max(
              0,
              (cmt.helpfulCount || 0) + (post.isDemo ? helpfulDeltaMap[cmt.id] || 0 : isHelpfulActive ? 1 : 0)
            );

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
                  <div className="flex items-center gap-2.5">
                    {isAccepted && (
                      <Badge variant="sage" size="sm">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Lời giải được chọn
                      </Badge>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenReport({
                          targetType: "COMMENT",
                          targetId: cmt.id,
                          label: `Phản hồi của ${cmt.author.fullName}`,
                        })
                      }
                      className="text-xs text-ink-muted hover:text-brick-text inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3 h-3" />
                      <span>Báo cáo</span>
                    </button>
                  </div>
                </div>

                <MarkdownContent content={cmt.content} size="sm" />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
                  <button
                    type="button"
                    aria-pressed={isHelpfulActive}
                    onClick={() => handleToggleHelpful(cmt.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors cursor-pointer",
                      isHelpfulActive
                        ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta"
                        : "bg-canvas border-border text-ink-secondary hover:text-terracotta-cta"
                    )}
                  >
                    <ThumbsUp
                      className={cn("w-3.5 h-3.5", isHelpfulActive && "fill-current")}
                    />
                    <span>Hữu ích ({displayHelpfulCount})</span>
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
            placeholder="Mô tả lý do bạn báo cáo bài thảo luận hoặc bình luận này..."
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
    </div>
  );
}
