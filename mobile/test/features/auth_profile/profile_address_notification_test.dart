import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/network/s3_upload_client.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/auth_profile/data/auth_profile_repository.dart';
import 'package:analoghub_mobile/features/auth_profile/models/auth_profile_models.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/widgets/inline_address_sheet.dart';
import 'package:analoghub_mobile/features/notifications/presentation/controllers/notification_controller.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

class _InMemoryStorage implements TokenStorage {
  String? accessToken = 'valid-token';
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

class _NoopGoogleSource implements GoogleIdTokenSource {
  @override
  Future<String?> obtainIdToken() async => null;
  @override
  Future<void> signOut() async {}
}

class _FakeStompClient extends StompClient {
  _FakeStompClient({required super.config});
  final Map<String, StompFrameCallback> callbacks = {};

  @override
  void activate() {}

  @override
  void deactivate() {}

  @override
  StompUnsubscribe subscribe({
    required String destination,
    required StompFrameCallback callback,
    Map<String, String>? headers,
  }) {
    callbacks[destination] = callback;
    return ({Map<String, String>? unsubscribeHeaders}) {
      callbacks.remove(destination);
    };
  }
}

ResponseBody _json(Object data, {int status = 200}) {
  return ResponseBody.fromString(
    jsonEncode({'success': true, 'code': 'SUCCESS', 'data': data}),
    status,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  test('uploadAvatarWithPresign executes 3-step presign -> S3 PUT (no auth) -> confirm avatarKey', () async {
    final storage = _InMemoryStorage();
    final apiCalls = <String>[];
    RequestOptions? s3Options;

    final apiDio = createAnalogDio(
      baseUrl: 'http://localhost:8080',
      tokenStorage: storage,
      httpClientAdapter: _StubAdapter((options) async {
        apiCalls.add('${options.method} ${options.path}');
        if (options.path == '/api/v1/users/me/avatar/presign') {
          return _json({
            'objectKey': 'public/avatars/u-1/avatar.jpg',
            'uploadPutUrl': 'https://minio.local/analoghub/avatar.jpg?sig=1',
            'expiresInSeconds': 300,
          });
        }
        if (options.path == '/api/v1/users/me/avatar' &&
            options.method == 'PUT') {
          return _json({
            'id': 'u-1',
            'email': 'quan@analoghub.vn',
            'fullName': 'Nguyễn Minh Quân',
            'avatarKey': 'public/avatars/u-1/avatar.jpg',
            'avatarUrl': 'https://cdn.analoghub.vn/public/avatars/u-1/avatar.jpg',
            'roles': ['CUSTOMER'],
          });
        }
        return _json({});
      }),
    );

    final s3Dio = Dio()
      ..httpClientAdapter = _StubAdapter((options) async {
        s3Options = options;
        return ResponseBody.fromString('', 200);
      });

    final repo = AuthProfileRepository(
      dio: apiDio,
      s3UploadClient: S3UploadClient(dio: s3Dio),
      googleIdTokenSource: _NoopGoogleSource(),
    );

    final updated = await repo.uploadAvatarWithPresign(
      fileName: 'avatar.jpg',
      contentType: 'image/jpeg',
      bytes: Uint8List.fromList([10, 20, 30]),
    );

    expect(apiCalls, [
      'POST /api/v1/users/me/avatar/presign',
      'PUT /api/v1/users/me/avatar',
    ]);
    expect(s3Options?.method, 'PUT');
    expect(s3Options?.headers['Authorization'], isNull);
    expect(s3Options?.headers['Idempotency-Key'], isNull);
    expect(updated.avatarKey, 'public/avatars/u-1/avatar.jpg');
  });

  test('NotificationController loads list, ingests live STOMP notification and marks read', () async {
    final storage = _InMemoryStorage();
    final patchedPaths = <String>[];
    final dio = createAnalogDio(
      baseUrl: 'http://localhost:8080',
      tokenStorage: storage,
      httpClientAdapter: _StubAdapter((options) async {
        if (options.method == 'PATCH') {
          patchedPaths.add(options.path);
          return _json({'updated': true});
        }
        return _json({
          'unreadCount': 1,
          'items': [
            {
              'id': 'n-1',
              'notificationType': 'ORDER_READY',
              'title': 'Cuộn phim đã quét xong',
              'body': 'Saigon Analog Lab đã trả 36 ảnh vào Kho số.',
              'isRead': false,
              'createdAt': '2026-12-06T01:00:00Z',
            },
          ],
          'page': 0,
          'size': 20,
          'totalElements': 1,
          'totalPages': 1,
        });
      }),
    );

    final stompManager = StompClientManager(
      wsUrl: 'ws://localhost:8080/ws',
      tokenStorage: storage,
      clientBuilder: (config) => _FakeStompClient(config: config),
    );

    final container = ProviderContainer(
      overrides: [
        tokenStorageProvider.overrideWithValue(storage),
        dioProvider.overrideWithValue(dio),
        stompClientManagerProvider.overrideWithValue(stompManager),
      ],
    );
    addTearDown(container.dispose);

    await container
        .read(authSessionProvider.notifier)
        .setAuthenticated(
          accessToken: 'valid-token',
          user: const SessionUser(
            id: 'u-1',
            email: 'quan@analoghub.vn',
            fullName: 'Quân',
            roles: {UserRoles.customer},
          ),
        );

    final controller = container.read(notificationControllerProvider.notifier);
    await controller.load();
    expect(container.read(notificationControllerProvider).unreadCount, 1);

    // Đẩy sự kiện STOMP realtime mới + kiểm tra chống trùng
    controller.handleIncomingPayload({
      'id': 'n-2',
      'notificationType': 'DELIVERY_ACCEPTED',
      'title': 'Tài xế đã nhận cuộn phim',
      'body': 'Đối tác đang di chuyển tới Saigon Analog Lab.',
      'isRead': false,
      'createdAt': '2026-12-06T01:05:00Z',
    });
    controller.handleIncomingPayload({
      'id': 'n-2',
      'notificationType': 'DELIVERY_ACCEPTED',
      'title': 'Duplicate',
      'body': 'Duplicate',
      'isRead': false,
      'createdAt': '2026-12-06T01:05:00Z',
    });

    final afterPush = container.read(notificationControllerProvider);
    expect(afterPush.items.length, 2);
    expect(afterPush.unreadCount, 2);

    await controller.markAsRead('n-2');
    expect(container.read(notificationControllerProvider).unreadCount, 1);
    expect(patchedPaths, contains('/api/v1/notifications/n-2/read'));

    await controller.markAllAsRead();
    expect(container.read(notificationControllerProvider).unreadCount, 0);
    expect(patchedPaths, contains('/api/v1/notifications/read-all'));
  });

  testWidgets('InlineAddressSheet validates and creates a new address returning UserAddress', (
    tester,
  ) async {
    final storage = _InMemoryStorage();
    final createdAddresses = <Map<String, dynamic>>[];

    final dio = createAnalogDio(
      baseUrl: 'http://localhost:8080',
      tokenStorage: storage,
      httpClientAdapter: _StubAdapter((options) async {
        if (options.method == 'POST' &&
            options.path == '/api/v1/users/me/addresses') {
          final body = Map<String, dynamic>.from(options.data as Map);
          final saved = {'id': 'addr-new', ...body};
          createdAddresses.add(saved);
          return _json(saved, status: 201);
        }
        if (options.method == 'GET' &&
            options.path == '/api/v1/users/me/addresses') {
          return _json(createdAddresses);
        }
        return _json({});
      }),
    );

    UserAddress? result;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          dioProvider.overrideWithValue(dio),
        ],
        child: MaterialApp(
          theme: AnalogTheme.light(),
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: ElevatedButton(
                  onPressed: () async {
                    result = await showInlineAddressSheet(
                      context,
                      startInFormMode: true,
                    );
                  },
                  child: const Text('Open Sheet'),
                ),
              ),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open Sheet'));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const Key('address_recipient_name_field')),
      'Nguyễn Minh Quân',
    );
    await tester.enterText(
      find.byKey(const Key('address_recipient_phone_field')),
      '0909123456',
    );
    await tester.enterText(
      find.byKey(const Key('address_full_detail_field')),
      '42 Nguyễn Huệ, Lầu 3, Chung cư cũ',
    );

    final saveBtn = find.byKey(const Key('address_save_button'));
    await tester.ensureVisible(saveBtn);
    await tester.tap(saveBtn);
    await tester.pumpAndSettle();

    expect(result, isNotNull);
    expect(result!.id, 'addr-new');
    expect(result!.recipientName, 'Nguyễn Minh Quân');
    expect(result!.provinceCode, '79');
  });
}
