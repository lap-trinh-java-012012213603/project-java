import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

import '../config/app_env.dart';
import '../storage/token_storage.dart';

/// Các kênh STOMP khớp `WebSocketTopicConstants.java` ở Backend.
abstract final class StompTopics {
  static const String appChatSend = '/app/chat.send';
  static const String userQueueMessages = '/user/queue/messages';
  static const String userQueueNotifications = '/user/queue/notifications';

  static String orderStatus(String orderId) => '/topic/orders/$orderId';
  static String orderRolls(String orderId) => '/topic/orders/$orderId/rolls';
  static String deliveryLocation(String taskId) =>
      '/topic/delivery/$taskId/location';
}

typedef StompClientBuilder = StompClient Function(StompConfig config);

class _TrackedSubscription {
  _TrackedSubscription({required this.destination, required this.callback});

  final String destination;
  final StompFrameCallback callback;
  StompUnsubscribe? activeUnsubscribe;
}

/// Quản lý kết nối STOMP WebSocket dạng singleton dùng chung toàn app:
/// - Tự đọc JWT từ [TokenStorage] gắn header `Authorization: Bearer <token>` lúc CONNECT.
/// - Tự động reconnect khi mất mạng và đăng ký lại toàn bộ topic đang lắng nghe.
class StompClientManager {
  StompClientManager({
    required this.wsUrl,
    required this.tokenStorage,
    this.reconnectDelay = const Duration(seconds: 5),
    this.heartbeatInterval = const Duration(seconds: 10),
    StompClientBuilder? clientBuilder,
  }) : _clientBuilder =
           clientBuilder ?? ((config) => StompClient(config: config));

  final String wsUrl;
  final TokenStorage tokenStorage;
  final Duration reconnectDelay;
  final Duration heartbeatInterval;
  final StompClientBuilder _clientBuilder;

  final Map<String, _TrackedSubscription> _subscriptions = {};
  final ValueNotifier<bool> connectionState = ValueNotifier<bool>(false);

  StompClient? _client;
  int _nextSubId = 0;
  bool _isConnected = false;

  bool get isConnected => _isConnected;

  /// Khởi tạo kết nối STOMP với JWT hiện hành. Nếu chưa có JWT thì bỏ qua an toàn.
  Future<void> connect() async {
    if (_client?.isActive == true) {
      return;
    }

    final token = await tokenStorage.readAccessToken();
    if (token == null || token.isEmpty) {
      return;
    }

    final authHeaders = <String, String>{'Authorization': 'Bearer $token'};
    final useSockJs =
        wsUrl.startsWith('http://') || wsUrl.startsWith('https://');

    final config = useSockJs
        ? StompConfig.sockJS(
            url: wsUrl,
            reconnectDelay: reconnectDelay,
            heartbeatIncoming: heartbeatInterval,
            heartbeatOutgoing: heartbeatInterval,
            stompConnectHeaders: authHeaders,
            webSocketConnectHeaders: authHeaders,
            onConnect: _handleConnect,
            onDisconnect: _handleDisconnect,
            onWebSocketDone: _handleSocketClosed,
            onWebSocketError: (dynamic error) {
              debugPrint('[STOMP] WebSocket error: $error');
            },
            onStompError: (frame) {
              debugPrint(
                '[STOMP] Protocol error: ${frame.headers['message']} ${frame.body}',
              );
            },
          )
        : StompConfig(
            url: wsUrl,
            reconnectDelay: reconnectDelay,
            heartbeatIncoming: heartbeatInterval,
            heartbeatOutgoing: heartbeatInterval,
            stompConnectHeaders: authHeaders,
            webSocketConnectHeaders: authHeaders,
            onConnect: _handleConnect,
            onDisconnect: _handleDisconnect,
            onWebSocketDone: _handleSocketClosed,
            onWebSocketError: (dynamic error) {
              debugPrint('[STOMP] WebSocket error: $error');
            },
            onStompError: (frame) {
              debugPrint(
                '[STOMP] Protocol error: ${frame.headers['message']} ${frame.body}',
              );
            },
          );

    _client = _clientBuilder(config)..activate();
  }

  /// Kết nối lại với JWT mới sau khi đăng nhập hoặc refresh token.
  Future<void> reconnectWithFreshToken() async {
    _deactivateInternal(clearSubscriptions: false);
    await connect();
  }

  /// Đăng ký lắng nghe một topic/queue. Tự động đăng ký lại sau mỗi lần reconnect.
  /// Trả về hàm hủy đăng ký an toàn.
  VoidCallback subscribe(String destination, StompFrameCallback callback) {
    final key = 'sub-${++_nextSubId}';
    final entry = _TrackedSubscription(
      destination: destination,
      callback: callback,
    );
    _subscriptions[key] = entry;

    if (_isConnected && _client != null) {
      entry.activeUnsubscribe = _client!.subscribe(
        destination: destination,
        callback: callback,
      );
    }

    return () {
      final removed = _subscriptions.remove(key);
      final unsub = removed?.activeUnsubscribe;
      if (removed != null && unsub != null) {
        try {
          unsub();
        } catch (_) {
          // Bỏ qua nếu socket đã đóng trước đó.
        }
        removed.activeUnsubscribe = null;
      }
    };
  }

  /// Gửi bản tin JSON lên `@MessageMapping` trên server (vd: `/app/chat.send`).
  bool publish(String destination, Object payload) {
    final client = _client;
    if (!_isConnected || client == null) {
      debugPrint('[STOMP] Bỏ qua publish($destination): chưa kết nối.');
      return false;
    }
    client.send(
      destination: destination,
      body: payload is String ? payload : jsonEncode(payload),
    );
    return true;
  }

  /// Ngắt kết nối hoàn toàn và xóa toàn bộ subscription (dùng khi đăng xuất).
  void disconnect() {
    _deactivateInternal(clearSubscriptions: true);
  }

  void dispose() {
    disconnect();
    connectionState.dispose();
  }

  void _handleConnect(StompFrame frame) {
    _isConnected = true;
    connectionState.value = true;

    final client = _client;
    if (client == null) return;

    // Đăng ký lại toàn bộ topic đang mở sau khi kết nối hoặc mạng phục hồi.
    for (final entry in _subscriptions.values) {
      entry.activeUnsubscribe = client.subscribe(
        destination: entry.destination,
        callback: entry.callback,
      );
    }
  }

  void _handleDisconnect(StompFrame frame) {
    _markDisconnected();
  }

  void _handleSocketClosed() {
    _markDisconnected();
  }

  void _markDisconnected() {
    _isConnected = false;
    connectionState.value = false;
    for (final entry in _subscriptions.values) {
      entry.activeUnsubscribe = null;
    }
  }

  void _deactivateInternal({required bool clearSubscriptions}) {
    _markDisconnected();
    if (clearSubscriptions) {
      _subscriptions.clear();
    }
    _client?.deactivate();
    _client = null;
  }
}

final stompClientManagerProvider = Provider<StompClientManager>((ref) {
  final env = ref.watch(appEnvProvider);
  final tokenStorage = ref.watch(tokenStorageProvider);

  final manager = StompClientManager(
    wsUrl: env.wsBaseUrl,
    tokenStorage: tokenStorage,
  );
  ref.onDispose(manager.dispose);
  return manager;
});
