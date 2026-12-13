import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/filmlab/data/filmlab_repository.dart';
import 'package:analoghub_mobile/features/filmlab/models/filmlab_models.dart';
import 'package:analoghub_mobile/features/filmlab/presentation/controllers/filmlab_controllers.dart';
import 'package:analoghub_mobile/features/filmlab/presentation/screens/explore_labs_screen.dart';
import 'package:analoghub_mobile/features/orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

final Uint8List _transparentPng = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
);

class _MemoryTileProvider extends TileProvider {
  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    return MemoryImage(_transparentPng);
  }
}

class _InMemoryStorage implements TokenStorage {
  @override
  Future<void> clearAll() async {}
  @override
  Future<String?> readAccessToken() async => null;
  @override
  Future<String?> readRefreshToken() async => null;
  @override
  Future<String?> readUserJson() async => null;
  @override
  Future<void> saveTokens({required String accessToken, String? refreshToken}) async {}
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

ResponseBody _okJson(Object data) {
  return ResponseBody.fromString(
    jsonEncode({'success': true, 'code': 'SUCCESS', 'data': data}),
    200,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

Map<String, dynamic> _sampleLabHit(
  String id,
  String name, {
  num minPrice = 65000,
  double lat = 10.7712,
  double lon = 106.6924,
}) {
  return {
    'labId': id,
    'slug': id,
    'name': name,
    'fullAddress': '42 Nguyễn Văn Tráng, Quận 1, TP. Hồ Chí Minh',
    'provinceCode': '79',
    'latitude': lat,
    'longitude': lon,
    'distanceKm': 1.2,
    'supportedFormats': ['FMT_135', 'FMT_120'],
    'supportedProcesses': ['C41', 'ECN2'],
    'scannerModels': ['NORITSU_HS1800', 'FRONTIER_SP3000'],
    'minPriceVnd': minPrice,
    'estimatedTurnaroundHours': 12,
    'isAcceptingOrders': true,
    'avgRating': 4.9,
    'reviewCount': 180,
    'supportsPrinting': true,
  };
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  group('MOB-03 LabSearchFilter & FilmLabRepository', () {
    test('builds exact SearchController query parameters for process, province, GPS and keyword', () async {
      final capturedParams = <Map<String, dynamic>>[];
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _InMemoryStorage(),
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/search/labs') {
            capturedParams.add(Map<String, dynamic>.from(options.queryParameters));
            return _okJson({
              'items': [_sampleLabHit('lab-1', 'Llab Saigon')],
              'page': 0,
              'size': 12,
              'totalElements': 1,
              'totalPages': 1,
            });
          }
          return _okJson({});
        }),
      );

      final repo = FilmLabRepository(dio: dio);
      final page = await repo.searchLabs(
        const LabSearchFilter(
          query: 'Llab',
          provinceCode: '79',
          lat: 10.7769,
          lon: 106.7009,
          processes: ['C41', 'ECN2'],
          scannerModels: ['NORITSU'],
          sortBy: LabSortBy.distance,
        ),
        allowCuratedFallback: false,
      );

      expect(page.items, hasLength(1));
      expect(page.items.first.name, 'Llab Saigon');
      expect(capturedParams.single['q'], 'Llab');
      expect(capturedParams.single['provinceCode'], '79');
      expect(capturedParams.single['processes'], ['C41', 'ECN2']);
      expect(capturedParams.single['scannerModels'], ['NORITSU']);
      expect(capturedParams.single['sortBy'], 'DISTANCE');
      expect(capturedParams.single['lat'], 10.7769);
    });

    test('LabDiscoveryController limits lab comparison selection to 3 labs', () async {
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _InMemoryStorage(),
        httpClientAdapter: _StubAdapter((options) async {
          return _okJson({
            'items': [
              _sampleLabHit('l1', 'Lab 1'),
              _sampleLabHit('l2', 'Lab 2'),
              _sampleLabHit('l3', 'Lab 3'),
              _sampleLabHit('l4', 'Lab 4'),
            ],
            'page': 0,
            'size': 10,
            'totalElements': 4,
            'totalPages': 1,
          });
        }),
      );

      final container = ProviderContainer(
        overrides: [dioProvider.overrideWithValue(dio)],
      );
      addTearDown(container.dispose);

      final notifier = container.read(labDiscoveryControllerProvider.notifier);
      await notifier.loadInitial();

      expect(notifier.toggleCompareLab('l1'), isTrue);
      expect(notifier.toggleCompareLab('l2'), isTrue);
      expect(notifier.toggleCompareLab('l3'), isTrue);
      expect(notifier.toggleCompareLab('l4'), isFalse);
      expect(container.read(labDiscoveryControllerProvider).compareLabIds, [
        'l1',
        'l2',
        'l3',
      ]);
    });
  });

  group('MOB-03 ExploreLabsScreen Widget Tests', () {
    testWidgets('renders 3-context search bar, compact map card, quick filter chips and compare bar', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.reset);

      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _InMemoryStorage(),
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/search/labs') {
            return _okJson({
              'items': [
                _sampleLabHit('l1', 'Llab Saigon — Quận 1', minPrice: 65000),
                _sampleLabHit('l2', 'CropLab Sài Gòn', minPrice: 60000),
              ],
              'page': 0,
              'size': 10,
              'totalElements': 2,
              'totalPages': 1,
            });
          }
          return _okJson({});
        }),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioProvider.overrideWithValue(dio),
            mapTileProviderProvider.overrideWithValue(_MemoryTileProvider()),
            labGpsReaderProvider.overrideWithValue(
              () async => const UserGeoPoint(latitude: 10.77, longitude: 106.70),
            ),
          ],
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ExploreLabsScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('search_ctx_labs')), findsOneWidget);
      expect(find.byKey(const Key('search_ctx_marketplace')), findsOneWidget);
      expect(find.byKey(const Key('search_ctx_ai')), findsOneWidget);
      expect(find.byKey(const Key('explore_compact_map_card')), findsOneWidget);
      expect(find.text('Llab Saigon — Quận 1'), findsOneWidget);

      // Tích chọn 2 Lab để mở thanh so sánh
      final firstCheck = find.byKey(const Key('compare_checkbox_l1'));
      await tester.ensureVisible(firstCheck);
      await tester.tap(firstCheck);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('compare_floating_bar')), findsOneWidget);
      expect(find.text('Đã chọn 1/3 Phòng Lab'), findsOneWidget);
    });
  });
}
