import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/app.dart';
import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/notifications/fcm_service.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/features/delivery/data/delivery_partner_repository.dart';
import 'package:analoghub_mobile/features/delivery/models/delivery_partner_models.dart';
import 'package:analoghub_mobile/features/delivery/presentation/controllers/delivery_partner_controllers.dart';
import 'package:analoghub_mobile/features/orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

class _PreseededPartnerStorage implements TokenStorage {
  String? _accessToken = 'partner-jwt';
  String? _refreshToken = 'partner-refresh';
  String? _userJson = jsonEncode({
    'id': 'u-partner',
    'email': 'partner@analoghub.vn',
    'fullName': 'Nguyễn Minh Quân',
    'phoneNumber': '0912345678',
    'roles': ['CUSTOMER', 'DELIVERY_PARTNER'],
  });

  @override
  Future<void> clearAll() async {
    _accessToken = null;
    _refreshToken = null;
    _userJson = null;
  }

  @override
  Future<String?> readAccessToken() async => _accessToken;

  @override
  Future<String?> readRefreshToken() async => _refreshToken;

  @override
  Future<String?> readUserJson() async => _userJson;

  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {
    _accessToken = accessToken;
    if (refreshToken != null) _refreshToken = refreshToken;
  }

  @override
  Future<void> saveUserJson(String userJson) async => _userJson = userJson;
}

class _StubAdapter implements HttpClientAdapter {
  final List<String> registeredTokens = [];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    Object data = {};
    if (options.path == '/api/v1/users/me') {
      data = {
        'id': 'u-partner',
        'email': 'partner@analoghub.vn',
        'fullName': 'Nguyễn Minh Quân',
        'phoneNumber': '0912345678',
        'roles': ['CUSTOMER', 'DELIVERY_PARTNER'],
        'stylePreferences': {
          'favoriteFormats': ['FMT_135'],
          'preferredColorTones': ['WARM_PASTEL'],
        },
        'createdAt': '2025-08-01T00:00:00Z',
      };
    } else if (options.path == '/api/v1/notifications/device-tokens' &&
        options.method == 'POST') {
      final body = Map<String, dynamic>.from(options.data as Map);
      registeredTokens.add(body['fcmToken']?.toString() ?? '');
      data = {'active': true};
    } else if (options.path == '/api/v1/notifications') {
      data = {
        'unreadCount': 1,
        'items': <Map<String, dynamic>>[],
        'page': 0,
        'size': 20,
        'totalElements': 0,
        'totalPages': 0,
      };
    } else if (options.path == '/api/v1/wallets/me') {
      data = {'availableBalanceVnd': 1450000};
    } else if (options.path == '/api/v1/delivery/tasks/available') {
      data = {
        'items': <Map<String, dynamic>>[],
        'page': 0,
        'size': 20,
        'totalElements': 0,
        'totalPages': 0,
      };
    } else if (options.path == '/api/v1/conversations/conv-demo-1/messages') {
      data = {
        'conversationId': 'conv-demo-1',
        'contextType': 'MARKET_LISTING',
        'contextReferenceId': 'nikon-fm2n',
        'items': <Map<String, dynamic>>[],
        'hasMore': false,
      };
    } else if (options.path == '/api/v1/conversations/conv-demo-1/read') {
      data = {'conversationId': 'conv-demo-1', 'unreadCount': 0};
    } else if (options.path == '/api/v1/search/labs') {
      data = {
        'items': [
          {
            'labId': 'lab-test-1',
            'slug': 'llab-saigon',
            'name': 'Llab Saigon',
            'fullAddress': '42 Nguyễn Văn Tráng, Quận 1, TP. Hồ Chí Minh',
            'provinceCode': '79',
            'latitude': 10.7712,
            'longitude': 106.6924,
            'supportedFormats': ['FMT_135'],
            'supportedProcesses': ['C41'],
            'scannerModels': ['NORITSU_HS1800'],
            'minPriceVnd': 65000,
            'estimatedTurnaroundHours': 12,
            'isAcceptingOrders': true,
            'avgRating': 4.9,
            'reviewCount': 120,
          },
        ],
        'page': 0,
        'size': 10,
        'totalElements': 1,
        'totalPages': 1,
      };
    }

    return ResponseBody.fromString(
      jsonEncode({'success': true, 'code': 'SUCCESS', 'data': data}),
      200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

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

final Uint8List _transparentPng = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
);

class _MemoryTileProvider extends TileProvider {
  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    return MemoryImage(_transparentPng);
  }
}

