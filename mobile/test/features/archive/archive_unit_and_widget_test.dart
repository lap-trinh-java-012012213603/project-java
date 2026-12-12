import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/archive/data/archive_repository.dart';
import 'package:analoghub_mobile/features/archive/models/archive_models.dart';
import 'package:analoghub_mobile/features/archive/presentation/controllers/archive_controllers.dart';
import 'package:analoghub_mobile/features/archive/presentation/screens/archive_roll_detail_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

class _InMemoryStorage implements TokenStorage {
  @override
  Future<void> clearAll() async {}
  @override
  Future<String?> readAccessToken() async => 'jwt';
  @override
  Future<String?> readRefreshToken() async => 'refresh';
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

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  group('MOB-06 Natural Aspect Ratio & Gallery Download', () {
    test('preserves 3:2 landscape and 1:1 square aspect ratios without vertical cropping', () {
      expect(resolveNaturalAspectRatio(widthPx: 3000, heightPx: 2000), 1.5);
      expect(resolveNaturalAspectRatio(widthPx: 2400, heightPx: 2400), 1.0);
      expect(resolveNaturalAspectRatio(widthPx: null, heightPx: null), 1.5);
      expect(
        buildPublicAlbumShareUrl('album-1'),
        'https://analoghub.vn/archive/albums/album-1',
      );
    });

    test('downloads high-res original via presigned URL and saves to device gallery', () async {
      Uint8List? savedBytes;
      String? savedAlbum;

      final apiDio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _InMemoryStorage(),
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/archive/frames/f1/download-url') {
            return _okJson({
              'downloadUrl': 'https://s3.analoghub.local/raw/f1.jpg',
            });
          }
          if (options.path == '/api/v1/archive/rolls/r1') {
            return _okJson({
              'id': 'r1',
              'rollTitle': 'Portra 400',
              'frames': [
                {'id': 'f1', 'frameNumber': 1, 'widthPx': 3000, 'heightPx': 2000},
              ],
            });
          }
          return _okJson({});
        }),
      );

      final rawDio = Dio()
        ..httpClientAdapter = _StubAdapter((options) async {
          return ResponseBody.fromBytes([1, 2, 3, 4], 200);
        });

      final repo = ArchiveRepository(dio: apiDio, rawDownloadDio: rawDio);
      final container = ProviderContainer(
        overrides: [
          archiveRepositoryProvider.overrideWithValue(repo),
          galleryImageSaverProvider.overrideWithValue((bytes, {album}) async {
            savedBytes = bytes;
            savedAlbum = album;
          }),
        ],
      );
      addTearDown(container.dispose);

      final ctrl = container.read(
        archiveRollDetailControllerProvider('r1').notifier,
      );
      await ctrl.saveFrameToGallery(
        const ArchiveFrame(id: 'f1', frameNumber: 1),
      );

      expect(savedBytes, isNotNull);
      expect(savedBytes!.length, 4);
      expect(savedAlbum, 'AnalogHub');
    });
  });

  group('MOB-06 ArchiveRollDetailScreen Widget Test', () {
    testWidgets('renders natural 3:2 aspect ratio grid and toggles to darkroom Contact Sheet mode', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.reset);

      final apiDio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: _InMemoryStorage(),
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/archive/rolls/r-test') {
            return _okJson({
              'id': 'r-test',
              'rollTitle': 'Kodak Portra 400 — Sài Gòn',
              'cameraModel': 'Nikon FM2n',
              'lensModel': '50mm f/1.4',
              'processType': 'C41',
              'scanScannerModel': 'NORITSU_HS1800',
              'frames': [
                {
                  'id': 'f-35mm',
                  'frameNumber': 1,
                  'widthPx': 3000,
                  'heightPx': 2000,
                  'isFavorite': false,
                },
                {
                  'id': 'f-120',
                  'frameNumber': 2,
                  'widthPx': 2400,
                  'heightPx': 2400,
                  'isFavorite': true,
                },
              ],
            });
          }
          return _okJson([]);
        }),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioProvider.overrideWithValue(apiDio),
          ],
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ArchiveRollDetailScreen(rollId: 'r-test'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final landscapeAspect = tester.widget<AspectRatio>(
        find.byKey(const Key('natural_frame_aspect_f-35mm')),
      );
      expect(landscapeAspect.aspectRatio, closeTo(1.5, 0.01));

      // Chuyển sang chế độ Bảng Contact Sheet nền tối buồng tối
      await tester.tap(find.byKey(const Key('archive_mode_contact_sheet')));
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('darkroom_contact_sheet_surface')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('archive_regenerate_contact_sheet_btn')),
        findsOneWidget,
      );
    });
  });
}
