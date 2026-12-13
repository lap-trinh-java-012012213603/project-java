import '../../../core/utils/formatters.dart';

/// Bộ lọc ngữ cảnh trong Hộp thư hội thoại (`MOB-08`).
enum InboxFilterChip {
  all('ALL', 'Tất cả'),
  marketplace('MARKET', 'Chợ máy'),
  lab('LAB_ORDER', 'Phòng Lab'),
  unread('UNREAD', 'Chưa đọc');

  const InboxFilterChip(this.keyName, this.label);
  final String keyName;
  final String label;
}

class ConversationCounterparty {
  const ConversationCounterparty({
    required this.userId,
    required this.fullName,
    this.avatarUrl,
  });

  final String userId;
  final String fullName;
  final String? avatarUrl;

  factory ConversationCounterparty.fromJson(Map<String, dynamic>? json) {
    if (json == null) {
      return const ConversationCounterparty(
        userId: '',
        fullName: 'Thành viên AnalogHub',
      );
    }
    return ConversationCounterparty(
      userId: (json['userId'] ?? json['id'] ?? '').toString(),
      fullName: _strOrFallback(json['fullName'], 'Thành viên AnalogHub'),
      avatarUrl: _strOrNull(json['avatarUrl']),
    );
  }
}

class OfferCardMetadata {
  const OfferCardMetadata({
    required this.offerId,
    required this.listingId,
    required this.offerType,
    required this.status,
    this.offeredPriceVnd,
    this.cashTopupVnd,
    this.counterAmountVnd,
    this.swapDescription,
  });

  final String offerId;
  final String listingId;
  final String offerType;
  final num? offeredPriceVnd;
  final num? cashTopupVnd;
  final num? counterAmountVnd;
  final String? swapDescription;
  final String status;

  bool get isPending {
    final s = status.trim().toUpperCase();
    return s == 'PENDING' || s == 'SUBMITTED';
  }

  bool get isSwap => offerType.toUpperCase().contains('SWAP');

  String get headerLabelVi =>
      isSwap ? 'Đề nghị giao lưu / đổi máy' : 'Đề nghị thương lượng giá';

  String get statusLabelVi {
    switch (status.trim().toUpperCase()) {
      case 'ACCEPTED':
        return 'Đã đồng ý';
      case 'REJECTED':
      case 'DECLINED':
        return 'Đã từ chối';
      case 'COUNTERED':
        return 'Đã trả giá lại';
      case 'CANCELLED':
        return 'Đã thu hồi';
      default:
        return 'Đang chờ phản hồi';
    }
  }

  String headlineVi(String fallbackContent) {
    final type = offerType.trim().toUpperCase();
    if (type == 'SWAP_WITH_CASH' && _hasText(swapDescription)) {
      final topup = cashTopupVnd != null && cashTopupVnd! > 0
          ? ' + bù ${formatVnd(cashTopupVnd)}'
          : '';
      return 'Đổi $swapDescription$topup';
    }
    if (type == 'SWAP' && _hasText(swapDescription)) {
      return 'Đổi ngang: $swapDescription';
    }
    if (counterAmountVnd != null && counterAmountVnd! > 0) {
      return 'Đề xuất lại mức giá ${formatVnd(counterAmountVnd)}';
    }
    if (offeredPriceVnd != null && offeredPriceVnd! > 0) {
      return 'Đề xuất mua với giá ${formatVnd(offeredPriceVnd)}';
    }
    return fallbackContent.isNotEmpty
        ? fallbackContent
        : 'Đề nghị thương lượng thiết bị';
  }

  OfferCardMetadata copyWith({String? status, num? counterAmountVnd}) {
    return OfferCardMetadata(
      offerId: offerId,
      listingId: listingId,
      offerType: offerType,
      offeredPriceVnd: offeredPriceVnd,
      cashTopupVnd: cashTopupVnd,
      counterAmountVnd: counterAmountVnd ?? this.counterAmountVnd,
      swapDescription: swapDescription,
      status: status ?? this.status,
    );
  }

