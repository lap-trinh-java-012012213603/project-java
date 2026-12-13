import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/community_models.dart';
import '../controllers/community_controllers.dart';
import '../widgets/community_sheets.dart';

/// Màn hình Cộng đồng Phim, Cẩm nang Chuyên gia & Vé Workshop QR (`MOB-10`).
/// Khớp Stitch `44d61e89baab4189bfb7901617a9d1d0`.
class CommunityHubScreen extends ConsumerStatefulWidget {
  const CommunityHubScreen({
    super.key,
    this.initialTab = CommunityHubTab.articles,
  });

  final CommunityHubTab initialTab;

  @override
  ConsumerState<CommunityHubScreen> createState() => _CommunityHubScreenState();
}

class _CommunityHubScreenState extends ConsumerState<CommunityHubScreen> {
  late CommunityHubTab _activeTab;
  bool _showSearchBar = false;
  final TextEditingController _searchCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  @override
  void initState() {
    super.initState();
    _activeTab = widget.initialTab;
    _scrollCtrl.addListener(_onScroll);
  }

  @override
  void dispose() {
    _scrollCtrl.removeListener(_onScroll);
    _scrollCtrl.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scrollCtrl.hasClients) return;
    final pos = _scrollCtrl.position;
    if (pos.pixels < pos.maxScrollExtent - 220) return;
    final notifier = ref.read(communityHubControllerProvider.notifier);
    if (_activeTab == CommunityHubTab.articles) {
      notifier.loadMoreArticles();
    } else if (_activeTab == CommunityHubTab.discussions) {
      notifier.loadMoreDiscussions();
    }
  }

  Future<void> _openCreatePost() async {
    final isAuth = ref.read(authSessionProvider).isAuthenticated;
    if (!isAuth) {
      context.push(
        '${AppRoutes.login}?from=${Uri.encodeQueryComponent(AppRoutes.community)}',
      );
      return;
    }
    final created = await showCreateDiscussionSheet(context);
    if (created != null && mounted) {
      setState(() => _activeTab = CommunityHubTab.discussions);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Đã đăng bài thảo luận thành công.')),
      );
      context.push(AppRoutes.communityDiscussionDetailPath(created.id));
    }
  }

  Future<void> _handleRegisterWorkshop(WorkshopItem workshop) async {
    final isAuth = ref.read(authSessionProvider).isAuthenticated;
    if (!isAuth) {
      context.push(
        '${AppRoutes.login}?from=${Uri.encodeQueryComponent(AppRoutes.communityTabPath('workshops'))}',
      );
      return;
    }
    try {
      final ticket = await ref
          .read(communityHubControllerProvider.notifier)
          .registerWorkshop(workshop);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Đăng ký thành công! Mã check-in: ${ticket.checkinCode}',
            ),
          ),
        );
        await showWorkshopQrTicketSheet(context, ticket);
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _handleToggleLike(ExpertArticleSummary article) async {
    final isAuth = ref.read(authSessionProvider).isAuthenticated;
    if (!isAuth) {
      context.push(
        '${AppRoutes.login}?from=${Uri.encodeQueryComponent(AppRoutes.community)}',
      );
      return;
    }
    try {
      await ref
          .read(communityHubControllerProvider.notifier)
          .toggleArticleLikeFromFeed(article);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _onRefresh() async {
    final notifier = ref.read(communityHubControllerProvider.notifier);
    switch (_activeTab) {
      case CommunityHubTab.articles:
        await notifier.loadArticles();
      case CommunityHubTab.discussions:
        await notifier.loadDiscussions();
      case CommunityHubTab.workshops:
        await notifier.loadWorkshops();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(communityHubControllerProvider);
    final notifier = ref.read(communityHubControllerProvider.notifier);

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      appBar: AppBar(
        titleSpacing: 12,
        title: Text(
          'Cộng đồng Phim',
          style: AnalogTheme.editorialStyle(
            fontSize: 22,
            fontWeight: FontWeight.w600,
          ),
        ),
        actions: [
          IconButton(
            key: const Key('community_search_toggle_btn'),
            tooltip: 'Tìm kiếm cẩm nang',
            onPressed: () {
              setState(() {
                _showSearchBar = !_showSearchBar;
                if (!_showSearchBar && _searchCtrl.text.isNotEmpty) {
                  _searchCtrl.clear();
                  notifier.setArticleKeyword('');
                }
              });
            },
            icon: Icon(
              _showSearchBar ? Icons.close_rounded : Icons.search_rounded,
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FilledButton(
              key: const Key('community_create_post_btn'),
              onPressed: _openCreatePost,
              style: FilledButton.styleFrom(
                backgroundColor: AnalogColors.terracottaCta,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 8,
                ),
                minimumSize: const Size(0, 34),
                shape: const StadiumBorder(),
                textStyle: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              child: const Text('+ Đăng bài'),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          if (_showSearchBar)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: TextField(
                key: const Key('community_search_field'),
                controller: _searchCtrl,
                textInputAction: TextInputAction.search,
                onSubmitted: (value) {
                  setState(() => _activeTab = CommunityHubTab.articles);
                  notifier.setArticleKeyword(value);
                },
                decoration: InputDecoration(
                  hintText: 'Tìm cẩm nang buồng tối, tráng phim, sửa máy...',
                  prefixIcon: const Icon(Icons.search_rounded, size: 20),
                  suffixIcon: _searchCtrl.text.isNotEmpty
                      ? IconButton(
                          onPressed: () {
                            _searchCtrl.clear();
                            notifier.setArticleKeyword('');
                            setState(() {});
                          },
                          icon: const Icon(Icons.clear_rounded, size: 18),
                        )
                      : null,
                ),
                onChanged: (_) => setState(() {}),
              ),
            ),

          // 3-segment pill tab bar khớp Stitch
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
            child: Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: AnalogColors.pill,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  for (final tab in CommunityHubTab.values)
                    Expanded(
                      child: GestureDetector(
                        key: Key('community_tab_${tab.queryValue}'),
                        onTap: () => setState(() => _activeTab = tab),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 9,
                          ),
                          decoration: BoxDecoration(
                            color: _activeTab == tab
                                ? AnalogColors.canvas
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(9),
                            boxShadow: _activeTab == tab
                                ? AnalogColors.cardShadow
                                : null,
                          ),
                          child: Text(
                            tab.label,
                            textAlign: TextAlign.center,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: _activeTab == tab
                                  ? FontWeight.w600
                                  : FontWeight.w500,
                              color: _activeTab == tab
                                  ? AnalogColors.ink
                                  : AnalogColors.inkSecondary,
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),

          Expanded(
            child: RefreshIndicator(
              color: AnalogColors.terracottaCta,
              onRefresh: _onRefresh,
              child: switch (_activeTab) {
                CommunityHubTab.articles => _buildArticlesTab(state, notifier),
                CommunityHubTab.discussions => _buildDiscussionsTab(
                  state,
                  notifier,
                ),
                CommunityHubTab.workshops => _buildWorkshopsTab(
                  state,
                  notifier,
                ),
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildArticlesTab(
    CommunityHubState state,
    CommunityHubController notifier,
  ) {
    return ListView(
      controller: _scrollCtrl,
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: const Text('Tất cả'),
                  selected: state.selectedCategory == null,
                  onSelected: (_) => notifier.setArticleCategory(null),
                ),
              ),
              for (final opt in articleCategoryOptions)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(opt.label),
                    selected: state.selectedCategory == opt.code,
                    onSelected: (_) => notifier.setArticleCategory(opt.code),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (state.isLoadingArticles && state.articles.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 48),
            child: Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            ),
          )
        else if (state.articlesError != null && state.articles.isEmpty)
          ErrorRetryView(
            message: state.articlesError!,
            onRetry: notifier.loadArticles,
          )
        else if (state.articles.isEmpty)
          const EmptyStateView(
            icon: Icons.menu_book_outlined,
            title: 'Chưa có bài cẩm nang phù hợp',
            description:
                'Thử đổi chuyên mục hoặc từ khóa khác để khám phá kiến thức buồng tối từ chuyên gia.',
          )
        else ...[
          for (final article in state.articles) ...[
            _ArticleEditorialCard(
              article: article,
              isLiked: state.likedArticleIds.contains(article.id),
              onTap: () => context.push(
                AppRoutes.communityArticleDetailPath(article.slug),
              ),
              onToggleLike: () => _handleToggleLike(article),
            ),
            const SizedBox(height: 12),
          ],
          if (state.isLoadingMoreArticles)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 16),
              child: Center(
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AnalogColors.terracottaCta,
                ),
              ),
            ),
        ],
      ],
    );
  }

  Widget _buildDiscussionsTab(
    CommunityHubState state,
    CommunityHubController notifier,
  ) {
    return ListView(
      controller: _scrollCtrl,
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: const Text('Tất cả'),
                  selected:
                      state.selectedPostType == null && !state.unansweredOnly,
                  onSelected: (_) async {
                    await notifier.setUnansweredOnly(false);
                    await notifier.setDiscussionType(null);
                  },
                ),
              ),
              for (final opt in discussionPostTypeOptions)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(opt.label),
                    selected: state.selectedPostType == opt.code,
                    onSelected: (_) => notifier.setDiscussionType(opt.code),
                  ),
                ),
              FilterChip(
                key: const Key('community_unanswered_filter'),
                label: const Text('Chưa có lời giải'),
                selected: state.unansweredOnly,
                onSelected: notifier.setUnansweredOnly,
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (state.isLoadingDiscussions && state.discussions.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 48),
            child: Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            ),
          )
        else if (state.discussionsError != null && state.discussions.isEmpty)
          ErrorRetryView(
            message: state.discussionsError!,
            onRetry: notifier.loadDiscussions,
          )
        else if (state.discussions.isEmpty)
          EmptyStateView(
            icon: Icons.forum_outlined,
            title: 'Chưa có bài hỏi đáp nào',
            description:
                'Đặt câu hỏi đầu tiên hoặc chia sẻ bức ảnh phim ưng ý từ Kho ảnh số của bạn.',
            actionLabel: '+ Đăng bài mới',
            onAction: _openCreatePost,
          )
        else ...[
          for (final post in state.discussions) ...[
            _DiscussionEditorialCard(
              post: post,
              onTap: () =>
                  context.push(AppRoutes.communityDiscussionDetailPath(post.id)),
            ),
            const SizedBox(height: 12),
          ],
          if (state.isLoadingMoreDiscussions)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 16),
              child: Center(
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AnalogColors.terracottaCta,
                ),
              ),
            ),
        ],
      ],
    );
  }

  Widget _buildWorkshopsTab(
    CommunityHubState state,
    CommunityHubController notifier,
  ) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
      children: [
        Row(
          children: [
            Expanded(
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: const Text('Tất cả'),
                        selected:
                            state.selectedWorkshopType == null &&
                            !state.freeWorkshopsOnly,
                        onSelected: (_) async {
                          await notifier.setFreeWorkshopsOnly(false);
                          await notifier.setWorkshopType(null);
                        },
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: FilterChip(
                        key: const Key('community_free_workshops_filter'),
                        label: const Text('Miễn phí'),
                        selected: state.freeWorkshopsOnly,
                        onSelected: notifier.setFreeWorkshopsOnly,
                      ),
                    ),
                    for (final opt in workshopTypeOptions)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(opt.label),
                          selected: state.selectedWorkshopType == opt.code,
                          onSelected: (_) => notifier.setWorkshopType(opt.code),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            if (state.ticketsList.isNotEmpty)
              TextButton.icon(
                onPressed: () => context.push(AppRoutes.myWorkshopTickets),
                icon: const Icon(Icons.qr_code_2_rounded, size: 17),
                label: Text('Vé (${state.ticketsList.length})'),
              ),
          ],
        ),
        const SizedBox(height: 12),
        if (state.isLoadingWorkshops && state.workshops.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 48),
            child: Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            ),
          )
        else if (state.workshopsError != null && state.workshops.isEmpty)
          ErrorRetryView(
            message: state.workshopsError!,
            onRetry: notifier.loadWorkshops,
          )
        else if (state.workshops.isEmpty)
          const EmptyStateView(
            icon: Icons.event_outlined,
            title: 'Chưa có Workshop hoặc Photowalk sắp tới',
            description:
                'Các sự kiện chụp phim dạo phố và thực hành buồng tối mới sẽ sớm được mở đăng ký.',
          )
        else
          for (final workshop in state.workshops) ...[
            _WorkshopEditorialCard(
              workshop: workshop,
              ticket: state.registeredTickets[workshop.id],
              isRegistering: state.registeringWorkshopIds.contains(workshop.id),
              onRegister: () => _handleRegisterWorkshop(workshop),
              onOpenTicket: (ticket) =>
                  showWorkshopQrTicketSheet(context, ticket),
            ),
            const SizedBox(height: 14),
          ],
      ],
    );
  }
}

