import 'dart:typed_data';

import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/storage/token_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

class _StubTokenStorage implements TokenStorage {
  _StubTokenStorage(this.token);
  String? token;

  @override
  Future<void> clearAll() async => token = null;
  @override
  Future<String?> readAccessToken() async => token;
  @override
  Future<String?> readRefreshToken() async => null;
  @override
  Future<String?> readUserJson() async => null;
  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async => token = accessToken;
  @override
  Future<void> saveUserJson(String userJson) async {}
}

class _FakeStompClient extends StompClient {
  _FakeStompClient({required super.config});

  final List<String> subscribedDestinations = [];
  final List<String> unsubscribedDestinations = [];
  final List<(String, String?)> sentMessages = [];
  bool _active = false;
  bool _connected = false;

  @override
  bool get isActive => _active;

  @override
  bool get connected => _connected;

  @override
  void activate() {
    _active = true;
  }

  @override
  void deactivate() {
    _active = false;
    _connected = false;
  }

  void simulateConnect() {
    _connected = true;
    config.onConnect(StompFrame(command: 'CONNECTED'));
  }

  void simulateDropAndReconnect() {
    _connected = false;
    config.onWebSocketDone();
    simulateConnect();
  }

  @override
  StompUnsubscribe subscribe({
    required String destination,
    required StompFrameCallback callback,
    Map<String, String>? headers,
  }) {
    subscribedDestinations.add(destination);
    return ({Map<String, String>? unsubscribeHeaders}) {
      unsubscribedDestinations.add(destination);
    };
  }

  @override
  void send({
    required String destination,
    Map<String, String>? headers,
    String? body,
    Uint8List? binaryBody,
  }) {
    sentMessages.add((destination, body));
  }
}

void main() {
  test('attaches JWT on CONNECT and re-subscribes active topics after reconnect', () async {
    _FakeStompClient? createdClient;
    final manager = StompClientManager(
      wsUrl: 'ws://localhost:8080/ws',
      tokenStorage: _StubTokenStorage('jwt-abc'),
      clientBuilder: (config) {
        createdClient = _FakeStompClient(config: config);
        return createdClient!;
      },
    );

    final unsubNotifications = manager.subscribe(
      StompTopics.userQueueNotifications,
      (_) {},
    );
    manager.subscribe(StompTopics.orderStatus('ord-1'), (_) {});

    await manager.connect();
    expect(createdClient, isNotNull);
    expect(
      createdClient!.config.stompConnectHeaders?['Authorization'],
      'Bearer jwt-abc',
    );

    createdClient!.simulateConnect();
    expect(manager.isConnected, isTrue);
    expect(createdClient!.subscribedDestinations, [
      StompTopics.userQueueNotifications,
      '/topic/orders/ord-1',
    ]);

    // Hủy 1 topic trước khi rớt mạng -> chỉ topic còn lại được đăng ký lại sau reconnect
    unsubNotifications();
    createdClient!.subscribedDestinations.clear();

    createdClient!.simulateDropAndReconnect();
    expect(createdClient!.subscribedDestinations, ['/topic/orders/ord-1']);

    expect(manager.publish(StompTopics.appChatSend, {'text': 'hello'}), isTrue);
    expect(createdClient!.sentMessages.length, 1);

    manager.dispose();
  });
}
