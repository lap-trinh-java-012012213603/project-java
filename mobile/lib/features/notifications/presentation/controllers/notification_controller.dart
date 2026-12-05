import 'dart:convert';

import 'package:analoghub_mobile/core/network/api_envelope.dart';
import 'package:analoghub_mobile/core/realtime/stomp_client_manager.dart';
import 'package:analoghub_mobile/core/storage/auth_session.dart';
import 'package:analoghub_mobile/features/notifications/data/notification_repository.dart';
import 'package:analoghub_mobile/features/notifications/models/notification_models.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

class NotificationState {
  const NotificationState({
    this.items = const [],
    this.unreadCount = 0,
    this.unreadOnly = false,
    this.isLoading = false,
    this.errorMessage,
  });

  final List<AppNotificationItem> items;
  final int unreadCount;
  final bool unreadOnly;
  final bool isLoading;
  final String? errorMessage;

  NotificationState copyWith({
    List<AppNotificationItem>? items,
    int? unreadCount,
    bool? unreadOnly,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return NotificationState(
      items: items ?? this.items,
      unreadCount: unreadCount ?? this.unreadCount,
      unreadOnly: unreadOnly ?? this.unreadOnly,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class NotificationController extends Notifier<NotificationState> {
  VoidCallback? _stompUnsubscribe;

  @override
  NotificationState build() {
    ref.onDispose(_unsubscribeStomp);

    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );

    if (!isAuthenticated) {
      _unsubscribeStomp();
      return const NotificationState();
    }

    _subscribeStomp();
    Future.microtask(load);
    return const NotificationState(isLoading: true);
  }

  void _subscribeStomp() {
    _unsubscribeStomp();
    final stomp = ref.read(stompClientManagerProvider);
    _stompUnsubscribe = stomp.subscribe(
      StompTopics.userQueueNotifications,
      handleIncomingFrame,
    );
  }

  void _unsubscribeStomp() {
    _stompUnsubscribe?.call();
    _stompUnsubscribe = null;
  }

  Future<void> load({bool? unreadOnly}) async {
    final targetFilter = unreadOnly ?? state.unreadOnly;
    state = state.copyWith(
      unreadOnly: targetFilter,
      isLoading: true,
      clearError: true,
    );

    try {
      final page = await ref
          .read(notificationRepositoryProvider)
          .getMyNotifications(unreadOnly: targetFilter);
      state = state.copyWith(
        items: page.items,
        unreadCount: page.unreadCount,
        isLoading: false,
        clearError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> setUnreadOnly(bool unreadOnly) async {
    if (unreadOnly == state.unreadOnly && state.errorMessage == null) return;
    await load(unreadOnly: unreadOnly);
  }

  void handleIncomingFrame(StompFrame frame) {
    final body = frame.body;
    if (body == null || body.trim().isEmpty) return;
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map) {
        handleIncomingPayload(Map<String, dynamic>.from(decoded));
      }
    } catch (_) {
      // Bỏ qua frame không đúng định dạng JSON.
    }
  }

  /// Xử lý thông báo đẩy realtime từ STOMP `/user/queue/notifications`.
  void handleIncomingPayload(Map<String, dynamic> payload) {
    final incoming = AppNotificationItem.fromJson(payload);
    final alreadyExists = state.items.any((item) => item.id == incoming.id);
    if (alreadyExists) return;

    final nextUnread = incoming.isRead
        ? state.unreadCount
        : state.unreadCount + 1;
    final shouldShowInCurrentList = !state.unreadOnly || !incoming.isRead;
    final nextItems = shouldShowInCurrentList
        ? [incoming, ...state.items]
        : state.items;

    state = state.copyWith(items: nextItems, unreadCount: nextUnread);
  }

  Future<void> markAsRead(String id) async {
    final index = state.items.indexWhere((item) => item.id == id);
    if (index == -1 || state.items[index].isRead) return;

    final previousState = state;
    final updatedItems = state.unreadOnly
        ? state.items.where((item) => item.id != id).toList()
        : [
            for (final item in state.items)
              if (item.id == id) item.copyWith(isRead: true) else item,
          ];

    state = state.copyWith(
      items: updatedItems,
      unreadCount: state.unreadCount > 0 ? state.unreadCount - 1 : 0,
    );

    try {
      await ref.read(notificationRepositoryProvider).markAsRead(id);
    } catch (_) {
      state = previousState;
      rethrow;
    }
  }

  Future<void> markAllAsRead() async {
    if (state.unreadCount == 0 && state.items.every((e) => e.isRead)) return;

    final previousState = state;
    state = state.copyWith(
      items: state.unreadOnly
          ? const []
          : state.items.map((item) => item.copyWith(isRead: true)).toList(),
      unreadCount: 0,
    );

    try {
      await ref.read(notificationRepositoryProvider).markAllAsRead();
    } catch (_) {
      state = previousState;
      rethrow;
    }
  }
}

final notificationControllerProvider =
    NotifierProvider<NotificationController, NotificationState>(
      NotificationController.new,
    );
