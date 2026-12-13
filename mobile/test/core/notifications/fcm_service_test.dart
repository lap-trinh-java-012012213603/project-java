import 'dart:async';
import 'dart:convert';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/notifications/fcm_service.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/features/notifications/data/notification_repository.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

class _InMemoryTokenStorage implements TokenStorage {
  String? accessToken = 'valid-jwt';
  String? refreshToken = 'valid-refresh';
  String? userJson;

  @override
  Future<void> clearAll() async {
    accessToken = null;
    refreshToken = null;
    userJson = null;
  }

  @override
  Future<String?> readAccessToken() async => accessToken;

  @override
  Future<String?> readRefreshToken() async => refreshToken;

  @override
  Future<String?> readUserJson() async => userJson;

  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {
    this.accessToken = accessToken;
    if (refreshToken != null) this.refreshToken = refreshToken;
  }

  @override
  Future<void> saveUserJson(String userJson) async => this.userJson = userJson;
}

class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.handler);

  final Future<ResponseBody> Function(RequestOptions options) handler;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) => handler(options);

  @override
  void close({bool force = false}) {}
}

class _ShownLocalNotification {
  const _ShownLocalNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.payload,
  });

  final int id;
  final String title;
  final String body;
  final String payload;
}

class _FakeFcmPlatformBridge implements FcmPlatformBridge {
  _FakeFcmPlatformBridge({
    this.firebaseReady = true,
    this.permissionGranted = true,
    this.initialToken,
    this.initialNotificationData,
  });

  final bool firebaseReady;
  final bool permissionGranted;
  final String? initialToken;
  final Map<String, dynamic>? initialNotificationData;

  final tokenRefreshController = StreamController<String>.broadcast();
  final foregroundMsgController =
      StreamController<IncomingPushNotification>.broadcast();
  final openedAppController =
      StreamController<Map<String, dynamic>>.broadcast();

  void Function(String? payload)? _onSelectPayload;
  final List<_ShownLocalNotification> shownNotifications = [];
  bool localNotificationsInitialized = false;

  @override
  Future<bool> ensureFirebaseReady() async => firebaseReady;

  @override
  Future<bool> requestPermission() async => permissionGranted;

  @override
  Future<String?> getToken() async => initialToken;

  @override
  Stream<String> get onTokenRefresh => tokenRefreshController.stream;

  @override
  Stream<IncomingPushNotification> get onForegroundMessage =>
      foregroundMsgController.stream;

  @override
  Stream<Map<String, dynamic>> get onNotificationOpenedApp =>
      openedAppController.stream;

  @override
  Future<Map<String, dynamic>?> getInitialNotificationData() async =>
      initialNotificationData;

  @override
  Future<void> initLocalNotifications({
    required void Function(String? payload) onSelectPayload,
  }) async {
    localNotificationsInitialized = true;
    _onSelectPayload = onSelectPayload;
  }

  @override
  Future<void> showLocalNotification({
    required int id,
    required String title,
    required String body,
    required String payload,
  }) async {
    shownNotifications.add(
      _ShownLocalNotification(
        id: id,
        title: title,
        body: body,
        payload: payload,
      ),
    );
  }

  void simulateLocalNotificationTap(String payload) {
    _onSelectPayload?.call(payload);
  }

  Future<void> close() async {
    await tokenRefreshController.close();
    await foregroundMsgController.close();
    await openedAppController.close();
  }
}