  factory OfferCardMetadata.fromPayload(
    Map<String, dynamic>? payload,
    String fallbackContent,
  ) {
    final map = payload ?? const <String, dynamic>{};
    return OfferCardMetadata(
      offerId: (map['offerId'] ?? '').toString(),
      listingId: (map['listingId'] ?? '').toString(),
      offerType: _strOrFallback(map['offerType'], 'PRICE'),
      offeredPriceVnd: _toNumOrNull(map['offeredPriceVnd']),
      cashTopupVnd: _toNumOrNull(map['cashTopupVnd']),
      counterAmountVnd: _toNumOrNull(map['counterAmountVnd']),
      swapDescription: _strOrNull(
        map['swapDescription'] ?? map['swapItemDescription'],
      ),
      status: _strOrFallback(map['status'], 'PENDING'),
    );
  }
}

class ChatMessageItem {
  const ChatMessageItem({
    required this.messageId,
    required this.conversationId,
    required this.senderUserId,
    required this.messageType,
    required this.content,
    required this.createdAt,
    this.clientMessageId,
    this.metadataPayload,
    this.isPending = false,
  });

  final String messageId;
  final String? clientMessageId;
  final String conversationId;
  final String senderUserId;
  final String messageType;
  final String content;
  final Map<String, dynamic>? metadataPayload;
  final String createdAt;
  final bool isPending;

  bool get isImage => messageType.toUpperCase() == 'IMAGE';
  bool get isOfferCard => messageType.toUpperCase() == 'OFFER_CARD';
  bool get isSystemNotice => messageType.toUpperCase() == 'SYSTEM_NOTICE';

  /// Giải mã URL ảnh từ `metadataPayload` hoặc `content`.
  String? get resolvedImageUrl {
    final meta = metadataPayload;
    if (meta != null) {
      final direct = _strOrNull(
        meta['imageUrl'] ?? meta['publicPreviewUrl'] ?? meta['attachmentUrl'],
      );
      if (direct != null) return direct;
      final urls = meta['attachmentUrls'];
      if (urls is List && urls.isNotEmpty) {
        return _strOrNull(urls.first);
      }
    }
    if (content.startsWith('http://') || content.startsWith('https://')) {
      return content.trim();
    }
    return null;
  }

  OfferCardMetadata get offerCard =>
      OfferCardMetadata.fromPayload(metadataPayload, content);

  ChatMessageItem copyWith({
    String? messageId,
    String? clientMessageId,
    Map<String, dynamic>? metadataPayload,
    bool? isPending,
  }) {
    return ChatMessageItem(
      messageId: messageId ?? this.messageId,
      clientMessageId: clientMessageId ?? this.clientMessageId,
      conversationId: conversationId,
      senderUserId: senderUserId,
      messageType: messageType,
      content: content,
      metadataPayload: metadataPayload ?? this.metadataPayload,
      createdAt: createdAt,
      isPending: isPending ?? this.isPending,
    );
  }

  factory ChatMessageItem.fromJson(
    Map<String, dynamic> json, {
    String? clientMessageId,
  }) {
    final senderMap = json['sender'] is Map
        ? Map<String, dynamic>.from(json['sender'] as Map)
        : null;
    final metaRaw = json['metadataPayload'];

    return ChatMessageItem(
      messageId: (json['messageId'] ?? json['id'] ?? '').toString(),
      clientMessageId:
          clientMessageId ?? _strOrNull(json['clientMessageId']),
      conversationId: (json['conversationId'] ?? '').toString(),
      senderUserId:
          (json['senderUserId'] ?? senderMap?['userId'] ?? '').toString(),
      messageType: _strOrFallback(json['messageType'], 'TEXT'),
      content: (json['content'] ?? '').toString(),
      metadataPayload: metaRaw is Map
          ? Map<String, dynamic>.from(metaRaw)
          : null,
      createdAt: _strOrFallback(
        json['createdAt'],
        DateTime.now().toUtc().toIso8601String(),
      ),
      isPending: json['pending'] == true,
    );
  }
}

