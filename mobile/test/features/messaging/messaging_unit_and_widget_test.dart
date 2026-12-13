import 'dart:convert';
import 'dart:typed_data';

import 'package:analoghub_mobile/core/network/dio_client.dart';
import 'package:analoghub_mobile/core/network/s3_upload_client.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:analoghub_mobile/core/theme/analog_theme.dart';
import 'package:analoghub_mobile/features/messaging/presentation/controllers/messaging_controllers.dart';
import 'package:analoghub_mobile/features/messaging/presentation/screens/chat_room_screen.dart';
import 'package:analoghub_mobile/features/messaging/presentation/screens/conversations_inbox_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

final Uint8List _samplePhoto = base64Decode(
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

class _FakeStompClient extends StompClient {
  _FakeStompClient({required super.config});

  final Map<String, List<StompFrameCallback>> subscribers = {};
  final List<(String destination, String? body)> sentFrames = [];
  bool _active = false;

  @override
  bool get isActive => _active;

  @override
  void activate() {
    _active = true;
    config.onConnect(StompFrame(command: 'CONNECTED'));
  }

  @override
  void deactivate() {
    _active = false;
  }

  @override
  StompUnsubscribe subscribe({
    required String destination,
    required StompFrameCallback callback,
    Map<String, String>? headers,
  }) {
    subscribers.putIfAbsent(destination, () => []).add(callback);
    return ({Map<String, String>? unsubscribeHeaders}) {
      subscribers[destination]?.remove(callback);
    };
  }

  @override
  void send({
    required String destination,
    Map<String, String>? headers,
    String? body,
    Uint8List? binaryBody,
  }) {
    sentFrames.add((destination, body));
  }

  void simulateIncoming(String destination, Map<String, dynamic> payload) {
    final frame = StompFrame(command: 'MESSAGE', body: jsonEncode(payload));
    final list = List<StompFrameCallback>.from(
      subscribers[destination] ?? const [],
    );
    for (final cb in list) {
      cb(frame);
    }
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

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  testWidgets(
    'ChatRoomScreen deduplicates STOMP echo via clientMessageId, sends S3 image attachment, and updates OFFER_CARD status inline',
    (tester) async {
      final storage = _InMemoryStorage();
      _FakeStompClient? fakeStomp;
      String? patchedOfferAction;

      final apiDio = createAnalogDio(
        baseUrl: 'http://localhost:8080',
        tokenStorage: storage,
        httpClientAdapter: _StubAdapter((options) async {
          if (options.path == '/api/v1/conversations') {
            return _json({
              'totalUnreadConversations': 1,
              'totalUnreadMessages': 2,
              'pageData': {
                'items': [
                  {
                    'conversationId': 'conv-01',
                    'contextType': 'MARKET_LISTING',
                    'contextReferenceId': 'nikon-fm2n-black',
                    'contextTitle': 'Nikon FM2n Black + 50mm f/1.4',
                    'lastMessageAt': '2026-12-11T12:35:00Z',
                    'myUnreadCount': 2,
                    'counterparty': {
                      'userId': 'seller-01',
                      'fullName': 'Trần Minh Hoàng',
                    },
                  },
                ],
                'page': 0,
                'size': 30,
                'totalElements': 1,
                'totalPages': 1,
                'hasNext': false,
              },
            });
          }
          if (options.path == '/api/v1/conversations/conv-01/messages') {
            return _json({
              'conversationId': 'conv-01',
              'contextType': 'MARKET_LISTING',
              'contextReferenceId': 'nikon-fm2n-black',
              'items': [
                {
                  'messageId': 'msg-1',
                  'conversationId': 'conv-01',
                  'senderUserId': 'seller-01',
                  'messageType': 'TEXT',
                  'content': 'Chào bạn, máy cơ tốc 1/4000s đều chuẩn ạ.',
                  'createdAt': '2026-12-11T12:30:00Z',
                },
                {
                  'messageId': 'msg-offer-1',
                  'conversationId': 'conv-01',
                  'senderUserId': 'seller-01',
                  'messageType': 'OFFER_CARD',
                  'content': 'Đổi Canon AE-1 Program + bù 3.800.000 ₫',
                  'metadataPayload': {
                    'offerId': 'off-99',
                    'listingId': 'lst-fm2n',
                    'offerType': 'SWAP_WITH_CASH',
                    'swapDescription': 'Canon AE-1 Program',
                    'cashTopupVnd': 3800000,
                    'status': 'PENDING',
                  },
                  'createdAt': '2026-12-11T12:32:00Z',
                },
              ],
              'hasMore': false,
            });
          }
          if (options.path == '/api/v1/conversations/conv-01/read') {
            return _json({'conversationId': 'conv-01', 'unreadCount': 0});
          }
          if (options.path ==
              '/api/v1/conversations/conv-01/attachments/presign') {
            return _json({
              's3Key': 'chat/conv-01/shutter.jpg',
              'uploadUrl': 'https://s3.analoghub.local/put/shutter.jpg',
              'publicPreviewUrl': 'https://cdn.analoghub.local/chat/shutter.jpg',
              'expiresInSeconds': 900,
            });
          }
          if (options.path == '/api/v1/marketplace/offers/off-99' &&
              options.method == 'PATCH') {
            final body = Map<String, dynamic>.from(options.data as Map);
            patchedOfferAction = body['action']?.toString();
            return _json({'offerId': 'off-99', 'status': 'ACCEPTED'});
          }
          return _json({});
        }),
      );

      final s3Dio = Dio()
        ..httpClientAdapter = _StubAdapter(
          (_) async => ResponseBody.fromString('', 200),
        );

      final stompManager = StompClientManager(
        wsUrl: 'ws://localhost:8080/ws',
        tokenStorage: storage,
        clientBuilder: (cfg) {
          fakeStomp = _FakeStompClient(config: cfg);
          return fakeStomp!;
        },
      );

      final container = ProviderContainer(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          dioProvider.overrideWithValue(apiDio),
          s3UploadClientProvider.overrideWithValue(S3UploadClient(dio: s3Dio)),
          stompClientManagerProvider.overrideWithValue(stompManager),
        ],
      );
      addTearDown(() {
        stompManager.dispose();
        container.dispose();
      });

      await container.read(authSessionProvider.notifier).setAuthenticated(
            accessToken: 'valid-jwt',
            user: const SessionUser(
              id: 'buyer-01',
              email: 'khai@analoghub.vn',
              fullName: 'Tô Nguyễn Khải',
              roles: {'CUSTOMER'},
            ),
          );

      // 1. Inbox displays conversation & unread badge
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ConversationsInboxScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Trần Minh Hoàng'), findsOneWidget);
      expect(find.byKey(const Key('inbox_total_unread_badge')), findsOneWidget);

      // 2. ChatRoom displays sticky context bar, text bubble & OFFER_CARD
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AnalogTheme.light(),
            home: const ChatRoomScreen(
              conversationId: 'conv-01',
              counterpartyName: 'Trần Minh Hoàng',
              contextTitle: 'Nikon FM2n Black + 50mm f/1.4',
              contextPriceVnd: 8500000,
              contextType: 'MARKET_LISTING',
              contextReferenceId: 'nikon-fm2n-black',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('chat_sticky_context_bar')), findsOneWidget);
      expect(find.text('Xem máy →'), findsOneWidget);
      expect(
        find.text('Đổi Canon AE-1 Program + bù 3.800.000 ₫'),
        findsOneWidget,
      );

      // 3. Accept OFFER_CARD inline -> updates status to "Đã đồng ý"
      await tester.tap(find.byKey(const Key('offer_card_accept_off-99')));
      await tester.pumpAndSettle();

      expect(patchedOfferAction, 'ACCEPT');
      expect(find.text('Đã đồng ý'), findsOneWidget);

      // 4. Send text via STOMP + receive server echo with same clientMessageId -> 0 duplicates
      await tester.enterText(
        find.byKey(const Key('chat_composer_input')),
        'Mình chốt giao dịch qua bảo vệ 72h nhé!',
      );
      await tester.tap(find.byKey(const Key('chat_send_btn')));
      await tester.pump();

      expect(fakeStomp!.sentFrames.length, 1);
      final sentJson = jsonDecode(fakeStomp!.sentFrames.first.$2!)
          as Map<String, dynamic>;
      final clientMessageId = sentJson['clientMessageId'] as String;

      fakeStomp!.simulateIncoming(StompTopics.userQueueMessages, {
        'eventType': 'CHAT_MESSAGE_CREATED',
        'clientMessageId': clientMessageId,
        'message': {
          'messageId': 'server-msg-100',
          'conversationId': 'conv-01',
          'contextType': 'MARKET_LISTING',
          'contextReferenceId': 'nikon-fm2n-black',
          'sender': {'userId': 'buyer-01', 'fullName': 'Tô Nguyễn Khải'},
          'messageType': 'TEXT',
          'content': 'Mình chốt giao dịch qua bảo vệ 72h nhé!',
          'createdAt': '2026-12-11T12:40:00Z',
        },
      });
      await tester.pumpAndSettle();

      expect(
        find.text('Mình chốt giao dịch qua bảo vệ 72h nhé!'),
        findsOneWidget,
      );

      // 5. Send image attachment via BE-05 presign -> S3 PUT -> STOMP IMAGE with attachmentS3Keys
      await tester.runAsync(() async {
        await container
            .read(chatRoomControllerProvider('conv-01').notifier)
            .sendImageAttachment(
              fileName: 'shutter.jpg',
              contentType: 'image/jpeg',
              bytes: _samplePhoto,
            );
      });
      await tester.pump();

      expect(fakeStomp!.sentFrames.length, 2);
      final imgSentJson = jsonDecode(fakeStomp!.sentFrames.last.$2!)
          as Map<String, dynamic>;
      expect(imgSentJson['messageType'], 'IMAGE');
      expect(
        imgSentJson['attachmentS3Keys'],
        equals(['chat/conv-01/shutter.jpg']),
      );
    },
  );
}
