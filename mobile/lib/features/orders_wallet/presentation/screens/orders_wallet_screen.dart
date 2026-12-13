import 'dart:async';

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
import '../../../notifications/presentation/controllers/notification_controller.dart';
import '../../models/orders_wallet_formatters.dart';
import '../../models/orders_wallet_models.dart';
import '../controllers/orders_wallet_controllers.dart';
import '../widgets/darkroom_timeline_card.dart';
import '../widgets/dropoff_qr_card.dart';
import '../widgets/orders_action_sheets.dart';
import '../widgets/wallet_summary_card.dart';
import 'vnpay_webview_screen.dart';

/// Màn Đơn hàng & Ví AnalogHub (3 tab: `Đơn Lab` / `Đơn Chợ` / `Ví`)
/// khớp thiết kế Stitch `7da26fa3aab64966ab629ec3b2d15c3f`.
class OrdersWalletScreen extends ConsumerStatefulWidget {
  const OrdersWalletScreen({
    super.key,
    this.initialTab = OrdersWalletTab.lab,
  });

  final OrdersWalletTab initialTab;

  @override
  ConsumerState<OrdersWalletScreen> createState() => _OrdersWalletScreenState();
}

class _OrdersWalletScreenState extends ConsumerState<OrdersWalletScreen> {
  late OrdersWalletTab _activeTab;
  final TextEditingController _searchController = TextEditingController();
  final FocusNode _searchFocusNode = FocusNode();
  bool _showSearchBar = false;
  Timer? _countdownTicker;

  @override
  void initState() {
    super.initState();
    _activeTab = widget.initialTab;
    _countdownTicker = Timer.periodic(const Duration(minutes: 1), (_) {
      if (mounted && _activeTab == OrdersWalletTab.market) {
        setState(() {});
      }
    });
  }