class ConversationSummaryItem {
  const ConversationSummaryItem({
    required this.conversationId,
    required this.contextType,
    required this.contextReferenceId,
    required this.lastMessageAt,
    required this.myUnreadCount,
    required this.counterparty,
    this.contextTitle,
    this.myLastReadAt,
    this.lastMessagePreview,
  });

  final String conversationId;
  final String contextType;
  final String contextReferenceId;
  final String? contextTitle;
  final String lastMessageAt;
  final int myUnreadCount;
  final String? myLastReadAt;
  final ConversationCounterparty counterparty;
  final ChatMessageItem? lastMessagePreview;

  bool get isMarketContext {
    final upper = contextType.toUpperCase();
    return upper == 'MARKET_LISTING' || upper == 'MARKET_ORDER';
  }

  bool get isLabContext => contextType.toUpperCase() == 'LAB_ORDER';

  String get contextRoleLabelVi =>
      isLabContext ? 'Phòng Lab đối tác' : 'Người bán máy ảnh';

  String get contextActionLabelVi {
    switch (contextType.toUpperCase()) {
      case 'LAB_ORDER':
        return 'Xem đơn →';
      case 'MARKET_ORDER':
        return 'Xem đơn →';
      default:
        return 'Xem máy →';
    }
  }

  String get previewTextVi {
    final last = lastMessagePreview;
    if (last == null) return 'Bắt đầu cuộc trò chuyện';
    if (last.isImage) return '[Hình ảnh thiết bị / ảnh chụp]';
    if (last.isOfferCard) return '[Thẻ thương lượng giá / đổi máy]';
    return last.content.isNotEmpty ? last.content : 'Tin nhắn mới';
  }

  ConversationSummaryItem copyWith({
    String? lastMessageAt,
    int? myUnreadCount,
    ChatMessageItem? lastMessagePreview,
  }) {
    return ConversationSummaryItem(
      conversationId: conversationId,
      contextType: contextType,
      contextReferenceId: contextReferenceId,
      contextTitle: contextTitle,
      lastMessageAt: lastMessageAt ?? this.lastMessageAt,
      myUnreadCount: myUnreadCount ?? this.myUnreadCount,
      myLastReadAt: myLastReadAt,
      counterparty: counterparty,
      lastMessagePreview: lastMessagePreview ?? this.lastMessagePreview,
    );
  }

  factory ConversationSummaryItem.fromJson(Map<String, dynamic> json) {
    return ConversationSummaryItem(
      conversationId: (json['conversationId'] ?? json['id'] ?? '').toString(),
      contextType: _strOrFallback(json['contextType'], 'MARKET_LISTING'),
      contextReferenceId: (json['contextReferenceId'] ?? '').toString(),
      contextTitle: _strOrNull(
        json['contextTitle'] ?? json['contextTitleSnapshot'],
      ),
      lastMessageAt: _strOrFallback(
        json['lastMessageAt'],
        DateTime.now().toUtc().toIso8601String(),
      ),
      myUnreadCount: _toInt(json['myUnreadCount'] ?? json['unreadCount']),
      myLastReadAt: _strOrNull(json['myLastReadAt']),
      counterparty: ConversationCounterparty.fromJson(
        json['counterparty'] is Map
            ? Map<String, dynamic>.from(json['counterparty'] as Map)
            : null,
      ),
      lastMessagePreview: json['lastMessagePreview'] is Map
          ? ChatMessageItem.fromJson(
              Map<String, dynamic>.from(json['lastMessagePreview'] as Map),
            )
          : null,
    );
  }
}

class ConversationInboxResult {
  const ConversationInboxResult({
    required this.totalUnreadConversations,
    required this.totalUnreadMessages,
    required this.items,
    this.hasNext = false,
  });

  final int totalUnreadConversations;
  final int totalUnreadMessages;
  final List<ConversationSummaryItem> items;
  final bool hasNext;

