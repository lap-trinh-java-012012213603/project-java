import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/network/s3_upload_client.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/auth_profile/data/auth_profile_repository.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/screens/forgot_password_screen.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/screens/login_screen.dart';
import 'package:analoghub_mobile/features/auth_profile/presentation/screens/register_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

class _MemoryTokenStorage implements TokenStorage {
  String? accessToken;
  String? refreshToken;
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

class _FakeGoogleTokenSource implements GoogleIdTokenSource {
  _FakeGoogleTokenSource(this.token);
  final String? token;

  @override
  Future<String?> obtainIdToken() async => token;

  @override
  Future<void> signOut() async {}
}

class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.onFetch);
  final Future<ResponseBody> Function(RequestOptions options) onFetch;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) => onFetch(options);

  @override
  void close({bool force = false}) {}
}

ResponseBody _okJson(Object data, {int status = 200}) {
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

  group('LoginScreen widget tests', () {
    testWidgets('validates empty fields, toggles password visibility, and persists session on login', (
      tester,
    ) async {
      final storage = _MemoryTokenStorage();
      Map<String, dynamic>? sentBody;

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/auth/login') {
            sentBody = Map<String, dynamic>.from(options.data as Map);
            return _okJson({
              'accessToken': 'jwt-login-123',
              'refreshToken': 'refresh-login-456',
              'user': {
                'id': 'u-1',
                'email': 'quan@analoghub.vn',
                'fullName': 'Nguyễn Minh Quân',
                'roles': ['CUSTOMER'],
              },
            });
          }
          return _okJson({});
        }),
      );

      final router = GoRouter(
        initialLocation: '/login',
        routes: [
          GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
          GoRoute(
            path: '/explore',
            builder: (_, _) => const Scaffold(body: Text('Explore Home')),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tokenStorageProvider.overrideWithValue(storage),
            dioProvider.overrideWithValue(dio),
            googleIdTokenSourceProvider.overrideWithValue(
              _FakeGoogleTokenSource('google-id-token-xyz'),
            ),
          ],
          child: MaterialApp.router(
            theme: AnalogTheme.light(),
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Bấm đăng nhập khi chưa nhập -> hiện lỗi validate
      await tester.tap(find.byKey(const Key('login_submit_button')));
      await tester.pumpAndSettle();
      expect(find.text('Vui lòng nhập email của bạn.'), findsOneWidget);
      expect(find.text('Vui lòng nhập mật khẩu.'), findsOneWidget);

      // Hiện/ẩn mật khẩu hoạt động
      await tester.tap(find.byKey(const Key('login_toggle_password')));
      await tester.pump();
      expect(find.byIcon(Icons.visibility_off_outlined), findsOneWidget);

      // Nhập thông tin hợp lệ và đăng nhập
      await tester.enterText(
        find.byKey(const Key('login_email_field')),
        'quan@analoghub.vn',
      );
      await tester.enterText(
        find.byKey(const Key('login_password_field')),
        'Analog@2026',
      );
      await tester.tap(find.byKey(const Key('login_submit_button')));
      await tester.pumpAndSettle();

      expect(sentBody?['email'], 'quan@analoghub.vn');
      expect(storage.accessToken, 'jwt-login-123');
      expect(storage.refreshToken, 'refresh-login-456');
      expect(find.text('Explore Home'), findsOneWidget);
    });

    testWidgets('Google Sign-In posts idToken to /api/v1/auth/oauth2/google', (
      tester,
    ) async {
      final storage = _MemoryTokenStorage();
      String? sentIdToken;

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/auth/oauth2/google') {
            sentIdToken = (options.data as Map)['idToken']?.toString();
            return _okJson({
              'accessToken': 'jwt-google-789',
              'refreshToken': 'ref-google-789',
              'user': {
                'id': 'u-g1',
                'email': 'g@analoghub.vn',
                'fullName': 'Google Photographer',
                'roles': ['CUSTOMER'],
              },
            });
          }
          return _okJson({});
        }),
      );

      final router = GoRouter(
        initialLocation: '/login',
        routes: [
          GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
          GoRoute(
            path: '/explore',
            builder: (_, _) => const Scaffold(body: Text('Explore After Google')),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tokenStorageProvider.overrideWithValue(storage),
            dioProvider.overrideWithValue(dio),
            googleIdTokenSourceProvider.overrideWithValue(
              _FakeGoogleTokenSource('google-id-token-xyz'),
            ),
          ],
          child: MaterialApp.router(
            theme: AnalogTheme.light(),
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('login_google_button')));
      await tester.pumpAndSettle();

      expect(sentIdToken, 'google-id-token-xyz');
      expect(storage.accessToken, 'jwt-google-789');
      expect(find.text('Explore After Google'), findsOneWidget);
    });
  });

  group('RegisterScreen widget tests', () {
    testWidgets('validates VN phone, strong password, confirm password and terms checkbox, then submits stylePreferences', (
      tester,
    ) async {
      final storage = _MemoryTokenStorage();
      Map<String, dynamic>? registerPayload;

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/auth/register') {
            registerPayload = Map<String, dynamic>.from(options.data as Map);
            return _okJson({
              'accessToken': 'jwt-reg-1',
              'refreshToken': 'ref-reg-1',
              'user': {
                'id': 'u-reg',
                'email': 'new@analoghub.vn',
                'fullName': 'Trần Hải Nam',
                'roles': ['CUSTOMER'],
              },
            }, status: 201);
          }
          return _okJson({});
        }),
      );

      final router = GoRouter(
        initialLocation: '/register',
        routes: [
          GoRoute(path: '/register', builder: (_, _) => const RegisterScreen()),
          GoRoute(
            path: '/explore',
            builder: (_, _) => const Scaffold(body: Text('Registered OK')),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tokenStorageProvider.overrideWithValue(storage),
            dioProvider.overrideWithValue(dio),
            s3UploadClientProvider.overrideWithValue(S3UploadClient()),
          ],
          child: MaterialApp.router(
            theme: AnalogTheme.light(),
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Nhập SĐT sai & mật khẩu yếu + không tích điều khoản
      await tester.enterText(
        find.byKey(const Key('register_fullname_field')),
        'Trần Hải Nam',
      );
      await tester.enterText(
        find.byKey(const Key('register_email_field')),
        'new@analoghub.vn',
      );
      await tester.enterText(
        find.byKey(const Key('register_phone_field')),
        '123456',
      );
      await tester.enterText(
        find.byKey(const Key('register_password_field')),
        'weakpass',
      );
      await tester.enterText(
        find.byKey(const Key('register_confirm_password_field')),
        'different',
      );

      final submitBtn = find.byKey(const Key('register_submit_button'));
      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect(
        find.text('Số điện thoại Việt Nam chưa hợp lệ (vd: 0912345678).'),
        findsOneWidget,
      );
      expect(find.text('Mật khẩu xác nhận chưa trùng khớp.'), findsOneWidget);
      expect(
        find.text('Bạn cần đồng ý với điều khoản sử dụng để tiếp tục.'),
        findsOneWidget,
      );
      expect(registerPayload, isNull);

      // Sửa lại dữ liệu hợp lệ + tích điều khoản
      await tester.ensureVisible(find.byKey(const Key('register_phone_field')));
      await tester.enterText(
        find.byKey(const Key('register_phone_field')),
        '0912345678',
      );
      await tester.enterText(
        find.byKey(const Key('register_password_field')),
        'Analog@2026',
      );
      await tester.enterText(
        find.byKey(const Key('register_confirm_password_field')),
        'Analog@2026',
      );

      final termsBox = find.byKey(const Key('register_terms_checkbox'));
      await tester.ensureVisible(termsBox);
      await tester.tap(termsBox);
      await tester.pumpAndSettle();

      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect(registerPayload?['phoneNumber'], '0912345678');
      expect(registerPayload?['stylePreferences'], isA<Map>());
      expect(storage.accessToken, 'jwt-reg-1');
      expect(find.text('Registered OK'), findsOneWidget);
    });
  });

  group('ForgotPasswordScreen widget tests', () {
    testWidgets('completes 2-step forgot-password and reset-password flow', (
      tester,
    ) async {
      final calledPaths = <String>[];
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _MemoryTokenStorage(),
        httpClientAdapter: _StubAdapter((options) async {
          calledPaths.add(options.path);
          return _okJson({'ok': true});
        }),
      );

      final router = GoRouter(
        initialLocation: '/forgot-password',
        routes: [
          GoRoute(
            path: '/forgot-password',
            builder: (_, _) => const ForgotPasswordScreen(),
          ),
          GoRoute(
            path: '/login',
            builder: (_, _) => const Scaffold(body: Text('Back To Login')),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
          child: MaterialApp.router(
            theme: AnalogTheme.light(),
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byKey(const Key('forgot_email_field')),
        'quan@analoghub.vn',
      );
      await tester.tap(find.byKey(const Key('forgot_send_button')));
      await tester.pumpAndSettle();

      expect(calledPaths, contains('/api/v1/auth/forgot-password'));
      expect(find.byKey(const Key('reset_token_field')), findsOneWidget);

      await tester.enterText(
        find.byKey(const Key('reset_token_field')),
        'RESET-CODE-999',
      );
      await tester.enterText(
        find.byKey(const Key('reset_new_password_field')),
        'NewPass@2026',
      );
      await tester.enterText(
        find.byKey(const Key('reset_confirm_password_field')),
        'NewPass@2026',
      );
      await tester.tap(find.byKey(const Key('reset_submit_button')));
      await tester.pumpAndSettle();

      expect(calledPaths, contains('/api/v1/auth/reset-password'));
      expect(find.text('Back To Login'), findsOneWidget);
    });
  });

  group('Session persistence across app restart', () {
    test('hydrates authenticated session and DELIVERY_PARTNER role from TokenStorage', () async {
      final storage = _MemoryTokenStorage();
      final container1 = ProviderContainer(
        overrides: [tokenStorageProvider.overrideWithValue(storage)],
      );
      addTearDown(container1.dispose);

      await container1
          .read(authSessionProvider.notifier)
          .setAuthenticated(
            accessToken: 'persisted-jwt',
            refreshToken: 'persisted-refresh',
            user: const SessionUser(
              id: 'u-shipper',
              email: 'ship@analoghub.vn',
              fullName: 'Shipper Minh',
              roles: {UserRoles.customer, UserRoles.deliveryPartner},
            ),
          );

      // Giả lập mở lại app mới hoàn toàn với cùng SecureStorage
      final container2 = ProviderContainer(
        overrides: [tokenStorageProvider.overrideWithValue(storage)],
      );
      addTearDown(container2.dispose);

      await container2.read(authSessionProvider.notifier).hydrate();
      final restored = container2.read(authSessionProvider);
      expect(restored.isHydrated, isTrue);
      expect(restored.isAuthenticated, isTrue);
      expect(restored.accessToken, 'persisted-jwt');
      expect(restored.canUseShipperMode, isTrue);
      expect(restored.user?.fullName, 'Shipper Minh');
    });
  });
}
