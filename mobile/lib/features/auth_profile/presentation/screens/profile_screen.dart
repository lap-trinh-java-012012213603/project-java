import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/theme/analog_colors.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/core/utils/formatters.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/auth_profile/data/auth_profile_repository.dart';
import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/controllers/auth_profile_controllers.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/screens/register_screen.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/validators.dart';
import 'package:analoghub_mobile/features/community/presentation/controllers/community_controllers.dart';
import 'package:analoghub_mobile/features/messaging/presentation/controllers/messaging_controllers.dart';
import 'package:analoghub_mobile/features/notifications/presentation/controllers/notification_controller.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mime/mime.dart';

/// Màn hình Hồ sơ Cá nhân & Chuyển chế độ Shipper khớp Stitch `de609a5d21bc40ef8685d9bd80d4ee64`.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  static const int _maxAvatarBytes = 2 * 1024 * 1024;

  Future<void> _pickAndUploadAvatar(BuildContext context, WidgetRef ref) async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 1024,
      maxHeight: 1024,
      imageQuality: 85,
    );
    if (picked == null) return;

    final bytes = await picked.readAsBytes();
    if (bytes.length > _maxAvatarBytes) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Ảnh đại diện cần nhỏ hơn 2 MB. Vui lòng chọn ảnh khác.'),
          ),
        );
      }
      return;
    }

    final fileName = picked.name.isNotEmpty ? picked.name : 'avatar.jpg';
    final contentType = lookupMimeType(fileName) ?? 'image/jpeg';

    try {
      await ref
          .read(profileControllerProvider.notifier)
          .uploadAvatar(
            fileName: fileName,
            contentType: contentType,
            bytes: bytes,
          );
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã cập nhật ảnh đại diện thành công.')),
        );
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _confirmLogout(BuildContext context, WidgetRef ref) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Đăng xuất khỏi AnalogHub?'),
        content: const Text(
          'Phiên đăng nhập trên thiết bị này sẽ được thu hồi an toàn.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Ở lại'),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text(
              'Đăng xuất',
              style: TextStyle(color: AnalogColors.brick),
            ),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    await ref.read(profileControllerProvider.notifier).logout();
    if (context.mounted) {
      context.go(AppRoutes.explore);
    }
  }

  void _openEditProfileSheet(
    BuildContext context,
    WidgetRef ref,
    UserProfile profile,
  ) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _EditProfileSheet(profile: profile),
    );
  }

  void _openChangePasswordSheet(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _ChangePasswordSheet(),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authSessionProvider);
    final unreadCount = ref.watch(
      notificationControllerProvider.select((s) => s.unreadCount),
    );
    final unreadChatCount = ref.watch(
      conversationsInboxControllerProvider.select(
        (s) => s.totalUnreadMessages,
      ),
    );
    final workshopTicketCount = ref.watch(
      workshopTicketsControllerProvider.select((m) => m.length),
    );

    if (!session.isAuthenticated) {
      return Scaffold(
        appBar: AppBar(title: const Text('Tài khoản')),
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const AnalogLogo(iconSize: 30, fontSize: 24),
                  const SizedBox(height: 16),
                  Text(
                    'Không gian nhiếp ảnh phim của riêng bạn',
                    textAlign: TextAlign.center,
                    style: AnalogTheme.editorialStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Đăng nhập để theo dõi đơn tráng phim, quản lý ví, lưu sổ địa chỉ và nhận thông báo tức thì.',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 24),
                  AnalogButton(
                    key: const Key('profile_guest_login_btn'),
                    label: 'Đăng nhập',
                    fullWidth: true,
                    size: AnalogButtonSize.lg,
                    onPressed: () => context.push(AppRoutes.login),
                  ),
                  const SizedBox(height: 12),
                  AnalogButton(
                    key: const Key('profile_guest_register_btn'),
                    label: 'Tạo tài khoản mới',
                    variant: AnalogButtonVariant.outline,
                    fullWidth: true,
                    size: AnalogButtonSize.lg,
                    onPressed: () => context.push(AppRoutes.register),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final profileAsync = ref.watch(profileControllerProvider);
    final fallbackUser = session.user;
    final viewState = profileAsync.value;
    final profile =
        viewState?.profile ??
        (fallbackUser != null
            ? UserProfile(
                id: fallbackUser.id,
                email: fallbackUser.email,
                fullName: fallbackUser.fullName,
                roles: fallbackUser.roles,
                phoneNumber: fallbackUser.phoneNumber,
                avatarUrl: fallbackUser.avatarUrl,
              )
            : null);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Tài khoản'),
        actions: [
          IconButton(
            key: const Key('profile_notifications_bell'),
            tooltip: 'Thông báo',
            onPressed: () => context.push(AppRoutes.notifications),
            icon: Stack(
              clipBehavior: Clip.none,
              children: [
                const Icon(Icons.notifications_none_rounded),
                if (unreadCount > 0)
                  Positioned(
                    right: -4,
                    top: -4,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 5,
                        vertical: 1,
                      ),
                      decoration: const BoxDecoration(
                        color: AnalogColors.terracottaCta,
                        shape: BoxShape.rectangle,
                        borderRadius: BorderRadius.all(Radius.circular(10)),
                      ),
                      child: Text(
                        unreadCount > 99 ? '99+' : '$unreadCount',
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
          if (profile != null)
            IconButton(
              tooltip: 'Chỉnh sửa hồ sơ',
              onPressed: () => _openEditProfileSheet(context, ref, profile),
              icon: const Icon(Icons.edit_outlined),
            ),
        ],
      ),
      body: profileAsync.when(
        skipLoadingOnReload: true,
        loading: () => profile != null
            ? _buildProfileContent(
                context,
                ref,
                profile: profile,
                stats: viewState?.stats ?? const ProfileQuickStats(),
                isUploadingAvatar: viewState?.isUploadingAvatar ?? false,
                unreadCount: unreadCount,
                unreadChatCount: unreadChatCount,
                workshopTicketCount: workshopTicketCount,
              )
            : const Center(
                child: CircularProgressIndicator(
                  color: AnalogColors.terracottaCta,
                ),
              ),
        error: (error, _) => profile != null
            ? _buildProfileContent(
                context,
                ref,
                profile: profile,
                stats: viewState?.stats ?? const ProfileQuickStats(),
                isUploadingAvatar: false,
                unreadCount: unreadCount,
                unreadChatCount: unreadChatCount,
                workshopTicketCount: workshopTicketCount,
              )
            : ErrorRetryView(
                message: parseApiError(error),
                onRetry: () =>
                    ref.read(profileControllerProvider.notifier).refreshProfile(),
              ),
        data: (data) {
          final resolved = data?.profile ?? profile;
          if (resolved == null) {
            return ErrorRetryView(
              message: 'Không thể tải thông tin tài khoản.',
              onRetry: () =>
                  ref.read(profileControllerProvider.notifier).refreshProfile(),
            );
          }
          return _buildProfileContent(
            context,
            ref,
            profile: resolved,
            stats: data?.stats ?? const ProfileQuickStats(),
            isUploadingAvatar: data?.isUploadingAvatar ?? false,
            unreadCount: unreadCount,
            unreadChatCount: unreadChatCount,
            workshopTicketCount: workshopTicketCount,
          );
        },
      ),
    );
  }

  Widget _buildProfileContent(
    BuildContext context,
    WidgetRef ref, {
    required UserProfile profile,
    required ProfileQuickStats stats,
    required bool isUploadingAvatar,
    required int unreadCount,
    int unreadChatCount = 0,
    int workshopTicketCount = 0,
  }) {
    final tasteChips = <String>[
      ...profile.stylePreferences.favoriteFormats.map(formatFilmFormatLabel),
      ...profile.stylePreferences.favoriteProcesses.map(formatProcessLabel),
      ...profile.stylePreferences.preferredColorTones.map(formatColorToneLabel),
    ];

    return RefreshIndicator(
      color: AnalogColors.terracottaCta,
      onRefresh: () =>
          ref.read(profileControllerProvider.notifier).refreshProfile(),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          // 1. Thẻ Avatar + Họ tên + Chip gu chụp phim
          Container(
            padding: const EdgeInsets.all(18),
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
                    _AvatarPickerWidget(
                      fullName: profile.fullName,
                      avatarUrl: profile.avatarUrl,
                      isUploading: isUploadingAvatar,
                      onTap: () => _pickAndUploadAvatar(context, ref),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            profile.fullName.isNotEmpty
                                ? profile.fullName
                                : 'Thành viên AnalogHub',
                            style: AnalogTheme.editorialStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            formatMonthYearVi(profile.createdAt),
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                          if (profile.email.isNotEmpty) ...[
                            const SizedBox(height: 2),
                            Text(
                              profile.email,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
                if (tasteChips.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final label in tasteChips.take(6))
                        AnalogBadge(
                          label: label,
                          variant: AnalogBadgeVariant.neutral,
                          compact: true,
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),

          const SizedBox(height: 14),

          // 2. Thống kê nhanh: Cuộn phim / Ví / Đơn hàng
          Container(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
            decoration: BoxDecoration(
              color: AnalogColors.surface,
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              border: Border.all(color: AnalogColors.border),
            ),
            child: Row(
              children: [
                _QuickStatItem(
                  value: '${stats.rollCount}',
                  label: 'Cuộn phim',
                ),
                _VerticalStatDivider(),
                _QuickStatItem(
                  value: formatVnd(stats.walletBalanceVnd),
                  label: 'Ví',
                  accent: true,
                  onTap: () =>
                      context.push(AppRoutes.ordersWalletTabPath('wallet')),
                ),
                _VerticalStatDivider(),
                _QuickStatItem(
                  value: '${stats.orderCount}',
                  label: 'Đơn hàng',
                  onTap: () =>
                      context.push(AppRoutes.ordersWalletTabPath('lab')),
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // 3. Thẻ chuyển chế độ Đối tác Giao nhận (Shipper) nổi bật khớp Stitch
          _ShipperModeCard(
            isDeliveryPartner: profile.isDeliveryPartner,
            onSwitchToShipper: () {
              final switched = ref
                  .read(authSessionProvider.notifier)
                  .switchMode(AppMode.shipper);
              if (switched && context.mounted) {
                context.go(AppRoutes.shipperAvailable);
              }
            },
            onApplyDeliveryPartner: () {
              context.push(
                '${AppRoutes.roleApplications}?role=${UserRoles.deliveryPartner}',
              );
            },
          ),

          const SizedBox(height: 16),

          // 4. Danh mục tiện ích tài khoản
          Material(
            color: AnalogColors.canvas,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AnalogRadii.card),
              side: const BorderSide(color: AnalogColors.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                _ProfileMenuItem(
                  key: const Key('profile_orders_wallet_item'),
                  icon: Icons.receipt_long_outlined,
                  title: 'Đơn hàng & Ví AnalogHub',
                  subtitle: 'Theo dõi tráng phim 6 bước, đơn Chợ 72h & ví',
                  onTap: () => context.push(AppRoutes.ordersWallet),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  key: const Key('profile_messages_inbox_item'),
                  icon: Icons.chat_bubble_outline_rounded,
                  title: 'Tin nhắn & Đàm phán giao lưu',
                  subtitle: unreadChatCount > 0
                      ? '$unreadChatCount tin nhắn mới đang chờ'
                      : 'Trao đổi trực tiếp với người bán & phòng Lab',
                  trailing: unreadChatCount > 0
                      ? AnalogBadge(
                          label: '$unreadChatCount mới',
                          variant: AnalogBadgeVariant.terracotta,
                          compact: true,
                        )
                      : null,
                  onTap: () => context.push(AppRoutes.messages),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  key: const Key('profile_community_hub_item'),
                  icon: Icons.auto_stories_outlined,
                  title: 'Cộng đồng Phim & Cẩm nang',
                  subtitle: 'Cẩm nang buồng tối, hỏi đáp Q&A & Photowalk',
                  onTap: () => context.push(AppRoutes.community),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  key: const Key('profile_workshop_tickets_item'),
                  icon: Icons.confirmation_number_outlined,
                  title: 'Vé Workshop đã đăng ký',
                  subtitle: workshopTicketCount > 0
                      ? 'Bạn đang giữ $workshopTicketCount vé QR Check-in'
                      : 'Xem lại mã QR Check-in các Workshop đã giữ chỗ',
                  trailing: workshopTicketCount > 0
                      ? AnalogBadge(
                          label: '$workshopTicketCount vé',
                          variant: AnalogBadgeVariant.sage,
                          compact: true,
                        )
                      : null,
                  onTap: () => context.push(AppRoutes.myWorkshopTickets),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  icon: Icons.location_on_outlined,
                  title: 'Sổ địa chỉ nhận & trả phim',
                  subtitle: 'Quản lý địa chỉ giao nhận mặc định',
                  onTap: () => context.push(AppRoutes.addresses),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  icon: Icons.notifications_none_rounded,
                  title: 'Trung tâm thông báo',
                  subtitle: unreadCount > 0
                      ? '$unreadCount thông báo chưa đọc'
                      : 'Tất cả thông báo đã được cập nhật',
                  trailing: unreadCount > 0
                      ? AnalogBadge(
                          label: '$unreadCount mới',
                          variant: AnalogBadgeVariant.terracotta,
                          compact: true,
                        )
                      : null,
                  onTap: () => context.push(AppRoutes.notifications),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  icon: Icons.storefront_outlined,
                  title: 'Đăng ký mở Phòng Lab / Chuyên gia / Shipper',
                  subtitle: 'Nâng cấp vai trò đối tác trên AnalogHub',
                  onTap: () => context.push(AppRoutes.roleApplications),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  icon: Icons.tune_rounded,
                  title: 'Chỉnh sửa hồ sơ & Gu chụp phim',
                  onTap: () => _openEditProfileSheet(context, ref, profile),
                ),
                const Divider(height: 1),
                _ProfileMenuItem(
                  icon: Icons.lock_outline_rounded,
                  title: 'Đổi mật khẩu & Bảo mật',
                  onTap: () => _openChangePasswordSheet(context),
                ),
              ],
            ),
          ),

          const SizedBox(height: 18),

          AnalogButton(
            key: const Key('profile_logout_button'),
            label: 'Đăng xuất',
            variant: AnalogButtonVariant.outline,
            leadingIcon: Icons.logout_rounded,
            fullWidth: true,
            onPressed: () => _confirmLogout(context, ref),
          ),
        ],
      ),
    );
  }
}

class _AvatarPickerWidget extends StatelessWidget {
  const _AvatarPickerWidget({
    required this.fullName,
    required this.avatarUrl,
    required this.isUploading,
    required this.onTap,
  });

  final String fullName;
  final String? avatarUrl;
  final bool isUploading;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final trimmedUrl = avatarUrl?.trim() ?? '';
    final hasHttpAvatar =
        trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://');
    final initials = fullName.trim().isNotEmpty
        ? fullName.trim().substring(0, 1).toUpperCase()
        : 'A';

    return InkWell(
      onTap: isUploading ? null : onTap,
      borderRadius: BorderRadius.circular(AnalogRadii.pill),
      child: Stack(
        children: [
          CircleAvatar(
            radius: 34,
            backgroundColor: AnalogColors.terracottaSubtle,
            child: ClipOval(
              child: hasHttpAvatar
                  ? CachedNetworkImage(
                      imageUrl: trimmedUrl,
                      width: 68,
                      height: 68,
                      fit: BoxFit.cover,
                      errorWidget: (_, _, _) => _AvatarInitial(initials),
                    )
                  : _AvatarInitial(initials),
            ),
          ),
          if (isUploading)
            const Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: Color(0x66191919),
                  shape: BoxShape.circle,
                ),
                child: Center(
                  child: SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
            )
          else
            Positioned(
              right: 0,
              bottom: 0,
              child: Container(
                width: 24,
                height: 24,
                decoration: BoxDecoration(
                  color: AnalogColors.terracottaCta,
                  shape: BoxShape.circle,
                  border: Border.all(color: AnalogColors.canvas, width: 2),
                ),
                child: const Icon(
                  Icons.camera_alt_outlined,
                  size: 13,
                  color: Colors.white,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _AvatarInitial extends StatelessWidget {
  const _AvatarInitial(this.letter);

  final String letter;

  @override
  Widget build(BuildContext context) {
    return Text(
      letter,
      style: AnalogTheme.editorialStyle(
        fontSize: 26,
        fontWeight: FontWeight.w600,
        color: AnalogColors.terracottaCta,
      ),
    );
  }
}

class _QuickStatItem extends StatelessWidget {
  const _QuickStatItem({
    required this.value,
    required this.label,
    this.accent = false,
    this.onTap,
  });

  final String value;
  final String label;
  final bool accent;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final content = Column(
      children: [
        Text(
          value,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            color: accent ? AnalogColors.terracottaCta : AnalogColors.ink,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 2),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
      ],
    );

    return Expanded(
      child: onTap == null
          ? content
          : InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(AnalogRadii.control),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: content,
              ),
            ),
    );
  }
}

class _VerticalStatDivider extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(width: 1, height: 28, color: AnalogColors.border);
  }
}

class _ShipperModeCard extends StatelessWidget {
  const _ShipperModeCard({
    required this.isDeliveryPartner,
    required this.onSwitchToShipper,
    required this.onApplyDeliveryPartner,
  });

  final bool isDeliveryPartner;
  final VoidCallback onSwitchToShipper;
  final VoidCallback onApplyDeliveryPartner;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AnalogColors.terracottaSubtle,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(
          color: AnalogColors.terracottaAccent.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AnalogColors.canvas,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: AnalogColors.terracottaAccent.withValues(alpha: 0.25),
                  ),
                ),
                child: const Icon(
                  Icons.two_wheeler_rounded,
                  color: AnalogColors.terracottaCta,
                  size: 22,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Chế độ Đối tác Giao nhận (Shipper)',
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        color: AnalogColors.ink,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Nhận chuyến lấy & trả cuộn phim quanh khu vực của bạn',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.inkSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          AnalogButton(
            key: Key(
              isDeliveryPartner
                  ? 'profile_switch_shipper_btn'
                  : 'profile_apply_shipper_btn',
            ),
            label: isDeliveryPartner ? 'Chuyển ngay' : 'Đăng ký Đối tác Giao nhận',
            trailingIcon: Icons.arrow_forward_rounded,
            fullWidth: true,
            onPressed: isDeliveryPartner
                ? onSwitchToShipper
                : onApplyDeliveryPartner,
          ),
        ],
      ),
    );
  }
}

class _ProfileMenuItem extends StatelessWidget {
  const _ProfileMenuItem({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.trailing,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      onTap: onTap,
      leading: Icon(icon, color: AnalogColors.inkSecondary, size: 22),
      title: Text(title, style: Theme.of(context).textTheme.bodyLarge),
      subtitle: subtitle != null
          ? Text(subtitle!, style: Theme.of(context).textTheme.bodySmall)
          : null,
      trailing:
          trailing ??
          const Icon(
            Icons.chevron_right_rounded,
            color: AnalogColors.inkMuted,
          ),
    );
  }
}

class _EditProfileSheet extends ConsumerStatefulWidget {
  const _EditProfileSheet({required this.profile});

  final UserProfile profile;

  @override
  ConsumerState<_EditProfileSheet> createState() => _EditProfileSheetState();
}

class _EditProfileSheetState extends ConsumerState<_EditProfileSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameController;
  late final TextEditingController _phoneController;
  late final Set<String> _formats;
  late final Set<String> _processes;
  late final Set<String> _tones;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.profile.fullName);
    _phoneController = TextEditingController(
      text: widget.profile.phoneNumber ?? '',
    );
    _formats = Set<String>.from(widget.profile.stylePreferences.favoriteFormats);
    _processes = Set<String>.from(
      widget.profile.stylePreferences.favoriteProcesses,
    );
    _tones = Set<String>.from(
      widget.profile.stylePreferences.preferredColorTones,
    );
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _saving = true);
    try {
      await ref
          .read(profileControllerProvider.notifier)
          .updateProfile(
            fullName: _nameController.text,
            phoneNumber: _phoneController.text,
            stylePreferences: StylePreferences(
              favoriteFormats: _formats.toList(),
              favoriteProcesses: _processes.toList(),
              preferredColorTones: _tones.toList(),
            ),
          );
      if (mounted) {
        Navigator.of(context).pop();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã lưu thay đổi hồ sơ cá nhân.')),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, bottomInset + 24),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Chỉnh sửa hồ sơ & Gu chụp phim',
                style: AnalogTheme.editorialStyle(fontSize: 20),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _nameController,
                decoration: const InputDecoration(labelText: 'Họ và tên'),
                validator: AuthValidators.validateFullName,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _phoneController,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Số điện thoại'),
                validator: AuthValidators.validateVnPhone,
              ),
              const SizedBox(height: 16),
              Text(
                'Gu chụp phim yêu thích',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (final (code, label) in [
                    ...kFilmFormatOptions,
                    ...kFilmProcessOptions,
                    ...kColorToneOptions,
                  ])
                    FilterChip(
                      label: Text(label),
                      showCheckmark: false,
                      selected:
                          _formats.contains(code) ||
                          _processes.contains(code) ||
                          _tones.contains(code),
                      onSelected: (_) {
                        setState(() {
                          if (kFilmFormatOptions.any((e) => e.$1 == code)) {
                            _formats.contains(code)
                                ? _formats.remove(code)
                                : _formats.add(code);
                          } else if (kFilmProcessOptions.any(
                            (e) => e.$1 == code,
                          )) {
                            _processes.contains(code)
                                ? _processes.remove(code)
                                : _processes.add(code);
                          } else {
                            _tones.contains(code)
                                ? _tones.remove(code)
                                : _tones.add(code);
                          }
                        });
                      },
                    ),
                ],
              ),
              const SizedBox(height: 20),
              AnalogButton(
                label: 'Lưu thay đổi',
                fullWidth: true,
                isLoading: _saving,
                onPressed: _saving ? null : _save,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ChangePasswordSheet extends ConsumerStatefulWidget {
  const _ChangePasswordSheet();

  @override
  ConsumerState<_ChangePasswordSheet> createState() =>
      _ChangePasswordSheetState();
}

class _ChangePasswordSheetState extends ConsumerState<_ChangePasswordSheet> {
  final _formKey = GlobalKey<FormState>();
  final _currentCtrl = TextEditingController();
  final _newCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();
  bool _submitting = false;

  @override
  void dispose() {
    _currentCtrl.dispose();
    _newCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _submitting = true);
    try {
      await ref
          .read(authProfileRepositoryProvider)
          .changePassword(
            currentPassword: _currentCtrl.text,
            newPassword: _newCtrl.text,
            confirmNewPassword: _confirmCtrl.text,
          );
      if (mounted) {
        Navigator.of(context).pop();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Đổi mật khẩu thành công. Các phiên đăng nhập cũ đã được thu hồi.',
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, bottomInset + 24),
      child: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Đổi mật khẩu',
              style: AnalogTheme.editorialStyle(fontSize: 20),
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _currentCtrl,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mật khẩu hiện tại'),
              validator: AuthValidators.validateLoginPassword,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _newCtrl,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mật khẩu mới'),
              validator: AuthValidators.validateStrongPassword,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _confirmCtrl,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: 'Xác nhận mật khẩu mới',
              ),
              validator: (v) =>
                  AuthValidators.validateConfirmPassword(v, _newCtrl.text),
            ),
            const SizedBox(height: 18),
            AnalogButton(
              label: 'Cập nhật mật khẩu',
              fullWidth: true,
              isLoading: _submitting,
              onPressed: _submitting ? null : _submit,
            ),
          ],
        ),
      ),
    );
  }
}
