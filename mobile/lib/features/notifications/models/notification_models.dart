class AppNotificationItem {
  const AppNotificationItem({
    required this.id,
    required this.notificationType,
    required this.title,
    required this.body,
    required this.isRead,
    required this.createdAt,
    this.actionPayload,
  });

  final String id;
  final String notificationType;
  final String title;
  final String body;
  final bool isRead;
  final String createdAt;
  final Map<String, dynamic>? actionPayload;

  AppNotificationItem copyWith({bool? isRead}) {
    return AppNotificationItem(
      id: id,
      notificationType: notificationType,
      title: title,
      body: body,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
      actionPayload: actionPayload,
    );
  }

  factory AppNotificationItem.fromJson(Map<String, dynamic> json) {
    final rawAction = json['actionPayload'];
    return AppNotificationItem(
      id: (json['id'] ?? '').toString(),
      notificationType: (json['notificationType'] ?? 'SYSTEM').toString(),
      title: (json['title'] ?? '').toString(),
      body: (json['body'] ?? '').toString(),
      isRead: json['isRead'] == true,
      createdAt: (json['createdAt'] ?? DateTime.now().toIso8601String())
          .toString(),
      actionPayload: rawAction is Map
          ? Map<String, dynamic>.from(rawAction)
          : null,
    );
  }
}

class NotificationPageData {
  const NotificationPageData({
    required this.unreadCount,
    required this.items,
    required this.page,
    required this.size,
    required this.totalElements,
    required this.totalPages,
  });

  final int unreadCount;
  final List<AppNotificationItem> items;
  final int page;
  final int size;
  final int totalElements;
  final int totalPages;

  factory NotificationPageData.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final parsedItems = rawItems is List
        ? rawItems
              .whereType<Map>()
              .map(
                (item) =>
                    AppNotificationItem.fromJson(Map<String, dynamic>.from(item)),
              )
              .toList()
        : <AppNotificationItem>[];
    return NotificationPageData(
      unreadCount: (json['unreadCount'] as num?)?.toInt() ?? 0,
      items: parsedItems,
      page: (json['page'] as num?)?.toInt() ?? 0,
      size: (json['size'] as num?)?.toInt() ?? 20,
      totalElements:
          (json['totalElements'] as num?)?.toInt() ?? parsedItems.length,
      totalPages: (json['totalPages'] as num?)?.toInt() ?? 1,
    );
  }
}
