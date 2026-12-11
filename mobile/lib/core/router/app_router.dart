import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../features/auth_profile/presentation/screens/address_book_screen.dart';
import '../../features/auth_profile/presentation/screens/forgot_password_screen.dart';
import '../../features/auth_profile/presentation/screens/login_screen.dart';
import '../../features/auth_profile/presentation/screens/profile_screen.dart';
import '../../features/auth_profile/presentation/screens/register_screen.dart';
import '../../features/auth_profile/presentation/screens/role_application_screen.dart';
import '../../features/marketplace/presentation/screens/listing_detail_screen.dart';
import '../../features/marketplace/presentation/screens/marketplace_screen.dart';
import '../../features/marketplace/presentation/screens/upsert_listing_screen.dart';
import '../../features/messaging/presentation/screens/chat_room_screen.dart';
import '../../features/messaging/presentation/screens/conversations_inbox_screen.dart';
import '../../features/notifications/presentation/screens/notifications_screen.dart';
import '../../features/orders_wallet/models/orders_wallet_models.dart';
import '../../features/orders_wallet/presentation/screens/lab_order_detail_screen.dart';
import '../../features/orders_wallet/presentation/screens/market_order_detail_screen.dart';
import '../../features/orders_wallet/presentation/screens/orders_wallet_screen.dart';
import '../storage/auth_session.dart';
import '../widgets/analog_badge.dart';
import 'app_routes.dart';
import 'app_shells.dart';

const Set<String> _authOnlyGuestPaths = {
  AppRoutes.login,
  AppRoutes.register,
  AppRoutes.forgotPassword,
};

const Set<String> _authenticatedOnlyPaths = {
  AppRoutes.addresses,
  AppRoutes.roleApplications,
  AppRoutes.notifications,
  AppRoutes.marketplaceCreate,
};

/// Hàm kiểm tra RoleGuard thuần để dùng trong `GoRouter.redirect` và unit test.
String? evaluateAppRedirect(AuthSessionState session, String location) {
  final isShipperRoute = location.startsWith(AppRoutes.shipperPrefix);

  if (isShipperRoute) {
    if (!session.isAuthenticated) {
      final encoded = Uri.encodeQueryComponent(location);
      return '${AppRoutes.login}?from=$encoded';
    }
    if (!session.canUseShipperMode) {
      return AppRoutes.profile;
    }
  }

  final isOrdersRoute =
      location == AppRoutes.ordersWallet ||
      location.startsWith('${AppRoutes.ordersWallet}/');
  final isMarketplaceEditRoute =
      location.startsWith('/marketplace/listings/') &&
      location.endsWith('/edit');
  final isMessagesRoute =
      location == AppRoutes.messages ||
      location.startsWith('${AppRoutes.messages}/');

  if ((_authenticatedOnlyPaths.contains(location) ||
          isOrdersRoute ||
          isMarketplaceEditRoute ||
          isMessagesRoute) &&
      !session.isAuthenticated) {
    final encoded = Uri.encodeQueryComponent(location);
    return '${AppRoutes.login}?from=$encoded';
  }

  if (_authOnlyGuestPaths.contains(location) && session.isAuthenticated) {
    return session.mode == AppMode.shipper && session.canUseShipperMode
        ? AppRoutes.shipperAvailable
        : AppRoutes.explore;
  }

  return null;
}

class _RouterRefreshListenable extends ChangeNotifier {
  void notify() => notifyListeners();
}

