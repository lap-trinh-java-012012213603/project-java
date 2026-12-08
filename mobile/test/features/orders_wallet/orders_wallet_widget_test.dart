import 'dart:convert';

import 'package:flutter/services.dart';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import 'package:analoghub_mobile/features/orders_wallet/presentation/screens/lab_order_detail_screen.dart';
import 'package:analoghub_mobile/features/orders_wallet/presentation/screens/orders_wallet_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

/// 1x1 transparent PNG bytes để `flutter_map` render sạch trong widget test mà không gọi HTTP.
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
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  testWidgets('OrdersWalletScreen supports 3 tabs, search/filter, Market 72h Escrow release, Seller ship button and Wallet Payout', (
    tester,
  ) async {
    final storage = _InMemoryStorage();
    var marketOrderStatus = 'DELIVERED_INSPECTING';
    var availableBalance = 1450000;
    var payoutSubmitted = false;

    final dio = createAnalogDio(
      baseUrl: 'http://localhost:8080',
      tokenStorage: storage,
      httpClientAdapter: _StubAdapter((options) async {
        if (options.path == '/api/v1/bookings/orders/me') {
          return _json([
            {
              'id': 'ord-1',
              'orderCode': 'LAB-20261205-018',
              'customerId': 'u-1',
              'labId': 'lab-1',
              'status': 'IN_LAB_PROCESSING',
              'fulfillmentIn': 'PICKUP_DELIVERY',
              'fulfillmentOut': 'DIGITAL_ONLY',
              'negativeHandlingPolicy': 'HOLD_30_DAYS',
              'totalRolls': 2,
              'subtotalVnd': 130000,
              'deliveryFeeVnd': 30000,
              'discountVnd': 0,
              'totalAmountVnd': 160000,
              'createdAt': '2026-12-05T10:15:00Z',
              'items': [
                {
                  'id': 'item-1',
                  'servicePackageId': 'pkg-1',
                  'packageNameSnapshot': 'Tráng & Scan 2 cuộn Kodak Portra 400',
                  'filmFormat': 'FMT_135',
                  'processType': 'C41',
                  'scanResolution': 'HIGH_4000',
                  'rollQuantity': 2,
                  'unitPriceSnapshotVnd': 65000,
                  'pushPullStops': 0,
                },
              ],
            },
            {
              'id': 'ord-2',
              'orderCode': 'LAB-20261201-002',
              'customerId': 'u-1',
              'labId': 'lab-1',
              'status': 'PENDING_PAYMENT',
              'fulfillmentIn': 'SELF_DROP_OFF',
              'fulfillmentOut': 'DIGITAL_ONLY',
              'negativeHandlingPolicy': 'HOLD_30_DAYS',
              'totalRolls': 1,
              'subtotalVnd': 65000,
              'deliveryFeeVnd': 0,
              'discountVnd': 0,
              'totalAmountVnd': 65000,
              'createdAt': '2026-12-01T08:00:00Z',
              'items': [],
            },
          ]);
        }
        if (options.path == '/api/v1/labs/lab-1') {
          return _rawJson({
            'lab': {
              'id': 'lab-1',
              'ownerUserId': 'owner-1',
              'name': 'Saigon Analog Lab',
              'fullAddress': '12 Lê Lợi, Q1',
            },
          });
        }
        if (options.path == '/api/v1/marketplace/orders/me') {
          final role = options.queryParameters['role'];
          if (role == 'SELLER') {
            return _json({
              'items': [
                {
                  'id': 'mkt-sell-1',
                  'orderCode': 'MKT-20261206-099',
                  'orderType': 'PURCHASE',
                  'counterparty': {
                    'userId': 'buyer-2',
                    'fullName': 'Lê Hoàng Nam',
                  },
                  'primaryItemTitle': 'Olympus OM-1 + Zuiko 50mm f/1.8',
                  'totalPayableVnd': 4200000,
                  'status': 'ESCROW_HELD_AWAITING_SHIP',
                  'createdAt': '2026-12-06T09:00:00Z',
                },
              ],
              'page': 0,
              'size': 20,
              'totalElements': 1,
              'totalPages': 1,
              'hasNext': false,
              'hasPrevious': false,
            });
          }
          return _json({
            'items': [
              {
                'id': 'mkt-buy-1',
                'orderCode': 'MKT-20261205-018',
                'orderType': 'PURCHASE',
                'counterparty': {
                  'userId': 'seller-1',
                  'fullName': 'Nguyễn Minh Quân',
                },
                'primaryItemTitle': 'Nikon FM2n Black + Nikkor 50mm f/1.4',
                'totalPayableVnd': 8900000,
                'status': marketOrderStatus,
                'inspectionDeadlineAt': DateTime.now()
                    .add(const Duration(hours: 48))
                    .toUtc()
                    .toIso8601String(),
                'createdAt': '2026-12-05T09:00:00Z',
              },
            ],
            'page': 0,
            'size': 20,
            'totalElements': 1,
            'totalPages': 1,
            'hasNext': false,
            'hasPrevious': false,
          });
        }
        if (options.path ==
            '/api/v1/marketplace/orders/mkt-buy-1/confirm-received') {
          marketOrderStatus = 'COMPLETED';
          return _json({'status': 'COMPLETED'});
        }
        if (options.path == '/api/v1/wallets/me') {
          return _json({
            'walletId': 'wal-1',
            'ownerUserId': 'u-1',
            'availableBalanceVnd': availableBalance,
            'lockedBalanceVnd': payoutSubmitted ? 500000 : 0,
            'pendingEscrowReceivableVnd': 450000,
            'currency': 'VND',
          });
        }
        if (options.path == '/api/v1/wallets/me/ledger') {
          return _json({
            'items': [
              {
                'ledgerEntryId': 'led-1',
                'entryDirection': 'CREDIT',
                'entryType': 'BLANK_ROLL_REFUND',
                'amountVnd': 45000,
                'balanceAfterVnd': availableBalance,
                'createdAt': '2026-12-05T12:00:00Z',
              },
            ],
            'page': 0,
            'size': 20,
            'totalElements': 1,
            'totalPages': 1,
            'hasNext': false,
            'hasPrevious': false,
          });
        }
        if (options.path == '/api/v1/payouts/me') {
          return _json({
            'items': payoutSubmitted
                ? [
                    {
                      'payoutId': 'pay-1',
                      'amountVnd': 500000,
                      'bankCode': 'VCB',
                      'bankAccountNo': '0123456789',
                      'bankAccountName': 'PHAN GIA HUY',
                      'status': 'PENDING_APPROVAL',
                      'createdAt': '2026-12-08T10:00:00Z',
                    },
                  ]
                : [],
            'page': 0,
            'size': 20,
            'totalElements': payoutSubmitted ? 1 : 0,
            'totalPages': payoutSubmitted ? 1 : 0,
            'hasNext': false,
            'hasPrevious': false,
          });
        }
        if (options.path == '/api/v1/payouts' && options.method == 'POST') {
          payoutSubmitted = true;
          availableBalance -= 500000;
          return _json({
            'payoutId': 'pay-1',
            'amountVnd': 500000,
            'bankCode': 'VCB',
            'bankAccountNo': '0123456789',
            'bankAccountName': 'PHAN GIA HUY',
            'status': 'PENDING_APPROVAL',
          }, status: 201);
        }
        if (options.path == '/api/v1/notifications') {
          return _json({
            'unreadCount': 1,
            'items': [],
            'page': 0,
            'size': 20,
            'totalElements': 0,
            'totalPages': 0,
          });
        }
        return _json({});
      }),
    );

    final stomp = StompClientManager(
      wsUrl: 'ws://localhost:8080/ws',
      tokenStorage: storage,
      clientBuilder: (config) => _FakeStompClient(config: config),
    );

    final container = ProviderContainer(
      overrides: [
        tokenStorageProvider.overrideWithValue(storage),
        dioProvider.overrideWithValue(dio),
        stompClientManagerProvider.overrideWithValue(stomp),
      ],
    );
    addTearDown(container.dispose);

    await container.read(authSessionProvider.notifier).setAuthenticated(
          accessToken: 'valid-jwt',
          user: const SessionUser(
            id: 'u-1',
            email: 'huy@analoghub.vn',
            fullName: 'Phan Gia Huy',
            roles: {UserRoles.customer},
          ),
        );

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AnalogTheme.light(),
          home: const OrdersWalletScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Tab Đơn Lab hiển thị đơn nổi bật, cuộn xuống thấy đơn thứ 2 và thẻ Ví thu gọn
    expect(find.textContaining('LAB-20261205-018'), findsWidgets);
    await tester.scrollUntilVisible(
      find.textContaining('LAB-20261201-002'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.textContaining('LAB-20261201-002'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('1.450.000 ₫'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('1.450.000 ₫'), findsOneWidget);

    // Cuộn lên lại đầu danh sách để thao tác chip lọc & ô tìm kiếm
    await tester.drag(find.byType(ListView).first, const Offset(0, 1500));
    await tester.pumpAndSettle();

    // Lọc theo chip "Chờ thanh toán"
    await tester.tap(find.byKey(const Key('filter_chip_pendingPayment')));
    await tester.pumpAndSettle();
    expect(find.textContaining('LAB-20261201-002'), findsWidgets);
    expect(find.textContaining('LAB-20261205-018'), findsNothing);

    // Trả lại "Tất cả" và tìm mã đơn
    await tester.tap(find.byKey(const Key('filter_chip_all')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('orders_search_field')),
      '018',
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('LAB-20261205-018'), findsWidgets);
    expect(find.textContaining('LAB-20261201-002'), findsNothing);
    await tester.enterText(find.byKey(const Key('orders_search_field')), '');
    await tester.pumpAndSettle();

    // Chuyển sang tab Đơn Chợ
    await tester.tap(find.byKey(const Key('orders_tab_market')));
    await tester.pumpAndSettle();
    expect(find.text('Nikon FM2n Black + Nikkor 50mm f/1.4'), findsOneWidget);
    expect(find.textContaining('giờ 59 phút kiểm tra máy'), findsOneWidget);

    // Người mua bấm "Đã kiểm tra máy, hài lòng" và xác nhận giải ngân Escrow
    final confirmBtn = find.byKey(const Key('confirm_received_btn_mkt-buy-1'));
    await tester.ensureVisible(confirmBtn);
    await tester.tap(confirmBtn);
    await tester.pumpAndSettle();

    await tester.tap(
      find.byKey(const Key('confirm_escrow_release_dialog_btn')),
    );
    await tester.pumpAndSettle();
    expect(marketOrderStatus, 'COMPLETED');

    // Chuyển sang chế độ Người bán kiểm tra nút "Xác nhận giao hàng"
    await tester.tap(find.byKey(const Key('market_role_seller_btn')));
    await tester.pumpAndSettle();
    expect(find.text('Olympus OM-1 + Zuiko 50mm f/1.8'), findsOneWidget);
    expect(find.text('Xác nhận giao hàng'), findsOneWidget);

    // Chuyển sang tab Ví AnalogHub
    await tester.tap(find.byKey(const Key('orders_tab_wallet')));
    await tester.pumpAndSettle();
    expect(find.text('Số dư khả dụng'), findsOneWidget);
    expect(find.text('Tạm giữ Escrow'), findsOneWidget);
    expect(find.text('Hoàn 100% phí quét cuộn phim trắng'), findsOneWidget);

    // Mở Rút tiền về ngân hàng và gửi lệnh rút 500.000 đ
    await tester.tap(find.byKey(const Key('wallet_withdraw_btn')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('payout_account_no_field')),
      '0123456789',
    );
    await tester.enterText(
      find.byKey(const Key('payout_account_name_field')),
      'Phan Gia Huy',
    );
    final payoutSubmit = find.byKey(const Key('payout_submit_btn'));
    await tester.ensureVisible(payoutSubmit);
    await tester.tap(payoutSubmit);
    await tester.pumpAndSettle();

    expect(payoutSubmitted, isTrue);
    expect(find.text('950.000 ₫'), findsOneWidget);

    // Mở sub-tab Lệnh rút tiền
    await tester.tap(find.byKey(const Key('wallet_tab_payouts')));
    await tester.pumpAndSettle();
    expect(find.textContaining('PHAN GIA HUY'), findsOneWidget);
  });

  testWidgets('LabOrderDetailScreen renders 6-stage realtime STOMP timeline, Drop-off QR, mini flutter_map, review & cancel', (
    tester,
  ) async {
    final storage = _InMemoryStorage();
    var currentStatus = 'PENDING_PAYMENT';
    var reviewSubmitted = false;
    var cancelled = false;

    final dio = createAnalogDio(
      baseUrl: 'http://localhost:8080',
      tokenStorage: storage,
      httpClientAdapter: _StubAdapter((options) async {
        if (options.path == '/api/v1/bookings/orders/ord-detail-1') {
          return _json({
            'id': 'ord-detail-1',
            'orderCode': 'LAB-20261205-018',
            'customerId': 'u-1',
            'labId': 'lab-1',
            'status': cancelled ? 'CANCELLED' : currentStatus,
            'fulfillmentIn': 'PICKUP_DELIVERY',
            'fulfillmentOut': 'DIGITAL_ONLY',
            'negativeHandlingPolicy': 'HOLD_30_DAYS',
            'totalRolls': 2,
            'subtotalVnd': 130000,
            'deliveryFeeVnd': 30000,
            'discountVnd': 0,
            'totalAmountVnd': 160000,
            'pickupDeliveryTaskId': 'task-1',
            'createdAt': '2026-12-05T10:15:00Z',
            'items': [
              {
                'id': 'item-1',
                'servicePackageId': 'pkg-1',
                'packageNameSnapshot': 'Tráng & Scan Kodak Portra 400',
                'filmFormat': 'FMT_135',
                'processType': 'C41',
                'scanResolution': 'HIGH_4000',
                'rollQuantity': 2,
                'unitPriceSnapshotVnd': 65000,
                'pushPullStops': 0,
              },
            ],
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
        if (options.path == '/api/v1/delivery/tasks/task-1') {
          return _json({
            'taskId': 'task-1',
            'referenceType': 'LAB_ORDER',
            'referenceId': 'ord-detail-1',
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
        if (options.path == '/api/v1/labs/lab-1/reviews') {
          reviewSubmitted = true;
          return _json({'id': 'lab-rev-1'}, status: 201);
        }
        if (options.path == '/api/v1/bookings/orders/ord-detail-1/cancel') {
          cancelled = true;
          return _json({
            'id': 'ord-detail-1',
            'orderCode': 'LAB-20261205-018',
            'customerId': 'u-1',
            'labId': 'lab-1',
            'status': 'CANCELLED',
            'fulfillmentIn': 'PICKUP_DELIVERY',
            'fulfillmentOut': 'DIGITAL_ONLY',
            'negativeHandlingPolicy': 'HOLD_30_DAYS',
            'totalRolls': 2,
            'subtotalVnd': 130000,
            'deliveryFeeVnd': 30000,
            'discountVnd': 0,
            'totalAmountVnd': 160000,
            'items': [],
          });
        }
        return _json({});
      }),
    );

    late _FakeStompClient fakeStomp;
    final stomp = StompClientManager(
      wsUrl: 'ws://localhost:8080/ws',
      tokenStorage: storage,
      clientBuilder: (config) {
        fakeStomp = _FakeStompClient(config: config);
        return fakeStomp;
      },
    );
    await stomp.connect();
    fakeStomp.config.onConnect(StompFrame(command: 'CONNECTED', headers: {}));

    final container = ProviderContainer(
      overrides: [
        tokenStorageProvider.overrideWithValue(storage),
        dioProvider.overrideWithValue(dio),
        stompClientManagerProvider.overrideWithValue(stomp),
        mapTileProviderProvider.overrideWithValue(_MemoryTileProvider()),
      ],
    );
    addTearDown(container.dispose);

    await container.read(authSessionProvider.notifier).setAuthenticated(
          accessToken: 'valid-jwt',
          user: const SessionUser(
            id: 'u-1',
            email: 'huy@analoghub.vn',
            fullName: 'Phan Gia Huy',
            roles: {UserRoles.customer},
          ),
        );

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AnalogTheme.light(),
          home: const LabOrderDetailScreen(orderId: 'ord-detail-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Kiểm tra 6 bước timeline, QR code, bản đồ mini & bảo chứng hoàn phí scan
    expect(find.text('Tiến độ phòng tối'), findsOneWidget);
    expect(find.text('Đã đặt'), findsOneWidget);
    expect(find.text('Shipper lấy phim'), findsOneWidget);
    expect(find.text('Đã check-in QR'), findsOneWidget);
    expect(find.text('Đang tráng C-41'), findsOneWidget);
    expect(find.text('Đang Scan'), findsOneWidget);
    expect(find.text('Trả ảnh Kho số'), findsOneWidget);
    // Cuộn xuống kiểm tra QR code, phóng to QR và sao chép mã đơn
    await tester.scrollUntilVisible(
      find.byKey(const Key('dropoff_qr_image')),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.byKey(const Key('dropoff_qr_image')), findsOneWidget);

    final expandBtn = find.byKey(const Key('expand_qr_btn'));
    await tester.ensureVisible(expandBtn);
    await tester.tap(expandBtn);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('fullscreen_qr_image')), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pumpAndSettle();

    String? copiedText;
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, (call) async {
          if (call.method == 'Clipboard.setData') {
            copiedText = (call.arguments as Map)['text']?.toString();
          }
          return null;
        });
    addTearDown(
      () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null),
    );

    final copyBtn = find.byKey(const Key('copy_order_code_btn'));
    await tester.ensureVisible(copyBtn);
    await tester.tap(copyBtn);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 250));
    expect(copiedText, 'LAB-20261205-018');
    expect(
      find.text('Đã sao chép mã đơn LAB-20261205-018'),
      findsOneWidget,
    );
    ScaffoldMessenger.of(
      tester.element(find.byType(Scaffold).first),
    ).clearSnackBars();
    await tester.pumpAndSettle();

    // Cuộn tiếp kiểm tra bảo chứng hoàn phí scan, bản đồ mini & nút Thanh toán tiếp
    await tester.scrollUntilVisible(
      find.byKey(const Key('driver_tracking_mini_map')),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.byKey(const Key('driver_tracking_mini_map')), findsOneWidget);
    expect(
      find.textContaining('Bảo chứng hoàn 100% phí scan phim trắng'),
      findsOneWidget,
    );

    await tester.scrollUntilVisible(
      find.byKey(const Key('lab_order_continue_payment_btn')),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(
      find.byKey(const Key('lab_order_continue_payment_btn')),
      findsOneWidget,
    );

    // Đẩy STOMP frame cuộn phim COMPLETED => hiện nút Đánh giá Phòng Lab
    currentStatus = 'COMPLETED';
    fakeStomp.callbacks['/topic/orders/ord-detail-1/rolls']!(
      StompFrame(
        command: 'MESSAGE',
        headers: {},
        body: jsonEncode({
          'id': 'roll-1',
          'orderId': 'ord-detail-1',
          'rollCode': 'ROLL-01',
          'filmFormat': 'FMT_135',
          'processType': 'C41',
          'scanResolution': 'HIGH_4000',
          'status': 'COMPLETED',
        }),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.byKey(const Key('lab_order_review_btn')),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    final reviewBtn = find.byKey(const Key('lab_order_review_btn'));
    expect(reviewBtn, findsOneWidget);
    await tester.ensureVisible(reviewBtn);
    await tester.tap(reviewBtn);
    await tester.pumpAndSettle();

    await tester.tap(find.bySemanticsLabel('Đánh giá 4 sao'));
    await tester.enterText(
      find.byKey(const Key('lab_review_comment_field')),
      'Màu ảnh rất đẹp, lab giao đúng hẹn.',
    );
    await tester.tap(find.byKey(const Key('submit_lab_review_btn')));
    await tester.pumpAndSettle();
    expect(reviewSubmitted, isTrue);
  });
}
