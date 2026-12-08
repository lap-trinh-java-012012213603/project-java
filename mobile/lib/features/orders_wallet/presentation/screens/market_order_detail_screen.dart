import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/orders_wallet_formatters.dart';
import '../../models/orders_wallet_models.dart';
import '../controllers/orders_wallet_controllers.dart';
import '../widgets/orders_action_sheets.dart';
import 'vnpay_webview_screen.dart';

/// Màn Chi tiết Đơn hàng Chợ C2C (Buyer & Seller) — hiển thị đếm ngược 72h Escrow,
/// giải ngân, xác nhận giao hàng và đánh giá người bán.
class MarketOrderDetailScreen extends ConsumerStatefulWidget {
  const MarketOrderDetailScreen({super.key, required this.orderId});

  final String orderId;

  @override
  ConsumerState<MarketOrderDetailScreen> createState() =>
      _MarketOrderDetailScreenState();
}

class _MarketOrderDetailScreenState
    extends ConsumerState<MarketOrderDetailScreen> {
  Timer? _countdownTimer;

  @override
  void initState() {
    super.initState();
    _countdownTimer = Timer.periodic(const Duration(minutes: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    super.dispose();
  }

  Future<void> _handlePayOrder(MarketOrderDetail detail) async {
    final availableBalance =
        ref.read(walletControllerProvider).summary?.availableBalanceVnd ?? 0;

    final gateway = await showPaymentMethodSheet(
      context,
      orderCode: detail.orderCode,
      amountVnd: detail.financials.totalPayableVnd,
      availableBalanceVnd: availableBalance,
    );
    if (gateway == null || !mounted) return;

    try {
      final controller = ref.read(
        marketOrderDetailControllerProvider(widget.orderId).notifier,
      );
      final checkout = await controller.createPaymentCheckout(
        gatewayProvider: gateway,
      );
      if (!mounted) return;
      if (gateway == 'INTERNAL_WALLET') {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Thanh toán Escrow bằng Ví AnalogHub thành công!'),
          ),
        );
        return;
      }

      final url = checkout.checkoutUrl;
      if (url == null || url.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Không nhận được đường dẫn thanh toán VNPay.'),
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
            title: 'Thanh toán đơn ${detail.orderCode}',
          ),
        ),
      );
      if (!mounted) return;
      await controller.load(silent: true);
      await ref.read(marketOrdersControllerProvider.notifier).load();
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

  Future<void> _confirmReceived(MarketOrderDetail detail) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Xác nhận hài lòng thiết bị?'),
        content: const Text(
          'Hệ thống sẽ hoàn tất đơn hàng và giải ngân tiền bán máy cho người bán. Thao tác này không thể hoàn tác.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Kiểm tra thêm'),
          ),
          ElevatedButton(
            key: const Key('confirm_escrow_release_dialog_btn'),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Xác nhận giải ngân'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    try {
      await ref
          .read(marketOrderDetailControllerProvider(widget.orderId).notifier)
          .confirmReceived();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Đã xác nhận hài lòng thiết bị và giải ngân Escrow cho người bán.',
          ),
        ),
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(
      marketOrderDetailControllerProvider(widget.orderId),
    );
    final controller = ref.read(
      marketOrderDetailControllerProvider(widget.orderId).notifier,
    );
    final currentUserId = ref.watch(
      authSessionProvider.select((s) => s.user?.id),
    );

    return Scaffold(
      appBar: AppBar(
        title: Text(
          state.detail != null
              ? '#${state.detail!.orderCode}'
              : 'Chi tiết đơn Chợ máy',
        ),
      ),
      body: _buildBody(context, state, controller, currentUserId),
    );
  }

  Widget _buildBody(
    BuildContext context,
    MarketOrderDetailState state,
    MarketOrderDetailController controller,
    String? currentUserId,
  ) {
    if (state.isLoading && state.detail == null) {
      return const Center(
        child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
      );
    }
    if (state.errorMessage != null && state.detail == null) {
      return ErrorRetryView(
        message: state.errorMessage!,
        onRetry: () => controller.load(),
      );
    }
    final detail = state.detail;
    if (detail == null) {
      return const EmptyStateView(
        title: 'Không tìm thấy đơn hàng',
        description: 'Đơn hàng C2C không tồn tại hoặc bạn không có quyền xem.',
      );
    }

    final isSeller =
        currentUserId != null &&
        currentUserId.isNotEmpty &&
        detail.seller.userId == currentUserId;
    final isBuyer = !isSeller;
    final upperStatus = detail.status.toUpperCase();
    final isInspecting = canBuyerConfirmMarketOrder(detail.status);
    final allowDispute =
        upperStatus == 'SHIPPED' ||
        upperStatus == 'DELIVERED_INSPECTING' ||
        upperStatus == 'DELIVERED';

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: () => controller.load(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 36),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AnalogColors.canvas,
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              border: Border.all(color: AnalogColors.border),
              boxShadow: AnalogColors.cardShadow,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        '#${detail.orderCode}',
                        style: AnalogTheme.editorialStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    AnalogBadge(
                      label: formatMarketOrderStatusLabel(detail.status),
                      variant: badgeVariantForOrderStatus(detail.status),
                      compact: true,
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  isSeller
                      ? 'Vai trò của bạn: Người bán'
                      : 'Vai trò của bạn: Người mua (Bảo vệ Escrow 72h)',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                if (isInspecting) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AnalogColors.amberBg,
                      borderRadius: BorderRadius.circular(AnalogRadii.control),
                      border: Border.all(
                        color: AnalogColors.amber.withValues(alpha: 0.25),
                      ),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.timer_outlined,
                          size: 18,
                          color: AnalogColors.amber,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            formatCountdown72h(detail.inspectionDeadlineAt),
                            style: Theme.of(context).textTheme.bodySmall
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
              ],
            ),
          ),

          const SizedBox(height: 14),

          // Sản phẩm trong đơn
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AnalogColors.canvas,
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              border: Border.all(color: AnalogColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Thiết bị giao dịch',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 10),
                for (final item in detail.items) ...[
                  Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(
                          AnalogRadii.control,
                        ),
                        child: SizedBox(
                          width: 56,
                          height: 56,
                          child: item.thumbnailUrl != null
                              ? CachedNetworkImage(
                                  imageUrl: item.thumbnailUrl!,
                                  fit: BoxFit.cover,
                                  errorWidget: (_, _, _) => const _ItemThumbPlaceholder(),
                                )
                              : const _ItemThumbPlaceholder(),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              item.title,
                              style: Theme.of(context).textTheme.titleSmall,
                            ),
                            const SizedBox(height: 3),
                            Text(
                              'Số lượng: ${item.quantity} · ${formatVnd(item.agreedPriceVnd)}',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                ],
                const Divider(height: 18),
                _MoneyRow(
                  label: 'Giá thiết bị',
                  value: formatVnd(detail.financials.itemTotalVnd),
                ),
                const SizedBox(height: 6),
                _MoneyRow(
                  label: 'Phí vận chuyển',
                  value: formatVnd(detail.financials.shippingFeeVnd),
                ),
                if (isSeller &&
                    detail.financials.estimatedSellerNetPayoutVnd > 0) ...[
                  const SizedBox(height: 6),
                  _MoneyRow(
                    label: 'Phí sàn ước tính',
                    value:
                        '-${formatVnd(detail.financials.estimatedCommissionFeeVnd)}',
                  ),
                  const SizedBox(height: 6),
                  _MoneyRow(
                    label: 'Thực nhận dự kiến',
                    value: formatVnd(
                      detail.financials.estimatedSellerNetPayoutVnd,
                    ),
                    highlight: true,
                  ),
                ],
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Tổng thanh toán',
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                    ),
                    Text(
                      formatVnd(detail.financials.totalPayableVnd),
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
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

          const SizedBox(height: 14),

          // Thông tin hai bên
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AnalogColors.surface,
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              border: Border.all(color: AnalogColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Thông tin giao dịch',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 10),
                _MoneyRow(label: 'Người mua', value: detail.buyer.fullName),
                const SizedBox(height: 6),
                _MoneyRow(label: 'Người bán', value: detail.seller.fullName),
                const SizedBox(height: 6),
                _MoneyRow(
                  label: 'Ngày tạo đơn',
                  value: formatDateTimeVi(detail.createdAt),
                ),
              ],
            ),
          ),

          const SizedBox(height: 18),

          if (isBuyer && upperStatus == 'PENDING_PAYMENT') ...[
            AnalogButton(
              label:
                  'Thanh toán tiếp (${formatVnd(detail.financials.totalPayableVnd)})',
              leadingIcon: Icons.payment_rounded,
              fullWidth: true,
              size: AnalogButtonSize.lg,
              isLoading: state.isMutating,
              onPressed: state.isMutating
                  ? null
                  : () => _handlePayOrder(detail),
            ),
            const SizedBox(height: 10),
          ],

          if (isBuyer && isInspecting) ...[
            AnalogButton(
              key: const Key('market_confirm_received_detail_btn'),
              label: 'Đã kiểm tra máy, hài lòng',
              leadingIcon: Icons.check_circle_outline_rounded,
              fullWidth: true,
              size: AnalogButtonSize.lg,
              isLoading: state.isMutating,
              onPressed: state.isMutating
                  ? null
                  : () => _confirmReceived(detail),
            ),
            const SizedBox(height: 10),
          ],

          if (isSeller && canSellerShipMarketOrder(detail.status)) ...[
            AnalogButton(
              key: const Key('market_ship_detail_btn'),
              label: 'Xác nhận giao hàng',
              leadingIcon: Icons.local_shipping_outlined,
              fullWidth: true,
              size: AnalogButtonSize.lg,
              isLoading: state.isMutating,
              onPressed: state.isMutating
                  ? null
                  : () => showShipMarketOrderSheet(
                      context,
                      orderCode: detail.orderCode,
                      onSubmit: (pickupAddressId, photoKeys, note) async {
                        await controller.shipOrder(
                          pickupAddressId: pickupAddressId,
                          packagingVideoOrPhotoKeys: photoKeys,
                          sellerPickupNote: note,
                        );
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text(
                                'Đã xác nhận đóng gói và tạo vận đơn giao hàng!',
                              ),
                            ),
                          );
                        }
                      },
                    ),
            ),
            const SizedBox(height: 10),
          ],

          if (isBuyer &&
              upperStatus == 'COMPLETED' &&
              !detail.hasSubmittedReview) ...[
            AnalogButton(
              key: const Key('market_review_seller_detail_btn'),
              label: 'Đánh giá người bán',
              variant: AnalogButtonVariant.secondary,
              leadingIcon: Icons.star_outline_rounded,
              fullWidth: true,
              onPressed: () => showSellerReviewSheet(
                context,
                sellerName: detail.seller.fullName,
                onSubmit: (rating, itemAsDescribed, comment) async {
                  await controller.submitSellerReview(
                    rating: rating,
                    itemAsDescribed: itemAsDescribed,
                    comment: comment,
                  );
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Cảm ơn bạn đã gửi đánh giá người bán!'),
                      ),
                    );
                  }
                },
              ),
            ),
            const SizedBox(height: 10),
          ],

          if (isBuyer && allowDispute)
            AnalogButton(
              key: const Key('market_dispute_detail_btn'),
              label: 'Mở khiếu nại',
              variant: AnalogButtonVariant.outline,
              leadingIcon: Icons.report_problem_outlined,
              fullWidth: true,
              onPressed: () => showOpenDisputeSheet(
                context,
                orderCode: detail.orderCode,
                isLabOrder: false,
                maxRefundVnd: detail.financials.totalPayableVnd,
                onSubmit: (reasonCategory, description, refundAmount) async {
                  await controller.openDispute(
                    reasonCategory: reasonCategory,
                    claimDescription: description,
                    requestedRefundAmountVnd: refundAmount,
                  );
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Đã mở khiếu nại và tạm giữ tiền Escrow an toàn.',
                        ),
                      ),
                    );
                  }
                },
              ),
            ),
        ],
      ),
    );
  }
}

class _ItemThumbPlaceholder extends StatelessWidget {
  const _ItemThumbPlaceholder();

  @override
  Widget build(BuildContext context) {
    return const ColoredBox(
      color: AnalogColors.pill,
      child: Icon(Icons.camera_alt_outlined, color: AnalogColors.inkMuted),
    );
  }
}

class _MoneyRow extends StatelessWidget {
  const _MoneyRow({
    required this.label,
    required this.value,
    this.highlight = false,
  });

  final String label;
  final String value;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(label, style: Theme.of(context).textTheme.bodySmall),
        ),
        Text(
          value,
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
            color: highlight ? AnalogColors.sage : AnalogColors.ink,
            fontWeight: FontWeight.w600,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }
}