final appRouterProvider = Provider<GoRouter>((ref) {
  final refreshListenable = _RouterRefreshListenable();
  ref.listen<AuthSessionState>(authSessionProvider, (_, _) {
    refreshListenable.notify();
  });
  ref.onDispose(refreshListenable.dispose);

  final rootNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'root');

  final router = GoRouter(
    navigatorKey: rootNavigatorKey,
    initialLocation: AppRoutes.explore,
    refreshListenable: refreshListenable,
    redirect: (context, state) {
      final session = ref.read(authSessionProvider);
      return evaluateAppRedirect(session, state.matchedLocation);
    },
    routes: [
      GoRoute(
        path: AppRoutes.login,
        builder: (context, state) =>
            LoginScreen(redirectFrom: state.uri.queryParameters['from']),
      ),
      GoRoute(
        path: AppRoutes.register,
        builder: (context, state) => const RegisterScreen(),
      ),
      GoRoute(
        path: AppRoutes.forgotPassword,
        builder: (context, state) => const ForgotPasswordScreen(),
      ),
      GoRoute(
        path: AppRoutes.addresses,
        builder: (context, state) => const AddressBookScreen(),
      ),
      GoRoute(
        path: AppRoutes.roleApplications,
        builder: (context, state) => RoleApplicationScreen(
          initialRole: state.uri.queryParameters['role'],
        ),
      ),
      GoRoute(
        path: AppRoutes.notifications,
        builder: (context, state) => const NotificationsScreen(),
      ),
      GoRoute(
        path: AppRoutes.ordersWallet,
        builder: (context, state) => OrdersWalletScreen(
          initialTab: OrdersWalletTab.fromQuery(
            state.uri.queryParameters['tab'],
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.labOrderDetail,
        builder: (context, state) => LabOrderDetailScreen(
          orderId: state.pathParameters['orderId']!,
        ),
      ),
      GoRoute(
        path: AppRoutes.marketOrderDetail,
        builder: (context, state) => MarketOrderDetailScreen(
          orderId: state.pathParameters['orderId']!,
        ),
      ),
      GoRoute(
        path: AppRoutes.marketplaceCreate,
        builder: (context, state) => const UpsertListingScreen(),
      ),
      GoRoute(
        path: AppRoutes.marketplaceEdit,
        builder: (context, state) => UpsertListingScreen(
          editingListingId: state.pathParameters['listingId'],
        ),
      ),
      GoRoute(
        path: AppRoutes.marketplaceDetail,
        builder: (context, state) => ListingDetailScreen(
          slugOrId: state.pathParameters['slugOrId']!,
        ),
      ),
      GoRoute(
        path: AppRoutes.messages,
        builder: (context, state) => const ConversationsInboxScreen(),
      ),
      GoRoute(
        path: AppRoutes.chatRoom,
        builder: (context, state) {
          final q = state.uri.queryParameters;
          final parsedPrice = q['ctxPrice'] != null
              ? num.tryParse(q['ctxPrice']!)
              : null;
          return ChatRoomScreen(
            conversationId: state.pathParameters['conversationId']!,
            counterpartyName: q['name'],
            counterpartyRole: q['role'],
            contextTitle: q['ctxTitle'],
            contextPriceVnd: parsedPrice,
            contextImageUrl: q['ctxImg'],
            contextType: q['ctxType'],
            contextReferenceId: q['ctxRef'],
          );
        },
      ),

      // 1. Photographer 5-tab Shell
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return PhotographerShellScaffold(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.explore,
                builder: (context, state) => const ShellPlaceholderScreen(
                  title: 'Khám phá Phòng Lab',
                  description:
                      'Tìm phòng tráng và quét phim gần bạn, so sánh máy scan và đặt lịch chỉ trong vài bước.',
                  icon: Icons.explore_outlined,
                  badgeLabel: 'Phòng Lab uy tín',
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.marketplace,
                builder: (context, state) => const MarketplaceScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.archive,
                builder: (context, state) => const ShellPlaceholderScreen(
                  title: 'Kho ảnh số của tôi',
                  description:
                      'Lưu giữ trọn vẹn từng cuộn phim theo đúng tỉ lệ khung hình gốc và bảng Contact Sheet.',
                  icon: Icons.photo_library_outlined,
                  badgeLabel: 'Ảnh gốc sắc nét',
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.aiAssistant,
                builder: (context, state) => const ShellPlaceholderScreen(
                  title: 'Trợ lý Nhiếp ảnh AI',
                  description:
                      'Gợi ý chọn dòng phim theo ánh sáng, nhận xét ảnh scan và giải đáp kỹ thuật buồng tối.',
                  icon: Icons.auto_awesome_outlined,
                  badgeLabel: 'Tư vấn tức thì',
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.profile,
                builder: (context, state) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),

      // 2. Shipper 4-tab Shell (Delivery Partner)
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return ShipperShellScaffold(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.shipperAvailable,
                builder: (context, state) => const ShellPlaceholderScreen(
                  title: 'Đơn quanh đây',
                  description:
                      'Nhận các chuyến lấy cuộn phim từ khách hàng đến phòng Lab và giao trả phim âm bản gần bạn.',
                  icon: Icons.explore_outlined,
                  badgeLabel: 'Đang nhận đơn',
                  badgeVariant: AnalogBadgeVariant.sage,
                  isShipperMode: true,
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.shipperActive,
                builder: (context, state) => const ShellPlaceholderScreen(
                  title: 'Chuyến đang giao',
                  description:
                      'Theo dõi lộ trình Khách hàng ↔ Phòng Lab, quét mã QR túi phim và chụp ảnh xác nhận bàn giao.',
                  icon: Icons.local_shipping_outlined,
                  badgeLabel: 'Bảo quản tránh nắng nóng',
                  badgeVariant: AnalogBadgeVariant.amber,
                  isShipperMode: true,
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.shipperEarnings,
                builder: (context, state) => const ShellPlaceholderScreen(
                  title: 'Thu nhập đối tác',
                  description:
                      'Xem cước phí hoàn thành trong ngày, lịch sử chuyến giao và số dư sẵn sàng rút về ngân hàng.',
                  icon: Icons.account_balance_wallet_outlined,
                  badgeLabel: 'Minh bạch theo chuyến',
                  badgeVariant: AnalogBadgeVariant.sage,
                  isShipperMode: true,
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.shipperAccount,
                builder: (context, state) => const ShellPlaceholderScreen(
                  title: 'Tài khoản Đối tác',
                  description:
                      'Cập nhật trạng thái nhận đơn và chuyển nhanh về chế độ Nhiếp ảnh gia bất cứ lúc nào.',
                  icon: Icons.person_outline_rounded,
                  badgeLabel: 'Đối tác Giao nhận',
                  isShipperMode: true,
                  showModeSwitcher: true,
                ),
              ),
            ],
          ),
        ],
      ),
    ],
  );

  ref.onDispose(router.dispose);
  return router;
});
