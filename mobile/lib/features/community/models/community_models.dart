import 'dart:convert';

import '../../../core/utils/formatters.dart';

enum CommunityHubTab {
  articles('articles', 'Cẩm nang'),
  discussions('discussions', 'Hỏi đáp & Khoe ảnh'),
  workshops('workshops', 'Workshop');

  const CommunityHubTab(this.queryValue, this.label);

  final String queryValue;
  final String label;

  static CommunityHubTab fromQuery(String? raw) {
    final normalized = raw?.trim().toLowerCase();
    for (final tab in CommunityHubTab.values) {
      if (tab.queryValue == normalized) return tab;
    }
    return CommunityHubTab.articles;
  }
}

class CommunityOption {
  const CommunityOption({required this.code, required this.label});

  final String code;
  final String label;
}

const List<CommunityOption> articleCategoryOptions = [
  CommunityOption(code: 'DARKROOM_TECHNIQUE', label: 'Buồng tối & Hóa chất'),
  CommunityOption(code: 'FILM_REVIEW', label: 'Đánh giá phim'),
  CommunityOption(code: 'CAMERA_REPAIR', label: 'Bảo dưỡng & Sửa máy'),
  CommunityOption(code: 'BEGINNER_GUIDE', label: 'Nhập môn máy phim'),
];

const List<CommunityOption> discussionPostTypeOptions = [
  CommunityOption(code: 'QUESTION_QA', label: 'Hỏi đáp kỹ thuật'),
  CommunityOption(code: 'PHOTO_SHOWCASE', label: 'Khoe ảnh phim'),
  CommunityOption(code: 'DISCUSSION', label: 'Thảo luận'),
];

const List<CommunityOption> workshopTypeOptions = [
  CommunityOption(code: 'WORKSHOP', label: 'Workshop thực hành'),
  CommunityOption(code: 'PHOTOWALK', label: 'Photowalk dạo phố'),
];

const List<CommunityOption> contentReportReasonOptions = [
  CommunityOption(code: 'SPAM', label: 'Quảng cáo hoặc spam'),
  CommunityOption(code: 'MISINFORMATION', label: 'Thông tin kỹ thuật sai lệch'),
  CommunityOption(code: 'HARASSMENT', label: 'Ngôn từ công kích, thiếu tôn trọng'),
  CommunityOption(code: 'SCAM', label: 'Dấu hiệu lừa đảo'),
  CommunityOption(code: 'INAPPROPRIATE', label: 'Nội dung không phù hợp'),
];

String formatArticleCategoryLabel(String? code) {
  if (code == null || code.isEmpty) return 'Cẩm nang phim';
  final upper = code.toUpperCase();
  for (final item in articleCategoryOptions) {
    if (item.code == upper) return item.label;
  }
  return 'Cẩm nang phim';
}

String formatDiscussionTypeLabel(String? code) {
  if (code == null || code.isEmpty) return 'Thảo luận';
  final upper = code.toUpperCase();
  for (final item in discussionPostTypeOptions) {
    if (item.code == upper) return item.label;
  }
  return 'Thảo luận';
}

String formatWorkshopTypeLabel(String? code) {
  if (code == null || code.isEmpty) return 'Sự kiện cộng đồng';
  final upper = code.toUpperCase();
  for (final item in workshopTypeOptions) {
    if (item.code == upper) return item.label;
  }
  return 'Sự kiện cộng đồng';
}

String formatWorkshopRegistrationStatusLabel(String? status) {
  switch ((status ?? '').toUpperCase()) {
    case 'CONFIRMED':
      return 'Đã giữ chỗ';
    case 'ATTENDED':
      return 'Đã check-in';
    case 'PENDING_PAYMENT':
      return 'Chờ thanh toán';
    case 'CANCELLED':
      return 'Đã hủy vé';
    default:
      return 'Đã đăng ký';
  }
}

int _toInt(dynamic value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? fallback;
  return fallback;
}

double _toDouble(dynamic value, {double fallback = 0}) {
  if (value is double) return value;
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value.trim()) ?? fallback;
  return fallback;
}

