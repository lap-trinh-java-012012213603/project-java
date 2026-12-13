import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../controllers/marketplace_controllers.dart';
import '../../models/marketplace_models.dart';
import '../widgets/marketplace_action_sheets.dart';

/// Màn hình Chợ máy ảnh phim C2C & Bảo vệ 72h khớp Stitch `9ff0d8414a994699988f1e286fdd058a`.
class MarketplaceScreen extends ConsumerStatefulWidget {
  const MarketplaceScreen({super.key});

  @override
  ConsumerState<MarketplaceScreen> createState() => _MarketplaceScreenState();
}

class _MarketplaceScreenState extends ConsumerState<MarketplaceScreen> {
  final _searchCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  bool _showSearchField = false;

  static const List<(String?, String, bool)> _quickChips = [
    (null, 'Tất cả', false),
    ('CAMERA_BODY', 'Thân máy', false),
    ('LENS', 'Ống kính', false),
    ('FILM_ROLL', 'Cuộn phim', false),
    ('ACCESSORY', 'Phụ kiện', false),
    (null, 'Nhận giao lưu', true),
  ];

  @override
  void initState() {
    super.initState();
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
    if (pos.pixels >= pos.maxScrollExtent - 260) {
      final feedState = ref.read(marketplaceFeedControllerProvider);
      final notifier = ref.read(marketplaceFeedControllerProvider.notifier);
      if (feedState.activeTab == MarketplaceViewTab.explore) {
        notifier.loadMore();
      } else {
        notifier.loadMoreMyListings();
      }
    }
  }

  Future<void> _openFilterSheet(ListingSearchFilter currentFilter) async {
    final next = await showMarketplaceFilterSheet(
      context,
      currentFilter: currentFilter,
    );
    if (next == null || !mounted) return;
    await ref
        .read(marketplaceFeedControllerProvider.notifier)
        .applyFilter(next);
  }

