import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/notifications/fcm_service.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/utils/formatters.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/notifications/models/notification_models.dart';
import 'package:analoghub_mobile/features/notifications/presentation/controllers/notification_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authSessionProvider);
    final state = ref.watch(notificationControllerProvider);
    final notifier = ref.read(notificationControllerProvider.notifier);

    if (!session.isAuthenticated) {
      return Scaffold(
        appBar: AppBar(title: const Text('Thông báo')),
        body: EmptyStateView(
          icon: Icons.notifications_none_rounded,
          title: 'Đăng nhập để xem thông báo',
          description:
              'Theo dõi tiến độ tráng phim, tin nhắn giao lưu và cập nhật giao nhận theo thời gian thực.',
          actionLabel: 'Đăng nhập',
          onAction: () => context.go(AppRoutes.login),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Trung tâm thông báo'),
        actions: [
          if (state.unreadCount > 0)
            TextButton(
              onPressed: () async {
                try {
                  await notifier.markAllAsRead();
                } catch (error) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(parseApiError(error))),
                    );
                  }
                }
              },
              child: const Text('Đọc tất cả'),
            ),
        ],
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            decoration: const BoxDecoration(
              color: AnalogColors.canvas,
              border: Border(bottom: BorderSide(color: AnalogColors.border)),
            ),
            child: Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('Tất cả'),
                  selected: !state.unreadOnly,
                  onSelected: (_) => notifier.setUnreadOnly(false),
                ),
                ChoiceChip(
                  label: Text(
                    state.unreadCount > 0
                        ? 'Chưa đọc (${state.unreadCount})'
                        : 'Chưa đọc',
                  ),
                  selected: state.unreadOnly,
                  onSelected: (_) => notifier.setUnreadOnly(true),
                ),
              ],
            ),
          ),
          Expanded(
            child: _buildBody(context, ref, session, state, notifier),
          ),
        ],
      ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    WidgetRef ref,
    AuthSessionState session,
    NotificationState state,
    NotificationController notifier,
  ) {
    if (state.isLoading && state.items.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AnalogColors.terracottaCta),
      );
    }

    if (state.errorMessage != null && state.items.isEmpty) {
      return ErrorRetryView(
        message: state.errorMessage!,
        onRetry: () => notifier.load(),
      );
    }

    if (state.items.isEmpty) {
      return RefreshIndicator(
        color: AnalogColors.terracottaCta,
        onRefresh: () => notifier.load(),
        child: ListView(
          children: [
            const SizedBox(height: 60),
            EmptyStateView(
              icon: Icons.notifications_none_rounded,
              title: state.unreadOnly
                  ? 'Bạn đã đọc hết thông báo'
                  : 'Chưa có thông báo nào',
              description: state.unreadOnly
                  ? 'Mọi cập nhật mới về đơn tráng phim, chợ máy và giao nhận sẽ xuất hiện ngay tại đây.'
                  : 'Khi có cập nhật từ phòng Lab, đơn hàng hoặc tin nhắn mới, bạn sẽ nhận thông báo tại đây.',
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: () => notifier.load(),
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: state.items.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (context, index) {
          final item = state.items[index];
          return _NotificationTile(
            item: item,
            onTap: () async {
              if (!item.isRead) {
                try {
                  await notifier.markAsRead(item.id);
                } catch (error) {
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(parseApiError(error))),
                    );
                  }
                }
              }
              final payload = item.actionPayload;
              if (context.mounted && payload != null && payload.isNotEmpty) {
                final target = resolveNotificationNavigationTarget(
                  payload,
                  notificationType: item.notificationType,
                  canUseShipperMode: session.canUseShipperMode,
                );
                if (target.location != AppRoutes.notifications) {
                  final router = GoRouter.maybeOf(context);
                  if (router != null) {
                    if (target.requiresShipperMode &&
                        session.canUseShipperMode) {
                      ref
                          .read(authSessionProvider.notifier)
                          .switchMode(AppMode.shipper);
                    }
                    if (target.requiresShipperMode ||
                        isShellRootLocation(target.location)) {
                      router.go(target.location);
                    } else {
                      router.push(target.location);
                    }
                  }
                }
              }
            },
          );
        },
      ),
    );
  }
}

class _NotificationTile extends StatelessWidget {
  const _NotificationTile({required this.item, required this.onTap});

  final AppNotificationItem item;
  final VoidCallback onTap;

  IconData _resolveIcon(String type) {
    final upper = type.toUpperCase();
    if (upper.contains('ORDER') || upper.contains('ROLL')) {
      return Icons.camera_roll_outlined;
    }
    if (upper.contains('DELIVERY') || upper.contains('SHIP')) {
      return Icons.local_shipping_outlined;
    }
    if (upper.contains('PAYMENT') || upper.contains('WALLET')) {
      return Icons.account_balance_wallet_outlined;
    }
    if (upper.contains('CHAT') || upper.contains('MESSAGE')) {
      return Icons.chat_bubble_outline_rounded;
    }
    if (upper.contains('ROLE')) {
      return Icons.verified_user_outlined;
    }
    return Icons.notifications_outlined;
  }

  @override
  Widget build(BuildContext context) {
    final unread = !item.isRead;
    return Material(
      color: unread ? AnalogColors.terracottaSubtle : AnalogColors.canvas,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        side: BorderSide(
          color: unread
              ? AnalogColors.terracottaAccent.withValues(alpha: 0.35)
              : AnalogColors.border,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AnalogColors.canvas,
                  shape: BoxShape.circle,
                  border: Border.all(color: AnalogColors.border),
                ),
                child: Icon(
                  _resolveIcon(item.notificationType),
                  size: 20,
                  color: unread
                      ? AnalogColors.terracottaCta
                      : AnalogColors.inkSecondary,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            item.title,
                            style: Theme.of(context).textTheme.titleSmall
                                ?.copyWith(
                                  fontWeight: unread
                                      ? FontWeight.w600
                                      : FontWeight.w500,
                                ),
                          ),
                        ),
                        if (unread)
                          Container(
                            width: 8,
                            height: 8,
                            margin: const EdgeInsets.only(left: 8, top: 5),
                            decoration: const BoxDecoration(
                              color: AnalogColors.terracottaCta,
                              shape: BoxShape.circle,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      item.body,
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      formatRelativeTimeVi(item.createdAt),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