String? _nonEmpty(dynamic value) {
  if (value == null) return null;
  final s = value.toString().trim();
  return s.isEmpty ? null : s;
}

DateTime? _parseDate(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value.toLocal();
  if (value is String && value.trim().isNotEmpty) {
    return DateTime.tryParse(value.trim())?.toLocal();
  }
  return null;
}

class CommunityAuthor {
  const CommunityAuthor({
    required this.userId,
    required this.fullName,
    this.avatarUrl,
  });

  final String userId;
  final String fullName;
  final String? avatarUrl;

  factory CommunityAuthor.fromJson(Map<String, dynamic>? json) {
    if (json == null) {
      return const CommunityAuthor(userId: '', fullName: 'Thành viên AnalogHub');
    }
    return CommunityAuthor(
      userId: (json['userId'] ?? json['id'] ?? '').toString(),
      fullName: _nonEmpty(json['fullName']) ?? 'Thành viên AnalogHub',
      avatarUrl: _nonEmpty(json['avatarUrl']),
    );
  }
}

class ExpertArticleSummary {
  const ExpertArticleSummary({
    required this.id,
    required this.slug,
    required this.title,
    required this.excerpt,
    required this.category,
    this.coverImageUrl,
    required this.authorExpert,
    this.likeCount = 0,
    this.bookmarkCount = 0,
    this.commentCount = 0,
    this.approvedForRag = false,
    this.createdAt,
  });

  final String id;
  final String slug;
  final String title;
  final String excerpt;
  final String category;
  final String? coverImageUrl;
  final CommunityAuthor authorExpert;
  final int likeCount;
  final int bookmarkCount;
  final int commentCount;
  final bool approvedForRag;
  final DateTime? createdAt;

  String get categoryLabel => formatArticleCategoryLabel(category);

  ExpertArticleSummary copyWith({
    int? likeCount,
    int? bookmarkCount,
    int? commentCount,
  }) {
    return ExpertArticleSummary(
      id: id,
      slug: slug,
      title: title,
      excerpt: excerpt,
      category: category,
      coverImageUrl: coverImageUrl,
      authorExpert: authorExpert,
      likeCount: likeCount ?? this.likeCount,
      bookmarkCount: bookmarkCount ?? this.bookmarkCount,
      commentCount: commentCount ?? this.commentCount,
      approvedForRag: approvedForRag,
      createdAt: createdAt,
    );
  }