class _IntegrationFcmBridge implements FcmPlatformBridge {
  final _tokenController = StreamController<String>.broadcast();
  final _fgController =
      StreamController<IncomingPushNotification>.broadcast();
  final openedController = StreamController<Map<String, dynamic>>.broadcast();

  @override
  Future<bool> ensureFirebaseReady() async => true;

  @override
  Future<Map<String, dynamic>?> getInitialNotificationData() async => null;

  @override
  Future<String?> getToken() async =>
      'integration-fcm-token-0123456789abcdef0123456789';

  @override
  Future<void> initLocalNotifications({
    required void Function(String? payload) onSelectPayload,
  }) async {}

  @override
  Stream<IncomingPushNotification> get onForegroundMessage =>
      _fgController.stream;

  @override
  Stream<Map<String, dynamic>> get onNotificationOpenedApp =>
      openedController.stream;

  @override
  Stream<String> get onTokenRefresh => _tokenController.stream;

  @override
  Future<bool> requestPermission() async => true;

  @override
  Future<void> showLocalNotification({
    required int id,
    required String title,
    required String body,
    required String payload,
  }) async {}

  Future<void> close() async {
    await _tokenController.close();
    await _fgController.close();
    await openedController.close();
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  testWidgets(
    'End-to-end shell switching (Photographer <-> Shipper) and FCM push deep navigation',
    (tester) async {
      final storage = _PreseededPartnerStorage();
      final adapter = _StubAdapter();
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: adapter,
      );
      final stomp = StompClientManager(
        wsUrl: 'ws://localhost:8080/ws',
        tokenStorage: storage,
        clientBuilder: (config) => _SilentStompClient(config: config),
      );
      final fcmBridge = _IntegrationFcmBridge();
      addTearDown(fcmBridge.close);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tokenStorageProvider.overrideWithValue(storage),
            dioProvider.overrideWithValue(dio),
            stompClientManagerProvider.overrideWithValue(stomp),
            fcmPlatformBridgeProvider.overrideWithValue(fcmBridge),
            mapTileProviderProvider.overrideWithValue(_MemoryTileProvider()),
            shipperGpsIntervalProvider.overrideWithValue(null),
            shipperGpsReaderProvider.overrideWithValue(
              () async => ShipperGpsSnapshot.defaultSaigon,
            ),
          ],
          child: const AnalogHubApp(autoHydrate: true),
        ),
      );
      await tester.pumpAndSettle();

      // 1. Kiểm tra đăng ký FCM token tự động sau hydrate phiên đăng nhập
      expect(
        adapter.registeredTokens,
        contains('integration-fcm-token-0123456789abcdef0123456789'),
      );

      // 2. Photographer 5-tab -> Cá nhân -> Chuyển sang Shipper 4-tab -> Quay lại Photographer
      await tester.tap(find.text('Cá nhân'));
      await tester.pumpAndSettle();

      final switchBtn = find.byKey(const Key('profile_switch_shipper_btn'));
      await tester.ensureVisible(switchBtn);
      await tester.pumpAndSettle();
      await tester.tap(switchBtn);
      await tester.pumpAndSettle();

      expect(find.text('Đơn quanh đây'), findsWidgets);
      await tester.tap(find.text('Đang giao'));
      await tester.pumpAndSettle();
      expect(find.text('Chưa có chuyến giao đang thực hiện'), findsOneWidget);

      await tester.tap(find.text('Tài khoản'));
      await tester.pumpAndSettle();
      final backBtn = find.byKey(const Key('shipper_switch_to_photographer_btn'));
      await tester.ensureVisible(backBtn);
      await tester.pumpAndSettle();
      await tester.tap(backBtn);
      await tester.pumpAndSettle();

      expect(find.text('Khám phá'), findsOneWidget);

      // 3. Nhấn push FCM mở phòng Chat rồi mở màn Shipper
      fcmBridge.openedController.add(const {
        'targetScreen': 'CHAT_CONVERSATION',
        'conversationId': 'conv-demo-1',
      });
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('chat_composer_input')), findsOneWidget);

      fcmBridge.openedController.add(const {
        'targetScreen': 'SHIPPER_AVAILABLE_TASKS',
      });
      await tester.pumpAndSettle();
      expect(find.text('Đơn quanh đây'), findsWidgets);
    },
  );
}