  @override
  void didUpdateWidget(covariant OrdersWalletScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialTab != widget.initialTab) {
      _activeTab = widget.initialTab;
    }
  }

  @override
  void dispose() {
    _countdownTicker?.cancel();
    _searchController.dispose();
    _searchFocusNode.dispose();
    super.dispose();
  }

  void _switchTab(OrdersWalletTab tab) {
    if (_activeTab == tab) return;
    setState(() => _activeTab = tab);
  }

  void _toggleSearch() {
    setState(() {
      _showSearchBar = !_showSearchBar;
      if (!_showSearchBar) {
        _searchController.clear();
        ref.read(labOrdersControllerProvider.notifier).setSearchQuery('');
        ref.read(marketOrdersControllerProvider.notifier).setSearchQuery('');
      }
    });
    if (_showSearchBar) {
      Future.microtask(() => _searchFocusNode.requestFocus());
    }
  }

  void _onSearchChanged(String value) {
    ref.read(labOrdersControllerProvider.notifier).setSearchQuery(value);
    ref.read(marketOrdersControllerProvider.notifier).setSearchQuery(value);
  }

  Future<void> _handleWalletTopup() async {
    final amount = await showWalletTopupSheet(context);
    if (amount == null || !mounted) return;

    try {
      final checkout = await ref
          .read(walletControllerProvider.notifier)
          .initiateWalletTopup(amount);
      if (!mounted) return;

      final url = checkout.checkoutUrl;
      if (url == null || url.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Không nhận được đường dẫn nạp tiền VNPay.'),
          ),
        );
        return;
      }

      final result = await Navigator.of(context).push<VnpayPaymentResult>(
        MaterialPageRoute(
          builder: (_) => VnpayWebViewScreen(
            checkoutUrl: url,
            txnCode: checkout.txnCode,
            amountVnd: checkout.amountVnd,
            title: 'Nạp tiền vào Ví AnalogHub',
          ),
        ),
      );
      if (!mounted) return;
      await ref.read(walletControllerProvider.notifier).load();
      if (mounted && result != null) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(result.message)));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _handleWalletWithdraw() async {
    final wallet = ref.read(walletControllerProvider).summary;
    final available = wallet?.availableBalanceVnd ?? 0;

    await showPayoutRequestSheet(
      context,
      availableBalanceVnd: available,
      onSubmit: ({
        required amountVnd,
        required bankCode,
        required bankAccountNo,
        required bankAccountName,
      }) async {
        await ref.read(walletControllerProvider.notifier).requestPayout(
              amountVnd: amountVnd,
              bankCode: bankCode,
              bankAccountNo: bankAccountNo,
              bankAccountName: bankAccountName,
            );
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Đã gửi yêu cầu rút tiền về ngân hàng. Hệ thống đang đối soát.',
              ),
            ),
          );
        }
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(authSessionProvider);
    final unreadCount = ref.watch(
      notificationControllerProvider.select((s) => s.unreadCount),
    );

    if (!session.isAuthenticated) {
      return Scaffold(
        appBar: AppBar(title: const Text('Đơn hàng & Ví')),
        body: EmptyStateView(
          icon: Icons.receipt_long_outlined,
          title: 'Đăng nhập để quản lý đơn & ví',
          description:
              'Theo dõi tiến độ tráng phim 6 bước, mã QR gửi phim, đơn Chợ 72h và số dư Ví AnalogHub.',
          actionLabel: 'Đăng nhập',
          onAction: () => context.go(AppRoutes.login),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AnalogColors.surface,
      body: Column(
        children: [
          _StickyStitchHeader(
            activeTab: _activeTab,
            unreadCount: unreadCount,
            showSearchToggle: _activeTab != OrdersWalletTab.wallet,
            onTabSelected: _switchTab,
            onToggleSearch: _toggleSearch,
            onOpenNotifications: () => context.push(AppRoutes.notifications),
          ),
          Expanded(
            child: switch (_activeTab) {
              OrdersWalletTab.lab => _buildLabOrdersTab(),
              OrdersWalletTab.market => _buildMarketOrdersTab(),
              OrdersWalletTab.wallet => _buildWalletTab(),
            },
          ),
        ],
      ),
    );
  }

  Widget _buildSearchAndFilterHeader({
    required OrderStatusFilter activeFilter,
    required ValueChanged<OrderStatusFilter> onFilterSelected,
    required String searchHint,
    Widget? topAccessory,
  }) {
    const filters = [
      (filter: OrderStatusFilter.all, label: 'Tất cả'),
      (filter: OrderStatusFilter.pendingPayment, label: 'Chờ thanh toán'),
      (filter: OrderStatusFilter.processing, label: 'Đang xử lý'),
      (filter: OrderStatusFilter.completed, label: 'Hoàn thành'),
      (filter: OrderStatusFilter.cancelled, label: 'Đã hủy'),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (topAccessory != null) ...[topAccessory, const SizedBox(height: 10)],
        TextField(
          key: const Key('orders_search_field'),
          controller: _searchController,
          focusNode: _searchFocusNode,
          onChanged: (value) {
            _onSearchChanged(value);
            setState(() {});
          },
          decoration: InputDecoration(
            hintText: searchHint,
            prefixIcon: const Icon(Icons.search_rounded, size: 20),
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 14,
              vertical: 10,
            ),
            suffixIcon: _searchController.text.isNotEmpty
                ? IconButton(
                    onPressed: () {
                      _searchController.clear();
                      _onSearchChanged('');
                      setState(() {});
                    },
                    icon: const Icon(Icons.close_rounded, size: 18),
                  )
                : null,
          ),
        ),
        const SizedBox(height: 10),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final item in filters) ...[
                ChoiceChip(
                  key: Key('filter_chip_${item.filter.name}'),
                  label: Text(item.label),
                  selected: activeFilter == item.filter,
                  onSelected: (_) => onFilterSelected(item.filter),
                ),
                const SizedBox(width: 8),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildLabOrdersTab() {
    final state = ref.watch(labOrdersControllerProvider);
    final walletState = ref.watch(walletControllerProvider);
    final filtered = state.filteredOrders;

    if (state.isLoading && state.orders.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
      );
    }

    if (state.errorMessage != null && state.orders.isEmpty) {
      return ErrorRetryView(
        message: state.errorMessage!,
        onRetry: () => ref.read(labOrdersControllerProvider.notifier).load(),
      );
    }

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: () async {
        await Future.wait([
          ref.read(labOrdersControllerProvider.notifier).load(),
          ref.read(walletControllerProvider.notifier).load(),
        ]);
      },
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
        children: [
          _buildSearchAndFilterHeader(
            activeFilter: state.statusFilter,
            onFilterSelected: (f) => ref
                .read(labOrdersControllerProvider.notifier)
                .setStatusFilter(f),
            searchHint: 'Tìm mã đơn LAB-..., tên Phòng Lab...',
          ),
          const SizedBox(height: 14),
          if (filtered.isEmpty)
            EmptyStateView(
              icon: Icons.camera_roll_outlined,
              title: state.orders.isEmpty
                  ? 'Chưa có đơn tráng phim nào'
                  : 'Không tìm thấy đơn phù hợp',
              description: state.orders.isEmpty
                  ? 'Đặt lịch tráng & scan cuộn phim tại Phòng Lab gần bạn để theo dõi 6 bước buồng tối tại đây.'
                  : 'Thử thay đổi từ khóa tìm kiếm hoặc chọn bộ lọc trạng thái khác.',
            )
          else ...[
            for (int i = 0; i < filtered.length; i++) ...[
              if (i == 0 &&
                  resolveDarkroomStageIndex(
                        filtered[i].status,
                        filtered[i].rolls,
                      ) >
                      0 &&
                  filtered[i].status.toUpperCase() != 'COMPLETED')
                _FeaturedActiveLabOrderCard(
                  order: filtered[i],
                  onOpenDetail: () =>
                      context.push(AppRoutes.labOrderDetailPath(filtered[i].id)),
                  onOpenArchive: () => context.go(AppRoutes.archive),
                )
              else
                _LabOrderCard(
                  order: filtered[i],
                  onTap: () =>
                      context.push(AppRoutes.labOrderDetailPath(filtered[i].id)),
                ),
              const SizedBox(height: 12),
            ],
          ],
          const SizedBox(height: 6),
          // Khớp Stitch: Thẻ Ví AnalogHub thu gọn dưới danh sách Đơn Lab
          WalletSummaryCard(
            wallet: walletState.summary,
            isLoading: walletState.isLoading,
            onTopup: _handleWalletTopup,
            onWithdraw: _handleWalletWithdraw,
            onViewDetails: () => _switchTab(OrdersWalletTab.wallet),
          ),
        ],
      ),
    );
  }

  Widget _buildMarketOrdersTab() {
    final state = ref.watch(marketOrdersControllerProvider);
    final controller = ref.read(marketOrdersControllerProvider.notifier);
    final filtered = state.filteredOrders;

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: () => controller.load(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
        children: [
          _buildSearchAndFilterHeader(
            activeFilter: state.statusFilter,
            onFilterSelected: controller.setStatusFilter,
            searchHint: 'Tìm mã đơn Chợ MKT-..., tên thiết bị...',
            topAccessory: Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: AnalogColors.pill,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AnalogColors.border),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: _SegmentedPillButton(
                      key: const Key('market_role_buyer_btn'),
                      label: 'Người mua (72h Escrow)',
                      selected: state.role == MarketOrderRole.buyer,
                      onTap: () => controller.setRole(MarketOrderRole.buyer),
                    ),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: _SegmentedPillButton(
                      key: const Key('market_role_seller_btn'),
                      label: 'Người bán',
                      selected: state.role == MarketOrderRole.seller,
                      onTap: () => controller.setRole(MarketOrderRole.seller),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          if (state.isLoading && state.orders.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(
                child: CircularProgressIndicator(
                  color: AnalogColors.terracottaCta,
                ),
              ),
            )
          else if (state.errorMessage != null && state.orders.isEmpty)
            ErrorRetryView(
              message: state.errorMessage!,
              onRetry: () => controller.load(),
            )
          else if (filtered.isEmpty)
            EmptyStateView(
              icon: Icons.storefront_outlined,
              title: state.orders.isEmpty
                  ? (state.role == MarketOrderRole.buyer
                        ? 'Bạn chưa có đơn mua máy nào'
                        : 'Chưa có đơn bán thiết bị nào')
                  : 'Không tìm thấy đơn phù hợp',
              description: state.role == MarketOrderRole.buyer
                  ? 'Các giao dịch mua máy ảnh phim được bảo vệ 72 giờ kiểm tra sẽ hiển thị tại đây.'
                  : 'Khi có người mua đặt máy của bạn qua Escrow 72h, bạn có thể xác nhận đóng gói & giao hàng tại đây.',
            )
          else
            for (final order in filtered) ...[
              _MarketOrderCard(
                order: order,
                role: state.role,
                onTap: () =>
                    context.push(AppRoutes.marketOrderDetailPath(order.id)),
                onConfirmReceived: () async {
                  final confirmed = await showDialog<bool>(
                    context: context,
                    builder: (dialogContext) => AlertDialog(
                      title: const Text('Xác nhận hài lòng thiết bị?'),
                      content: const Text(
                        'Hệ thống sẽ hoàn tất đơn hàng và giải ngân tiền bán máy cho người bán. Thao tác này không thể hoàn tác.',
                      ),
                      actions: [
                        TextButton(
                          onPressed: () =>
                              Navigator.of(dialogContext).pop(false),
                          child: const Text('Kiểm tra thêm'),
                        ),
                        ElevatedButton(
                          key: const Key('confirm_escrow_release_dialog_btn'),
                          onPressed: () =>
                              Navigator.of(dialogContext).pop(true),
                          child: const Text('Xác nhận giải ngân'),
                        ),
                      ],
                    ),
                  );
                  if (confirmed != true || !mounted) return;
                  try {
                    await controller.confirmReceived(order.id);
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Đã xác nhận hài lòng thiết bị và giải ngân Escrow cho người bán.',
                          ),
                        ),
                      );
                    }
                  } catch (error) {
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text(parseApiError(error))),
                      );
                    }
                  }
                },
                onSellerShip: () => showShipMarketOrderSheet(
                  context,
                  orderCode: order.orderCode,
                  onSubmit: (pickupAddressId, photoKeys, note) async {
                    await controller.shipOrder(
                      orderId: order.id,
                      pickupAddressId: pickupAddressId,
                      packagingVideoOrPhotoKeys: photoKeys,
                      sellerPickupNote: note,
                    );
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Đã xác nhận giao hàng và tạo vận đơn thành công.',
                          ),
                        ),
                      );
                    }
                  },
                ),
                onReviewSeller: () => showSellerReviewSheet(
                  context,
                  sellerName: order.counterpartyName,
                  onSubmit: (rating, itemAsDescribed, comment) async {
                    await controller.submitSellerReview(
                      orderId: order.id,
                      rating: rating,
                      itemAsDescribed: itemAsDescribed,
                      comment: comment,
                    );
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Cảm ơn bạn đã đánh giá người bán!'),
                        ),
                      );
                    }
                  },
                ),
                onOpenDispute: () => showOpenDisputeSheet(
                  context,
                  orderCode: order.orderCode,
                  isLabOrder: false,
                  maxRefundVnd: order.totalPayableVnd,
                  onSubmit: (reason, description, refundAmount) async {
                    await controller.openDispute(
                      orderId: order.id,
                      reasonCategory: reason,
                      claimDescription: description,
                      requestedRefundAmountVnd: refundAmount,
                    );
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Đã gửi khiếu nại và tạm giữ tiền Escrow an toàn.',
                          ),
                        ),
                      );
                    }
                  },
                ),
              ),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }

  Widget _buildWalletTab() {
    final state = ref.watch(walletControllerProvider);
    final controller = ref.read(walletControllerProvider.notifier);

    if (state.isLoading && state.summary == null) {
      return const Center(
        child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
      );
    }

    if (state.errorMessage != null && state.summary == null) {
      return ErrorRetryView(
        message: state.errorMessage!,
        onRetry: () => controller.load(),
      );
    }

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: () => controller.load(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
        children: [
          WalletSummaryCard(
            wallet: state.summary,
            isLoading: state.isLoading,
            onTopup: _handleWalletTopup,
            onWithdraw: _handleWalletWithdraw,
          ),
          const SizedBox(height: 16),

          // 2 tab lịch sử: Biến động số dư & Lệnh rút tiền
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: AnalogColors.pill,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AnalogColors.border),
            ),
            child: Row(
              children: [
                Expanded(
                  child: _SegmentedPillButton(
                    key: const Key('wallet_tab_ledger'),
                    label: 'Biến động số dư',
                    selected: state.activeHistoryTab == WalletHistoryTab.ledger,
                    onTap: () =>
                        controller.setActiveHistoryTab(WalletHistoryTab.ledger),
                  ),
                ),
                const SizedBox(width: 4),
                Expanded(
                  child: _SegmentedPillButton(
                    key: const Key('wallet_tab_payouts'),
                    label: 'Lệnh rút tiền',
                    selected: state.activeHistoryTab == WalletHistoryTab.payouts,
                    onTap: () => controller.setActiveHistoryTab(
                      WalletHistoryTab.payouts,
                    ),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          if (state.activeHistoryTab == WalletHistoryTab.ledger) ...[
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  ChoiceChip(
                    label: const Text('Tất cả'),
                    selected: state.ledgerDirectionFilter == null,
                    onSelected: (_) => controller.setLedgerDirectionFilter(null),
                  ),
                  const SizedBox(width: 8),
                  ChoiceChip(
                    label: const Text('Tiền vào (+)'),
                    selected: state.ledgerDirectionFilter == 'CREDIT',
                    onSelected: (_) =>
                        controller.setLedgerDirectionFilter('CREDIT'),
                  ),
                  const SizedBox(width: 8),
                  ChoiceChip(
                    label: const Text('Tiền ra (-)'),
                    selected: state.ledgerDirectionFilter == 'DEBIT',
                    onSelected: (_) =>
                        controller.setLedgerDirectionFilter('DEBIT'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            if (state.ledgerItems.isEmpty)
              const EmptyStateView(
                icon: Icons.receipt_long_outlined,
                title: 'Chưa có biến động số dư',
                description:
                    'Tiền bán máy Escrow, hoàn phí cuộn phim trắng và lệnh rút tiền sẽ được ghi nhận minh bạch tại đây.',
              )
            else ...[
              Container(
                decoration: BoxDecoration(
                  color: AnalogColors.canvas,
                  borderRadius: BorderRadius.circular(AnalogRadii.card),
                  border: Border.all(color: AnalogColors.border),
                ),
                child: Column(
                  children: [
                    for (int i = 0; i < state.ledgerItems.length; i++) ...[
                      _LedgerItemRow(entry: state.ledgerItems[i]),
                      if (i < state.ledgerItems.length - 1)
                        const Divider(height: 1),
                    ],
                  ],
                ),
              ),
              if (state.ledgerHasNext) ...[
                const SizedBox(height: 10),
                AnalogButton(
                  label: 'Tải thêm biến động',
                  variant: AnalogButtonVariant.outline,
                  isLoading: state.isLoadingMore,
                  onPressed: state.isLoadingMore
                      ? null
                      : () => controller.loadMoreLedger(),
                ),
              ],
            ],
          ] else ...[
            if (state.payouts.isEmpty)
              const EmptyStateView(
                icon: Icons.account_balance_outlined,
                title: 'Chưa có lệnh rút tiền nào',
                description:
                    'Bạn có thể rút số dư khả dụng về tài khoản ngân hàng Việt Nam bất cứ lúc nào (tối thiểu 100.000 ₫).',
              )
            else ...[
              for (final payout in state.payouts) ...[
                _PayoutCard(payout: payout),
                const SizedBox(height: 10),
              ],
              if (state.payoutsHasNext) ...[
                const SizedBox(height: 4),
                AnalogButton(
                  label: 'Tải thêm lệnh rút tiền',
                  variant: AnalogButtonVariant.outline,
                  isLoading: state.isLoadingMore,
                  onPressed: state.isLoadingMore
                      ? null
                      : () => controller.loadMorePayouts(),
                ),
              ],
            ],
          ],
        ],
      ),
    );
  }
}

class _StickyStitchHeader extends StatelessWidget {
  const _StickyStitchHeader({
    required this.activeTab,
    required this.unreadCount,
    required this.showSearchToggle,
    required this.onTabSelected,
    required this.onToggleSearch,
    required this.onOpenNotifications,
  });

  final OrdersWalletTab activeTab;
  final int unreadCount;
  final bool showSearchToggle;
  final ValueChanged<OrdersWalletTab> onTabSelected;
  final VoidCallback onToggleSearch;
  final VoidCallback onOpenNotifications;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AnalogColors.canvas,
        boxShadow: [
          BoxShadow(
            color: Color(0x0A000000),
            blurRadius: 12,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: SafeArea(
        bottom: false,
        child: Column(
          children: [
            SizedBox(
              height: 58,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Row(
                  children: [
                    if (Navigator.of(context).canPop())
                      IconButton(
                        tooltip: 'Quay lại',
                        onPressed: () => Navigator.of(context).maybePop(),
                        icon: const Icon(Icons.arrow_back_rounded),
                      )
                    else
                      const SizedBox(width: 4),
                    Container(
                      width: 32,
                      height: 32,
                      decoration: BoxDecoration(
                        color: AnalogColors.terracottaFixed.withValues(
                          alpha: 0.7,
                        ),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.camera_outlined,
                        size: 18,
                        color: AnalogColors.terracottaCta,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        'Đơn hàng & Ví',
                        style: AnalogTheme.editorialStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    if (showSearchToggle)
                      IconButton(
                        tooltip: 'Tìm kiếm mã đơn',
                        onPressed: onToggleSearch,
                        icon: const Icon(Icons.search_rounded),
                      ),
                    IconButton(
                      tooltip: 'Thông báo',
                      onPressed: onOpenNotifications,
                      icon: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          const Icon(Icons.notifications_none_rounded),
                          if (unreadCount > 0)
                            Positioned(
                              right: -1,
                              top: -1,
                              child: Container(
                                width: 8,
                                height: 8,
                                decoration: const BoxDecoration(
                                  color: AnalogColors.terracottaCta,
                                  shape: BoxShape.circle,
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
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 2, 16, 12),
              child: Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: AnalogColors.pill,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: _SegmentedPillButton(
                        key: const Key('orders_tab_lab'),
                        label: 'Đơn Lab',
                        selected: activeTab == OrdersWalletTab.lab,
                        onTap: () => onTabSelected(OrdersWalletTab.lab),
                      ),
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: _SegmentedPillButton(
                        key: const Key('orders_tab_market'),
                        label: 'Đơn Chợ',
                        selected: activeTab == OrdersWalletTab.market,
                        onTap: () => onTabSelected(OrdersWalletTab.market),
                      ),
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: _SegmentedPillButton(
                        key: const Key('orders_tab_wallet'),
                        label: 'Ví',
                        selected: activeTab == OrdersWalletTab.wallet,
                        onTap: () => onTabSelected(OrdersWalletTab.wallet),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SegmentedPillButton extends StatelessWidget {
  const _SegmentedPillButton({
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
    return Material(
      color: selected ? AnalogColors.canvas : Colors.transparent,
      borderRadius: BorderRadius.circular(8),
      elevation: selected ? 0.5 : 0,
      shadowColor: const Color(0x14000000),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 8),
          child: Text(
            label,
            textAlign: TextAlign.center,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: selected
                  ? AnalogColors.terracottaCta
                  : AnalogColors.inkSecondary,
              fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            ),
          ),
        ),
      ),
    );
  }
}

/// Thẻ Đơn Lab đang xử lý nổi bật ở đầu danh sách (khớp layout Stitch).
class _FeaturedActiveLabOrderCard extends StatelessWidget {
  const _FeaturedActiveLabOrderCard({
    required this.order,
    required this.onOpenDetail,
    required this.onOpenArchive,
  });

  final LabOrder order;
  final VoidCallback onOpenDetail;
  final VoidCallback onOpenArchive;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('lab_order_card_${order.id}'),
        onTap: onOpenDetail,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '#${order.orderCode} · ${order.labName ?? "Phòng Lab đối tác"}',
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: AnalogColors.inkSecondary,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          order.summaryTitle,
                          style: AnalogTheme.editorialStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  AnalogBadge(
                    label: formatLabOrderStatusLabel(order.status),
                    variant: badgeVariantForOrderStatus(order.status),
                    compact: true,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              DarkroomTimelineCard(order: order, compact: true),
              const SizedBox(height: 12),
              DropoffQrCard(order: order),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 8,
                ),
                decoration: BoxDecoration(
                  color: AnalogColors.sageBg,
                  borderRadius: BorderRadius.circular(AnalogRadii.control),
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.verified_user_rounded,
                      size: 16,
                      color: AnalogColors.sage,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        'Bảo chứng hoàn 100% phí scan phim trắng',
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: AnalogColors.sage,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: AnalogButton(
                      label: 'Chi tiết & Theo dõi',
                      variant: AnalogButtonVariant.outline,
                      onPressed: onOpenDetail,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: AnalogButton(
                      label: 'Mở Kho ảnh số',
                      leadingIcon: Icons.photo_library_outlined,
                      onPressed: onOpenArchive,
                    ),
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

class _LabOrderCard extends StatelessWidget {
  const _LabOrderCard({required this.order, required this.onTap});

  final LabOrder order;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('lab_order_card_${order.id}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '#${order.orderCode} · ${order.labName ?? "Phòng Lab đối tác"}',
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: AnalogColors.inkSecondary,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          order.summaryTitle,
                          style: AnalogTheme.editorialStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  AnalogBadge(
                    label: formatLabOrderStatusLabel(order.status),
                    variant: badgeVariantForOrderStatus(order.status),
                    compact: true,
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Text(
                    '${order.totalRolls} cuộn · ${formatShortTimeDateVi(order.createdAt)}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const Spacer(),
                  Text(
                    formatVnd(order.totalAmountVnd),
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      color: AnalogColors.terracottaCta,
                      fontWeight: FontWeight.w700,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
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

class _MarketOrderCard extends StatelessWidget {
  const _MarketOrderCard({
    required this.order,
    required this.role,
    required this.onTap,
    required this.onConfirmReceived,
    required this.onSellerShip,
    required this.onReviewSeller,
    required this.onOpenDispute,
  });

  final MarketOrderSummary order;
  final MarketOrderRole role;
  final VoidCallback onTap;
  final VoidCallback onConfirmReceived;
  final VoidCallback onSellerShip;
  final VoidCallback onReviewSeller;
  final VoidCallback onOpenDispute;

  @override
  Widget build(BuildContext context) {
    final upper = order.status.toUpperCase();
    final isBuyer = role == MarketOrderRole.buyer;
    final isInspecting = canBuyerConfirmMarketOrder(order.status);
    final allowDispute =
        upper == 'SHIPPED' ||
        upper == 'DELIVERED_INSPECTING' ||
        upper == 'DELIVERED';

    return Material(
      color: AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: const BorderSide(color: AnalogColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('market_order_card_${order.id}'),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      '#${order.orderCode}',
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: AnalogColors.ink,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  AnalogBadge(
                    label: formatMarketOrderStatusLabel(order.status),
                    variant: badgeVariantForOrderStatus(order.status),
                    compact: true,
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
                    child: SizedBox(
                      width: 58,
                      height: 58,
                      child: order.primaryItemThumbnailUrl != null
                          ? CachedNetworkImage(
                              imageUrl: order.primaryItemThumbnailUrl!,
                              fit: BoxFit.cover,
                              errorWidget: (_, _, _) => const ColoredBox(
                                color: AnalogColors.pill,
                                child: Icon(
                                  Icons.camera_alt_outlined,
                                  color: AnalogColors.inkMuted,
                                ),
                              ),
                            )
                          : const ColoredBox(
                              color: AnalogColors.pill,
                              child: Icon(
                                Icons.camera_alt_outlined,
                                color: AnalogColors.inkMuted,
                              ),
                            ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          order.primaryItemTitle,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                        const SizedBox(height: 3),
                        Text(
                          '${isBuyer ? "Người bán" : "Người mua"}: ${order.counterpartyName}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        const SizedBox(height: 3),
                        Text(
                          formatVnd(order.totalPayableVnd),
                          style: Theme.of(context).textTheme.titleSmall?.copyWith(
                            color: AnalogColors.terracottaCta,
                            fontWeight: FontWeight.w700,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              if (isInspecting) ...[
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: AnalogColors.amberBg,
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.timer_outlined,
                        size: 16,
                        color: AnalogColors.amber,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          formatCountdown72h(order.inspectionDeadlineAt),
                          style: Theme.of(context).textTheme.labelSmall
                              ?.copyWith(
                                color: AnalogColors.amber,
                                fontWeight: FontWeight.w600,
                              ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              if (isBuyer && isInspecting) ...[
                const SizedBox(height: 12),
                AnalogButton(
                  key: Key('confirm_received_btn_${order.id}'),
                  label: 'Đã kiểm tra máy, hài lòng',
                  leadingIcon: Icons.check_circle_outline_rounded,
                  fullWidth: true,
                  onPressed: onConfirmReceived,
                ),
              ],
              if (!isBuyer && canSellerShipMarketOrder(order.status)) ...[
                const SizedBox(height: 12),
                AnalogButton(
                  key: Key('seller_ship_btn_${order.id}'),
                  label: 'Xác nhận giao hàng',
                  leadingIcon: Icons.local_shipping_outlined,
                  fullWidth: true,
                  onPressed: onSellerShip,
                ),
              ],
              if (isBuyer && upper == 'COMPLETED') ...[
                const SizedBox(height: 10),
                AnalogButton(
                  key: Key('review_seller_btn_${order.id}'),
                  label: 'Đánh giá người bán',
                  variant: AnalogButtonVariant.secondary,
                  leadingIcon: Icons.star_outline_rounded,
                  fullWidth: true,
                  onPressed: onReviewSeller,
                ),
              ],
              if (isBuyer && allowDispute) ...[
                const SizedBox(height: 8),
                AnalogButton(
                  key: Key('dispute_market_btn_${order.id}'),
                  label: 'Mở khiếu nại',
                  variant: AnalogButtonVariant.outline,
                  leadingIcon: Icons.report_problem_outlined,
                  fullWidth: true,
                  onPressed: onOpenDispute,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _LedgerItemRow extends StatelessWidget {
  const _LedgerItemRow({required this.entry});

  final WalletLedgerEntry entry;

  @override
  Widget build(BuildContext context) {
    final isCredit = entry.isCredit;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: isCredit ? AnalogColors.sageBg : AnalogColors.amberBg,
              shape: BoxShape.circle,
            ),
            child: Icon(
              isCredit
                  ? Icons.arrow_downward_rounded
                  : Icons.arrow_upward_rounded,
              size: 17,
              color: isCredit ? AnalogColors.sage : AnalogColors.amber,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  formatWalletEntryLabel(entry.entryType),
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '${formatDateTimeVi(entry.createdAt)} · Số dư sau: ${formatVnd(entry.balanceAfterVnd)}',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Text(
            '${isCredit ? '+' : '-'}${formatVnd(entry.amountVnd)}',
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              color: isCredit ? AnalogColors.sage : AnalogColors.ink,
              fontWeight: FontWeight.w600,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}

class _PayoutCard extends StatelessWidget {
  const _PayoutCard({required this.payout});

  final PayoutItem payout;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  formatVnd(payout.amountVnd),
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
              ),
              AnalogBadge(
                label: formatPayoutStatusLabel(payout.status),
                variant: payoutStatusVariant(payout.status),
                compact: true,
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            '${payout.bankCode} · ${payout.bankAccountNo} · ${payout.bankAccountName}',
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: AnalogColors.ink,
              fontWeight: FontWeight.w500,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Tạo lúc: ${formatDateTimeVi(payout.createdAt)}'
            '${payout.bankTransferRef != null ? ' · Mã GD: ${payout.bankTransferRef}' : ''}',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      ),
    );
  }
}