  factory ExpertArticleSummary.fromJson(Map<String, dynamic> json) {
    return ExpertArticleSummary(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      excerpt: (json['excerpt'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      coverImageUrl: _nonEmpty(json['coverImageUrl']),
      authorExpert: CommunityAuthor.fromJson(
        json['authorExpert'] is Map
            ? Map<String, dynamic>.from(json['authorExpert'] as Map)
            : null,
      ),
      likeCount: _toInt(json['likeCount']),
      bookmarkCount: _toInt(json['bookmarkCount']),
      commentCount: _toInt(json['commentCount']),
      approvedForRag: json['approvedForRag'] == true,
      createdAt: _parseDate(json['createdAt']),
    );
  }
}

class ExpertArticleDetail {
  const ExpertArticleDetail({
    required this.id,
    required this.slug,
    required this.title,
    required this.contentMarkdown,
    required this.category,
    this.coverImageUrl,
    this.status = 'PUBLISHED',
    this.approvedForRag = false,
    required this.authorExpert,
    this.likeCount = 0,
    this.bookmarkCount = 0,
    this.commentCount = 0,
    this.likedByMe = false,
    this.bookmarkedByMe = false,
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String slug;
  final String title;
  final String contentMarkdown;
  final String category;
  final String? coverImageUrl;
  final String status;
  final bool approvedForRag;
  final CommunityAuthor authorExpert;
  final int likeCount;
  final int bookmarkCount;
  final int commentCount;
  final bool likedByMe;
  final bool bookmarkedByMe;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  String get categoryLabel => formatArticleCategoryLabel(category);

  ExpertArticleDetail copyWith({
    int? likeCount,
    int? bookmarkCount,
    int? commentCount,
    bool? likedByMe,
    bool? bookmarkedByMe,
  }) {
    return ExpertArticleDetail(
      id: id,
      slug: slug,
      title: title,
      contentMarkdown: contentMarkdown,
      category: category,
      coverImageUrl: coverImageUrl,
      status: status,
      approvedForRag: approvedForRag,
      authorExpert: authorExpert,
      likeCount: likeCount ?? this.likeCount,
      bookmarkCount: bookmarkCount ?? this.bookmarkCount,
      commentCount: commentCount ?? this.commentCount,
      likedByMe: likedByMe ?? this.likedByMe,
      bookmarkedByMe: bookmarkedByMe ?? this.bookmarkedByMe,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  factory ExpertArticleDetail.fromJson(Map<String, dynamic> json) {
    final stats = json['stats'] is Map
        ? Map<String, dynamic>.from(json['stats'] as Map)
        : const <String, dynamic>{};
    return ExpertArticleDetail(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      contentMarkdown: (json['contentMarkdown'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      coverImageUrl: _nonEmpty(json['coverImageUrl']),
      status: (json['status'] ?? 'PUBLISHED').toString(),
      approvedForRag: json['approvedForRag'] == true,
      authorExpert: CommunityAuthor.fromJson(
        json['authorExpert'] is Map
            ? Map<String, dynamic>.from(json['authorExpert'] as Map)
            : null,
      ),
      likeCount: _toInt(stats['likeCount'] ?? json['likeCount']),
      bookmarkCount: _toInt(stats['bookmarkCount'] ?? json['bookmarkCount']),
      commentCount: _toInt(stats['commentCount'] ?? json['commentCount']),
      likedByMe: stats['likedByMe'] == true || json['likedByMe'] == true,
      bookmarkedByMe:
          stats['bookmarkedByMe'] == true || json['bookmarkedByMe'] == true,
      createdAt: _parseDate(json['createdAt']),
      updatedAt: _parseDate(json['updatedAt']),
    );
  }
}

class DiscussionPostSummary {
  const DiscussionPostSummary({
    required this.id,
    required this.postType,
    required this.title,
    required this.excerpt,
    required this.author,
    this.attachedArchiveFrameId,
    this.hasAcceptedAnswer = false,
    this.likeCount = 0,
    this.commentCount = 0,
    this.createdAt,
  });

  final String id;
  final String postType;
  final String title;
  final String excerpt;
  final CommunityAuthor author;
  final String? attachedArchiveFrameId;
  final bool hasAcceptedAnswer;
  final int likeCount;
  final int commentCount;
  final DateTime? createdAt;

  String get postTypeLabel => formatDiscussionTypeLabel(postType);
  bool get isQuestion => postType.toUpperCase() == 'QUESTION_QA';
  bool get isShowcase => postType.toUpperCase() == 'PHOTO_SHOWCASE';

  factory DiscussionPostSummary.fromJson(Map<String, dynamic> json) {
    return DiscussionPostSummary(
      id: (json['id'] ?? '').toString(),
      postType: (json['postType'] ?? 'DISCUSSION').toString(),
      title: (json['title'] ?? '').toString(),
      excerpt: (json['excerpt'] ?? '').toString(),
      author: CommunityAuthor.fromJson(
        json['author'] is Map
            ? Map<String, dynamic>.from(json['author'] as Map)
            : null,
      ),
      attachedArchiveFrameId: _nonEmpty(json['attachedArchiveFrameId']),
      hasAcceptedAnswer: json['hasAcceptedAnswer'] == true,
      likeCount: _toInt(json['likeCount']),
      commentCount: _toInt(json['commentCount']),
      createdAt: _parseDate(json['createdAt']),
    );
  }
}

class AttachedArchiveFrameRef {
  const AttachedArchiveFrameRef({required this.frameId, this.previewUrl});

  final String frameId;
  final String? previewUrl;

  factory AttachedArchiveFrameRef.fromJson(Map<String, dynamic> json) {
    return AttachedArchiveFrameRef(
      frameId: (json['frameId'] ?? '').toString(),
      previewUrl: _nonEmpty(json['previewUrl']),
    );
  }
}

class DiscussionPostDetail {
  const DiscussionPostDetail({
    required this.id,
    required this.postType,
    required this.title,
    required this.bodyMarkdown,
    required this.author,
    this.attachedFrame,
    this.acceptedAnswerCommentId,
    this.likeCount = 0,
    this.commentCount = 0,
    this.likedByMe = false,
    this.bookmarkedByMe = false,
    this.moderationStatus = 'APPROVED',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String postType;
  final String title;
  final String bodyMarkdown;
  final CommunityAuthor author;
  final AttachedArchiveFrameRef? attachedFrame;
  final String? acceptedAnswerCommentId;
  final int likeCount;
  final int commentCount;
  final bool likedByMe;
  final bool bookmarkedByMe;
  final String moderationStatus;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  String get postTypeLabel => formatDiscussionTypeLabel(postType);
  bool get hasAcceptedAnswer =>
      acceptedAnswerCommentId != null && acceptedAnswerCommentId!.isNotEmpty;
  bool get isQuestion => postType.toUpperCase() == 'QUESTION_QA';

  DiscussionPostDetail copyWith({
    String? acceptedAnswerCommentId,
    int? likeCount,
    int? commentCount,
    bool? likedByMe,
    bool? bookmarkedByMe,
  }) {
    return DiscussionPostDetail(
      id: id,
      postType: postType,
      title: title,
      bodyMarkdown: bodyMarkdown,
      author: author,
      attachedFrame: attachedFrame,
      acceptedAnswerCommentId:
          acceptedAnswerCommentId ?? this.acceptedAnswerCommentId,
      likeCount: likeCount ?? this.likeCount,
      commentCount: commentCount ?? this.commentCount,
      likedByMe: likedByMe ?? this.likedByMe,
      bookmarkedByMe: bookmarkedByMe ?? this.bookmarkedByMe,
      moderationStatus: moderationStatus,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  factory DiscussionPostDetail.fromJson(Map<String, dynamic> json) {
    AttachedArchiveFrameRef? frameRef;
    if (json['attachedFrame'] is Map) {
      final parsed = AttachedArchiveFrameRef.fromJson(
        Map<String, dynamic>.from(json['attachedFrame'] as Map),
      );
      if (parsed.frameId.isNotEmpty) {
        frameRef = parsed;
      }
    } else if (_nonEmpty(json['attachedArchiveFrameId']) != null) {
      frameRef = AttachedArchiveFrameRef(
        frameId: _nonEmpty(json['attachedArchiveFrameId'])!,
      );
    }

    return DiscussionPostDetail(
      id: (json['id'] ?? '').toString(),
      postType: (json['postType'] ?? 'DISCUSSION').toString(),
      title: (json['title'] ?? '').toString(),
      bodyMarkdown: (json['bodyMarkdown'] ?? '').toString(),
      author: CommunityAuthor.fromJson(
        json['author'] is Map
            ? Map<String, dynamic>.from(json['author'] as Map)
            : null,
      ),
      attachedFrame: frameRef,
      acceptedAnswerCommentId: _nonEmpty(json['acceptedAnswerCommentId']),
      likeCount: _toInt(json['likeCount']),
      commentCount: _toInt(json['commentCount']),
      likedByMe: json['likedByMe'] == true,
      bookmarkedByMe: json['bookmarkedByMe'] == true,
      moderationStatus: (json['moderationStatus'] ?? 'APPROVED').toString(),
      createdAt: _parseDate(json['createdAt']),
      updatedAt: _parseDate(json['updatedAt']),
    );
  }
}

class CommunityComment {
  const CommunityComment({
    required this.id,
    required this.targetType,
    required this.targetId,
    this.parentCommentId,
    required this.author,
    required this.content,
    this.helpfulCount = 0,
    this.helpfulByMe = false,
    this.createdAt,
    this.replies = const [],
  });

  final String id;
  final String targetType;
  final String targetId;
  final String? parentCommentId;
  final CommunityAuthor author;
  final String content;
  final int helpfulCount;
  final bool helpfulByMe;
  final DateTime? createdAt;
  final List<CommunityComment> replies;

  CommunityComment copyWith({
    int? helpfulCount,
    bool? helpfulByMe,
    List<CommunityComment>? replies,
  }) {
    return CommunityComment(
      id: id,
      targetType: targetType,
      targetId: targetId,
      parentCommentId: parentCommentId,
      author: author,
      content: content,
      helpfulCount: helpfulCount ?? this.helpfulCount,
      helpfulByMe: helpfulByMe ?? this.helpfulByMe,
      createdAt: createdAt,
      replies: replies ?? this.replies,
    );
  }

  factory CommunityComment.fromJson(Map<String, dynamic> json) {
    final rawReplies = json['replies'];
    final parsedReplies = rawReplies is List
        ? rawReplies
              .whereType<Map>()
              .map(
                (item) => CommunityComment.fromJson(
                  Map<String, dynamic>.from(item),
                ),
              )
              .toList()
        : const <CommunityComment>[];

    return CommunityComment(
      id: (json['id'] ?? '').toString(),
      targetType: (json['targetType'] ?? '').toString(),
      targetId: (json['targetId'] ?? '').toString(),
      parentCommentId: _nonEmpty(json['parentCommentId']),
      author: CommunityAuthor.fromJson(
        json['author'] is Map
            ? Map<String, dynamic>.from(json['author'] as Map)
            : null,
      ),
      content: (json['content'] ?? '').toString(),
      helpfulCount: _toInt(json['helpfulCount']),
      helpfulByMe: json['helpfulByMe'] == true,
      createdAt: _parseDate(json['createdAt']),
      replies: parsedReplies,
    );
  }
}

class WorkshopItem {
  const WorkshopItem({
    required this.id,
    this.organizerUserId,
    this.hostLabId,
    required this.workshopType,
    required this.title,
    required this.descriptionMarkdown,
    required this.organizer,
    required this.locationAddress,
    this.startTime,
    this.endTime,
    this.maxParticipants = 20,
    this.currentParticipants = 0,
    this.remainingSlots = 0,
    this.ticketPriceVnd = 0,
    this.status = 'OPEN',
    this.coverImageUrl,
    this.createdAt,
  });

  final String id;
  final String? organizerUserId;
  final String? hostLabId;
  final String workshopType;
  final String title;
  final String descriptionMarkdown;
  final CommunityAuthor organizer;
  final String locationAddress;
  final DateTime? startTime;
  final DateTime? endTime;
  final int maxParticipants;
  final int currentParticipants;
  final int remainingSlots;
  final double ticketPriceVnd;
  final String status;
  final String? coverImageUrl;
  final DateTime? createdAt;

  bool get isFree => ticketPriceVnd <= 0;
  bool get isFull =>
      status.toUpperCase() == 'FULL' || remainingSlots <= 0;
  String get typeLabel => formatWorkshopTypeLabel(workshopType);

  String get priceAndSlotsLabel {
    final priceText = isFree
        ? 'Miễn phí'
        : formatVnd(ticketPriceVnd, freeLabel: 'Miễn phí');
    if (isFull) return '$priceText · Đã hết chỗ';
    return '$priceText · Còn $remainingSlots/$maxParticipants chỗ';
  }

  String get scheduleSummary {
    if (startTime == null) return locationAddress;
    final start = startTime!;
    final hh = start.hour.toString().padLeft(2, '0');
    final mm = start.minute.toString().padLeft(2, '0');
    final datePart =
        '${start.day.toString().padLeft(2, '0')}/${start.month.toString().padLeft(2, '0')}';
    if (endTime != null) {
      final eh = endTime!.hour.toString().padLeft(2, '0');
      final em = endTime!.minute.toString().padLeft(2, '0');
      return '$hh:$mm – $eh:$em ($datePart) · $locationAddress';
    }
    return '$hh:$mm ($datePart) · $locationAddress';
  }

  WorkshopItem copyWith({
    int? currentParticipants,
    int? remainingSlots,
    String? status,
  }) {
    return WorkshopItem(
      id: id,
      organizerUserId: organizerUserId,
      hostLabId: hostLabId,
      workshopType: workshopType,
      title: title,
      descriptionMarkdown: descriptionMarkdown,
      organizer: organizer,
      locationAddress: locationAddress,
      startTime: startTime,
      endTime: endTime,
      maxParticipants: maxParticipants,
      currentParticipants: currentParticipants ?? this.currentParticipants,
      remainingSlots: remainingSlots ?? this.remainingSlots,
      ticketPriceVnd: ticketPriceVnd,
      status: status ?? this.status,
      coverImageUrl: coverImageUrl,
      createdAt: createdAt,
    );
  }

  factory WorkshopItem.fromJson(Map<String, dynamic> json) {
    final maxP = _toInt(json['maxParticipants'], fallback: 20);
    final curP = _toInt(json['currentParticipants']);
    final rem = json.containsKey('remainingSlots')
        ? _toInt(json['remainingSlots'])
        : (maxP - curP).clamp(0, maxP);
    return WorkshopItem(
      id: (json['id'] ?? '').toString(),
      organizerUserId: _nonEmpty(json['organizerUserId']),
      hostLabId: _nonEmpty(json['hostLabId']),
      workshopType: (json['workshopType'] ?? 'WORKSHOP').toString(),
      title: (json['title'] ?? '').toString(),
      descriptionMarkdown: (json['descriptionMarkdown'] ?? '').toString(),
      organizer: CommunityAuthor.fromJson(
        json['organizer'] is Map
            ? Map<String, dynamic>.from(json['organizer'] as Map)
            : null,
      ),
      locationAddress: (json['locationAddress'] ?? '').toString(),
      startTime: _parseDate(json['startTime']),
      endTime: _parseDate(json['endTime']),
      maxParticipants: maxP,
      currentParticipants: curP,
      remainingSlots: rem,
      ticketPriceVnd: _toDouble(json['ticketPriceVnd']),
      status: (json['status'] ?? 'OPEN').toString(),
      coverImageUrl: _nonEmpty(json['coverImageUrl']),
      createdAt: _parseDate(json['createdAt']),
    );
  }
}

class WorkshopRegistrationTicket {
  const WorkshopRegistrationTicket({
    required this.registrationId,
    required this.workshopId,
    required this.checkinCode,
    required this.status,
    this.ticketPriceVnd = 0,
    this.paymentPurpose,
    this.workshopTitle = '',
    this.workshopType = 'WORKSHOP',
    this.locationAddress = '',
    this.startTime,
    this.endTime,
    this.createdAt,
  });

  final String registrationId;
  final String workshopId;
  final String checkinCode;
  final String status;
  final double ticketPriceVnd;
  final String? paymentPurpose;
  final String workshopTitle;
  final String workshopType;
  final String locationAddress;
  final DateTime? startTime;
  final DateTime? endTime;
  final DateTime? createdAt;

  String get statusLabel => formatWorkshopRegistrationStatusLabel(status);
  bool get isConfirmed =>
      status.toUpperCase() == 'CONFIRMED' || status.toUpperCase() == 'ATTENDED';

  String get scheduleLabel {
    if (startTime == null) return locationAddress;
    final start = startTime!;
    final hh = start.hour.toString().padLeft(2, '0');
    final mm = start.minute.toString().padLeft(2, '0');
    final datePart =
        '${start.day.toString().padLeft(2, '0')}/${start.month.toString().padLeft(2, '0')}/${start.year}';
    if (endTime != null) {
      final eh = endTime!.hour.toString().padLeft(2, '0');
      final em = endTime!.minute.toString().padLeft(2, '0');
      return '$hh:$mm – $eh:$em · $datePart';
    }
    return '$hh:$mm · $datePart';
  }

  WorkshopRegistrationTicket enrichWithWorkshop(WorkshopItem workshop) {
    return WorkshopRegistrationTicket(
      registrationId: registrationId,
      workshopId: workshopId.isNotEmpty ? workshopId : workshop.id,
      checkinCode: checkinCode,
      status: status,
      ticketPriceVnd: ticketPriceVnd > 0
          ? ticketPriceVnd
          : workshop.ticketPriceVnd,
      paymentPurpose: paymentPurpose,
      workshopTitle: workshop.title,
      workshopType: workshop.workshopType,
      locationAddress: workshop.locationAddress,
      startTime: workshop.startTime,
      endTime: workshop.endTime,
      createdAt: createdAt,
    );
  }

  Map<String, dynamic> toJson() => {
    'registrationId': registrationId,
    'workshopId': workshopId,
    'checkinCode': checkinCode,
    'status': status,
    'ticketPriceVnd': ticketPriceVnd,
    'paymentPurpose': paymentPurpose,
    'workshopTitle': workshopTitle,
    'workshopType': workshopType,
    'locationAddress': locationAddress,
    'startTime': startTime?.toIso8601String(),
    'endTime': endTime?.toIso8601String(),
    'createdAt': createdAt?.toIso8601String(),
  };

  factory WorkshopRegistrationTicket.fromJson(Map<String, dynamic> json) {
    return WorkshopRegistrationTicket(
      registrationId: (json['registrationId'] ?? '').toString(),
      workshopId: (json['workshopId'] ?? '').toString(),
      checkinCode: (json['checkinCode'] ?? '').toString(),
      status: (json['status'] ?? 'CONFIRMED').toString(),
      ticketPriceVnd: _toDouble(json['ticketPriceVnd']),
      paymentPurpose: _nonEmpty(json['paymentPurpose']),
      workshopTitle: (json['workshopTitle'] ?? '').toString(),
      workshopType: (json['workshopType'] ?? 'WORKSHOP').toString(),
      locationAddress: (json['locationAddress'] ?? '').toString(),
      startTime: _parseDate(json['startTime']),
      endTime: _parseDate(json['endTime']),
      createdAt: _parseDate(json['createdAt']),
    );
  }

  static String encodeList(List<WorkshopRegistrationTicket> tickets) =>
      jsonEncode(tickets.map((t) => t.toJson()).toList());

  static List<WorkshopRegistrationTicket> decodeList(String? raw) {
    if (raw == null || raw.trim().isEmpty) return const [];
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! List) return const [];
      return decoded
          .whereType<Map>()
          .map(
            (e) => WorkshopRegistrationTicket.fromJson(
              Map<String, dynamic>.from(e),
            ),
          )
          .where((t) => t.workshopId.isNotEmpty && t.checkinCode.isNotEmpty)
          .toList();
    } catch (_) {
      return const [];
    }
  }
}

class ReactionUpdatedResult {
  const ReactionUpdatedResult({
    required this.targetType,
    required this.targetId,
    required this.reactionType,
    required this.active,
    required this.currentCount,
  });

  final String targetType;
  final String targetId;
  final String reactionType;
  final bool active;
  final int currentCount;

  factory ReactionUpdatedResult.fromJson(Map<String, dynamic> json) {
    return ReactionUpdatedResult(
      targetType: (json['targetType'] ?? '').toString(),
      targetId: (json['targetId'] ?? '').toString(),
      reactionType: (json['reactionType'] ?? '').toString(),
      active: json['active'] == true,
      currentCount: _toInt(json['currentCount']),
    );
  }
}

class AcceptAnswerResult {
  const AcceptAnswerResult({
    required this.discussionId,
    required this.acceptedAnswerCommentId,
    this.answerAuthorUserId,
  });

  final String discussionId;
  final String acceptedAnswerCommentId;
  final String? answerAuthorUserId;

  factory AcceptAnswerResult.fromJson(Map<String, dynamic> json) {
    return AcceptAnswerResult(
      discussionId: (json['discussionId'] ?? '').toString(),
      acceptedAnswerCommentId: (json['acceptedAnswerCommentId'] ?? '')
          .toString(),
      answerAuthorUserId: _nonEmpty(json['answerAuthorUserId']),
    );
  }
}

class ContentReportResult {
  const ContentReportResult({
    required this.reportId,
    required this.status,
  });

  final String reportId;
  final String status;

  factory ContentReportResult.fromJson(Map<String, dynamic> json) {
    return ContentReportResult(
      reportId: (json['reportId'] ?? '').toString(),
      status: (json['status'] ?? 'PENDING').toString(),
    );
  }
}
