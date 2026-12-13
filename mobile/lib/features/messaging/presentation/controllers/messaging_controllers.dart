import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/realtime/stomp_client_manager.dart';
import '../../../../core/storage/auth_session.dart';
import '../../data/messaging_repository.dart';
import '../../models/messaging_models.dart';

class ConversationsInboxState {
  const ConversationsInboxState({
    this.conversations = const [],
    this.totalUnreadConversations = 0,
    this.totalUnreadMessages = 0,
    this.searchQuery = '',
    this.activeFilter = InboxFilterChip.all,
    this.activeRoomId,
    this.isLoading = false,
    this.errorMessage,
  });

  final List<ConversationSummaryItem> conversations;
  final int totalUnreadConversations;
  final int totalUnreadMessages;
  final String searchQuery;
  final InboxFilterChip activeFilter;
  final String? activeRoomId;
  final bool isLoading;
  final String? errorMessage;

  List<ConversationSummaryItem> get filteredConversations {
    final q = searchQuery.trim().toLowerCase();
    return conversations.where((c) {
      final matchesChip = switch (activeFilter) {
        InboxFilterChip.all => true,
        InboxFilterChip.marketplace => c.isMarketContext,
        InboxFilterChip.lab => c.isLabContext,
        InboxFilterChip.unread => c.myUnreadCount > 0,
      };
      if (!matchesChip) return false;
      if (q.isEmpty) return true;
      final nameMatch = c.counterparty.fullName.toLowerCase().contains(q);
      final titleMatch = (c.contextTitle ?? '').toLowerCase().contains(q);
      final previewMatch = c.previewTextVi.toLowerCase().contains(q);
      return nameMatch || titleMatch || previewMatch;
    }).toList();
  }

