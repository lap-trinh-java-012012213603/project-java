import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/app.dart';
import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/router/app_router.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:analoghub_mobile/features/delivery/data/delivery_partner_repository.dart';
import 'package:analoghub_mobile/features/delivery/models/delivery_partner_models.dart';
import 'package:analoghub_mobile/features/delivery/presentation/controllers/delivery_partner_controllers.dart';
import 'package:analoghub_mobile/features/orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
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
    } else if (options.path == '/api/v1/notifications') {
      data = {
        'unreadCount': 2,
        'items': [],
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

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  group('RoleGuard (evaluateAppRedirect)', () {
    test('redirects unauthenticated access to /shipper/* to /login', () {
      const guest = AuthSessionState(isHydrated: true, isAuthenticated: false);
      expect(
        evaluateAppRedirect(guest, AppRoutes.shipperAvailable),
        '${AppRoutes.login}?from=%2Fshipper%2Favailable',
      );
      expect(
        evaluateAppRedirect(guest, AppRoutes.addresses),
        '${AppRoutes.login}?from=%2Fprofile%2Faddresses',
      );
    });

    test('redirects non-partner user from /shipper/* back to /profile', () {
      const customer = AuthSessionState(
        isHydrated: true,
        isAuthenticated: true,
        accessToken: 'tok',
        user: SessionUser(
          id: 'u1',
          email: 'user@analoghub.vn',
          fullName: 'Người chụp phim',
          roles: {UserRoles.customer},
        ),
      );
      expect(
        evaluateAppRedirect(customer, AppRoutes.shipperActive),
        AppRoutes.profile,
      );
    });

    test('allows DELIVERY_PARTNER into /shipper/* shell', () {
      const shipper = AuthSessionState(
        isHydrated: true,
        isAuthenticated: true,
        accessToken: 'tok',
        user: SessionUser(
          id: 'u2',
          email: 'shipper@analoghub.vn',
          fullName: 'Đối tác Giao nhận',
          roles: {UserRoles.customer, UserRoles.deliveryPartner},
        ),
        mode: AppMode.shipper,
      );
      expect(evaluateAppRedirect(shipper, AppRoutes.shipperAvailable), isNull);
    });
  });

  group('AnalogHubApp Shells, Profile Shipper Switcher & Shared Widgets', () {
    testWidgets('restores partner session and switches smoothly between Photographer 5-tab and Shipper 4-tab shells', (
      tester,
    ) async {
      final storage = _PreseededPartnerStorage();
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter(),
      );
      final stomp = StompClientManager(
        wsUrl: 'ws://localhost:8080/ws',
        tokenStorage: storage,
        clientBuilder: (config) => _SilentStompClient(config: config),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tokenStorageProvider.overrideWithValue(storage),
            dioProvider.overrideWithValue(dio),
            stompClientManagerProvider.overrideWithValue(stomp),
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

      // Kiểm tra 5 tab Photographer
      expect(find.text('Khám phá'), findsOneWidget);
      expect(find.text('Chợ'), findsOneWidget);
      expect(find.text('Kho ảnh'), findsOneWidget);
      expect(find.text('Trợ lý AI'), findsOneWidget);
      expect(find.text('Cá nhân'), findsOneWidget);

      // Vào tab Cá nhân (ProfileScreen thật khớp Stitch)
      await tester.tap(find.text('Cá nhân'));
      await tester.pumpAndSettle();

      expect(find.text('Nguyễn Minh Quân'), findsOneWidget);
      expect(find.text('1.450.000 ₫'), findsOneWidget);
      expect(find.text('Phim 35mm'), findsOneWidget);

      final switchBtn = find.byKey(const Key('profile_switch_shipper_btn'));
      await tester.ensureVisible(switchBtn);
      await tester.pumpAndSettle();
      await tester.tap(switchBtn);
      await tester.pumpAndSettle();

      // Kiểm tra 4 tab Shipper
      expect(find.text('Đơn quanh đây'), findsWidgets);
      expect(find.text('Đang giao'), findsOneWidget);
      expect(find.text('Thu nhập'), findsOneWidget);
      expect(find.text('Tài khoản'), findsOneWidget);

      // Chuyển sang tab Đang giao rồi quay về chế độ Nhiếp ảnh gia
      await tester.tap(find.text('Đang giao'));
      await tester.pumpAndSettle();
      expect(find.text('Chưa có chuyến giao đang thực hiện'), findsOneWidget);

      await tester.tap(find.text('Tài khoản'));
      await tester.pumpAndSettle();
      final backToPhotoBtn = find.byKey(
        const Key('shipper_switch_to_photographer_btn'),
      );
      await tester.ensureVisible(backToPhotoBtn);
      await tester.pumpAndSettle();
      await tester.tap(backToPhotoBtn);
      await tester.pumpAndSettle();

      expect(find.text('Khám phá'), findsOneWidget);
      expect(find.text('Trợ lý AI'), findsOneWidget);
    });

    testWidgets('InteractiveStarRating updates rating on tap', (tester) async {
      var selected = 3;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) => InteractiveStarRating(
                rating: selected.toDouble(),
                onChanged: (value) => setState(() => selected = value),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.bySemanticsLabel('Đánh giá 5 sao'));
      await tester.pump();
      expect(selected, 5);
    });
  });
}
