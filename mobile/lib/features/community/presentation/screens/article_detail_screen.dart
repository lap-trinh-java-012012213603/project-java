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
import '../../models/community_models.dart';
import '../controllers/community_controllers.dart';
import '../widgets/community_sheets.dart';

/// Màn hình đọc chi tiết Cẩm nang Chuyên gia (render Markdown với `Source Serif 4`).
class ArticleDetailScreen extends ConsumerStatefulWidget {
  const ArticleDetailScreen({super.key, required this.slugOrId});

  final String slugOrId;

  @override
  ConsumerState<ArticleDetailScreen> createState() =>
      _ArticleDetailScreenState();
}

class _ArticleDetailScreenState extends ConsumerState<ArticleDetailScreen> {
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
      '${AppRoutes.login}?from=${Uri.encodeQueryComponent(AppRoutes.communityArticleDetailPath(widget.slugOrId))}',
    );
    return false;
  }

  Future<void> _sendComment() async {
    if (!_ensureAuthenticated()) return;
    final text = _commentCtrl.text.trim();
    if (text.length < 2) return;
    try {
      await ref
          .read(articleDetailControllerProvider(widget.slugOrId).notifier)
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

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(articleDetailControllerProvider(widget.slugOrId));
    final notifier = ref.read(
      articleDetailControllerProvider(widget.slugOrId).notifier,
    );
    final article = state.article;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      appBar: AppBar(
        title: const Text('Cẩm nang Chuyên gia'),
        actions: [
          if (article != null)
            IconButton(
              key: const Key('article_report_btn'),
              tooltip: 'Báo cáo vi phạm',
              onPressed: () => _reportTarget(
                targetType: 'EXPERT_ARTICLE',
                targetId: article.id,
                label: article.title,
              ),
              icon: const Icon(Icons.flag_outlined),
            ),
        ],
      ),
      body: state.isLoading && article == null
          ? const Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            )
          : state.errorMessage != null && article == null
          ? ErrorRetryView(
              message: state.errorMessage!,
              onRetry: notifier.load,
            )
          : article == null
          ? const EmptyStateView(
              icon: Icons.menu_book_outlined,
              title: 'Không tìm thấy bài viết',
              description: 'Bài cẩm nang này có thể đã được gỡ bỏ hoặc đổi đường dẫn.',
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
                        if (article.coverImageUrl != null &&
                            (article.coverImageUrl!.startsWith('http://') ||
                                article.coverImageUrl!.startsWith('https://')))
                          Padding(
                            padding: const EdgeInsets.only(bottom: 16),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(
                                AnalogRadii.card,
                              ),
                              child: AspectRatio(
                                aspectRatio: 16 / 9,
                                child: CachedNetworkImage(
                                  imageUrl: article.coverImageUrl!,
                                  fit: BoxFit.cover,
                                ),
                              ),
                            ),
                          ),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            AnalogBadge(
                              label: article.categoryLabel,
                              variant: AnalogBadgeVariant.terracotta,
                            ),
                            if (article.approvedForRag)
                              const AnalogBadge(
                                label: 'Kiến thức đã xác thực',
                                variant: AnalogBadgeVariant.sage,
                              ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          article.title,
                          style: AnalogTheme.editorialStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w600,
                            height: 1.28,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            CircleAvatar(
                              radius: 16,
                              backgroundColor: AnalogColors.terracottaSubtle,
                              child: Text(
                                article.authorExpert.fullName.isNotEmpty
                                    ? article.authorExpert.fullName[0]
                                          .toUpperCase()
                                    : 'C',
                                style: const TextStyle(
                                  color: AnalogColors.terracottaCta,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    article.authorExpert.fullName,
                                    style: Theme.of(
                                      context,
                                    ).textTheme.titleSmall,
                                  ),
                                  if (article.createdAt != null)
                                    Text(
                                      formatDateVi(article.createdAt),
                                      style: Theme.of(
                                        context,
                                      ).textTheme.bodySmall,
                                    ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 18),
                        const Divider(height: 1),
                        const SizedBox(height: 18),
                        MarkdownBox(
                          key: const Key('article_markdown_body'),
                          data: article.contentMarkdown,
                        ),
                        const SizedBox(height: 20),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 10,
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
                                key: const Key('article_like_btn'),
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
                                  article.likedByMe
                                      ? Icons.favorite_rounded
                                      : Icons.favorite_border_rounded,
                                  color: AnalogColors.terracottaCta,
                                  size: 19,
                                ),
                                label: Text('${article.likeCount} tim'),
                              ),
                              const SizedBox(width: 4),
                              TextButton.icon(
                                key: const Key('article_bookmark_btn'),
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
                                  article.bookmarkedByMe
                                      ? Icons.bookmark_rounded
                                      : Icons.bookmark_border_rounded,
                                  color: AnalogColors.ink,
                                  size: 19,
                                ),
                                label: Text(
                                  article.bookmarkedByMe ? 'Đã lưu' : 'Lưu bài',
                                ),
                              ),
                              const Spacer(),
                              Text(
                                '${article.commentCount} bình luận',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 22),
                        Text(
                          'Bình luận (${state.comments.length})',
                          style: AnalogTheme.editorialStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 12),
                        CommunityCommentThread(
                          comments: state.comments,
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
                _CommentComposerBar(
                  controller: _commentCtrl,
                  replyingTo: _replyingTo,
                  isSubmitting: state.isSubmittingComment,
                  onCancelReply: () => setState(() => _replyingTo = null),
                  onSend: _sendComment,
                ),
              ],
            ),
    );
  }
}

class _CommentComposerBar extends StatelessWidget {
  const _CommentComposerBar({
    required this.controller,
    required this.replyingTo,
    required this.isSubmitting,
    required this.onCancelReply,
    required this.onSend,
  });

  final TextEditingController controller;
  final CommunityComment? replyingTo;
  final bool isSubmitting;
  final VoidCallback onCancelReply;
  final VoidCallback onSend;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
        decoration: const BoxDecoration(
          color: AnalogColors.canvas,
          border: Border(top: BorderSide(color: AnalogColors.border)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (replyingTo != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Đang trả lời ${replyingTo!.author.fullName}',
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: AnalogColors.terracottaCta,
                        ),
                      ),
                    ),
                    GestureDetector(
                      onTap: onCancelReply,
                      child: const Icon(Icons.close_rounded, size: 16),
                    ),
                  ],
                ),
              ),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    key: const Key('community_comment_input'),
                    controller: controller,
                    minLines: 1,
                    maxLines: 3,
                    textInputAction: TextInputAction.send,
                    onSubmitted: (_) => onSend(),
                    decoration: const InputDecoration(
                      hintText: 'Viết bình luận hoặc chia sẻ kinh nghiệm...',
                      contentPadding: EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 10,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(
                  key: const Key('community_comment_send_btn'),
                  onPressed: isSubmitting ? null : onSend,
                  style: IconButton.styleFrom(
                    backgroundColor: AnalogColors.terracottaCta,
                    foregroundColor: Colors.white,
                  ),
                  icon: isSubmitting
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
    );
  }
}