  ConversationsInboxState copyWith({
    List<ConversationSummaryItem>? conversations,
    int? totalUnreadConversations,
    int? totalUnreadMessages,
    String? searchQuery,
    InboxFilterChip? activeFilter,
    String? activeRoomId,
    bool clearActiveRoom = false,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ConversationsInboxState(
      conversations: conversations ?? this.conversations,
      totalUnreadConversations:
          totalUnreadConversations ?? this.totalUnreadConversations,
      totalUnreadMessages: totalUnreadMessages ?? this.totalUnreadMessages,
      searchQuery: searchQuery ?? this.searchQuery,
      activeFilter: activeFilter ?? this.activeFilter,
      activeRoomId:
          clearActiveRoom ? null : (activeRoomId ?? this.activeRoomId),
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ConversationsInboxController extends Notifier<ConversationsInboxState> {
  VoidCallback? _unsubscribeStomp;

  @override
  ConversationsInboxState build() {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    _unsubscribeStomp?.call();
    _unsubscribeStomp = null;

    ref.onDispose(() {
      _unsubscribeStomp?.call();
      _unsubscribeStomp = null;
    });

    if (!isAuthenticated) {
      return const ConversationsInboxState();
    }

    final stomp = ref.watch(stompClientManagerProvider);
    Future.microtask(() async {
      await stomp.connect();
      await load();
    });
    _unsubscribeStomp = stomp.subscribe(
      StompTopics.userQueueMessages,
      _onStompFrame,
    );

    return const ConversationsInboxState(isLoading: true);
  }

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }
    try {
      final res = await ref
          .read(messagingRepositoryProvider)
          .getMyConversations();
      state = state.copyWith(
        conversations: res.items,
        totalUnreadConversations: res.totalUnreadConversations,
        totalUnreadMessages: res.totalUnreadMessages,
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

  void setSearchQuery(String query) {
    state = state.copyWith(searchQuery: query);
  }

  void setFilter(InboxFilterChip chip) {
    state = state.copyWith(activeFilter: chip);
  }

  void setActiveRoom(String? conversationId) {
    if (conversationId == null) {
      state = state.copyWith(clearActiveRoom: true);
    } else {
      state = state.copyWith(activeRoomId: conversationId);
      clearUnreadForConversation(conversationId);
    }
  }

  void clearUnreadForConversation(String conversationId) {
    var changed = false;
    final updated = state.conversations.map((item) {
      if (item.conversationId == conversationId && item.myUnreadCount > 0) {
        changed = true;
        return item.copyWith(myUnreadCount: 0);
      }
      return item;
    }).toList();
    if (!changed) return;
    _commitConversations(updated);
  }

  void _onStompFrame(StompFrame frame) {
    final body = frame.body;
    if (body == null || body.isEmpty) return;
    try {
      final decoded = jsonDecode(body);
      if (decoded is! Map) return;
      final event = StompIncomingChatEvent.fromJson(
        Map<String, dynamic>.from(decoded),
      );
      final msg = event.message;
      if (msg == null || msg.conversationId.isEmpty) return;

      final currentUserId = ref.read(authSessionProvider).user?.id ?? '';
      final isFromMe =
          currentUserId.isNotEmpty && msg.senderUserId == currentUserId;
      final isRoomOpen = state.activeRoomId == msg.conversationId;

      final list = List<ConversationSummaryItem>.from(state.conversations);
      final idx = list.indexWhere(
        (c) => c.conversationId == msg.conversationId,
      );

      if (idx >= 0) {
        final existing = list.removeAt(idx);
        final nextUnread = (isFromMe || isRoomOpen)
            ? existing.myUnreadCount
            : existing.myUnreadCount + 1;
        list.insert(
          0,
          existing.copyWith(
            lastMessageAt: msg.createdAt,
            myUnreadCount: nextUnread,
            lastMessagePreview: msg,
          ),
        );
      } else {
        list.insert(
          0,
          ConversationSummaryItem(
            conversationId: msg.conversationId,
            contextType: event.contextType ?? 'MARKET_LISTING',
            contextReferenceId: event.contextReferenceId ?? '',
            lastMessageAt: msg.createdAt,
            myUnreadCount: (isFromMe || isRoomOpen) ? 0 : 1,
            counterparty: ConversationCounterparty(
              userId: msg.senderUserId,
              fullName: event.senderName ?? 'Thành viên AnalogHub',
              avatarUrl: event.senderAvatarUrl,
            ),
            lastMessagePreview: msg,
          ),
        );
      }
      _commitConversations(list);
    } catch (_) {
      // Bỏ qua frame không đúng cấu trúc JSON.
    }
  }

  void _commitConversations(List<ConversationSummaryItem> list) {
    final unreadConv = list.where((c) => c.myUnreadCount > 0).length;
    final unreadMsg = list.fold<int>(0, (sum, c) => sum + c.myUnreadCount);
    state = state.copyWith(
      conversations: list,
      totalUnreadConversations: unreadConv,
      totalUnreadMessages: unreadMsg,
    );
  }
}

final conversationsInboxControllerProvider =
    NotifierProvider<ConversationsInboxController, ConversationsInboxState>(
      ConversationsInboxController.new,
    );

class ChatRoomState {
  const ChatRoomState({
    required this.conversationId,
    this.contextType = 'MARKET_LISTING',
    this.contextReferenceId = '',
    this.messages = const [],
    this.nextBeforeCursor,
    this.hasMore = false,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.isUploadingImage = false,
    this.isRespondingOffer = false,
    this.errorMessage,
  });

  final String conversationId;
  final String contextType;
  final String contextReferenceId;
  final List<ChatMessageItem> messages;
  final String? nextBeforeCursor;
  final bool hasMore;
  final bool isLoading;
  final bool isLoadingMore;
  final bool isUploadingImage;
  final bool isRespondingOffer;
  final String? errorMessage;

  ChatRoomState copyWith({
    String? contextType,
    String? contextReferenceId,
    List<ChatMessageItem>? messages,
    String? nextBeforeCursor,
    bool clearCursor = false,
    bool? hasMore,
    bool? isLoading,
    bool? isLoadingMore,
    bool? isUploadingImage,
    bool? isRespondingOffer,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ChatRoomState(
      conversationId: conversationId,
      contextType: contextType ?? this.contextType,
      contextReferenceId: contextReferenceId ?? this.contextReferenceId,
      messages: messages ?? this.messages,
      nextBeforeCursor:
          clearCursor ? null : (nextBeforeCursor ?? this.nextBeforeCursor),
      hasMore: hasMore ?? this.hasMore,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      isUploadingImage: isUploadingImage ?? this.isUploadingImage,
      isRespondingOffer: isRespondingOffer ?? this.isRespondingOffer,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ChatRoomController extends Notifier<ChatRoomState> {
  ChatRoomController(this.conversationId);

  final String conversationId;
  VoidCallback? _unsubscribeStomp;

  @override
  ChatRoomState build() {
    _unsubscribeStomp?.call();
    _unsubscribeStomp = null;

    final stomp = ref.watch(stompClientManagerProvider);
    final inboxNotifier = ref.read(
      conversationsInboxControllerProvider.notifier,
    );
    _unsubscribeStomp = stomp.subscribe(
      StompTopics.userQueueMessages,
      _handleRoomStompFrame,
    );

    ref.onDispose(() {
      _unsubscribeStomp?.call();
      _unsubscribeStomp = null;
      Future.microtask(() {
        try {
          inboxNotifier.setActiveRoom(null);
        } catch (_) {
          // Bỏ qua nếu inbox controller cũng đã bị giải phóng.
        }
      });
    });

    Future.microtask(() async {
      if (!ref.mounted) return;
      inboxNotifier.setActiveRoom(conversationId);
      await stomp.connect();
      if (!ref.mounted) return;
      await loadInitial();
    });

    return ChatRoomState(conversationId: conversationId, isLoading: true);
  }

  Future<void> loadInitial() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final repo = ref.read(messagingRepositoryProvider);
      final page = await repo.getConversationMessages(conversationId);
      state = state.copyWith(
        contextType: page.contextType,
        contextReferenceId: page.contextReferenceId,
        messages: page.items,
        nextBeforeCursor: page.nextBeforeCursor,
        hasMore: page.hasMore,
        isLoading: false,
        clearError: true,
      );
      _markReadQuietly();
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> loadOlderMessages() async {
    if (state.isLoading ||
        state.isLoadingMore ||
        !state.hasMore ||
        state.nextBeforeCursor == null) {
      return;
    }
    state = state.copyWith(isLoadingMore: true);
    try {
      final page = await ref
          .read(messagingRepositoryProvider)
          .getConversationMessages(
            conversationId,
            beforeCursor: state.nextBeforeCursor,
          );
      final existingIds = state.messages.map((m) => m.messageId).toSet();
      final older = page.items
          .where((m) => !existingIds.contains(m.messageId))
          .toList();
      state = state.copyWith(
        messages: [...older, ...state.messages],
        nextBeforeCursor: page.nextBeforeCursor,
        clearCursor: page.nextBeforeCursor == null,
        hasMore: page.hasMore,
        isLoadingMore: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMore: false);
    }
  }

  void sendText(String rawText) {
    final trimmed = rawText.trim();
    if (trimmed.isEmpty) return;

    final currentUserId = ref.read(authSessionProvider).user?.id ?? 'me';
    final result = ref
        .read(messagingRepositoryProvider)
        .sendTextViaStomp(conversationId: conversationId, content: trimmed);

    final optimistic = ChatMessageItem(
      messageId: 'local-${result.clientMessageId}',
      clientMessageId: result.clientMessageId,
      conversationId: conversationId,
      senderUserId: currentUserId,
      messageType: 'TEXT',
      content: trimmed,
      createdAt: DateTime.now().toUtc().toIso8601String(),
      isPending: result.published,
    );

    _upsertMessage(optimistic, clientMessageId: result.clientMessageId);
  }

  Future<void> sendImageAttachment({
    required String fileName,
    required String contentType,
    required Uint8List bytes,
    String? caption,
  }) async {
    state = state.copyWith(isUploadingImage: true, clearError: true);
    try {
      final repo = ref.read(messagingRepositoryProvider);
      final uploaded = await repo.uploadChatAttachment(
        conversationId: conversationId,
        fileName: fileName,
        contentType: contentType,
        bytes: bytes,
      );

      final currentUserId = ref.read(authSessionProvider).user?.id ?? 'me';
      final result = repo.sendImageViaStomp(
        conversationId: conversationId,
        s3Key: uploaded.s3Key,
        previewUrl: uploaded.previewUrl,
        caption: caption,
      );

      final optimistic = ChatMessageItem(
        messageId: 'local-${result.clientMessageId}',
        clientMessageId: result.clientMessageId,
        conversationId: conversationId,
        senderUserId: currentUserId,
        messageType: 'IMAGE',
        content: caption?.trim().isNotEmpty == true
            ? caption!.trim()
            : uploaded.previewUrl,
        metadataPayload: {
          'imageUrl': uploaded.previewUrl,
          's3Key': uploaded.s3Key,
        },
        createdAt: DateTime.now().toUtc().toIso8601String(),
        isPending: result.published,
      );

      _upsertMessage(optimistic, clientMessageId: result.clientMessageId);
    } finally {
      state = state.copyWith(isUploadingImage: false);
    }
  }

  Future<void> respondToOfferCard({
    required String messageId,
    required String offerId,
    required String action,
    num? counterAmountVnd,
    String? responseNote,
  }) async {
    state = state.copyWith(isRespondingOffer: true);
    try {
      await ref.read(messagingRepositoryProvider).respondToOfferCard(
            offerId: offerId,
            action: action,
            counterAmountVnd: counterAmountVnd,
            responseNote: responseNote,
          );

      final mappedStatus = switch (action.toUpperCase()) {
        'ACCEPT' => 'ACCEPTED',
        'REJECT' => 'REJECTED',
        'COUNTER' => 'COUNTERED',
        _ => action.toUpperCase(),
      };

      final updatedList = state.messages.map((msg) {
        final matchesMsg = msg.messageId == messageId ||
            (msg.isOfferCard && msg.offerCard.offerId == offerId);
        if (!matchesMsg) return msg;
        final nextMeta = Map<String, dynamic>.from(msg.metadataPayload ?? {})
          ..['status'] = mappedStatus;
        if (counterAmountVnd != null) {
          nextMeta['counterAmountVnd'] = counterAmountVnd.round();
        }
        return msg.copyWith(metadataPayload: nextMeta);
      }).toList();

      state = state.copyWith(messages: updatedList);
    } finally {
      state = state.copyWith(isRespondingOffer: false);
    }
  }

  void _handleRoomStompFrame(StompFrame frame) {
    final body = frame.body;
    if (body == null || body.isEmpty) return;
    try {
      final decoded = jsonDecode(body);
      if (decoded is! Map) return;
      final event = StompIncomingChatEvent.fromJson(
        Map<String, dynamic>.from(decoded),
      );
      final incoming = event.message;
      if (incoming == null || incoming.conversationId != conversationId) return;

      _upsertMessage(
        incoming.copyWith(isPending: false),
        clientMessageId: event.clientMessageId,
      );

      final currentUserId = ref.read(authSessionProvider).user?.id ?? '';
      if (incoming.senderUserId != currentUserId) {
        _markReadQuietly();
      }
    } catch (_) {
      // Bỏ qua frame lỗi định dạng.
    }
  }

  /// Đối chiếu `clientMessageId` và `messageId` để cập nhật tại chỗ, chống nhân đôi 100%.
  void _upsertMessage(ChatMessageItem incoming, {String? clientMessageId}) {
    final list = List<ChatMessageItem>.from(state.messages);
    final matchIndex = list.indexWhere((existing) {
      if (clientMessageId != null &&
          clientMessageId.isNotEmpty &&
          existing.clientMessageId == clientMessageId) {
        return true;
      }
      if (incoming.messageId.isNotEmpty &&
          existing.messageId == incoming.messageId) {
        return true;
      }
      return false;
    });

    if (matchIndex >= 0) {
      list[matchIndex] = incoming;
    } else {
      list.add(incoming);
    }

    state = state.copyWith(messages: list);
  }

  Future<void> _markReadQuietly() async {
    try {
      await ref
          .read(messagingRepositoryProvider)
          .markConversationRead(conversationId);
      ref
          .read(conversationsInboxControllerProvider.notifier)
          .clearUnreadForConversation(conversationId);
    } catch (_) {
      // Bỏ qua lỗi mạng tạm thời khi mark read.
    }
  }
}

final chatRoomControllerProvider = NotifierProvider.autoDispose
    .family<ChatRoomController, ChatRoomState, String>(ChatRoomController.new);
