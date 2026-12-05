import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../storage/auth_session.dart';
import '../theme/analog_colors.dart';
import '../theme/analog_theme.dart';
import '../widgets/widgets.dart';
import 'app_routes.dart';

class _NavTabSpec {
  const _NavTabSpec({
    required this.label,
    required this.icon,
    required this.activeIcon,
  });

  final String label;
  final IconData icon;
  final IconData activeIcon;
}

const List<_NavTabSpec> _photographerTabs = [
  _NavTabSpec(
    label: 'Khám phá',
    icon: Icons.explore_outlined,
    activeIcon: Icons.explore_rounded,
  ),
  _NavTabSpec(
    label: 'Chợ',
    icon: Icons.storefront_outlined,
    activeIcon: Icons.storefront_rounded,
  ),
  _NavTabSpec(
    label: 'Kho ảnh',
    icon: Icons.photo_library_outlined,
    activeIcon: Icons.photo_library_rounded,
  ),
  _NavTabSpec(
    label: 'Trợ lý AI',
    icon: Icons.auto_awesome_outlined,
    activeIcon: Icons.auto_awesome_rounded,
  ),
  _NavTabSpec(
    label: 'Cá nhân',
    icon: Icons.person_outline_rounded,
    activeIcon: Icons.person_rounded,
  ),
];

const List<_NavTabSpec> _shipperTabs = [
  _NavTabSpec(
    label: 'Đơn quanh đây',
    icon: Icons.explore_outlined,
    activeIcon: Icons.explore_rounded,
  ),
  _NavTabSpec(
    label: 'Đang giao',
    icon: Icons.local_shipping_outlined,
    activeIcon: Icons.local_shipping_rounded,
  ),
  _NavTabSpec(
    label: 'Thu nhập',
    icon: Icons.account_balance_wallet_outlined,
    activeIcon: Icons.account_balance_wallet_rounded,
  ),
  _NavTabSpec(
    label: 'Tài khoản',
    icon: Icons.person_outline_rounded,
    activeIcon: Icons.person_rounded,
  ),
];

/// Shell 5 tab dành cho Nhiếp ảnh gia / Khách hàng (khớp Stitch `63e477e169754d7eab5ef217d89e703a`).
class PhotographerShellScaffold extends StatelessWidget {
  const PhotographerShellScaffold({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  void _onTap(int index) {
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: _EditorialBottomBar(
        tabs: _photographerTabs,
        currentIndex: navigationShell.currentIndex,
        onTap: _onTap,
        usePillHighlight: false,
      ),
    );
  }
}

/// Shell 4 tab dành cho Đối tác Giao nhận / Shipper (khớp Stitch `b824106e714447698fdc658a375a6a23`).
class ShipperShellScaffold extends StatelessWidget {
  const ShipperShellScaffold({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  void _onTap(int index) {
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: _EditorialBottomBar(
        tabs: _shipperTabs,
        currentIndex: navigationShell.currentIndex,
        onTap: _onTap,
        usePillHighlight: true,
      ),
    );
  }
}

class _EditorialBottomBar extends StatelessWidget {
  const _EditorialBottomBar({
    required this.tabs,
    required this.currentIndex,
    required this.onTap,
    required this.usePillHighlight,
  });

  final List<_NavTabSpec> tabs;
  final int currentIndex;
  final ValueChanged<int> onTap;
  final bool usePillHighlight;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AnalogColors.canvas,
        border: Border(top: BorderSide(color: AnalogColors.border)),
        boxShadow: AnalogColors.navShadow,
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: [
              for (int i = 0; i < tabs.length; i++)
                Expanded(
                  child: _BottomBarItem(
                    spec: tabs[i],
                    selected: i == currentIndex,
                    usePillHighlight: usePillHighlight,
                    onTap: () => onTap(i),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BottomBarItem extends StatelessWidget {
  const _BottomBarItem({
    required this.spec,
    required this.selected,
    required this.usePillHighlight,
    required this.onTap,
  });

  final _NavTabSpec spec;
  final bool selected;
  final bool usePillHighlight;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final activeColor = AnalogColors.terracottaCta;
    final inactiveColor = AnalogColors.inkSecondary;
    final color = selected ? activeColor : inactiveColor;

    final content = Column(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Icon(selected ? spec.activeIcon : spec.icon, size: 22, color: color),
        const SizedBox(height: 3),
        Text(
          spec.label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: color,
            fontSize: 11,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
          ),
        ),
      ],
    );

    return InkWell(
      onTap: onTap,
      child: Center(
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: usePillHighlight
              ? const EdgeInsets.symmetric(horizontal: 10, vertical: 6)
              : const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
          decoration: usePillHighlight && selected
              ? BoxDecoration(
                  color: AnalogColors.terracottaFixed.withValues(alpha: 0.65),
                  borderRadius: BorderRadius.circular(12),
                )
              : null,
          child: content,
        ),
      ),
    );
  }
}

/// Màn hình khung ban đầu cho từng nhánh trong Shell (sẽ được thay bằng feature screen
/// ở các commit tiếp theo).
class ShellPlaceholderScreen extends ConsumerWidget {
  const ShellPlaceholderScreen({
    super.key,
    required this.title,
    required this.description,
    required this.icon,
    this.badgeLabel,
    this.badgeVariant = AnalogBadgeVariant.terracotta,
    this.isShipperMode = false,
    this.showModeSwitcher = false,
  });

