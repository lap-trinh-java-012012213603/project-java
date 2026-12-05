import 'package:analoghub_mobile/app.dart';
import 'package:analoghub_mobile/core/router/app_router.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/widgets/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

class _FakeTokenStorage implements TokenStorage {
  @override
  Future<void> clearAll() async {}
  @override
  Future<String?> readAccessToken() async => null;
  @override
  Future<String?> readRefreshToken() async => null;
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

  group('AnalogHubApp Shells & Shared Widgets', () {
    testWidgets('opens Photographer 5-tab shell and switches to Shipper 4-tab shell', (
      tester,
    ) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            tokenStorageProvider.overrideWithValue(_FakeTokenStorage()),
          ],
          child: const AnalogHubApp(autoHydrate: false),
        ),
      );
      await tester.pumpAndSettle();

      // Kiểm tra 5 tab Photographer
      expect(find.text('Khám phá'), findsOneWidget);
      expect(find.text('Chợ'), findsOneWidget);
      expect(find.text('Kho ảnh'), findsOneWidget);
      expect(find.text('Trợ lý AI'), findsOneWidget);
      expect(find.text('Cá nhân'), findsOneWidget);

      // Chuyển sang tab Cá nhân và mở chế độ Đối tác Giao nhận
      await tester.tap(find.text('Cá nhân'));
      await tester.pumpAndSettle();
      final openShipperBtn = find.text('Mở chế độ Đối tác Giao nhận');
      await tester.ensureVisible(openShipperBtn);
      await tester.pumpAndSettle();
      expect(openShipperBtn, findsOneWidget);

      await tester.tap(openShipperBtn);
      await tester.pumpAndSettle();

      // Kiểm tra 4 tab Shipper
      expect(find.text('Đơn quanh đây'), findsWidgets);
      expect(find.text('Đang giao'), findsOneWidget);
      expect(find.text('Thu nhập'), findsOneWidget);
      expect(find.text('Tài khoản'), findsOneWidget);

      // Chuyển sang tab Đang giao, sau đó chuyển về Photographer từ tab Tài khoản
      await tester.tap(find.text('Đang giao'));
      await tester.pumpAndSettle();
      expect(find.text('Chuyến đang giao'), findsWidgets);

      await tester.tap(find.text('Tài khoản'));
      await tester.pumpAndSettle();
      final backToPhotoBtn = find.text('Chuyển sang Nhiếp ảnh gia');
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
