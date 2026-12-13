import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/network/s3_upload_client.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/delivery/data/delivery_partner_repository.dart';
import 'package:analoghub_mobile/features/delivery/models/delivery_partner_models.dart';
import 'package:analoghub_mobile/features/delivery/presentation/controllers/delivery_partner_controllers.dart';
import 'package:analoghub_mobile/features/delivery/presentation/screens/shipper_screens.dart';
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

  testWidgets(
    'Shipper flow accepts task, renders route map & Amber film care warning, verifies QR + S3 POD photo, reports GPS and transitions PICKED_UP -> IN_TRANSIT -> DELIVERED',
    (tester) async {
      final storage = _InMemoryStorage();
      final recordedStatusTargets = <String>[];
      final recordedPodKeys = <String?>[];
      var locationPushes = 0;

      final apiDio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/delivery/tasks/available') {
            return _json({
              'items': [
                {
                  'taskId': 'task-101',
                  'externalTrackingId': 'LAB-20261205-018',
                  'referenceType': 'LAB_ORDER',
                  'referenceId': 'ord-901',
                  'direction': 'CUSTOMER_TO_LAB',
                  'provider': 'INTERNAL_DRIVER',
                  'status': 'PENDING_ASSIGNMENT',
                  'shippingFeeVnd': 32000,
                  'distanceToPickupKm': 1.4,
                  'estimatedRouteDistanceKm': 3.2,
                  'itemSummaryVi': '3 cuộn phim 35mm',
                  'pickupContactAddress': {
                    'contactName': 'Nguyễn Minh Quân',
                    'contactPhone': '0909123456',
                    'fullAddress': '42 Võ Văn Tần, Quận 3',
                    'latitude': 10.7765,
                    'longitude': 106.6885,
                  },
                  'dropoffContactAddress': {
                    'contactName': 'Saigon Analog Lab',
                    'contactPhone': '0909888999',
                    'fullAddress': '18Bis Nguyễn Thị Minh Khai, Quận 1',
                    'latitude': 10.7875,
                    'longitude': 106.7052,
                  },
                },
              ],
              'page': 0,
              'size': 20,
              'totalElements': 1,
              'totalPages': 1,
            });
          }
          if (options.path == '/api/v1/delivery/tasks/task-101/accept') {
            return _json({
              'taskId': 'task-101',
              'externalTrackingId': 'LAB-20261205-018',
              'referenceType': 'LAB_ORDER',
              'referenceId': 'ord-901',
              'direction': 'CUSTOMER_TO_LAB',
              'provider': 'INTERNAL_DRIVER',
              'status': 'DRIVER_ASSIGNED',
              'shippingFeeVnd': 32000,
              'pickupContactAddress': {
                'contactName': 'Nguyễn Minh Quân',
                'contactPhone': '0909123456',
                'fullAddress': '42 Võ Văn Tần, Quận 3',
                'latitude': 10.7765,
                'longitude': 106.6885,
              },
              'dropoffContactAddress': {
                'contactName': 'Saigon Analog Lab',
                'contactPhone': '0909888999',
                'fullAddress': '18Bis Nguyễn Thị Minh Khai, Quận 1',
                'latitude': 10.7875,
                'longitude': 106.7052,
              },
            });
          }
          if (options.path == '/api/v1/delivery/tasks/task-101/location') {
            locationPushes++;
            return _json({'taskId': 'task-101', 'status': 'OK'});
          }
          if (options.path == '/api/v1/delivery/tasks/task-101/pod/presign') {
            return _json({
              'objectKey': 'pod/task-101/handover.jpg',
              'uploadPutUrl': 'https://s3.analoghub.local/put/pod.jpg',
              'publicPreviewUrl': 'https://cdn.analoghub.local/pod.jpg',
            });
          }
          if (options.path == '/api/v1/delivery/tasks/task-101/status') {
            final body = Map<String, dynamic>.from(options.data as Map);
            final target = body['targetStatus'].toString();
            recordedStatusTargets.add(target);
            recordedPodKeys.add(body['proofOfDeliveryS3Key']?.toString());
            return _json({'taskId': 'task-101', 'currentStatus': target});
          }
          return _json({});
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
          mapTileProviderProvider.overrideWithValue(_MemoryTileProvider()),
          shipperGpsIntervalProvider.overrideWithValue(null),
          shipperLiveQrCameraEnabledProvider.overrideWithValue(false),
          shipperGpsReaderProvider.overrideWithValue(() async {
            return const ShipperGpsSnapshot(
              latitude: 10.7801,
              longitude: 106.6950,
              speedKmh: 28.0,
            );
          }),
          shipperProofPhotoPickerProvider.overrideWithValue(() async {
            return PickedProofPhoto(
              fileName: 'handover.jpg',
              contentType: 'image/jpeg',
              bytes: _transparentPng,
            );
          }),
        ],
      );
      addTearDown(container.dispose);

      await container.read(authSessionProvider.notifier).setAuthenticated(
            accessToken: 'valid-jwt',
            user: const SessionUser(
              id: 'driver-01',
              email: 'shipper@analoghub.vn',
              fullName: 'Khải Đối Tác',
              roles: {'CUSTOMER', 'DELIVERY_PARTNER'},
            ),
          );
      container.read(authSessionProvider.notifier).switchMode(AppMode.shipper);

      // 1. Available tasks screen lists nearby task -> accept task via controller
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ShipperAvailableTasksScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('32.000 ₫'), findsOneWidget);
      final candidate = container
          .read(shipperPartnerControllerProvider)
          .availableTasks
          .first;
      await tester.runAsync(() async {
        await container
            .read(shipperPartnerControllerProvider.notifier)
            .acceptTask(candidate);
      });
      await tester.pump();

      expect(locationPushes, 1);

      // 2. ActiveDelivery screen renders map, Amber warning, QR scan, POD S3 & status progression
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.reset);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ShipperActiveDeliveryScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('shipper_active_route_map')), findsOneWidget);
      expect(
        find.byKey(const Key('shipper_amber_care_warning')),
        findsOneWidget,
      );
      expect(
        find.textContaining('Hàng nhạy sáng & nhiệt — Tránh nắng trực tiếp'),
        findsOneWidget,
      );

      // Verify QR scan sheet
      final scanQrBtn = find.byKey(const Key('shipper_scan_qr_btn'));
      await tester.ensureVisible(scanQrBtn);
      await tester.pumpAndSettle();
      await tester.tap(scanQrBtn);
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('qr_manual_code_input')),
        'LAB-20261205-018',
      );
      await tester.tap(find.byKey(const Key('qr_confirm_code_btn')));
      await tester.pumpAndSettle();
      expect(find.text('Đã khớp QR túi'), findsOneWidget);

      // Capture & upload proof photo to S3
      await tester.runAsync(() async {
        await container
            .read(shipperPartnerControllerProvider.notifier)
            .uploadProofOfDeliveryPhoto(
              fileName: 'handover.jpg',
              contentType: 'image/jpeg',
              bytes: _transparentPng,
            );
      });
      await tester.pumpAndSettle();
      expect(find.text('Đã có ảnh bàn giao'), findsOneWidget);

      // Step 1: DRIVER_ASSIGNED -> PICKED_UP
      final ctaFinder = find.byKey(const Key('shipper_advance_status_btn'));
      await tester.ensureVisible(ctaFinder);
      await tester.tap(ctaFinder);
      await tester.pumpAndSettle();

      // Step 2: PICKED_UP -> IN_TRANSIT
      await tester.ensureVisible(ctaFinder);
      await tester.tap(ctaFinder);
      await tester.pumpAndSettle();

      // Step 3: IN_TRANSIT -> DELIVERED
      await tester.ensureVisible(ctaFinder);
      await tester.tap(ctaFinder);
      await tester.pumpAndSettle();

      expect(
        recordedStatusTargets,
        equals(['PICKED_UP', 'IN_TRANSIT', 'DELIVERED']),
      );
      expect(recordedPodKeys.last, 'pod/task-101/handover.jpg');
      expect(
        container.read(shipperPartnerControllerProvider).todayEarningsVnd,
        32000,
      );
    },
  );

  test(
    'ShipperPartnerController handles GPS permission denied gracefully without crashing',
    () async {
      final storage = _InMemoryStorage();
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((_) async => _json({'items': []})),
      );

      final container = ProviderContainer(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          dioProvider.overrideWithValue(dio),
          shipperGpsIntervalProvider.overrideWithValue(null),
          shipperGpsReaderProvider.overrideWithValue(() async {
            throw const GpsPermissionDeniedException(
              'Quyền truy cập vị trí đã bị từ chối.',
            );
          }),
        ],
      );
      addTearDown(container.dispose);

      await container.read(authSessionProvider.notifier).setAuthenticated(
            accessToken: 'valid-jwt',
            user: const SessionUser(
              id: 'driver-02',
              email: 'driver2@analoghub.vn',
              fullName: 'Đối tác 2',
              roles: {'DELIVERY_PARTNER'},
            ),
          );

      await container
          .read(shipperPartnerControllerProvider.notifier)
          .loadAvailableTasks();

      final st = container.read(shipperPartnerControllerProvider);
      expect(st.gpsPermissionWarning, contains('từ chối'));
      expect(st.errorMessage, isNull);
    },
  );
}