  final String title;
  final String description;
  final IconData icon;
  final String? badgeLabel;
  final AnalogBadgeVariant badgeVariant;
  final bool isShipperMode;
  final bool showModeSwitcher;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authSessionProvider);

    return Scaffold(
      appBar: AppBar(
        title: AnalogLogo(
          iconSize: 22,
          fontSize: 19,
          subtitle: isShipperMode ? 'Đối tác Giao nhận' : null,
        ),
        actions: [
          if (isShipperMode)
            const Padding(
              padding: EdgeInsets.only(right: 16),
              child: AnalogBadge(
                label: 'Hàng nhạy sáng',
                icon: Icons.wb_sunny_outlined,
                variant: AnalogBadgeVariant.amber,
                compact: true,
              ),
            )
          else if (!session.isAuthenticated)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: TextButton(
                onPressed: () => context.go(AppRoutes.login),
                child: const Text('Đăng nhập'),
              ),
            ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
          children: [
            if (badgeLabel != null) ...[
              Align(
                alignment: Alignment.centerLeft,
                child: AnalogBadge(label: badgeLabel!, variant: badgeVariant),
              ),
              const SizedBox(height: 12),
            ],
            Text(
              title,
              style: AnalogTheme.editorialStyle(
                fontSize: 26,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 8),
            Text(description, style: Theme.of(context).textTheme.bodyMedium),
            if (showModeSwitcher) ...[
              const SizedBox(height: 20),
              _ModeSwitcherCard(isShipperMode: isShipperMode),
            ],
            const SizedBox(height: 20),
            EmptyStateView(
              icon: icon,
              title: title,
              description: description,
            ),
          ],
        ),
      ),
    );
  }
}

class _ModeSwitcherCard extends ConsumerWidget {
  const _ModeSwitcherCard({required this.isShipperMode});

  final bool isShipperMode;

  Future<void> _activateShipper(BuildContext context, WidgetRef ref) async {
    final session = ref.read(authSessionProvider);
    final notifier = ref.read(authSessionProvider.notifier);

    if (session.isAuthenticated && session.canUseShipperMode) {
      notifier.switchMode(AppMode.shipper);
      context.go(AppRoutes.shipperAvailable);
      return;
    }

    if (kDebugMode && !session.isAuthenticated) {
      // shortcut: chế độ xem trước 2 shell trước khi MOB-02 nối API đăng nhập thật, xóa khi hoàn tất MOB-02
      await notifier.setAuthenticated(
        accessToken: 'preview-session',
        user: const SessionUser(
          id: 'preview-partner',
          email: 'partner@analoghub.vn',
          fullName: 'Đối tác Giao nhận',
          roles: {UserRoles.customer, UserRoles.deliveryPartner},
        ),
      );
      notifier.switchMode(AppMode.shipper);
      if (context.mounted) {
        context.go(AppRoutes.shipperAvailable);
      }
      return;
    }

    context.go(AppRoutes.login);
  }

  void _backToPhotographer(BuildContext context, WidgetRef ref) {
    ref.read(authSessionProvider.notifier).switchMode(AppMode.photographer);
    context.go(AppRoutes.explore);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                isShipperMode
                    ? Icons.camera_alt_outlined
                    : Icons.local_shipping_outlined,
                color: AnalogColors.terracottaAccent,
                size: 20,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  isShipperMode
                      ? 'Quay về chế độ Nhiếp ảnh gia'
                      : 'Chế độ Đối tác Giao nhận',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            isShipperMode
                ? 'Khám phá phòng Lab tráng phim, xem kho ảnh số và mua bán máy ảnh phim.'
                : 'Nhận chuyến lấy và giao trả cuộn phim quanh khu vực của bạn với lộ trình rõ ràng.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 14),
          AnalogButton(
            label: isShipperMode
                ? 'Chuyển sang Nhiếp ảnh gia'
                : 'Mở chế độ Đối tác Giao nhận',
            fullWidth: true,
            leadingIcon: isShipperMode
                ? Icons.explore_outlined
                : Icons.local_shipping_outlined,
            onPressed: isShipperMode
                ? () => _backToPhotographer(context, ref)
                : () => _activateShipper(context, ref),
          ),
        ],
      ),
    );
  }
}

/// Màn hình đăng nhập khung cho MOB-01 (sẽ được thay thế hoàn chỉnh ở MOB-02).
class LoginPlaceholderScreen extends ConsumerWidget {
  const LoginPlaceholderScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(
        title: const AnalogLogo(iconSize: 22, fontSize: 19),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.go(AppRoutes.explore),
        ),
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Chào mừng trở lại AnalogHub',
                style: AnalogTheme.editorialStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.w500,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Đăng nhập để đặt lịch tráng phim, theo dõi đơn hàng và mở kho ảnh số của bạn.',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              const SizedBox(height: 28),
              AnalogButton(
                label: 'Khám phá phòng Lab ngay',
                fullWidth: true,
                onPressed: () => context.go(AppRoutes.explore),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
