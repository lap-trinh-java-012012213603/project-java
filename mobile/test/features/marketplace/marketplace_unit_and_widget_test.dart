import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/network/s3_upload_client.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/marketplace/data/marketplace_repository.dart';
import 'package:analoghub_mobile/features/marketplace/models/marketplace_models.dart';
import 'package:analoghub_mobile/features/marketplace/presentation/screens/listing_detail_screen.dart';
import 'package:analoghub_mobile/features/marketplace/presentation/screens/marketplace_screen.dart';
import 'package:analoghub_mobile/features/marketplace/presentation/screens/upsert_listing_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

final Uint8List _sampleJpeg = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
);

class _InMemoryStorage implements TokenStorage {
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

  test(
    'MarketplaceRepository uploads >=2 photos via unauthenticated S3 PUT and computes deterministic shipping fee',
    () async {
      final storage = _InMemoryStorage();
      final s3HeadersCaptured = <Map<String, dynamic>>[];

      final apiDio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/marketplace/listings/images/presign') {
            final map = options.data as Map<String, dynamic>;
            final name = map['fileName'];
            return _json({
              'objectKey': 'listings/2026/$name',
              'uploadPutUrl': 'https://s3.analoghub.local/upload/$name',
              'publicPreviewUrl': 'https://cdn.analoghub.local/listings/$name',
              'expiresInSeconds': 900,
            });
          }
          return _json({}, status: 404);
        }),
      );

      final s3Dio = Dio()
        ..httpClientAdapter = _StubAdapter((options) async {
          s3HeadersCaptured.add(Map<String, dynamic>.from(options.headers));
          return ResponseBody.fromString('', 200);
        });

      final repo = MarketplaceRepository(
        dio: apiDio,
        s3UploadClient: S3UploadClient(dio: s3Dio),
      );

      final img1 = await repo.uploadListingPhoto(
        fileName: 'fm2n_front.jpg',
        contentType: 'image/jpeg',
        bytes: _sampleJpeg,
      );
      final img2 = await repo.uploadListingPhoto(
        fileName: 'fm2n_shutter.jpg',
        contentType: 'image/jpeg',
        bytes: _sampleJpeg,
      );

      expect(img1.objectKey, 'listings/2026/fm2n_front.jpg');
      expect(img2.objectKey, 'listings/2026/fm2n_shutter.jpg');
      expect(s3HeadersCaptured.length, 2);
      for (final hdr in s3HeadersCaptured) {
        expect(hdr.containsKey('Authorization'), isFalse);
        expect(hdr.containsKey('Idempotency-Key'), isFalse);
      }

      final sameProvinceQuote = await repo.estimateShippingFee(
        sellerProvinceCode: '79',
        buyerProvinceCode: '79',
        provider: MarketDeliveryProvider.internalDriver,
      );
      final interProvinceQuote = await repo.estimateShippingFee(
        sellerProvinceCode: '79',
        buyerProvinceCode: '01',
        provider: MarketDeliveryProvider.ahamove,
      );

      expect(sameProvinceQuote.estimatedFeeVnd, 28000);
      expect(sameProvinceQuote.isInterProvince, isFalse);
      expect(interProvinceQuote.estimatedFeeVnd, 55000);
      expect(interProvinceQuote.isInterProvince, isTrue);
    },
  );

  testWidgets(
    'MarketplaceScreen & ListingDetailScreen display 72h Escrow trust strip, shipping fee breakdown before payment, and lock SOLD listings',
    (tester) async {
      final storage = _InMemoryStorage();
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/search/listings') {
            return _json({
              'items': [
                {
                  'listingId': 'lst-fm2n',
                  'slug': 'nikon-fm2n-black',
                  'title': 'Nikon FM2n Black + Nikkor 50mm f/1.4 AI-S',
                  'category': 'CAMERA_BODY',
                  'brand': 'Nikon',
                  'modelName': 'FM2n',
                  'conditionGrade': 'NEAR_MINT',
                  'priceVnd': 8500000,
                  'allowPriceOffer': true,
                  'allowSwap': true,
                  'provinceCode': '79',
                  'districtCode': '770',
                  'status': 'ACTIVE',
                  'sellerFullName': 'Trần Minh Hoàng',
                },
              ],
              'page': 0,
              'size': 12,
              'totalElements': 1,
              'totalPages': 1,
            });
          }
          if (options.path == '/api/v1/marketplace/listings/nikon-fm2n-black') {
            return _json({
              'id': 'lst-fm2n',
              'slug': 'nikon-fm2n-black',
              'title': 'Nikon FM2n Black + Nikkor 50mm f/1.4 AI-S',
              'description': 'Cơ tốc đanh gọn, đo sáng LED 3 mức chuẩn xác.',
              'category': 'CAMERA_BODY',
              'brand': 'Nikon',
              'modelName': 'FM2n',
              'conditionGrade': 'NEAR_MINT',
              'technicalSpecs': {
                'shutterSpeedAccuracy': 'Chuẩn toàn dải 1s - 1/4000s',
                'lightMeterStatus': 'Hoạt động chuẩn xác',
                'opticsCondition': 'Thấu kính sạch không mốc',
              },
              'priceVnd': 8500000,
              'allowPriceOffer': true,
              'allowSwap': true,
              'preferredSwapItems': 'Leica M hoặc Contax T2',
              'provinceCode': '79',
              'districtCode': '770',
              'status': 'ACTIVE',
              'images': [],
              'sellerProfile': {
                'userId': 'seller-01',
                'fullName': 'Trần Minh Hoàng',
                'avgSellerRating': 4.9,
                'totalCompletedSales': 12,
                'itemAsDescribedRate': 100,
              },
            });
          }
          if (options.path == '/api/v1/marketplace/listings/sold-camera') {
            return _json({
              'id': 'lst-sold',
              'slug': 'sold-camera',
              'title': 'Olympus OM-1 Chrome',
              'description': 'Máy đã bán.',
              'category': 'CAMERA_BODY',
              'brand': 'Olympus',
              'modelName': 'OM-1',
              'conditionGrade': 'EXCELLENT',
              'technicalSpecs': {},
              'priceVnd': 4200000,
              'provinceCode': '79',
              'districtCode': '760',
              'status': 'SOLD',
              'images': [],
              'sellerProfile': {
                'userId': 'seller-02',
                'fullName': 'Lê Quốc Bảo',
              },
            });
          }
          if (options.path == '/api/v1/users/me/addresses') {
            return _json([
              {
                'id': 'addr-1',
                'recipientName': 'Tô Nguyễn Khải',
                'recipientPhone': '0909123456',
                'fullAddress': '42 Võ Văn Tần',
                'provinceCode': '79',
                'districtCode': '770',
                'wardCode': '27124',
                'isDefault': true,
              },
            ]);
          }
          if (options.path == '/api/v1/wallets/me') {
            return _json({
              'walletId': 'w-1',
              'availableBalanceVnd': 9200000,
              'escrowHeldBalanceVnd': 0,
            });
          }
          if (options.path == '/api/v1/wallets/me/ledger' ||
              options.path == '/api/v1/payouts/me') {
            return _json({'items': [], 'page': 0, 'size': 20, 'totalElements': 0, 'totalPages': 0});
          }
          return _json({}, status: 404);
        }),
      );

      final container = ProviderContainer(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          dioProvider.overrideWithValue(dio),
        ],
      );
      addTearDown(container.dispose);

      await container.read(authSessionProvider.notifier).setAuthenticated(
            accessToken: 'valid-jwt',
            user: const SessionUser(
              id: 'buyer-01',
              email: 'khai@analoghub.vn',
              fullName: 'Tô Nguyễn Khải',
              roles: {'CUSTOMER'},
            ),
          );

      // 1. Feed screen displays trust strip & listing card
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const MarketplaceScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('Bảo vệ tiền 72h kiểm tra cơ tốc & quang học'),
        findsOneWidget,
      );
      expect(
        find.text('Nikon FM2n Black + Nikkor 50mm f/1.4 AI-S'),
        findsOneWidget,
      );
      expect(find.text('Nhận giao lưu'), findsWidgets);

      // 2. Detail screen opens Buy Now 72h sheet showing Item + Shipping = Total + Wallet Balance
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ListingDetailScreen(slugOrId: 'nikon-fm2n-black'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('listing_buy_now_72h_btn')));
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('buy_now_price_breakdown_card')),
        findsOneWidget,
      );
      expect(find.text('8.500.000 ₫'), findsWidgets);
      expect(find.text('28.000 ₫'), findsOneWidget);
      expect(find.text('8.528.000 ₫'), findsWidgets);
      expect(find.text('9.200.000 ₫'), findsOneWidget);

      Navigator.of(
        tester.element(find.byKey(const Key('buy_now_price_breakdown_card'))),
      ).pop();
      await tester.pumpAndSettle();

      // 3. SOLD listing locks purchase button
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ListingDetailScreen(slugOrId: 'sold-camera'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Thiết bị đã bán'), findsOneWidget);
      expect(find.byKey(const Key('listing_buy_now_72h_btn')), findsNothing);
    },
  );

  testWidgets(
    'UpsertListingScreen enforces >=2 S3 photos and posts new listing payload',
    (tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.reset);

      final storage = _InMemoryStorage();
      Map<String, dynamic>? submittedPayload;

      final apiDio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/marketplace/listings/images/presign') {
            final map = options.data as Map<String, dynamic>;
            final name = map['fileName'];
            return _json({
              'objectKey': 'listings/$name',
              'uploadPutUrl': 'https://s3.analoghub.local/put/$name',
              'publicPreviewUrl': 'https://cdn.analoghub.local/$name',
            });
          }
          if (options.path == '/api/v1/marketplace/listings' &&
              options.method == 'POST') {
            submittedPayload = Map<String, dynamic>.from(options.data as Map);
            return _json({
              'id': 'lst-created',
              'slug': 'canon-ae1-program',
              'title': submittedPayload!['title'],
              'description': submittedPayload!['description'],
              'category': submittedPayload!['category'],
              'brand': submittedPayload!['brand'],
              'modelName': submittedPayload!['modelName'],
              'conditionGrade': submittedPayload!['conditionGrade'],
              'technicalSpecs': submittedPayload!['technicalSpecs'],
              'priceVnd': submittedPayload!['priceVnd'],
              'provinceCode': '79',
              'districtCode': '760',
              'status': 'ACTIVE',
              'images': [],
              'sellerProfile': {'userId': 'u-1', 'fullName': 'Khải'},
            });
          }
          return _json({'items': [], 'page': 0, 'size': 12, 'totalElements': 0, 'totalPages': 0});
        }),
      );

      final s3Dio = Dio()
        ..httpClientAdapter = _StubAdapter(
          (_) async => ResponseBody.fromString('', 200),
        );

      final container = ProviderContainer(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          dioProvider.overrideWithValue(apiDio),
          s3UploadClientProvider.overrideWithValue(S3UploadClient(dio: s3Dio)),
          listingImagePickerProvider.overrideWithValue((_) async {
            return [
              PickedRawImage(
                fileName: 'ae1_1.jpg',
                contentType: 'image/jpeg',
                bytes: _sampleJpeg,
              ),
              PickedRawImage(
                fileName: 'ae1_2.jpg',
                contentType: 'image/jpeg',
                bytes: _sampleJpeg,
              ),
            ];
          }),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const UpsertListingScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('upsert_pick_gallery_btn')));
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byKey(const Key('upsert_title_input')),
        'Canon AE-1 Program + FD 50mm f/1.8',
      );
      await tester.enterText(
        find.byKey(const Key('upsert_brand_input')),
        'Canon',
      );
      await tester.enterText(
        find.byKey(const Key('upsert_model_input')),
        'AE-1 Program',
      );
      await tester.enterText(
        find.byKey(const Key('upsert_price_input')),
        '4500000',
      );
      final descInput = find.byKey(const Key('upsert_desc_input'));
      await tester.scrollUntilVisible(
        descInput,
        240,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.enterText(
        descInput,
        'Máy đẹp không tiếng rít màn trập, đo sáng chuẩn kèm nắp cap zin.',
      );

      final submitBtn = find.byKey(const Key('upsert_submit_listing_btn'));
      await tester.ensureVisible(submitBtn);
      await tester.pumpAndSettle();
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect(submittedPayload, isNotNull);
      expect(
        submittedPayload!['imageS3Keys'],
        equals(['listings/ae1_1.jpg', 'listings/ae1_2.jpg']),
      );
      expect(submittedPayload!['priceVnd'], 4500000);
    },
  );
}
