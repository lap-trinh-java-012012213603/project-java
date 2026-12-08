import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/orders_wallet_formatters.dart';
import '../../models/orders_wallet_models.dart';
import '../controllers/orders_wallet_controllers.dart';
import '../widgets/darkroom_timeline_card.dart';
import '../widgets/driver_tracking_card.dart';
import '../widgets/dropoff_qr_card.dart';
import '../widgets/orders_action_sheets.dart';
import 'vnpay_webview_screen.dart';

/// Màn Chi tiết Đơn tráng & quét phim (`MOB-05`).
class LabOrderDetailScreen extends ConsumerWidget {
  const LabOrderDetailScreen({super.key, required this.orderId});

  final String orderId;

  Future<void> _handlePayOrder(
    BuildContext context,
    WidgetRef ref,
    LabOrder order,
  ) async {
    final walletState = ref.read(walletControllerProvider);
    final availableBalance = walletState.summary?.availableBalanceVnd ?? 0;

    final gateway = await showPaymentMethodSheet(
      context,
      orderCode: order.orderCode,
      amountVnd: order.totalAmountVnd,
      availableBalanceVnd: availableBalance,
    );
    if (gateway == null || !context.mounted) return;

    try {
      final controller = ref.read(
        labOrderDetailControllerProvider(orderId).notifier,
      );
      final checkout = await controller.createPaymentCheckout(
        gatewayProvider: gateway,
      );
      if (!context.mounted) return;

      if (gateway == 'INTERNAL_WALLET') {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Thanh toán bằng Ví AnalogHub thành công!'),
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
            title: 'Thanh toán đơn ${order.orderCode}',
          ),
        ),
      );