  void _handleCreateTap() {
    final session = ref.read(authSessionProvider);
    if (!session.isAuthenticated) {
      final from = Uri.encodeQueryComponent(AppRoutes.marketplaceCreate);
      context.push('${AppRoutes.login}?from=$from');
      return;
    }
    context.push(AppRoutes.marketplaceCreate);
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(marketplaceFeedControllerProvider);
    final notifier = ref.read(marketplaceFeedControllerProvider.notifier);
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            // 1. Top Mobile Header khớp Stitch
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              decoration: const BoxDecoration(
                color: AnalogColors.canvas,
                border: Border(bottom: BorderSide(color: AnalogColors.border)),
              ),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Chợ máy ảnh phim',
                          style: AnalogTheme.editorialStyle(
                            fontSize: 21,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      IconButton(
                        key: const Key('market_toggle_search_btn'),
                        tooltip: 'Tìm kiếm thiết bị',
                        onPressed: () {
                          setState(() => _showSearchField = !_showSearchField);
                          if (!_showSearchField &&
                              state.filter.query.isNotEmpty) {
                            _searchCtrl.clear();
                            notifier.setQuery('');
                          }
                        },
                        icon: Icon(
                          _showSearchField
                              ? Icons.close_rounded
                              : Icons.search_rounded,
                        ),
                      ),
                      IconButton(
                        key: const Key('market_open_filter_btn'),
                        tooltip: 'Bộ lọc nâng cao',
                        onPressed: () => _openFilterSheet(state.filter),
                        icon: Stack(
                          clipBehavior: Clip.none,
                          children: [
                            const Icon(Icons.tune_rounded),
                            if (state.filter.advancedFilterCount > 0)
                              Positioned(
                                right: -4,
                                top: -4,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 5,
                                    vertical: 1,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AnalogColors.terracottaCta,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    '${state.filter.advancedFilterCount}',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 10,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 4),
                      InkWell(
                        key: const Key('market_post_listing_btn'),
                        onTap: _handleCreateTap,
                        borderRadius: BorderRadius.circular(AnalogRadii.pill),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 13,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: AnalogColors.terracottaCta,
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.pill,
                            ),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.add_rounded,
                                size: 16,
                                color: Colors.white,
                              ),
                              SizedBox(width: 3),
                              Text(
                                'Đăng bán',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (_showSearchField) ...[
                    const SizedBox(height: 8),
                    TextField(
                      key: const Key('market_search_input'),
                      controller: _searchCtrl,
                      textInputAction: TextInputAction.search,
                      onSubmitted: notifier.setQuery,
                      decoration: InputDecoration(
                        hintText: 'Tìm Nikon FM2n, Leica M6, 50mm f/1.4...',
                        prefixIcon: const Icon(Icons.search_rounded, size: 20),
                        suffixIcon: IconButton(
                          tooltip: 'Tìm',
                          onPressed: () => notifier.setQuery(_searchCtrl.text),
                          icon: const Icon(
                            Icons.arrow_forward_rounded,
                            size: 18,
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),

            // 2. Sage Trust Strip khớp Stitch
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 13,
                  vertical: 9,
                ),
                decoration: BoxDecoration(
                  color: AnalogColors.sageBg,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.verified_user_rounded,
                      size: 18,
                      color: AnalogColors.sage,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Bảo vệ tiền 72h kiểm tra cơ tốc & quang học',
                        style: Theme.of(context).textTheme.labelMedium
                            ?.copyWith(
                              color: AnalogColors.sage,
                              fontWeight: FontWeight.w600,
                            ),
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // 3. Chuyển tab Khám phá chợ / Tin đăng của tôi
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
              child: Container(
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  color: AnalogColors.pill,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AnalogColors.border),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: _ModeTabButton(
                        key: const Key('market_tab_explore'),
                        label: 'Khám phá chợ',
                        selected: state.activeTab == MarketplaceViewTab.explore,
                        onTap: () =>
                            notifier.switchTab(MarketplaceViewTab.explore),
                      ),
                    ),
                    Expanded(
                      child: _ModeTabButton(
                        key: const Key('market_tab_my_listings'),
                        label: 'Tin đăng của tôi',
                        selected:
                            state.activeTab == MarketplaceViewTab.myListings,
                        onTap: () =>
                            notifier.switchTab(MarketplaceViewTab.myListings),
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // 4. Dải chip lọc ngang
            if (state.activeTab == MarketplaceViewTab.explore)
              SizedBox(
                height: 44,
                child: ListView.separated(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 6,
                  ),
                  scrollDirection: Axis.horizontal,
                  itemCount: _quickChips.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 8),
                  itemBuilder: (context, index) {
                    final chip = _quickChips[index];
                    final isSelected = chip.$3
                        ? state.filter.allowSwapOnly
                        : (!state.filter.allowSwapOnly &&
                              state.filter.category == chip.$1);
                    return _CategoryPill(
                      key: Key('market_chip_$index'),
                      label: chip.$2,
                      selected: isSelected,
                      onTap: () => notifier.selectCategoryChip(
                        category: chip.$1,
                        swapOnly: chip.$3,
                      ),
                    );
                  },
                ),
              )
            else
              SizedBox(
                height: 44,
                child: ListView.separated(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 6,
                  ),
                  scrollDirection: Axis.horizontal,
                  itemCount: MyListingStatusFilter.values.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 8),
                  itemBuilder: (context, index) {
                    final st = MyListingStatusFilter.values[index];
                    return _CategoryPill(
                      key: Key('my_listing_status_${st.name}'),
                      label: st.label,
                      selected: state.myStatusFilter == st,
                      onTap: () => notifier.setMyStatusFilter(st),
                    );
                  },
                ),
              ),

            // 5. Nội dung danh sách
            Expanded(
              child: state.activeTab == MarketplaceViewTab.explore
                  ? _buildExploreBody(context, state, notifier)
                  : _buildMyListingsBody(
                      context,
                      state,
                      notifier,
                      isAuthenticated,
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildExploreBody(
    BuildContext context,
    MarketplaceFeedState state,
    MarketplaceFeedController notifier,
  ) {
    if (state.isLoading && state.items.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
      );
    }
    if (state.errorMessage != null && state.items.isEmpty) {
      return ErrorRetryView(
        message: state.errorMessage!,
        onRetry: notifier.loadInitial,
      );
    }
    if (state.items.isEmpty) {
      return EmptyStateView(
        icon: Icons.camera_alt_outlined,
        title: 'Chưa có thiết bị khớp bộ lọc',
        description:
            'Hãy thử mở rộng khoảng giá hoặc đặt lại bộ lọc để xem toàn bộ máy ảnh và ống kính trên chợ.',
        actionLabel: state.filter.hasActiveFilters ? 'Xóa bộ lọc' : 'Đăng tin đầu tiên',
        onAction: state.filter.hasActiveFilters
            ? notifier.resetFilters
            : _handleCreateTap,
      );
    }

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: notifier.loadInitial,
      child: ListView.separated(
        controller: _scrollCtrl,
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        itemCount: state.items.length + (state.isLoadingMore ? 1 : 0),
        separatorBuilder: (_, _) => const SizedBox(height: 14),
        itemBuilder: (context, index) {
          if (index >= state.items.length) {
            return const Padding(
              padding: EdgeInsets.symmetric(vertical: 16),
              child: Center(
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AnalogColors.terracottaCta,
                ),
              ),
            );
          }
          final item = state.items[index];
          final isSaved = state.savedListingIds.contains(item.listingId);
          return _EditorialListingCard(
            item: item,
            isSaved: isSaved,
            onToggleSave: () => notifier.toggleSaved(item.listingId),
            onOpenDetail: () => context.push(
              AppRoutes.marketplaceDetailPath(item.routeIdentifier),
            ),
          );
        },
      ),
    );
  }

  Widget _buildMyListingsBody(
    BuildContext context,
    MarketplaceFeedState state,
    MarketplaceFeedController notifier,
    bool isAuthenticated,
  ) {
    if (!isAuthenticated) {
      return EmptyStateView(
        icon: Icons.person_outline_rounded,
        title: 'Đăng nhập để quản lý tin đăng',
        description:
            'Đăng bán máy ảnh, theo dõi đề nghị giao lưu và nhận tiền bảo vệ Escrow 72h.',
        actionLabel: 'Đăng nhập ngay',
        onAction: () => context.push(AppRoutes.login),
      );
    }
    if (state.isLoadingMy && state.myItems.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
      );
    }
    if (state.myErrorMessage != null && state.myItems.isEmpty) {
      return ErrorRetryView(
        message: state.myErrorMessage!,
        onRetry: notifier.loadMyListings,
      );
    }
    final list = state.filteredMyItems;
    if (list.isEmpty) {
      return EmptyStateView(
        icon: Icons.storefront_outlined,
        title: 'Chưa có tin đăng nào',
        description:
            'Chụp ít nhất 2 tấm ảnh thiết bị của bạn và đăng bán với bảo vệ kiểm tra 72h.',
        actionLabel: '+ Đăng bán thiết bị',
        onAction: _handleCreateTap,
      );
    }

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: notifier.loadMyListings,
      child: ListView.separated(
        controller: _scrollCtrl,
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        itemCount: list.length + (state.isLoadingMoreMy ? 1 : 0),
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (context, index) {
          if (index >= list.length) {
            return const Padding(
              padding: EdgeInsets.symmetric(vertical: 16),
              child: Center(
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AnalogColors.terracottaCta,
                ),
              ),
            );
          }
          final item = list[index];
          return _MyListingRowCard(
            item: item,
            onTap: () => context.push(
              AppRoutes.marketplaceDetailPath(item.routeIdentifier),
            ),
            onEdit: () =>
                context.push(AppRoutes.marketplaceEditPath(item.listingId)),
          );
        },
      ),
    );
  }
}

class _ModeTabButton extends StatelessWidget {
  const _ModeTabButton({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8),
        decoration: BoxDecoration(
          color: selected ? AnalogColors.canvas : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
          boxShadow: selected ? AnalogColors.cardShadow : null,
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelMedium?.copyWith(
            color: selected ? AnalogColors.ink : AnalogColors.inkSecondary,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
          ),
        ),
      ),
    );
  }
}

