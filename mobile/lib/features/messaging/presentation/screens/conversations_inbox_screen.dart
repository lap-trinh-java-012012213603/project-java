import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/messaging_models.dart';
import '../controllers/messaging_controllers.dart';

/// Màn hình Hộp thư Hội thoại Realtime STOMP (`MOB-08`):
/// Tìm kiếm, lọc theo ngữ cảnh (Tất cả / Chợ máy / Phòng Lab / Chưa đọc) & badge tin chưa đọc.
class ConversationsInboxScreen extends ConsumerStatefulWidget {
  const ConversationsInboxScreen({super.key});

  @override
  ConsumerState<ConversationsInboxScreen> createState() =>
      _ConversationsInboxScreenState();
}

class _ConversationsInboxScreenState
    extends ConsumerState<ConversationsInboxScreen> {
  final _searchCtrl = TextEditingController();

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(conversationsInboxControllerProvider);
    final notifier = ref.read(conversationsInboxControllerProvider.notifier);
    final filtered = state.filteredConversations;

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const Text('Tin nhắn & Đàm phán'),
            if (state.totalUnreadMessages > 0) ...[
              const SizedBox(width: 8),
              AnalogBadge(
                key: const Key('inbox_total_unread_badge'),
                label: '${state.totalUnreadMessages} mới',
                variant: AnalogBadgeVariant.terracotta,
                compact: true,
              ),
            ],
          ],
        ),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: TextField(
              key: const Key('inbox_search_input'),
              controller: _searchCtrl,
              onChanged: notifier.setSearchQuery,
              decoration: InputDecoration(
                hintText: 'Tìm người bán, phòng Lab hoặc thiết bị...',
                prefixIcon: const Icon(Icons.search_rounded, size: 20),
                suffixIcon: state.searchQuery.isNotEmpty
                    ? IconButton(
                        onPressed: () {
                          _searchCtrl.clear();
                          notifier.setSearchQuery('');
                        },
                        icon: const Icon(Icons.close_rounded, size: 18),
                      )
                    : null,
              ),
            ),
          ),
          SizedBox(
            height: 44,
            child: ListView.separated(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              scrollDirection: Axis.horizontal,
              itemCount: InboxFilterChip.values.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (context, index) {
                final chip = InboxFilterChip.values[index];
                final selected = state.activeFilter == chip;
                final label = chip == InboxFilterChip.unread &&
                        state.totalUnreadConversations > 0
                    ? '${chip.label} (${state.totalUnreadConversations})'
                    : chip.label;
                return InkWell(
                  key: Key('inbox_chip_${chip.keyName}'),
                  onTap: () => notifier.setFilter(chip),
                  borderRadius: BorderRadius.circular(AnalogRadii.pill),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: selected
                          ? AnalogColors.terracottaCta
                          : AnalogColors.pill,
                      borderRadius: BorderRadius.circular(AnalogRadii.pill),
                      border: Border.all(
                        color: selected
                            ? AnalogColors.terracottaCta
                            : AnalogColors.border,
                      ),
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      label,
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: selected
                            ? Colors.white
                            : AnalogColors.inkSecondary,
                        fontSize: 12,
                        fontWeight: selected
                            ? FontWeight.w600
                            : FontWeight.w500,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: state.isLoading && state.conversations.isEmpty
                ? const Center(
                    child: CircularProgressIndicator(
                      color: AnalogColors.terracottaCta,
                    ),
                  )
                : state.errorMessage != null && state.conversations.isEmpty
                ? ErrorRetryView(
                    message: state.errorMessage!,
                    onRetry: notifier.load,
                  )
                : filtered.isEmpty
                ? EmptyStateView(
                    icon: Icons.chat_bubble_outline_rounded,
                    title: 'Chưa có cuộc trò chuyện nào',
                    description:
                        'Nhắn tin trực tiếp từ trang thiết bị trên Chợ máy ảnh hoặc từ đơn tráng phim Phòng Lab.',
                    actionLabel: 'Khám phá Chợ máy ảnh',
                    onAction: () => context.go(AppRoutes.marketplace),
                  )
                : RefreshIndicator(
                    color: AnalogColors.terracottaCta,
                    onRefresh: notifier.load,
                    child: ListView.separated(
                      itemCount: filtered.length,
                      separatorBuilder: (_, _) =>
                          const Divider(height: 1, indent: 72),
                      itemBuilder: (context, index) {
                        final item = filtered[index];
                        return _ConversationTile(
                          item: item,
                          onTap: () => context.push(
                            AppRoutes.chatRoomPath(
                              item.conversationId,
                              counterpartyName: item.counterparty.fullName,
                              counterpartyRole: item.contextRoleLabelVi,
                              contextTitle: item.contextTitle,
                              contextType: item.contextType,
                              contextReferenceId: item.contextReferenceId,
                            ),
                          ),
                        );
                      },
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}

class _ConversationTile extends StatelessWidget {
  const _ConversationTile({required this.item, required this.onTap});

  final ConversationSummaryItem item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final avatar = item.counterparty.avatarUrl?.trim() ?? '';
    final hasHttpAvatar =
        avatar.startsWith('http://') || avatar.startsWith('https://');
    final initial = item.counterparty.fullName.trim().isNotEmpty
        ? item.counterparty.fullName.trim().substring(0, 1).toUpperCase()
        : 'A';
    final hasUnread = item.myUnreadCount > 0;

    return InkWell(
      key: Key('inbox_conv_${item.conversationId}'),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Stack(
              children: [
                CircleAvatar(
                  radius: 23,
                  backgroundColor: AnalogColors.terracottaSubtle,
                  child: ClipOval(
                    child: hasHttpAvatar
                        ? CachedNetworkImage(
                            imageUrl: avatar,
                            width: 46,
                            height: 46,
                            fit: BoxFit.cover,
                            errorWidget: (_, _, _) => Text(
                              initial,
                              style: AnalogTheme.editorialStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w600,
                                color: AnalogColors.terracottaCta,
                              ),
                            ),
                          )
                        : Text(
                            initial,
                            style: AnalogTheme.editorialStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w600,
                              color: AnalogColors.terracottaCta,
                            ),
                          ),
                  ),
                ),
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: 11,
                    height: 11,
                    decoration: BoxDecoration(
                      color: AnalogColors.sage,
                      shape: BoxShape.circle,
                      border: Border.all(color: AnalogColors.canvas, width: 2),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          item.counterparty.fullName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AnalogTheme.editorialStyle(
                            fontSize: 16,
                            fontWeight: hasUnread
                                ? FontWeight.w700
                                : FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        formatRelativeTimeVi(item.lastMessageAt),
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: hasUnread
                              ? AnalogColors.terracottaCta
                              : AnalogColors.inkMuted,
                          fontWeight: hasUnread
                              ? FontWeight.w600
                              : FontWeight.w400,
                        ),
                      ),
                    ],
                  ),
                  if (item.contextTitle != null &&
                      item.contextTitle!.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(
                      item.contextTitle!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: AnalogColors.terracottaCta,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                  const SizedBox(height: 3),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          item.previewTextVi,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.bodyMedium
                              ?.copyWith(
                                color: hasUnread
                                    ? AnalogColors.ink
                                    : AnalogColors.inkSecondary,
                                fontWeight: hasUnread
                                    ? FontWeight.w600
                                    : FontWeight.w400,
                              ),
                        ),
                      ),
                      if (hasUnread) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: AnalogColors.terracottaCta,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            item.myUnreadCount > 99
                                ? '99+'
                                : '${item.myUnreadCount}',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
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