ResponseBody _okJson(Object data) {
  return ResponseBody.fromString(
    jsonEncode({'success': true, 'code': 'SUCCESS', 'data': data}),
    200,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  const validTokenA =
      'fcm-android-token-0123456789abcdef0123456789abcdef';
  const validTokenB =
      'fcm-ios-refreshed-token-0123456789abcdef0123456789';

  group('MOB-12 FcmService Conditional Lifecycle & Device Token API', () {
    test(
      'skips Firebase/FCM setup gracefully when Firebase config is absent',
      () async {
        final storage = _InMemoryTokenStorage();
        final calls = <String>[];
        final dio = createAnalogDio(
          baseUrl: 'http://localhost:8080',
          tokenStorage: storage,
          httpClientAdapter: _StubAdapter((options) async {
            calls.add('${options.method} ${options.path}');
            return _okJson({});
          }),
        );
        final bridge = _FakeFcmPlatformBridge(firebaseReady: false);
        addTearDown(bridge.close);

        final service = FcmService(
          repository: NotificationRepository(dio: dio),
          bridge: bridge,
          readAuthSession: () => const AuthSessionState(isAuthenticated: true),
          switchAppMode: (_) => true,
          navigate: (_) {},
          platformOverride: TargetPlatform.android,
          isWebOverride: false,
        );

        final ready = await service.initialize();
        expect(ready, isFalse);
        expect(service.isFirebaseAvailable, isFalse);
        expect(bridge.localNotificationsInitialized, isFalse);
        expect(calls, isEmpty);
      },
    );

    test(
      'requests permission, registers FCM token on POST /api/v1/notifications/device-tokens, deduplicates, handles refresh & deactivates on logout',
      () async {
        final storage = _InMemoryTokenStorage();
        final capturedRequests = <Map<String, dynamic>>[];

        final dio = createAnalogDio(
          baseUrl: 'http://localhost:8080',
          tokenStorage: storage,
          httpClientAdapter: _StubAdapter((options) async {
            capturedRequests.add({
              'method': options.method,
              'path': options.path,
              'data': options.data,
            });
            return _okJson({'active': true});
          }),
        );

        final bridge = _FakeFcmPlatformBridge(
          firebaseReady: true,
          permissionGranted: true,
          initialToken: validTokenA,
        );
        addTearDown(bridge.close);

        var session = const AuthSessionState(
          isHydrated: true,
          isAuthenticated: true,
          accessToken: 'valid-jwt',
          user: SessionUser(
            id: 'u-1',
            email: 'quan@analoghub.vn',
            fullName: 'Quân',
            roles: {UserRoles.customer},
          ),
        );

        final service = FcmService(
          repository: NotificationRepository(dio: dio),
          bridge: bridge,
          readAuthSession: () => session,
          switchAppMode: (_) => true,
          navigate: (_) {},
          platformOverride: TargetPlatform.android,
          isWebOverride: false,
        );
        addTearDown(service.dispose);

        final ready = await service.initialize();
        expect(ready, isTrue);
        expect(service.isFirebaseAvailable, isTrue);
        expect(bridge.localNotificationsInitialized, isTrue);
        expect(service.lastRegisteredToken, validTokenA);
        expect(capturedRequests, hasLength(1));
        expect(
          capturedRequests.first['path'],
          '/api/v1/notifications/device-tokens',
        );
        expect(capturedRequests.first['method'], 'POST');
        expect(capturedRequests.first['data'], {
          'devicePlatform': 'ANDROID',
          'fcmToken': validTokenA,
        });

        // Đồng bộ lại cùng token -> không gọi trùng API
        final secondSync = await service.syncTokenForCurrentSession();
        expect(secondSync, isTrue);
        expect(capturedRequests, hasLength(1));

        // Token ngắn dưới 32 ký tự bị bỏ qua theo ràng buộc backend
        bridge.tokenRefreshController.add('too-short-token');
        await Future<void>.delayed(const Duration(milliseconds: 20));
        expect(capturedRequests, hasLength(1));

        // Token refresh hợp lệ -> tự đăng ký lại
        bridge.tokenRefreshController.add(validTokenB);
        await Future<void>.delayed(const Duration(milliseconds: 20));
        expect(capturedRequests, hasLength(2));
        expect(capturedRequests[1]['data'], {
          'devicePlatform': 'ANDROID',
          'fcmToken': validTokenB,
        });
        expect(service.lastRegisteredToken, validTokenB);

        // Đăng xuất -> gửi DELETE /api/v1/notifications/device-tokens
        await service.unregisterCurrentToken();
        session = const AuthSessionState(isHydrated: true, isAuthenticated: false);
        await service.syncWithAuthSession(next: session);

        expect(capturedRequests, hasLength(3));
        expect(capturedRequests[2]['method'], 'DELETE');
        expect(
          capturedRequests[2]['path'],
          '/api/v1/notifications/device-tokens',
        );
        expect(capturedRequests[2]['data'], {'fcmToken': validTokenB});
        expect(service.lastRegisteredToken, isNull);
      },
    );

    test(
      'displays foreground notification via local notifications and navigates on tap or terminated launch',
      () async {
        final storage = _InMemoryTokenStorage();
        final dio = createAnalogDio(
          baseUrl: 'http://localhost:8080',
          tokenStorage: storage,
          httpClientAdapter: _StubAdapter((_) async => _okJson({})),
        );

        final bridge = _FakeFcmPlatformBridge(
          firebaseReady: true,
          permissionGranted: true,
          initialToken: validTokenA,
          initialNotificationData: const {
            'targetScreen': 'LAB_ORDER_DETAIL',
            'orderId': 'ord-terminated-1',
          },
        );
        addTearDown(bridge.close);

        final switchedModes = <AppMode>[];
        final navigatedTargets = <NotificationNavigationTarget>[];

        final service = FcmService(
          repository: NotificationRepository(dio: dio),
          bridge: bridge,
          readAuthSession: () => const AuthSessionState(
            isHydrated: true,
            isAuthenticated: true,
            accessToken: 'valid-jwt',
            user: SessionUser(
              id: 'u-partner',
              email: 'partner@analoghub.vn',
              fullName: 'Đối tác',
              roles: {UserRoles.customer, UserRoles.deliveryPartner},
            ),
          ),
          switchAppMode: (mode) {
            switchedModes.add(mode);
            return true;
          },
          navigate: navigatedTargets.add,
          platformOverride: TargetPlatform.iOS,
          isWebOverride: false,
        );
        addTearDown(service.dispose);

        await service.initialize();

        // 1. Terminated launch từ getInitialMessage
        expect(
          navigatedTargets.first.location,
          AppRoutes.labOrderDetailPath('ord-terminated-1'),
        );

        // 2. Foreground message -> hiện local notification -> tap mở Chat
        bridge.foregroundMsgController.add(
          const IncomingPushNotification(
            title: 'Tin nhắn mới từ Trần Minh Hoàng',
            body: 'Mình đồng ý giá 8.200.000 ₫ nhé.',
            data: {
              'targetScreen': 'CHAT_CONVERSATION',
              'conversationId': 'conv-99',
            },
          ),
        );
        await Future<void>.delayed(const Duration(milliseconds: 20));
        expect(bridge.shownNotifications, hasLength(1));
        expect(
          bridge.shownNotifications.first.title,
          'Tin nhắn mới từ Trần Minh Hoàng',
        );

        bridge.simulateLocalNotificationTap(
          bridge.shownNotifications.first.payload,
        );
        expect(
          navigatedTargets.last.location,
          AppRoutes.chatRoomPath('conv-99'),
        );

        // 3. Background tap cho Shipper -> bật Shipper mode & vào màn Shipper
        bridge.openedAppController.add(const {
          'targetScreen': 'SHIPPER_AVAILABLE_TASKS',
          'deliveryTaskId': 'task-88',
        });
        await Future<void>.delayed(const Duration(milliseconds: 20));
        expect(switchedModes, [AppMode.shipper]);
        expect(navigatedTargets.last.location, AppRoutes.shipperAvailable);
        expect(navigatedTargets.last.requiresShipperMode, isTrue);
      },
    );
  });

  group('MOB-12 resolveNotificationNavigationTarget', () {
    test('routes Order, Chat, Archive, Workshop, Wallet and Shipper payloads accurately', () {
      expect(
        resolveNotificationNavigationTarget({
          'targetScreen': 'LAB_ORDER_DETAIL',
          'orderId': 'ord-1',
        }).location,
        '/orders-wallet/lab/ord-1',
      );
      expect(
        resolveNotificationNavigationTarget(
          {'orderId': 'ord-sla', 'rollId': 'roll-sla'},
          notificationType: 'ROLL_SLA_DELAYED',
        ).location,
        '/orders-wallet/lab/ord-sla',
      );
      expect(
        resolveNotificationNavigationTarget({
          'targetScreen': 'MARKETPLACE_ORDER_DETAIL',
          'marketOrderId': 'mkt-77',
        }).location,
        '/orders-wallet/market/mkt-77',
      );
      expect(
        resolveNotificationNavigationTarget({
          'targetScreen': 'CHAT_CONVERSATION',
          'conversationId': 'conv-42',
        }).location,
        '/messages/conv-42',
      );
      expect(
        resolveNotificationNavigationTarget({
          'targetScreen': 'ARCHIVE_ROLL_DETAIL',
          'rollId': 'roll-12',
        }).location,
        '/archive/rolls/roll-12',
      );
      expect(
        resolveNotificationNavigationTarget({
          'targetScreen': 'DIGITAL_ARCHIVE',
        }).location,
        '/archive',
      );
      expect(
        resolveNotificationNavigationTarget({
          'targetScreen': 'WORKSHOP_TICKET',
        }).location,
        '/community/my-tickets',
      );
      expect(
        resolveNotificationNavigationTarget({
          'targetScreen': 'WALLET_DETAIL',
        }).location,
        '/orders-wallet?tab=wallet',
      );

      final shipperTarget = resolveNotificationNavigationTarget(
        {
          'targetScreen': 'DELIVERY_TRACKING',
          'deliveryTaskId': 'task-1',
          'orderId': 'ord-1',
        },
        canUseShipperMode: true,
      );
      expect(shipperTarget.location, AppRoutes.shipperActive);
      expect(shipperTarget.requiresShipperMode, isTrue);

      final customerDeliveryTarget = resolveNotificationNavigationTarget(
        {
          'targetScreen': 'DELIVERY_TRACKING',
          'deliveryTaskId': 'task-1',
          'orderId': 'ord-1',
        },
        canUseShipperMode: false,
      );
      expect(customerDeliveryTarget.location, '/orders-wallet/lab/ord-1');
      expect(customerDeliveryTarget.requiresShipperMode, isFalse);
    });
  });
}
