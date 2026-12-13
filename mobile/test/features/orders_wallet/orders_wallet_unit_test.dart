import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/network/s3_upload_client.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/router/app_router.dart';
import 'package:analoghub_mobile/core/router/app_routes.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/features/orders_wallet/data/orders_wallet_repository.dart';
import 'package:analoghub_mobile/features/orders_wallet/models/orders_wallet_formatters.dart';
import 'package:analoghub_mobile/features/orders_wallet/models/orders_wallet_models.dart';
import 'package:analoghub_mobile/features/orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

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

ResponseBody _rawJson(Object data, {int status = 200}) {
  return ResponseBody.fromString(
    jsonEncode(data),
    status,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  group('MOB-05 Formatters & Domain Logic', () {
    test('resolveDarkroomStageIndex maps all 6 stages, live rolls and terminal states', () {
      expect(resolveDarkroomStageIndex('PENDING_PAYMENT', const []), 1);
      expect(resolveDarkroomStageIndex('PAID_WAITING_FILM', const []), 1);
      expect(resolveDarkroomStageIndex('IN_DELIVERY_TO_LAB', const []), 2);
      expect(resolveDarkroomStageIndex('RECEIVED_AT_LAB', const []), 3);
      expect(resolveDarkroomStageIndex('IN_LAB_PROCESSING', const []), 4);
      expect(resolveDarkroomStageIndex('SCANNING', const []), 5);
      expect(resolveDarkroomStageIndex('COMPLETED', const []), 6);
      expect(resolveDarkroomStageIndex('CANCELLED', const []), 0);
      expect(resolveDarkroomStageIndex('REFUNDED', const []), 0);

      // Live STOMP roll advances stage past order-level status
      const scanningRoll = FilmRollLiveStatus(
        id: 'roll-1',
        orderId: 'ord-1',
        rollCode: 'ROLL-01',
        filmFormat: 'FMT_135',
        processType: 'C41',
        scanResolution: 'STD_2000',
        status: 'SCANNING',
      );
      expect(resolveDarkroomStageIndex('PAID_WAITING_FILM', [scanningRoll]), 5);
    });

    test('normalizeBankAccountName converts Vietnamese diacritics to uppercase ASCII', () {
      expect(normalizeBankAccountName('Nguyễn Minh Quân'), 'NGUYEN MINH QUAN');
      expect(normalizeBankAccountName('Đỗ Thùy Dương'), 'DO THUY DUONG');
      expect(
        normalizeBankAccountName('  Trần   Gia-Huy 123 '),
        'TRAN GIA HUY',
      );
    });

    test('matchesOrderStatusFilter classifies all 5 chips accurately', () {
      expect(
        matchesOrderStatusFilter('PENDING_PAYMENT', OrderStatusFilter.pendingPayment),
        isTrue,
      );
      expect(
        matchesOrderStatusFilter('IN_LAB_PROCESSING', OrderStatusFilter.processing),
        isTrue,
      );
      expect(
        matchesOrderStatusFilter('DISPUTED', OrderStatusFilter.processing),
        isTrue,
      );
      expect(
        matchesOrderStatusFilter('DISPUTED', OrderStatusFilter.cancelled),
        isFalse,
      );
      expect(
        matchesOrderStatusFilter('COMPLETED', OrderStatusFilter.completed),
        isTrue,
      );
      expect(
        matchesOrderStatusFilter('CANCELLED', OrderStatusFilter.cancelled),
        isTrue,
      );
      expect(
        matchesOrderStatusFilter('REFUNDED', OrderStatusFilter.cancelled),
        isTrue,
      );
    });

    test('evaluateAppRedirect blocks unauthenticated access to orders-wallet routes', () {
      const guest = AuthSessionState(isHydrated: true, isAuthenticated: false);
      expect(
        evaluateAppRedirect(guest, AppRoutes.ordersWallet),
        '${AppRoutes.login}?from=%2Forders-wallet',
      );
      expect(
        evaluateAppRedirect(guest, AppRoutes.labOrderDetailPath('ord-1')),
        '${AppRoutes.login}?from=%2Forders-wallet%2Flab%2Ford-1',
      );
    });
  });

  group('OrdersWalletRepository & LabOrderDetailController STOMP', () {
    test('OrdersWalletRepository executes cancel, 3-step S3 ship, payout and handles pending BE endpoints', () async {
      final storage = _InMemoryStorage();
      final recordedCalls = <String>[];
      Map<String, dynamic>? lastShipPayload;
      Map<String, dynamic>? lastPayoutPayload;
      RequestOptions? s3Options;

      final apiDio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          recordedCalls.add('${options.method} ${options.path}');
          if (options.path == '/api/v1/bookings/orders/ord-1/cancel') {
            return _json({
              'id': 'ord-1',
              'orderCode': 'LAB-001',
              'customerId': 'u-1',
              'labId': 'lab-1',
              'status': 'CANCELLED',
              'fulfillmentIn': 'SELF_DROP_OFF',
              'fulfillmentOut': 'DIGITAL_ONLY',
              'negativeHandlingPolicy': 'HOLD_30_DAYS',
              'totalRolls': 1,
              'subtotalVnd': 65000,
              'deliveryFeeVnd': 0,
              'discountVnd': 0,
              'totalAmountVnd': 65000,
              'items': [],
            });
          }
          if (options.path == '/api/v1/marketplace/listings/images/presign') {
            return _json({
              'objectKey': 'mkt/pack/u-1/box.jpg',
              'uploadPutUrl': 'https://minio.local/analoghub/box.jpg?sig=1',
              'expiresInSeconds': 300,
            });
          }
          if (options.path == '/api/v1/marketplace/orders/mkt-1/ship') {
            lastShipPayload = Map<String, dynamic>.from(options.data as Map);
            return _json({'orderId': 'mkt-1', 'status': 'SHIPPED'});
          }
          if (options.path == '/api/v1/marketplace/orders/mkt-1/confirm-received') {
            return _json({'orderId': 'mkt-1', 'status': 'COMPLETED'});
          }
          if (options.path == '/api/v1/marketplace/orders/mkt-1/reviews') {
            return _json({'id': 'rev-1'}, status: 201);
          }
          if (options.path == '/api/v1/disputes') {
            return _json({'id': 'disp-1'}, status: 201);
          }
          if (options.path == '/api/v1/payouts') {
            lastPayoutPayload = Map<String, dynamic>.from(options.data as Map);
            return _json({
              'payoutId': 'pay-1',
              'amountVnd': 500000,
              'bankCode': 'VCB',
              'bankAccountNo': '0123456789',
              'bankAccountName': 'NGUYEN MINH QUAN',
              'status': 'PENDING_APPROVAL',
            }, status: 201);
          }
          if (options.path == '/api/v1/labs/lab-1/reviews') {
            return _rawJson({'status': 404, 'error': 'Not Found'}, status: 404);
          }
          if (options.path == '/api/v1/payments/checkout-url') {
            return _rawJson({
              'success': false,
              'message': 'Cannot deserialize PaymentPurpose WALLET_TOPUP',
            }, status: 400);
          }
          return _json({});
        }),
      );

      final s3Dio = Dio()
        ..httpClientAdapter = _StubAdapter((options) async {
          s3Options = options;
          return ResponseBody.fromString('', 200);
        });

      final repo = OrdersWalletRepository(
        dio: apiDio,
        s3UploadClient: S3UploadClient(dio: s3Dio),
      );

      final cancelled = await repo.cancelLabOrder('ord-1', 'Đổi lịch gửi');
      expect(cancelled.status, 'CANCELLED');

      final photoKey = await repo.uploadPackagingPhoto(
        fileName: 'box.jpg',
        contentType: 'image/jpeg',
        bytes: Uint8List.fromList([1, 2, 3]),
      );
      expect(photoKey, 'mkt/pack/u-1/box.jpg');
      expect(s3Options?.headers['Authorization'], isNull);
      expect(s3Options?.headers['Idempotency-Key'], isNull);

      await repo.shipMarketOrder(
        'mkt-1',
        pickupAddressId: 'addr-1',
        packagingVideoOrPhotoKeys: [photoKey],
        sellerPickupNote: 'Hàng dễ vỡ',
      );
      expect(lastShipPayload?['pickupAddressId'], 'addr-1');
      expect(lastShipPayload?['packagingVideoOrPhotoKeys'], [photoKey]);
      expect(
        recordedCalls,
        contains('POST /api/v1/marketplace/orders/mkt-1/ship'),
      );

      await repo.confirmMarketOrderReceived('mkt-1');
      await repo.createSellerReview(
        'mkt-1',
        rating: 5,
        itemAsDescribed: true,
        comment: 'Máy hoạt động hoàn hảo đúng mô tả.',
      );
      final disputeId = await repo.openDispute(
        disputeType: 'MARKETPLACE_ORDER_DISPUTE',
        referenceOrderId: 'mkt-1',
        reasonCategory: 'SHUTTER_METER_DEFECT',
        claimDescription: 'Cơ tốc 1/1000 bị kẹt màn trập khi chụp thử.',
        requestedRefundAmountVnd: 1000000,
      );
      expect(disputeId, 'disp-1');

      final payout = await repo.requestPayout(
        amountVnd: 500000,
        bankCode: 'vcb',
        bankAccountNo: '0123 456 789',
        bankAccountName: 'Nguyễn Minh Quân',
      );
      expect(payout.payoutId, 'pay-1');
      expect(lastPayoutPayload?['bankCode'], 'VCB');
      expect(lastPayoutPayload?['bankAccountNo'], '0123456789');
      expect(lastPayoutPayload?['bankAccountName'], 'NGUYEN MINH QUAN');

      await expectLater(
        () => repo.submitLabReview(
          labId: 'lab-1',
          orderId: 'ord-1',
          rating: 5,
          comment: 'Rất hài lòng!',
        ),
        throwsA(
          isA<ApiException>().having(
            (e) => e.code,
            'code',
            'FEATURE_PENDING_BACKEND',
          ),
        ),
      );

      await expectLater(
        () => repo.createCheckout(
          paymentPurpose: 'WALLET_TOPUP',
          referenceId: 'wal-1',
          referenceCode: 'TOPUP-123',
          payeeUserId: 'u-1',
          amountVnd: 200000,
          gatewayProvider: 'VNPAY',
        ),
        throwsA(
          isA<ApiException>().having(
            (e) => e.code,
            'code',
            'WALLET_TOPUP_PENDING_BACKEND',
          ),
        ),
      );
    });

    test('LabOrderDetailController subscribes to order, rolls & delivery location STOMP topics and updates state live', () async {
      final storage = _InMemoryStorage();
      final dio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/bookings/orders/ord-99') {
            return _json({
              'id': 'ord-99',
              'orderCode': 'LAB-20261208-099',
              'customerId': 'u-1',
              'labId': 'lab-1',
              'status': 'IN_DELIVERY_TO_LAB',
              'fulfillmentIn': 'PICKUP_DELIVERY',
              'fulfillmentOut': 'DIGITAL_ONLY',
              'negativeHandlingPolicy': 'HOLD_30_DAYS',
              'totalRolls': 1,
              'subtotalVnd': 65000,
              'deliveryFeeVnd': 30000,
              'discountVnd': 0,
              'totalAmountVnd': 95000,
              'pickupDeliveryTaskId': 'task-77',
              'items': [],
            });
          }
          if (options.path == '/api/v1/labs/lab-1') {
            return _rawJson({
              'lab': {
                'id': 'lab-1',
                'ownerUserId': 'owner-1',
                'name': 'Saigon Analog Lab',
                'fullAddress': '12 Lê Lợi, Q1',
                'latitude': 10.7769,
                'longitude': 106.7009,
              },
            });
          }
          if (options.path == '/api/v1/delivery/tasks/task-77') {
            return _json({
              'taskId': 'task-77',
              'referenceType': 'LAB_ORDER',
              'referenceId': 'ord-99',
              'direction': 'CUSTOMER_TO_LAB',
              'provider': 'AHAMOVE',
              'status': 'IN_TRANSIT',
              'assignedDriver': {
                'userId': 'drv-1',
                'fullName': 'Nguyễn Văn Minh',
                'phoneNumber': '0909000111',
              },
              'latestLiveLocation': {
                'latitude': 10.775,
                'longitude': 106.698,
              },
            });
          }
          return _json({});
        }),
      );

      late _FakeStompClient fakeStomp;
      final stompManager = StompClientManager(
        wsUrl: 'ws://localhost:8080/ws',
        tokenStorage: storage,
        clientBuilder: (config) {
          fakeStomp = _FakeStompClient(config: config);
          return fakeStomp;
        },
      );
      await stompManager.connect();
      fakeStomp.config.onConnect(StompFrame(command: 'CONNECTED', headers: {}));

      final container = ProviderContainer(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          dioProvider.overrideWithValue(dio),
          stompClientManagerProvider.overrideWithValue(stompManager),
        ],
      );
      addTearDown(container.dispose);

      await container.read(authSessionProvider.notifier).setAuthenticated(
            accessToken: 'valid-jwt',
            user: const SessionUser(
              id: 'u-1',
              email: 'quan@analoghub.vn',
              fullName: 'Quân',
              roles: {UserRoles.customer},
            ),
          );

      // Keep autoDispose provider alive for test duration.
      final sub = container.listen(
        labOrderDetailControllerProvider('ord-99'),
        (_, _) {},
        fireImmediately: true,
      );
      addTearDown(sub.close);

      await container
          .read(labOrderDetailControllerProvider('ord-99').notifier)
          .load();

      expect(
        fakeStomp.callbacks.containsKey('/topic/orders/ord-99'),
        isTrue,
      );
      expect(
        fakeStomp.callbacks.containsKey('/topic/orders/ord-99/rolls'),
        isTrue,
      );
      expect(
        fakeStomp.callbacks.containsKey('/topic/delivery/task-77/location'),
        isTrue,
      );

      final notifier = container.read(
        labOrderDetailControllerProvider('ord-99').notifier,
      );

      // Simulate STOMP roll transition to DEVELOPING (stage 4)
      fakeStomp.callbacks['/topic/orders/ord-99/rolls']!(
        StompFrame(
          command: 'MESSAGE',
          headers: {},
          body: jsonEncode({
            'id': 'roll-1',
            'orderId': 'ord-99',
            'rollCode': 'ROLL-99-01',
            'filmFormat': 'FMT_135',
            'processType': 'C41',
            'scanResolution': 'HIGH_4000',
            'status': 'DEVELOPING',
          }),
        ),
      );

      expect(
        container.read(labOrderDetailControllerProvider('ord-99')).currentStageIndex,
        4,
      );

      // Simulate STOMP live GPS update
      fakeStomp.callbacks['/topic/delivery/task-77/location']!(
        StompFrame(
          command: 'MESSAGE',
          headers: {},
          body: jsonEncode({'latitude': 10.781, 'longitude': 106.705}),
        ),
      );

      final latestLoc = container
          .read(labOrderDetailControllerProvider('ord-99'))
          .deliveryTask
          ?.latestLiveLocation;
      expect(latestLoc?.latitude, closeTo(10.781, 0.0001));
      expect(latestLoc?.longitude, closeTo(106.705, 0.0001));
      expect(notifier.state.isRealtimeConnected, isTrue);
    });
  });
}
