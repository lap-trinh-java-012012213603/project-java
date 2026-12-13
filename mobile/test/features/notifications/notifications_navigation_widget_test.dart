import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/notifications/presentation/screens/notifications_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

class _InMemoryStorage implements TokenStorage {
  @override
  Future<void> clearAll() async {}
  @override
  Future<String?> readAccessToken() async => 'valid-jwt';
  @override
  Future<String?> readRefreshToken() async => 'valid-refresh';
  @override
  Future<String?> readUserJson() async => null;
  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {}
  @override
  Future<void> saveUserJson(String userJson) async {}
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

class _SilentStompClient extends StompClient {
  _SilentStompClient({required super.config});
  @override
  void activate() {}
  @override
  void deactivate() {}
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
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  testWidgets(
    'NotificationsScreen marks notification as read and navigates to target order or chat screen on tap',
    (tester) async {
      final patchedPaths = <String>[];
      final storage = _InMemoryStorage();

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.method == 'PATCH') {
            patchedPaths.add(options.path);
            return _okJson({'updated': true});
          }
          if (options.path == '/api/v1/notifications') {
            return _okJson({
              'unreadCount': 2,
              'items': [
                {
                  'id': 'notif-order-1',
                  'notificationType': 'LAB_ORDER_UPDATE',
                  'title': 'Cuộn phim đã tráng xong',
                  'body': 'Nhấn để mở chi tiết đơn LAB-2026-01.',
                  'isRead': false,
                  'createdAt': '2026-12-13T08:00:00Z',
                  'actionPayload': {
                    'targetScreen': 'LAB_ORDER_DETAIL',
                    'orderId': 'ord-99',
                  },
                },
                {
                  'id': 'notif-chat-1',
                  'notificationType': 'COMMUNITY_ACTIVITY',
                  'title': 'Tin nhắn mới từ người bán',
                  'body': 'Nhấn để trả lời trong hộp thoại.',
                  'isRead': true,
                  'createdAt': '2026-12-13T07:50:00Z',
                  'actionPayload': {
                    'targetScreen': 'CHAT_CONVERSATION',
                    'conversationId': 'conv-55',
                  },
                },
              ],
              'page': 0,
              'size': 20,
              'totalElements': 2,
              'totalPages': 1,
            });
          }
          return _okJson({});
        }),
      );

      final stomp = StompClientManager(
        wsUrl: 'ws://localhost:8080/ws',
        tokenStorage: storage,
        clientBuilder: (config) => _SilentStompClient(config: config),
      );

      final router = GoRouter(
        initialLocation: '/notifications',
        routes: [
          GoRoute(
            path: '/notifications',
            builder: (_, _) => const NotificationsScreen(),
          ),
          GoRoute(
            path: '/orders-wallet/lab/:orderId',
            builder: (_, state) => Scaffold(
              body: Text('ORDER:${state.pathParameters['orderId']}'),
            ),
          ),
          GoRoute(
            path: '/messages/:conversationId',
            builder: (_, state) => Scaffold(
              body: Text('CHAT:${state.pathParameters['conversationId']}'),
            ),
          ),
        ],
      );
      addTearDown(router.dispose);

      final container = ProviderContainer(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          dioProvider.overrideWithValue(dio),
          stompClientManagerProvider.overrideWithValue(stomp),
        ],
      );
      addTearDown(() {
        stomp.dispose();
        container.dispose();
      });

      await container.read(authSessionProvider.notifier).setAuthenticated(
        accessToken: 'valid-jwt',
        user: const SessionUser(
          id: 'u-1',
          email: 'khach@analoghub.vn',
          fullName: 'Khách hàng',
          roles: {UserRoles.customer},
        ),
      );

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AnalogTheme.light(),
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Cuộn phim đã tráng xong'));
      await tester.pumpAndSettle();

      expect(patchedPaths, contains('/api/v1/notifications/notif-order-1/read'));
      expect(find.text('ORDER:ord-99'), findsOneWidget);

      router.pop();
      await tester.pumpAndSettle();

      await tester.tap(find.text('Tin nhắn mới từ người bán'));
      await tester.pumpAndSettle();
      expect(find.text('CHAT:conv-55'), findsOneWidget);
    },
  );
}