  factory ConversationInboxResult.fromJson(Map<String, dynamic> json) {
    final pageData = json['pageData'] is Map
        ? Map<String, dynamic>.from(json['pageData'] as Map)
        : json;
    final rawItems = pageData['items'];
    final parsed = rawItems is List
        ? rawItems
              .whereType<Map>()
              .map(
                (e) => ConversationSummaryItem.fromJson(
                  Map<String, dynamic>.from(e),
                ),
              )
              .toList()
        : <ConversationSummaryItem>[];

    return ConversationInboxResult(
      totalUnreadConversations: _toInt(
        json['totalUnreadConversations'],
        fallback: parsed.where((c) => c.myUnreadCount > 0).length,
      ),
      totalUnreadMessages: _toInt(
        json['totalUnreadMessages'],
        fallback: parsed.fold<int>(0, (sum, c) => sum + c.myUnreadCount),
      ),
      items: parsed,
      hasNext: pageData['hasNext'] == true,
    );
  }
}

class CursorMessagesResult {
  const CursorMessagesResult({
    required this.conversationId,
    required this.contextType,
    required this.contextReferenceId,
    required this.items,
    this.nextBeforeCursor,
    this.hasMore = false,
  });

  final String conversationId;
  final String contextType;
  final String contextReferenceId;
  final List<ChatMessageItem> items;
  final String? nextBeforeCursor;
  final bool hasMore;

  factory CursorMessagesResult.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final parsed = rawItems is List
        ? rawItems
              .whereType<Map>()
              .map(
                (e) => ChatMessageItem.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList()
        : <ChatMessageItem>[];
    // Đảm bảo thứ tự thời gian cũ -> mới để render trên dưới chuẩn luồng chat
    parsed.sort((a, b) => a.createdAt.compareTo(b.createdAt));

    return CursorMessagesResult(
      conversationId: (json['conversationId'] ?? '').toString(),
      contextType: _strOrFallback(json['contextType'], 'MARKET_LISTING'),
      contextReferenceId: (json['contextReferenceId'] ?? '').toString(),
      items: parsed,
      nextBeforeCursor: _strOrNull(
        json['nextBeforeCursor'] ?? json['nextCursor'],
      ),
      hasMore: json['hasMore'] == true,
    );
  }
}

class UploadedChatAttachment {
  const UploadedChatAttachment({
    required this.s3Key,
    required this.previewUrl,
  });

  final String s3Key;
  final String previewUrl;
}

class StompIncomingChatEvent {
  const StompIncomingChatEvent({
    required this.eventType,
    this.clientMessageId,
    this.message,
    this.senderName,
    this.senderAvatarUrl,
    this.contextType,
    this.contextReferenceId,
  });

  final String eventType;
  final String? clientMessageId;
  final ChatMessageItem? message;
  final String? senderName;
  final String? senderAvatarUrl;
  final String? contextType;
  final String? contextReferenceId;

  factory StompIncomingChatEvent.fromJson(Map<String, dynamic> json) {
    final msgMap = json['message'] is Map
        ? Map<String, dynamic>.from(json['message'] as Map)
        : null;
    final clientId = _strOrNull(json['clientMessageId']);
    final senderMap = msgMap != null && msgMap['sender'] is Map
        ? Map<String, dynamic>.from(msgMap['sender'] as Map)
        : null;

    return StompIncomingChatEvent(
      eventType: _strOrFallback(json['eventType'], 'CHAT_MESSAGE_CREATED'),
      clientMessageId: clientId,
      message: msgMap != null
          ? ChatMessageItem.fromJson(msgMap, clientMessageId: clientId)
          : null,
      senderName: _strOrNull(senderMap?['fullName']),
      senderAvatarUrl: _strOrNull(senderMap?['avatarUrl']),
      contextType: _strOrNull(msgMap?['contextType']),
      contextReferenceId: _strOrNull(msgMap?['contextReferenceId']),
    );
  }
}

bool _hasText(String? v) => v != null && v.trim().isNotEmpty;

String? _strOrNull(Object? v) {
  if (v == null) return null;
  final s = v.toString().trim();
  return s.isEmpty ? null : s;
}

String _strOrFallback(Object? v, String fallback) => _strOrNull(v) ?? fallback;

int _toInt(Object? v, {int fallback = 0}) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? fallback;
  return fallback;
}

num? _toNumOrNull(Object? v) {
  if (v == null) return null;
  if (v is num) return v;
  if (v is String) return num.tryParse(v);
  return null;
}
