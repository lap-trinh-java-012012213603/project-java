import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../archive/presentation/controllers/archive_controllers.dart';
import '../../models/community_models.dart';
import '../controllers/community_controllers.dart';
import '../widgets/community_sheets.dart';

/// Màn hình chi tiết bài Hỏi đáp Q&A & Khoe ảnh phim (`MOB-10`).
class DiscussionDetailScreen extends ConsumerStatefulWidget {
  const DiscussionDetailScreen({super.key, required this.discussionId});

  final String discussionId;

  @override
  ConsumerState<DiscussionDetailScreen> createState() =>
      _DiscussionDetailScreenState();
}

class _DiscussionDetailScreenState
    extends ConsumerState<DiscussionDetailScreen> {
  final TextEditingController _commentCtrl = TextEditingController();
  CommunityComment? _replyingTo;

  @override
  void dispose() {
    _commentCtrl.dispose();
    super.dispose();
  }

  bool _ensureAuthenticated() {
    if (ref.read(authSessionProvider).isAuthenticated) return true;
    context.push(
      '${AppRoutes.login}?from=${Uri.encodeQueryComponent(AppRoutes.communityDiscussionDetailPath(widget.discussionId))}',
    );
    return false;
  }

  Future<void> _sendComment() async {
    if (!_ensureAuthenticated()) return;
    final text = _commentCtrl.text.trim();
    if (text.length < 2) return;
    try {
      await ref
          .read(discussionDetailControllerProvider(widget.discussionId).notifier)
          .addComment(text, parentCommentId: _replyingTo?.id);
      _commentCtrl.clear();
      if (mounted) setState(() => _replyingTo = null);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _reportTarget({
    required String targetType,
    required String targetId,
    required String label,
  }) async {
    if (!_ensureAuthenticated()) return;
    final ok = await showContentReportSheet(
      context,
      targetType: targetType,
      targetId: targetId,
      targetLabel: label,
    );
    if (ok && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Đã gửi báo cáo vi phạm cho ban kiểm duyệt AnalogHub.'),
        ),
      );
    }
  }

  String? _resolveAttachedFramePreview(String frameId, String? serverPreview) {
    if (serverPreview != null && serverPreview.isNotEmpty) {
      return serverPreview;
    }
    final archiveState = ref.watch(archiveHubControllerProvider);
    for (final roll in archiveState.rolls) {
      for (final frame in roll.frames) {
        if (frame.id == frameId && frame.displayImageUrl.isNotEmpty) {
          return frame.displayImageUrl;
        }
      }
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(
      discussionDetailControllerProvider(widget.discussionId),
    );
    final notifier = ref.read(
      discussionDetailControllerProvider(widget.discussionId).notifier,
    );
    final currentUserId = ref.watch(
      authSessionProvider.select((s) => s.user?.id),
    );
    final detail = state.discussion;
    final isAuthor =
        detail != null &&
        currentUserId != null &&
        currentUserId.isNotEmpty &&
        currentUserId == detail.author.userId;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      appBar: AppBar(
        title: const Text('Thảo luận Cộng đồng'),
        actions: [
          if (detail != null)
            IconButton(
              key: const Key('discussion_report_btn'),
              tooltip: 'Báo cáo vi phạm',
              onPressed: () => _reportTarget(
                targetType: 'DISCUSSION_POST',
                targetId: detail.id,
                label: detail.title,
              ),
              icon: const Icon(Icons.flag_outlined),
            ),
        ],
      ),
      body: state.isLoading && detail == null
          ? const Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            )
          : state.errorMessage != null && detail == null
          ? ErrorRetryView(
              message: state.errorMessage!,
              onRetry: notifier.load,
            )
          : detail == null
          ? const EmptyStateView(
              icon: Icons.forum_outlined,
              title: 'Không tìm thấy bài thảo luận',
              description: 'Bài viết có thể đã bị ẩn hoặc không còn tồn tại.',
            )
          : Column(
              children: [
                Expanded(
                  child: RefreshIndicator(
                    color: AnalogColors.terracottaCta,
                    onRefresh: () => notifier.load(silent: true),
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                      children: [
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            AnalogBadge(
                              label: detail.postTypeLabel,
                              variant: AnalogBadgeVariant.neutral,
                            ),
                            if (detail.hasAcceptedAnswer)
                              const AnalogBadge(
                                key: Key('discussion_solved_badge'),
                                label: 'Đã có lời giải',
                                variant: AnalogBadgeVariant.sage,
                              ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          detail.title,
                          style: AnalogTheme.editorialStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w600,
                            height: 1.3,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            CircleAvatar(
                              radius: 15,
                              backgroundColor: AnalogColors.terracottaSubtle,
                              child: Text(
                                detail.author.fullName.isNotEmpty
                                    ? detail.author.fullName[0].toUpperCase()
                                    : 'A',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                  color: AnalogColors.terracottaCta,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    detail.author.fullName,
                                    style: Theme.of(
                                      context,
                                    ).textTheme.titleSmall,
                                  ),
                                  if (detail.createdAt != null)
                                    Text(
                                      formatRelativeTimeVi(detail.createdAt),
                                      style: Theme.of(
                                        context,
                                      ).textTheme.bodySmall,
                                    ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        if (detail.attachedFrame != null) ...[
                          _AttachedArchiveFrameCard(
                            frameId: detail.attachedFrame!.frameId,
                            previewUrl: _resolveAttachedFramePreview(
                              detail.attachedFrame!.frameId,
                              detail.attachedFrame!.previewUrl,
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],
                        MarkdownBox(
                          key: const Key('discussion_markdown_body'),
                          data: detail.bodyMarkdown,
                        ),
                        const SizedBox(height: 18),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: AnalogColors.surface,
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.card,
                            ),
                            border: Border.all(color: AnalogColors.border),
                          ),
                          child: Row(
                            children: [
                              TextButton.icon(
                                key: const Key('discussion_like_btn'),
                                onPressed: () async {
                                  if (!_ensureAuthenticated()) return;
                                  try {
                                    await notifier.toggleLike();
                                  } catch (e) {
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        SnackBar(
                                          content: Text(parseApiError(e)),
                                        ),
                                      );
                                    }
                                  }
                                },
                                icon: Icon(
                                  detail.likedByMe
                                      ? Icons.favorite_rounded
                                      : Icons.favorite_border_rounded,
                                  color: AnalogColors.terracottaCta,
                                  size: 19,
                                ),
                                label: Text('${detail.likeCount} tim'),
                              ),
                              TextButton.icon(
                                key: const Key('discussion_bookmark_btn'),
                                onPressed: () async {
                                  if (!_ensureAuthenticated()) return;
                                  try {
                                    await notifier.toggleBookmark();
                                  } catch (e) {
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        SnackBar(
                                          content: Text(parseApiError(e)),
                                        ),
                                      );
                                    }
                                  }
                                },
                                icon: Icon(
                                  detail.bookmarkedByMe
                                      ? Icons.bookmark_rounded
                                      : Icons.bookmark_border_rounded,
                                  size: 19,
                                  color: AnalogColors.ink,
                                ),
                                label: Text(
                                  detail.bookmarkedByMe ? 'Đã lưu' : 'Lưu bài',
                                ),
                              ),
                              const Spacer(),
                              Text(
                                '${detail.commentCount} phản hồi',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 22),
                        Text(
                          'Phản hồi (${state.comments.length})',
                          style: AnalogTheme.editorialStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 12),
                        CommunityCommentThread(
                          comments: state.comments,
                          acceptedAnswerCommentId:
                              detail.acceptedAnswerCommentId,
                          canAcceptAnswer: isAuthor && detail.isQuestion,
                          isAcceptingAnswer: state.isAcceptingAnswer,
                          onToggleHelpful: (comment) async {
                            if (!_ensureAuthenticated()) return;
                            try {
                              await notifier.toggleCommentHelpful(comment);
                            } catch (e) {
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text(parseApiError(e))),
                                );
                              }
                            }
                          },
                          onReply: (comment) =>
                              setState(() => _replyingTo = comment),
                          onAcceptAnswer: (comment) async {
                            try {
                              await notifier.acceptAnswer(comment.id);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text(
                                      'Đã đánh dấu phản hồi này là lời giải chính thức.',
                                    ),
                                  ),
                                );
                              }
                            } catch (e) {
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text(parseApiError(e))),
                                );
                              }
                            }
                          },
                          onReportComment: (comment) => _reportTarget(
                            targetType: 'COMMENT',
                            targetId: comment.id,
                            label: comment.content,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                SafeArea(
                  top: false,
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
                    decoration: const BoxDecoration(
                      color: AnalogColors.canvas,
                      border: Border(
                        top: BorderSide(color: AnalogColors.border),
                      ),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (_replyingTo != null)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 6),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    'Đang trả lời ${_replyingTo!.author.fullName}',
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelSmall
                                        ?.copyWith(
                                          color: AnalogColors.terracottaCta,
                                        ),
                                  ),
                                ),
                                GestureDetector(
                                  onTap: () =>
                                      setState(() => _replyingTo = null),
                                  child: const Icon(
                                    Icons.close_rounded,
                                    size: 16,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                key: const Key('discussion_comment_input'),
                                controller: _commentCtrl,
                                minLines: 1,
                                maxLines: 3,
                                textInputAction: TextInputAction.send,
                                onSubmitted: (_) => _sendComment(),
                                decoration: const InputDecoration(
                                  hintText: 'Viết câu trả lời hoặc góp ý...',
                                  contentPadding: EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 10,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            IconButton.filled(
                              key: const Key('discussion_comment_send_btn'),
                              onPressed: state.isSubmittingComment
                                  ? null
                                  : _sendComment,
                              style: IconButton.styleFrom(
                                backgroundColor: AnalogColors.terracottaCta,
                                foregroundColor: Colors.white,
                              ),
                              icon: state.isSubmittingComment
                                  ? const SizedBox(
                                      width: 16,
                                      height: 16,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : const Icon(Icons.send_rounded, size: 18),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}

class _AttachedArchiveFrameCard extends StatelessWidget {
  const _AttachedArchiveFrameCard({required this.frameId, this.previewUrl});

  final String frameId;
  final String? previewUrl;

  @override
  Widget build(BuildContext context) {
    final hasUrl =
        previewUrl != null &&
        (previewUrl!.startsWith('http://') ||
            previewUrl!.startsWith('https://'));

    return Container(
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (hasUrl)
            AspectRatio(
              aspectRatio: 3 / 2,
              child: CachedNetworkImage(
                imageUrl: previewUrl!,
                fit: BoxFit.contain,
                errorWidget: (_, _, _) => const Center(
                  child: Icon(Icons.photo_outlined, size: 32),
                ),
              ),
            ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                const Icon(
                  Icons.photo_library_outlined,
                  size: 16,
                  color: AnalogColors.terracottaCta,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Khung ảnh đính kèm từ Kho ảnh số AnalogHub',
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      color: AnalogColors.inkSecondary,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