class _ArticleEditorialCard extends StatelessWidget {
  const _ArticleEditorialCard({
    required this.article,
    required this.isLiked,
    required this.onTap,
    required this.onToggleLike,
  });

  final ExpertArticleSummary article;
  final bool isLiked;
  final VoidCallback onTap;
  final VoidCallback onToggleLike;

  @override
  Widget build(BuildContext context) {
    final cover = article.coverImageUrl ?? '';
    final hasImage =
        cover.startsWith('http://') || cover.startsWith('https://');

    return Material(
      color: AnalogColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('community_article_card_${article.id}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Container(
                  width: 96,
                  height: 110,
                  color: AnalogColors.pill,
                  child: hasImage
                      ? CachedNetworkImage(
                          imageUrl: cover,
                          fit: BoxFit.cover,
                          errorWidget: (_, _, _) => const Icon(
                            Icons.auto_stories_outlined,
                            color: AnalogColors.inkMuted,
                          ),
                        )
                      : const Icon(
                          Icons.auto_stories_outlined,
                          size: 28,
                          color: AnalogColors.terracottaAccent,
                        ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: SizedBox(
                  height: 110,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: AnalogColors.canvas,
                              borderRadius: BorderRadius.circular(
                                AnalogRadii.pill,
                              ),
                              border: Border.all(color: AnalogColors.border),
                            ),
                            child: Text(
                              article.categoryLabel,
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w500,
                                color: AnalogColors.terracottaCta,
                              ),
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            article.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: AnalogTheme.editorialStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w500,
                              height: 1.3,
                            ),
                          ),
                        ],
                      ),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              article.authorExpert.fullName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(fontWeight: FontWeight.w500),
                            ),
                          ),
                          InkWell(
                            onTap: onToggleLike,
                            borderRadius: BorderRadius.circular(8),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 4,
                                vertical: 2,
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    isLiked
                                        ? Icons.favorite_rounded
                                        : Icons.favorite_border_rounded,
                                    size: 15,
                                    color: AnalogColors.terracottaCta,
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    '${article.likeCount} tim',
                                    style: Theme.of(context).textTheme.bodySmall
                                        ?.copyWith(fontWeight: FontWeight.w500),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DiscussionEditorialCard extends StatelessWidget {
  const _DiscussionEditorialCard({required this.post, required this.onTap});

  final DiscussionPostSummary post;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AnalogColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('community_discussion_card_${post.id}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      post.title,
                      style: AnalogTheme.editorialStyle(
                        fontSize: 16.5,
                        fontWeight: FontWeight.w500,
                        height: 1.32,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  if (post.hasAcceptedAnswer)
                    const AnalogBadge(
                      label: 'Đã có lời giải',
                      variant: AnalogBadgeVariant.sage,
                      compact: true,
                    )
                  else
                    AnalogBadge(
                      label: post.postTypeLabel,
                      variant: AnalogBadgeVariant.neutral,
                      compact: true,
                    ),
                ],
              ),
              if (post.excerpt.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  post.excerpt,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
              if (post.attachedArchiveFrameId != null) ...[
                const SizedBox(height: 8),
                Row(
                  children: [
                    const Icon(
                      Icons.photo_outlined,
                      size: 14,
                      color: AnalogColors.terracottaAccent,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      'Có đính kèm ảnh từ Kho ảnh số',
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: AnalogColors.terracottaCta,
                      ),
                    ),
                  ],
                ),
              ],
              const SizedBox(height: 10),
              Row(
                children: [
                  const Icon(
                    Icons.chat_bubble_outline_rounded,
                    size: 15,
                    color: AnalogColors.inkSecondary,
                  ),
                  const SizedBox(width: 5),
                  Text(
                    '${post.commentCount} phản hồi',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  const Spacer(),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'Xem thảo luận',
                        style: Theme.of(context).textTheme.labelMedium
                            ?.copyWith(
                              color: AnalogColors.terracottaCta,
                              fontWeight: FontWeight.w600,
                            ),
                      ),
                      const SizedBox(width: 2),
                      const Icon(
                        Icons.chevron_right_rounded,
                        size: 16,
                        color: AnalogColors.terracottaCta,
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _WorkshopEditorialCard extends StatelessWidget {
  const _WorkshopEditorialCard({
    required this.workshop,
    required this.ticket,
    required this.isRegistering,
    required this.onRegister,
    required this.onOpenTicket,
  });

  final WorkshopItem workshop;
  final WorkshopRegistrationTicket? ticket;
  final bool isRegistering;
  final VoidCallback onRegister;
  final ValueChanged<WorkshopRegistrationTicket> onOpenTicket;

  @override
  Widget build(BuildContext context) {
    final cover = workshop.coverImageUrl ?? '';
    final hasCover =
        cover.startsWith('http://') || cover.startsWith('https://');

    return Container(
      key: Key('community_workshop_card_${workshop.id}'),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Stack(
            children: [
              SizedBox(
                height: 150,
                width: double.infinity,
                child: hasCover
                    ? CachedNetworkImage(
                        imageUrl: cover,
                        fit: BoxFit.cover,
                        errorWidget: (_, _, _) => _WorkshopBannerPlaceholder(
                          workshopType: workshop.typeLabel,
                        ),
                      )
                    : _WorkshopBannerPlaceholder(
                        workshopType: workshop.typeLabel,
                      ),
              ),
              Positioned(
                top: 12,
                left: 12,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: AnalogColors.canvas.withValues(alpha: 0.92),
                    borderRadius: BorderRadius.circular(AnalogRadii.pill),
                    boxShadow: AnalogColors.cardShadow,
                  ),
                  child: Text(
                    workshop.priceAndSlotsLabel,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: AnalogColors.ink,
                    ),
                  ),
                ),
              ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  workshop.title,
                  style: AnalogTheme.editorialStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w500,
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 6),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Padding(
                      padding: EdgeInsets.only(top: 2),
                      child: Icon(
                        Icons.schedule_rounded,
                        size: 15,
                        color: AnalogColors.terracottaCta,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        workshop.scheduleSummary,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                if (ticket != null)
                  InkWell(
                    key: Key('workshop_inline_qr_box_${workshop.id}'),
                    onTap: () => onOpenTicket(ticket!),
                    borderRadius: BorderRadius.circular(12),
                    child: Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AnalogColors.canvas,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AnalogColors.border),
                      ),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(4),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(color: AnalogColors.border),
                            ),
                            child: QrImageView(
                              data: ticket!.checkinCode,
                              version: QrVersions.auto,
                              size: 40,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Vé Check-in Workshop',
                                  style: Theme.of(context).textTheme.bodySmall
                                      ?.copyWith(fontWeight: FontWeight.w500),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  ticket!.checkinCode,
                                  style: Theme.of(context).textTheme.labelLarge
                                      ?.copyWith(
                                        fontFamily: 'monospace',
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                              ],
                            ),
                          ),
                          AnalogBadge(
                            label: ticket!.statusLabel,
                            variant: ticket!.isConfirmed
                                ? AnalogBadgeVariant.sage
                                : AnalogBadgeVariant.amber,
                            compact: true,
                          ),
                        ],
                      ),
                    ),
                  )
                else
                  AnalogButton(
                    key: Key('workshop_register_btn_${workshop.id}'),
                    label: workshop.isFull
                        ? 'Sự kiện đã hết chỗ'
                        : 'Đăng ký giữ chỗ',
                    fullWidth: true,
                    isLoading: isRegistering,
                    onPressed: workshop.isFull || isRegistering
                        ? null
                        : onRegister,
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _WorkshopBannerPlaceholder extends StatelessWidget {
  const _WorkshopBannerPlaceholder({required this.workshopType});

  final String workshopType;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFFF3E7E1), Color(0xFFE9D8CF)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.camera_roll_outlined,
              size: 36,
              color: AnalogColors.terracottaCta,
            ),
            const SizedBox(height: 6),
            Text(
              workshopType,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: AnalogColors.terracottaCta,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