      if (!context.mounted) return;
      await controller.load(silent: true);
      await ref.read(labOrdersControllerProvider.notifier).load();
      if (!context.mounted) return;
      if (result != null) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(result.message)));
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _handleOpenChat(BuildContext context, WidgetRef ref) async {
    try {
      await ref
          .read(labOrderDetailControllerProvider(orderId).notifier)
          .openChatWithLab();
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Đã mở kênh trao đổi với Phòng Lab cho đơn hàng này.'),
        ),
      );
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(labOrderDetailControllerProvider(orderId));
    final controller = ref.read(
      labOrderDetailControllerProvider(orderId).notifier,
    );

    return Scaffold(
      appBar: AppBar(
        title: Text(
          state.order != null
              ? '#${state.order!.orderCode}'
              : 'Chi tiết đơn tráng phim',
        ),
        actions: [
          if (state.order != null)
            IconButton(
              tooltip: 'Mã QR gửi phim',
              onPressed: () => showQrFullscreenDialog(
                context,
                qrPayload: state.order!.orderCode,
                displayCode: state.order!.orderCode,
                labName: state.order!.labName ?? 'Phòng Lab đối tác',
                totalRolls: state.order!.totalRolls,
              ),
              icon: const Icon(Icons.qr_code_2_rounded),
            ),
        ],
      ),
      body: _buildBody(context, ref, state, controller),
    );
  }

  Widget _buildBody(
    BuildContext context,
    WidgetRef ref,
    LabOrderDetailState state,
    LabOrderDetailController controller,
  ) {
    if (state.isLoading && state.order == null) {
      return const Center(
        child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
      );
    }

    if (state.errorMessage != null && state.order == null) {
      return ErrorRetryView(
        message: state.errorMessage!,
        onRetry: () => controller.load(),
      );
    }

    final order = state.order;
    if (order == null) {
      return EmptyStateView(
        title: 'Không tìm thấy đơn hàng',
        description: 'Đơn hàng có thể đã bị xóa hoặc bạn không có quyền xem.',
        actionLabel: 'Quay lại',
        onAction: () => context.pop(),
      );
    }

    final isPendingPayment = order.status.toUpperCase() == 'PENDING_PAYMENT';
    final allowCancel = canCancelLabOrder(order.status);
    final allowReview = canReviewLabOrder(order.status);
    final allowDispute = canDisputeLabOrder(order.status);

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: () => controller.load(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 36),
        children: [
          // 1. Header tóm tắt đơn hàng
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
                          const SizedBox(height: 4),
                          Text(
                            order.summaryTitle,
                            style: AnalogTheme.editorialStyle(
                              fontSize: 20,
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
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    AnalogBadge(
                      label: formatFulfillmentInLabel(order.fulfillmentIn),
                      variant: AnalogBadgeVariant.neutral,
                      icon: Icons.local_shipping_outlined,
                      compact: true,
                    ),
                    AnalogBadge(
                      label: formatFulfillmentOutLabel(order.fulfillmentOut),
                      variant: AnalogBadgeVariant.neutral,
                      icon: Icons.photo_library_outlined,
                      compact: true,
                    ),
                  ],
                ),
                if (isPendingPayment && order.paymentExpiresAt != null) ...[
                  const SizedBox(height: 10),
                  Container(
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
                          Icons.schedule_rounded,
                          size: 16,
                          color: AnalogColors.amber,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            'Vui lòng thanh toán trước ${formatDateTimeVi(order.paymentExpiresAt)} để giữ suất tráng phim.',
                            style: Theme.of(context).textTheme.bodySmall
                                ?.copyWith(color: AnalogColors.amber),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                const Divider(height: 22),
                _CostRow(
                  label: 'Phí tráng & quét (${order.totalRolls} cuộn)',
                  value: formatVnd(order.subtotalVnd),
                ),
                if (order.deliveryFeeVnd > 0) ...[
                  const SizedBox(height: 6),
                  _CostRow(
                    label: 'Phí giao nhận hai chiều',
                    value: formatVnd(order.deliveryFeeVnd),
                  ),
                ],
                if (order.discountVnd > 0) ...[
                  const SizedBox(height: 6),
                  _CostRow(
                    label: 'Giảm giá',
                    value: '-${formatVnd(order.discountVnd)}',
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
                      formatVnd(order.totalAmountVnd),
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

          // 2. Timeline buồng tối 6 bước cập nhật realtime (STOMP)
          DarkroomTimelineCard(
            order: order,
            isRealtimeConnected: state.isRealtimeConnected,
            lastRealtimeUpdateAt: state.lastRealtimeUpdateAt,
          ),

          const SizedBox(height: 14),

          // 3. Thẻ Mã QR gửi phim (qr_flutter) + Copy + Fullscreen
          DropoffQrCard(order: order),

          const SizedBox(height: 14),

          // 4. Danh sách từng cuộn phim / gói dịch vụ + Bảo chứng hoàn 100% phí scan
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
                  'Chi tiết cuộn phim & dịch vụ',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 10),
                if (order.rolls.isNotEmpty)
                  for (final roll in order.rolls) ...[
                    _RollStatusTile(roll: roll),
                    const SizedBox(height: 8),
                  ]
                else
                  for (final item in order.items) ...[
                    _OrderItemTile(item: item),
                    const SizedBox(height: 8),
                  ],
                const SizedBox(height: 4),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: AnalogColors.sageBg,
                    borderRadius: BorderRadius.circular(AnalogRadii.control),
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
                          'Bảo chứng hoàn 100% phí scan phim trắng tự động về Ví AnalogHub',
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: AnalogColors.sage,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Chính sách phim gốc: ${formatNegativePolicyLabel(order.negativeHandlingPolicy)}',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),

          // 5. Thẻ tracking tài xế (flutter_map mini)
          if (order.hasDeliveryLeg) ...[
            const SizedBox(height: 14),
            DriverTrackingCard(order: order, deliveryTask: state.deliveryTask),
          ],

          const SizedBox(height: 16),

          // 6. Các nút thao tác ngữ cảnh
          if (isPendingPayment) ...[
            AnalogButton(
              key: const Key('lab_order_continue_payment_btn'),
              label: 'Thanh toán tiếp (${formatVnd(order.totalAmountVnd)})',
              leadingIcon: Icons.payment_rounded,
              fullWidth: true,
              size: AnalogButtonSize.lg,
              isLoading: state.isMutating,
              onPressed: state.isMutating
                  ? null
                  : () => _handlePayOrder(context, ref, order),
            ),
            const SizedBox(height: 10),
          ],

          Row(
            children: [
              Expanded(
                child: AnalogButton(
                  key: const Key('lab_order_chat_btn'),
                  label: 'Nhắn tin Lab',
                  variant: AnalogButtonVariant.outline,
                  leadingIcon: Icons.chat_bubble_outline_rounded,
                  onPressed: () => _handleOpenChat(context, ref),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: AnalogButton(
                  key: const Key('lab_order_open_archive_btn'),
                  label: 'Mở Kho ảnh số',
                  variant: AnalogButtonVariant.primary,
                  leadingIcon: Icons.photo_library_outlined,
                  onPressed: () => context.go(AppRoutes.archive),
                ),
              ),
            ],
          ),

          if (allowReview) ...[
            const SizedBox(height: 10),
            AnalogButton(
              key: const Key('lab_order_review_btn'),
              label: 'Đánh giá Phòng Lab',
              variant: AnalogButtonVariant.secondary,
              leadingIcon: Icons.star_outline_rounded,
              fullWidth: true,
              onPressed: () => showLabReviewSheet(
                context,
                labName: order.labName ?? 'Phòng Lab đối tác',
                onSubmit: (rating, comment) async {
                  await controller.submitLabReview(
                    rating: rating,
                    comment: comment,
                  );
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Cảm ơn bạn đã đánh giá Phòng Lab!'),
                      ),
                    );
                  }
                },
              ),
            ),
          ],

          if (allowCancel) ...[
            const SizedBox(height: 10),
            AnalogButton(
              key: const Key('lab_order_cancel_btn'),
              label: 'Hủy đơn',
              variant: AnalogButtonVariant.outline,
              leadingIcon: Icons.cancel_outlined,
              fullWidth: true,
              isLoading: state.isMutating,
              onPressed: state.isMutating
                  ? null
                  : () => showCancelLabOrderSheet(
                      context,
                      orderCode: order.orderCode,
                      wasPaid: !isPendingPayment,
                      onSubmit: (reason) async {
                        await controller.cancelOrder(reason);
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text('Đã hủy đơn đặt lịch tráng phim.'),
                            ),
                          );
                        }
                      },
                    ),
            ),
          ],

          if (allowDispute) ...[
            const SizedBox(height: 10),
            AnalogButton(
              key: const Key('lab_order_dispute_btn'),
              label: 'Gửi khiếu nại',
              variant: AnalogButtonVariant.ghost,
              leadingIcon: Icons.report_problem_outlined,
              fullWidth: true,
              onPressed: () => showOpenDisputeSheet(
                context,
                orderCode: order.orderCode,
                isLabOrder: true,
                maxRefundVnd: order.totalAmountVnd,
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
                          'Đã gửi khiếu nại thành công. Tiền đơn hàng đang được bảo vệ.',
                        ),
                      ),
                    );
                  }
                },
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _CostRow extends StatelessWidget {
  const _CostRow({required this.label, required this.value});

  final String label;
  final String value;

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
            color: AnalogColors.ink,
            fontWeight: FontWeight.w500,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }
}