class _CategoryPill extends StatelessWidget {
  const _CategoryPill({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AnalogRadii.pill),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? AnalogColors.terracottaCta : AnalogColors.pill,
          borderRadius: BorderRadius.circular(AnalogRadii.pill),
          border: Border.all(
            color: selected ? AnalogColors.terracottaCta : AnalogColors.border,
          ),
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: selected ? Colors.white : AnalogColors.inkSecondary,
            fontSize: 12,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
          ),
        ),
      ),
    );
  }
}

class _EditorialListingCard extends StatelessWidget {
  const _EditorialListingCard({
    required this.item,
    required this.isSaved,
    required this.onToggleSave,
    required this.onOpenDetail,
  });

  final ListingSummary item;
  final bool isSaved;
  final VoidCallback onToggleSave;
  final VoidCallback onOpenDetail;

  @override
  Widget build(BuildContext context) {
    final thumb = item.thumbnailUrl?.trim() ?? '';
    final hasHttpImg =
        thumb.startsWith('http://') || thumb.startsWith('https://');

    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('listing_card_${item.listingId}'),
        onTap: onOpenDetail,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AspectRatio(
              aspectRatio: 4 / 3,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Container(
                    color: AnalogColors.surface,
                    child: hasHttpImg
                        ? CachedNetworkImage(
                            imageUrl: thumb,
                            fit: BoxFit.cover,
                            errorWidget: (_, _, _) => const _CameraPlaceholder(),
                          )
                        : const _CameraPlaceholder(),
                  ),
                  if (item.allowSwap)
                    Positioned(
                      top: 12,
                      left: 12,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AnalogColors.terracottaCta,
                          borderRadius: BorderRadius.circular(AnalogRadii.pill),
                        ),
                        child: const Text(
                          'Nhận giao lưu',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  if (!item.isAvailableForPurchase)
                    Positioned(
                      top: 12,
                      left: item.allowSwap ? 116 : 12,
                      child: AnalogBadge(
                        label: item.statusLabelVi,
                        variant: AnalogBadgeVariant.amber,
                      ),
                    ),
                  Positioned(
                    top: 10,
                    right: 10,
                    child: Material(
                      color: Colors.white.withValues(alpha: 0.92),
                      shape: const CircleBorder(),
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: onToggleSave,
                        child: Padding(
                          padding: const EdgeInsets.all(8),
                          child: Icon(
                            isSaved
                                ? Icons.favorite_rounded
                                : Icons.favorite_border_rounded,
                            size: 19,
                            color: isSaved
                                ? AnalogColors.terracottaCta
                                : AnalogColors.ink,
                          ),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    right: 12,
                    bottom: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: AnalogColors.ink.withValues(alpha: 0.72),
                        borderRadius: BorderRadius.circular(AnalogRadii.pill),
                      ),
                      child: Text(
                        '1/${item.imageCount}',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(15),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: AnalogTheme.editorialStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    formatVnd(item.priceVnd),
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                      color: AnalogColors.ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      AnalogBadge(
                        label: formatConditionGradeLabel(item.conditionGrade),
                        variant: AnalogBadgeVariant.sage,
                        compact: true,
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: AnalogColors.pill,
                          borderRadius: BorderRadius.circular(AnalogRadii.pill),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.location_on_outlined,
                              size: 13,
                              color: AnalogColors.inkSecondary,
                            ),
                            const SizedBox(width: 2),
                            Text(
                              item.locationLabel,
                              style: Theme.of(context).textTheme.labelSmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final chip in item.technicalSpecs.summaryChips)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: AnalogColors.pill,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.check_circle_rounded,
                                size: 13,
                                color: AnalogColors.terracottaCta,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                chip,
                                style: Theme.of(context).textTheme.labelSmall
                                    ?.copyWith(
                                      color: AnalogColors.inkSecondary,
                                      fontWeight: FontWeight.w500,
                                    ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                  if (item.sellerFullName != null &&
                      item.sellerFullName!.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 11,
                        vertical: 9,
                      ),
                      decoration: BoxDecoration(
                        color: AnalogColors.surface,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AnalogColors.border),
                      ),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 16,
                            backgroundColor: AnalogColors.terracottaSubtle,
                            child: Text(
                              item.sellerFullName!
                                  .trim()
                                  .substring(0, 1)
                                  .toUpperCase(),
                              style: const TextStyle(
                                color: AnalogColors.terracottaCta,
                                fontWeight: FontWeight.w700,
                                fontSize: 13,
                              ),
                            ),
                          ),
                          const SizedBox(width: 9),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item.sellerFullName!,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context).textTheme.titleSmall,
                                ),
                                Text(
                                  '${item.sellerRating.toStringAsFixed(1)} ★ · ${item.sellerDescribedRate}% đúng mô tả',
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                          const Icon(
                            Icons.chevron_right_rounded,
                            size: 18,
                            color: AnalogColors.inkMuted,
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      OutlinedButton(
                        onPressed: onOpenDetail,
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.all(10),
                          minimumSize: const Size(42, 42),
                          side: const BorderSide(color: AnalogColors.border),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.control,
                            ),
                          ),
                        ),
                        child: const Icon(
                          Icons.chat_bubble_outline_rounded,
                          size: 18,
                          color: AnalogColors.ink,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: AnalogButton(
                          label: item.allowSwap
                              ? 'Trả giá / Đổi máy'
                              : 'Trả giá',
                          variant: AnalogButtonVariant.outline,
                          onPressed: item.isAvailableForPurchase
                              ? onOpenDetail
                              : null,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: AnalogButton(
                          label: item.isAvailableForPurchase
                              ? 'Mua ngay (72h)'
                              : item.statusLabelVi,
                          onPressed: item.isAvailableForPurchase
                              ? onOpenDetail
                              : null,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MyListingRowCard extends StatelessWidget {
  const _MyListingRowCard({
    required this.item,
    required this.onTap,
    required this.onEdit,
  });

  final ListingSummary item;
  final VoidCallback onTap;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final badgeVariant = switch (item.status.toUpperCase()) {
      'ACTIVE' || 'PUBLISHED' => AnalogBadgeVariant.sage,
      'RESERVED' => AnalogBadgeVariant.amber,
      'SOLD' => AnalogBadgeVariant.terracotta,
      _ => AnalogBadgeVariant.neutral,
    };

    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    AnalogBadge(
                      label: item.statusLabelVi,
                      variant: badgeVariant,
                      compact: true,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      item.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${formatVnd(item.priceVnd)} · ${formatCategoryLabel(item.category)}',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.terracottaCta,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Chỉnh sửa tin',
                onPressed: onEdit,
                icon: const Icon(Icons.edit_outlined, size: 20),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CameraPlaceholder extends StatelessWidget {
  const _CameraPlaceholder();

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: Icon(
        Icons.camera_alt_outlined,
        size: 40,
        color: AnalogColors.inkMuted,
      ),
    );
  }
}
