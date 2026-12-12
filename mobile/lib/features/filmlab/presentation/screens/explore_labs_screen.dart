import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/utils/vn_locations.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../marketplace/presentation/controllers/marketplace_controllers.dart';
import '../../../notifications/presentation/controllers/notification_controller.dart';
import '../../../orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import '../../models/filmlab_models.dart';
import '../controllers/filmlab_controllers.dart';
import '../widgets/lab_compare_sheet.dart';

/// Màn hình Trang chủ & Khám phá Phòng Lab (`MOB-03`).
///
/// Thiết kế đồng bộ Stitch `63e477e169754d7eab5ef217d89e703a` (Warm Editorial Minimalism):
/// Header logo + chọn tỉnh/TP + chuông thông báo, thanh tìm kiếm nổi 3 ngữ cảnh + autocomplete,
/// chip lọc nhanh ngang, bản đồ sáng thu gọn 180px gắn pin giá Terracotta, danh sách Lab
/// kéo làm mới + cuộn vô hạn + so sánh 2–3 Lab.
class ExploreLabsScreen extends ConsumerStatefulWidget {
  const ExploreLabsScreen({super.key});

  @override
  ConsumerState<ExploreLabsScreen> createState() => _ExploreLabsScreenState();
}

class _ExploreLabsScreenState extends ConsumerState<ExploreLabsScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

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
      ref.read(labDiscoveryControllerProvider.notifier).loadMore();
    }
  }

  Future<void> _submitSearch(HomeSearchContext ctx, String raw) async {
    final query = raw.trim();
    final notifier = ref.read(labDiscoveryControllerProvider.notifier);
    switch (ctx) {
      case HomeSearchContext.labs:
        await notifier.setQuery(query);
      case HomeSearchContext.marketplace:
        if (query.isNotEmpty) {
          await ref
              .read(marketplaceFeedControllerProvider.notifier)
              .setQuery(query);
        }
        if (mounted) context.go(AppRoutes.marketplace);
      case HomeSearchContext.ai:
        if (mounted) {
          final target = query.isNotEmpty
              ? '${AppRoutes.aiAssistant}?q=${Uri.encodeQueryComponent(query)}'
              : AppRoutes.aiAssistant;
          context.go(target);
        }
    }
  }

  Future<void> _openProvincePicker(String? currentCode) async {
    final chosen = await showModalBottomSheet<String?>(
      context: context,
      builder: (sheetCtx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Chọn Tỉnh / Thành phố',
                  style: AnalogTheme.editorialStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 10),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Toàn quốc'),
                  trailing: currentCode == null
                      ? const Icon(
                          Icons.check_rounded,
                          color: AnalogColors.terracottaCta,
                        )
                      : null,
                  onTap: () => Navigator.of(sheetCtx).pop(''),
                ),
                const Divider(height: 1),
                for (final province in vnProvinces)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(province.name),
                    trailing: currentCode == province.code
                        ? const Icon(
                            Icons.check_rounded,
                            color: AnalogColors.terracottaCta,
                          )
                        : null,
                    onTap: () => Navigator.of(sheetCtx).pop(province.code),
                  ),
              ],
            ),
          ),
        );
      },
    );

    if (chosen == null || !mounted) return;
    await ref
        .read(labDiscoveryControllerProvider.notifier)
        .setProvince(chosen.isEmpty ? null : chosen);
  }

  void _toggleCompare(LabSearchHit lab) {
    final ok = ref
        .read(labDiscoveryControllerProvider.notifier)
        .toggleCompareLab(lab.labId);
    if (!ok && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Bạn chỉ có thể so sánh tối đa 3 Phòng Lab cùng lúc.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(labDiscoveryControllerProvider);
    final notifier = ref.read(labDiscoveryControllerProvider.notifier);
    final isAuth = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    final unreadNotifications = ref.watch(
      notificationControllerProvider.select((s) => s.unreadCount),
    );
    final tileProvider = ref.watch(mapTileProviderProvider);

    final matchedProvinces = vnProvinces.where(
      (p) => p.code == state.filter.provinceCode,
    );
    final provinceLabel = state.filter.provinceCode == null
        ? 'Toàn quốc'
        : (matchedProvinces.isNotEmpty
              ? matchedProvinces.first.shortName
              : getProvinceName(state.filter.provinceCode));

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      body: SafeArea(
        bottom: false,
        child: Stack(
          children: [
            RefreshIndicator(
              color: AnalogColors.terracottaCta,
              onRefresh: notifier.loadInitial,
              child: CustomScrollView(
                controller: _scrollCtrl,
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  // 1. Editorial Header (Logo + Province + Notification Bell)
                  SliverToBoxAdapter(
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(16, 12, 12, 10),
                      decoration: const BoxDecoration(
                        color: AnalogColors.canvas,
                        border: Border(
                          bottom: BorderSide(color: AnalogColors.border),
                        ),
                      ),
                      child: Row(
                        children: [
                          const AnalogLogo(iconSize: 22, fontSize: 19),
                          const Spacer(),
                          InkWell(
                            key: const Key('explore_province_picker_btn'),
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.pill,
                            ),
                            onTap: () =>
                                _openProvincePicker(state.filter.provinceCode),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 6,
                              ),
                              decoration: BoxDecoration(
                                color: AnalogColors.pill,
                                borderRadius: BorderRadius.circular(
                                  AnalogRadii.pill,
                                ),
                                border: Border.all(color: AnalogColors.border),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.location_on_outlined,
                                    size: 15,
                                    color: AnalogColors.terracottaCta,
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    provinceLabel,
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelMedium
                                        ?.copyWith(color: AnalogColors.ink),
                                  ),
                                  const SizedBox(width: 2),
                                  const Icon(
                                    Icons.keyboard_arrow_down_rounded,
                                    size: 16,
                                    color: AnalogColors.inkSecondary,
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(width: 4),
                          IconButton(
                            key: const Key('explore_notification_bell_btn'),
                            tooltip: 'Thông báo',
                            onPressed: () {
                              if (isAuth) {
                                context.push(AppRoutes.notifications);
                              } else {
                                context.push(AppRoutes.login);
                              }
                            },
                            icon: Stack(
                              clipBehavior: Clip.none,
                              children: [
                                const Icon(Icons.notifications_none_rounded),
                                if (unreadNotifications > 0)
                                  Positioned(
                                    right: -3,
                                    top: -3,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 5,
                                        vertical: 1,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AnalogColors.terracottaCta,
                                        borderRadius: BorderRadius.circular(
                                          AnalogRadii.pill,
                                        ),
                                      ),
                                      child: Text(
                                        unreadNotifications > 9
                                            ? '9+'
                                            : '$unreadNotifications',
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 10,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // 2. Editorial Greeting + Floating 3-Context Search Box + Autocomplete
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Tìm phòng Lab tráng phim chuẩn gu màu của bạn',
                            style: AnalogTheme.editorialStyle(
                              fontSize: 23,
                              fontWeight: FontWeight.w500,
                              height: 1.24,
                            ),
                          ),
                          const SizedBox(height: 12),
                          _FloatingContextSearchBox(
                            controller: _searchCtrl,
                            activeContext: state.searchContext,
                            suggestions: state.suggestions,
                            isAutocompleteLoading: state.isAutocompleteLoading,
                            onSelectContext: (ctx) {
                              notifier.setSearchContext(ctx);
                            },
                            onChanged: (value) {
                              notifier.fetchAutocomplete(value);
                              if (value.trim().isEmpty &&
                                  state.filter.query.isNotEmpty) {
                                notifier.setQuery('');
                              }
                            },
                            onSubmitted: (value) =>
                                _submitSearch(state.searchContext, value),
                            onTapSuggestion: (s) {
                              notifier.clearAutocomplete();
                              context.push(AppRoutes.labDetailPath(s.slug));
                            },
                            onClear: () {
                              _searchCtrl.clear();
                              notifier.setQuery('');
                            },
                          ),
                        ],
                      ),
                    ),
                  ),

                  // 3. Horizontal Quick Filter Chips
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.only(top: 14),
                      child: SizedBox(
                        height: 38,
                        child: ListView(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          children: [
                            _QuickFilterPill(
                              key: const Key('filter_chip_near_me'),
                              label: state.isLocatingGps
                                  ? 'Đang tìm...'
                                  : 'Gần tôi',
                              icon: Icons.my_location_rounded,
                              selected: state.filter.hasGpsLocation,
                              onTap: notifier.toggleNearMe,
                            ),
                            const SizedBox(width: 8),
                            _QuickFilterPill(
                              key: const Key('filter_chip_c41'),
                              label: 'C-41',
                              selected: state.filter.processes.contains('C41'),
                              onTap: () => notifier.toggleProcess('C41'),
                            ),
                            const SizedBox(width: 8),
                            _QuickFilterPill(
                              key: const Key('filter_chip_ecn2'),
                              label: 'ECN-2',
                              selected: state.filter.processes.contains('ECN2'),
                              onTap: () => notifier.toggleProcess('ECN2'),
                            ),
                            const SizedBox(width: 8),
                            _QuickFilterPill(
                              key: const Key('filter_chip_bw'),
                              label: 'Đen trắng',
                              selected: state.filter.processes.contains('BW'),
                              onTap: () => notifier.toggleProcess('BW'),
                            ),
                            const SizedBox(width: 8),
                            _QuickFilterPill(
                              key: const Key('filter_chip_noritsu'),
                              label: 'Noritsu',
                              selected: state.filter.scannerModels.contains(
                                'NORITSU',
                              ),
                              onTap: () => notifier.toggleScanner('NORITSU'),
                            ),
                            const SizedBox(width: 8),
                            _QuickFilterPill(
                              key: const Key('filter_chip_frontier'),
                              label: 'Frontier',
                              selected: state.filter.scannerModels.contains(
                                'FRONTIER',
                              ),
                              onTap: () => notifier.toggleScanner('FRONTIER'),
                            ),
                            const SizedBox(width: 8),
                            _QuickFilterPill(
                              key: const Key('filter_chip_printing'),
                              label: 'In ảnh',
                              selected: state.filter.printingOnly,
                              onTap: notifier.togglePrintingOnly,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                  if (state.gpsMessage != null)
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: AnalogColors.amberBg,
                            borderRadius: BorderRadius.circular(
                              AnalogRadii.control,
                            ),
                            border: Border.all(
                              color: AnalogColors.amber.withValues(alpha: 0.25),
                            ),
                          ),
                          child: Text(
                            state.gpsMessage!,
                            style: Theme.of(context).textTheme.bodySmall
                                ?.copyWith(color: AnalogColors.amber),
                          ),
                        ),
                      ),
                    ),

                  // 4. Compact Bright Map Preview Card (180px, Terracotta Price Pins)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                      child: _CompactLabMapCard(
                        labs: state.items,
                        selectedLabId: state.selectedMapLabId,
                        tileProvider: tileProvider,
                        onSelectPin: notifier.selectMapLab,
                        onOpenFullMap: () => context.push(AppRoutes.labMap),
                      ),
                    ),
                  ),

                  // 5. Section Header + Sort Picker
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 18, 16, 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Phòng Lab uy tín',
                                  style: AnalogTheme.editorialStyle(
                                    fontSize: 19,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                Text(
                                  '${state.totalElements} phòng Lab phù hợp · Tích chọn để so sánh',
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                          PopupMenuButton<LabSortBy>(
                            key: const Key('explore_sort_menu_btn'),
                            initialValue: state.filter.sortBy,
                            onSelected: notifier.setSortBy,
                            itemBuilder: (_) => [
                              for (final sort in LabSortBy.values)
                                PopupMenuItem(
                                  value: sort,
                                  child: Text(sort.label),
                                ),
                            ],
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 6,
                              ),
                              decoration: BoxDecoration(
                                color: AnalogColors.surface,
                                borderRadius: BorderRadius.circular(
                                  AnalogRadii.control,
                                ),
                                border: Border.all(color: AnalogColors.border),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.sort_rounded,
                                    size: 15,
                                    color: AnalogColors.inkSecondary,
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    state.filter.sortBy.label,
                                    style: Theme.of(
                                      context,
                                    ).textTheme.labelSmall?.copyWith(
                                      color: AnalogColors.ink,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // 6. Lab List / Loading / Error / Empty State
                  if (state.isLoading)
                    const SliverFillRemaining(
                      hasScrollBody: false,
                      child: Center(
                        child: CircularProgressIndicator(
                          color: AnalogColors.terracottaCta,
                        ),
                      ),
                    )
                  else if (state.errorMessage != null && state.items.isEmpty)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: ErrorRetryView(
                          message: state.errorMessage!,
                          onRetry: notifier.loadInitial,
                        ),
                      ),
                    )
                  else if (state.items.isEmpty)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: EmptyStateView(
                          icon: Icons.camera_roll_outlined,
                          title: 'Chưa tìm thấy Phòng Lab phù hợp',
                          description:
                              'Thử bỏ bớt bộ lọc quy trình hoặc mở rộng khu vực tỉnh/thành phố nhé.',
                          actionLabel: 'Đặt lại bộ lọc',
                          onAction: () {
                            _searchCtrl.clear();
                            notifier.resetFilters();
                          },
                        ),
                      ),
                    )
                  else ...[
                    SliverPadding(
                      padding: EdgeInsets.fromLTRB(
                        16,
                        0,
                        16,
                        state.compareLabIds.isNotEmpty ? 96 : 28,
                      ),
                      sliver: SliverList.separated(
                        itemCount:
                            state.items.length + (state.isLoadingMore ? 1 : 0),
                        separatorBuilder: (_, _) => const SizedBox(height: 14),
                        itemBuilder: (context, index) {
                          if (index >= state.items.length) {
                            return const Padding(
                              padding: EdgeInsets.symmetric(vertical: 16),
                              child: Center(
                                child: CircularProgressIndicator(
                                  strokeWidth: 2.2,
                                  color: AnalogColors.terracottaCta,
                                ),
                              ),
                            );
                          }
                          final lab = state.items[index];
                          final isCompared = state.compareLabIds.contains(
                            lab.labId,
                          );
                          return _LabDiscoveryCard(
                            lab: lab,
                            isCompared: isCompared,
                            onTapCard: () =>
                                context.push(AppRoutes.labDetailPath(lab.slug)),
                            onQuickBook: () => context.push(
                              AppRoutes.bookingWizardPath(lab.slug),
                            ),
                            onToggleCompare: () => _toggleCompare(lab),
                          );
                        },
                      ),
                    ),
                  ],
                ],
              ),
            ),

            // 7. Floating Compare Bar (2–3 Labs)
            if (state.compareLabIds.isNotEmpty)
              Positioned(
                left: 16,
                right: 16,
                bottom: 12,
                child: _CompareFloatingBar(
                  count: state.compareLabIds.length,
                  onClear: notifier.clearCompare,
                  onCompare: () {
                    final selected = state.compareLabs;
                    if (selected.length < 2) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Hãy chọn ít nhất 2 Phòng Lab để so sánh bảng giá và máy scan.',
                          ),
                        ),
                      );
                      return;
                    }
                    showLabCompareSheet(
                      context,
                      labs: selected,
                      onOpenDetail: (lab) =>
                          context.push(AppRoutes.labDetailPath(lab.slug)),
                      onQuickBook: (lab) =>
                          context.push(AppRoutes.bookingWizardPath(lab.slug)),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _FloatingContextSearchBox extends StatelessWidget {
  const _FloatingContextSearchBox({
    required this.controller,
    required this.activeContext,
    required this.suggestions,
    required this.isAutocompleteLoading,
    required this.onSelectContext,
    required this.onChanged,
    required this.onSubmitted,
    required this.onTapSuggestion,
    required this.onClear,
  });

  final TextEditingController controller;
  final HomeSearchContext activeContext;
  final List<LabAutocompleteSuggestion> suggestions;
  final bool isAutocompleteLoading;
  final ValueChanged<HomeSearchContext> onSelectContext;
  final ValueChanged<String> onChanged;
  final ValueChanged<String> onSubmitted;
  final ValueChanged<LabAutocompleteSuggestion> onTapSuggestion;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.borderStrong),
        boxShadow: AnalogColors.cardShadow,
      ),
      child: Column(
        children: [
          // 3 context segmented pills
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 8, 8, 4),
            child: Row(
              children: [
                for (final ctx in HomeSearchContext.values)
                  Expanded(
                    child: InkWell(
                      key: Key('search_ctx_${ctx.name}'),
                      borderRadius: BorderRadius.circular(AnalogRadii.control),
                      onTap: () => onSelectContext(ctx),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 140),
                        padding: const EdgeInsets.symmetric(vertical: 7),
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: ctx == activeContext
                              ? AnalogColors.terracottaSubtle
                              : Colors.transparent,
                          borderRadius: BorderRadius.circular(
                            AnalogRadii.control,
                          ),
                        ),
                        child: Text(
                          ctx.label,
                          style: Theme.of(context).textTheme.labelMedium
                              ?.copyWith(
                                color: ctx == activeContext
                                    ? AnalogColors.terracottaCta
                                    : AnalogColors.inkSecondary,
                                fontWeight: ctx == activeContext
                                    ? FontWeight.w600
                                    : FontWeight.w500,
                              ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const Divider(height: 1),
          TextField(
            key: const Key('explore_search_field'),
            controller: controller,
            textInputAction: TextInputAction.search,
            onChanged: onChanged,
            onSubmitted: onSubmitted,
            decoration: InputDecoration(
              hintText: activeContext.hintText,
              border: InputBorder.none,
              enabledBorder: InputBorder.none,
              focusedBorder: InputBorder.none,
              filled: false,
              prefixIcon: const Icon(
                Icons.search_rounded,
                size: 20,
                color: AnalogColors.inkSecondary,
              ),
              suffixIcon: controller.text.isNotEmpty
                  ? IconButton(
                      onPressed: onClear,
                      icon: const Icon(Icons.close_rounded, size: 18),
                    )
                  : IconButton(
                      key: const Key('explore_search_submit_btn'),
                      onPressed: () => onSubmitted(controller.text),
                      icon: const Icon(
                        Icons.arrow_forward_rounded,
                        size: 19,
                        color: AnalogColors.terracottaCta,
                      ),
                    ),
            ),
          ),
          if (isAutocompleteLoading)
            const LinearProgressIndicator(
              minHeight: 2,
              color: AnalogColors.terracottaCta,
              backgroundColor: AnalogColors.pill,
            ),
          if (suggestions.isNotEmpty) ...[
            const Divider(height: 1),
            ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: suggestions.length,
              separatorBuilder: (_, _) => const Divider(height: 1),
              itemBuilder: (context, idx) {
                final s = suggestions[idx];
                return ListTile(
                  key: Key('autocomplete_item_${s.labId}'),
                  dense: true,
                  leading: const Icon(
                    Icons.storefront_outlined,
                    size: 18,
                    color: AnalogColors.terracottaCta,
                  ),
                  title: Text(
                    s.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  subtitle: s.shortAddress != null
                      ? Text(
                          s.shortAddress!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        )
                      : null,
                  trailing: s.minPriceVnd != null
                      ? Text(
                          formatCompactVnd(s.minPriceVnd),
                          style: Theme.of(context).textTheme.labelMedium
                              ?.copyWith(
                                color: AnalogColors.terracottaCta,
                                fontWeight: FontWeight.w700,
                              ),
                        )
                      : null,
                  onTap: () => onTapSuggestion(s),
                );
              },
            ),
          ],
        ],
      ),
    );
  }
}

class _QuickFilterPill extends StatelessWidget {
  const _QuickFilterPill({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.icon,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AnalogColors.terracottaCta : AnalogColors.pill,
      borderRadius: BorderRadius.circular(AnalogRadii.pill),
      child: InkWell(
        borderRadius: BorderRadius.circular(AnalogRadii.pill),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AnalogRadii.pill),
            border: Border.all(
              color: selected ? AnalogColors.terracottaCta : AnalogColors.border,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(
                  icon,
                  size: 14,
                  color: selected ? Colors.white : AnalogColors.terracottaCta,
                ),
                const SizedBox(width: 5),
              ],
              Text(
                label,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: selected ? Colors.white : AnalogColors.ink,
                  fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CompactLabMapCard extends StatelessWidget {
  const _CompactLabMapCard({
    required this.labs,
    required this.selectedLabId,
    required this.tileProvider,
    required this.onSelectPin,
    required this.onOpenFullMap,
  });

  final List<LabSearchHit> labs;
  final String? selectedLabId;
  final TileProvider? tileProvider;
  final ValueChanged<String> onSelectPin;
  final VoidCallback onOpenFullMap;

  static const LatLng _saigonCenter = LatLng(10.7769, 106.7009);

  @override
  Widget build(BuildContext context) {
    final geoLabs = labs.where((l) => l.hasCoordinates).toList();
    final center = geoLabs.isNotEmpty
        ? LatLng(geoLabs.first.latitude!, geoLabs.first.longitude!)
        : _saigonCenter;

    return ClipRRect(
      borderRadius: BorderRadius.circular(AnalogRadii.card),
      child: Container(
        key: const Key('explore_compact_map_card'),
        height: 180,
        decoration: BoxDecoration(
          color: AnalogColors.surface,
          borderRadius: BorderRadius.circular(AnalogRadii.card),
          border: Border.all(color: AnalogColors.border),
        ),
        child: Stack(
          children: [
            FlutterMap(
              options: MapOptions(
                initialCenter: center,
                initialZoom: 12.6,
                interactionOptions: const InteractionOptions(
                  flags: InteractiveFlag.none,
                ),
              ),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.analoghub.mobile',
                  tileProvider: tileProvider,
                ),
                MarkerLayer(
                  markers: [
                    for (final lab in geoLabs.take(8))
                      Marker(
                        point: LatLng(lab.latitude!, lab.longitude!),
                        width: 64,
                        height: 30,
                        child: GestureDetector(
                          onTap: () {
                            onSelectPin(lab.labId);
                            onOpenFullMap();
                          },
                          child: Container(
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: selectedLabId == lab.labId
                                  ? AnalogColors.ink
                                  : AnalogColors.terracottaCta,
                              borderRadius: BorderRadius.circular(
                                AnalogRadii.pill,
                              ),
                              border: Border.all(
                                color: Colors.white,
                                width: 1.5,
                              ),
                              boxShadow: AnalogColors.cardShadow,
                            ),
                            child: Text(
                              formatCompactVnd(lab.minPriceVnd),
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ),
            Positioned(
              right: 12,
              bottom: 12,
              child: Material(
                color: AnalogColors.canvas,
                elevation: 3,
                borderRadius: BorderRadius.circular(AnalogRadii.pill),
                child: InkWell(
                  key: const Key('explore_open_full_map_btn'),
                  borderRadius: BorderRadius.circular(AnalogRadii.pill),
                  onTap: onOpenFullMap,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 13,
                      vertical: 8,
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.map_outlined,
                          size: 16,
                          color: AnalogColors.terracottaCta,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'Mở bản đồ',
                          style: Theme.of(context).textTheme.labelMedium
                              ?.copyWith(
                                color: AnalogColors.ink,
                                fontWeight: FontWeight.w600,
                              ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LabDiscoveryCard extends StatelessWidget {
  const _LabDiscoveryCard({
    required this.lab,
    required this.isCompared,
    required this.onTapCard,
    required this.onQuickBook,
    required this.onToggleCompare,
  });

  final LabSearchHit lab;
  final bool isCompared;
  final VoidCallback onTapCard;
  final VoidCallback onQuickBook;
  final VoidCallback onToggleCompare;

  @override
  Widget build(BuildContext context) {
    final scanners = lab.scannerModels
        .take(2)
        .map(formatScannerLabel)
        .join(' · ');

    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: BorderSide(
          color: isCompared ? AnalogColors.terracottaCta : AnalogColors.border,
          width: isCompared ? 1.5 : 1,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('lab_card_${lab.labId}'),
        onTap: onTapCard,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Cover image + status badge
            Stack(
              children: [
                AspectRatio(
                  aspectRatio: 16 / 9,
                  child: lab.coverImageUrl != null
                      ? CachedNetworkImage(
                          imageUrl: lab.coverImageUrl!,
                          fit: BoxFit.cover,
                          placeholder: (_, _) => Container(
                            color: AnalogColors.surface,
                            alignment: Alignment.center,
                            child: const Icon(
                              Icons.camera_roll_outlined,
                              color: AnalogColors.inkMuted,
                            ),
                          ),
                          errorWidget: (_, _, _) => Container(
                            color: AnalogColors.surface,
                            alignment: Alignment.center,
                            child: const Icon(
                              Icons.storefront_outlined,
                              size: 32,
                              color: AnalogColors.inkMuted,
                            ),
                          ),
                        )
                      : Container(
                          color: AnalogColors.surface,
                          alignment: Alignment.center,
                          child: const Icon(
                            Icons.storefront_outlined,
                            size: 32,
                            color: AnalogColors.inkMuted,
                          ),
                        ),
                ),
                Positioned(
                  top: 10,
                  left: 10,
                  child: AnalogBadge(
                    label: lab.isAcceptingOrders
                        ? 'Đang nhận phim'
                        : 'Tạm đầy lịch',
                    variant: lab.isAcceptingOrders
                        ? AnalogBadgeVariant.sage
                        : AnalogBadgeVariant.amber,
                    compact: true,
                  ),
                ),
                if (lab.estimatedTurnaroundHours != null)
                  Positioned(
                    top: 10,
                    right: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: AnalogColors.ink.withValues(alpha: 0.78),
                        borderRadius: BorderRadius.circular(AnalogRadii.pill),
                      ),
                      child: Text(
                        'Trả ảnh ${lab.estimatedTurnaroundHours}h',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
              ],
            ),

            Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(
                          lab.name,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: AnalogTheme.editorialStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.star_rounded,
                            size: 16,
                            color: AnalogColors.terracottaAccent,
                          ),
                          const SizedBox(width: 3),
                          Text(
                            lab.avgRating.toStringAsFixed(1),
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                          Text(
                            ' (${lab.reviewCount})',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      const Icon(
                        Icons.place_outlined,
                        size: 14,
                        color: AnalogColors.inkMuted,
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          lab.fullAddress,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                      if (lab.distanceKm != null) ...[
                        const SizedBox(width: 8),
                        Text(
                          '${lab.distanceKm!.toStringAsFixed(1)} km',
                          style: Theme.of(context).textTheme.labelSmall
                              ?.copyWith(
                                color: AnalogColors.terracottaCta,
                                fontWeight: FontWeight.w600,
                              ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final p in lab.supportedProcesses.take(3))
                        AnalogBadge(
                          label: formatProcessLabel(p),
                          variant: AnalogBadgeVariant.neutral,
                          compact: true,
                        ),
                      if (scanners.isNotEmpty)
                        AnalogBadge(
                          label: scanners,
                          variant: AnalogBadgeVariant.outline,
                          compact: true,
                        ),
                    ],
                  ),
                  const Divider(height: 22),
                  Row(
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Tráng & Scan từ',
                            style: Theme.of(context).textTheme.labelSmall,
                          ),
                          Text(
                            formatVnd(lab.minPriceVnd),
                            style: Theme.of(context).textTheme.titleMedium
                                ?.copyWith(
                                  color: AnalogColors.terracottaCta,
                                  fontWeight: FontWeight.w700,
                                  fontFeatures: const [
                                    FontFeature.tabularFigures(),
                                  ],
                                ),
                          ),
                        ],
                      ),
                      const Spacer(),
                      InkWell(
                        key: Key('compare_checkbox_${lab.labId}'),
                        borderRadius: BorderRadius.circular(
                          AnalogRadii.control,
                        ),
                        onTap: onToggleCompare,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 6,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                isCompared
                                    ? Icons.check_box_rounded
                                    : Icons.check_box_outline_blank_rounded,
                                size: 19,
                                color: isCompared
                                    ? AnalogColors.terracottaCta
                                    : AnalogColors.inkMuted,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                'So sánh',
                                style: Theme.of(context).textTheme.labelMedium
                                    ?.copyWith(
                                      color: isCompared
                                          ? AnalogColors.terracottaCta
                                          : AnalogColors.inkSecondary,
                                    ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      AnalogButton(
                        key: Key('quick_book_btn_${lab.labId}'),
                        label: 'Đặt lịch',
                        size: AnalogButtonSize.sm,
                        onPressed: onQuickBook,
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

class _CompareFloatingBar extends StatelessWidget {
  const _CompareFloatingBar({
    required this.count,
    required this.onClear,
    required this.onCompare,
  });

  final int count;
  final VoidCallback onClear;
  final VoidCallback onCompare;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('compare_floating_bar'),
      padding: const EdgeInsets.fromLTRB(14, 10, 12, 10),
      decoration: BoxDecoration(
        color: AnalogColors.ink,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        boxShadow: AnalogColors.cardShadow,
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'Đã chọn $count/3 Phòng Lab',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    color: Colors.white,
                  ),
                ),
                Text(
                  count < 2
                      ? 'Chọn thêm 1 Lab nữa để mở bảng so sánh'
                      : 'Sẵn sàng đối chiếu giá, máy quét & SLA',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Colors.white70,
                  ),
                ),
              ],
            ),
          ),
          TextButton(
            onPressed: onClear,
            style: TextButton.styleFrom(foregroundColor: Colors.white70),
            child: const Text('Xóa'),
          ),
          const SizedBox(width: 4),
          AnalogButton(
            key: const Key('open_compare_sheet_btn'),
            label: 'So sánh ($count)',
            size: AnalogButtonSize.sm,
            onPressed: onCompare,
          ),
        ],
      ),
    );
  }
}