class _OrderItemTile extends StatelessWidget {
  const _OrderItemTile({required this.item});

  final LabOrderItem item;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.control),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  '${item.packageNameSnapshot} × ${item.rollQuantity} cuộn',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
              ),
              Text(
                formatVnd(item.unitPriceSnapshotVnd * item.rollQuantity),
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: AnalogColors.ink,
                  fontWeight: FontWeight.w600,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            '${formatFilmFormatLabel(item.filmFormat)} · ${formatProcessLabel(item.processType)} · ${formatScanResolutionLabel(item.scanResolution)}'
            '${item.pushPullStops != 0 ? ' · Push/Pull ${item.pushPullStops > 0 ? '+${item.pushPullStops}' : item.pushPullStops} stop' : ''}',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          if (item.specialInstructions != null) ...[
            const SizedBox(height: 4),
            Text(
              'Ghi chú: ${item.specialInstructions}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ],
      ),
    );
  }
}

class _RollStatusTile extends StatelessWidget {
  const _RollStatusTile({required this.roll});

  final FilmRollLiveStatus roll;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: roll.isBlankRoll ? AnalogColors.amberBg : AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.control),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  roll.rollCode.isNotEmpty
                      ? 'Cuộn #${roll.rollCode}'
                      : 'Cuộn phim',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 2),
                Text(
                  '${formatFilmFormatLabel(roll.filmFormat)} · ${formatProcessLabel(roll.processType)} · ${formatScanResolutionLabel(roll.scanResolution)}',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          AnalogBadge(
            label: formatRollStatusLabel(roll.status),
            variant: roll.isBlankRoll
                ? AnalogBadgeVariant.amber
                : (roll.status.toUpperCase() == 'COMPLETED'
                      ? AnalogBadgeVariant.sage
                      : AnalogBadgeVariant.terracotta),
            compact: true,
          ),
        ],
      ),
    );
  }
}
