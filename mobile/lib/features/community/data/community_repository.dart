import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../models/community_models.dart';

abstract class WorkshopTicketLocalStore {
  Future<List<WorkshopRegistrationTicket>> readTickets();
  Future<void> saveTickets(List<WorkshopRegistrationTicket> tickets);
}

class SecureWorkshopTicketLocalStore implements WorkshopTicketLocalStore {
  SecureWorkshopTicketLocalStore({FlutterSecureStorage? storage})
    : _storage = storage ?? const FlutterSecureStorage();

  static const String _storageKey = 'analoghub_workshop_tickets_v1';
  final FlutterSecureStorage _storage;

  @override
  Future<List<WorkshopRegistrationTicket>> readTickets() async {
    try {
      final raw = await _storage.read(key: _storageKey);
      return WorkshopRegistrationTicket.decodeList(raw);
    } catch (_) {
      return const [];
    }
  }

  @override
  Future<void> saveTickets(List<WorkshopRegistrationTicket> tickets) async {
    try {
      await _storage.write(
        key: _storageKey,
        value: WorkshopRegistrationTicket.encodeList(tickets),
      );
    } catch (_) {
      // Bỏ qua lỗi lưu cục bộ trên môi trường không hỗ trợ keystore.
    }
  }
}

class InMemoryWorkshopTicketLocalStore implements WorkshopTicketLocalStore {
  InMemoryWorkshopTicketLocalStore([
    List<WorkshopRegistrationTicket> initial = const [],
  ]) : _tickets = List<WorkshopRegistrationTicket>.from(initial);

  List<WorkshopRegistrationTicket> _tickets;

  @override
  Future<List<WorkshopRegistrationTicket>> readTickets() async =>
      List<WorkshopRegistrationTicket>.unmodifiable(_tickets);

  @override
  Future<void> saveTickets(List<WorkshopRegistrationTicket> tickets) async {
    _tickets = List<WorkshopRegistrationTicket>.from(tickets);
  }
}

class CommunityRepository {
  CommunityRepository({required this.dio});

  final Dio dio;

  Future<ApiPage<ExpertArticleSummary>> fetchArticles({
    String? category,
    String? keyword,
    int page = 0,
    int size = 12,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/community/articles',
      queryParameters: {
        if (category != null && category.isNotEmpty) 'category': category,
        if (keyword != null && keyword.trim().isNotEmpty)
          'keyword': keyword.trim(),
        'page': page,
        'size': size,
      },
    );
    return _parsePage(
      response.data,
      page: page,
      size: size,
      fromJson: ExpertArticleSummary.fromJson,
    );
  }

  Future<ExpertArticleDetail> fetchArticleDetail(String slugOrId) async {
    final response = await dio.get<dynamic>(
      '/api/v1/community/articles/${Uri.encodeComponent(slugOrId)}',
    );
    final data = unwrapApiData<dynamic>(response.data);
    return ExpertArticleDetail.fromJson(
      Map<String, dynamic>.from(data as Map),
    );
  }

  Future<ApiPage<DiscussionPostSummary>> fetchDiscussions({
    String? postType,
    bool unansweredOnly = false,
    String sortBy = 'LATEST',
    int page = 0,
    int size = 15,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/community/discussions',
      queryParameters: {
        if (postType != null && postType.isNotEmpty) 'postType': postType,
        if (unansweredOnly) 'unansweredOnly': true,
        'sortBy': sortBy,
        'page': page,
        'size': size,
      },
    );
    return _parsePage(
      response.data,
      page: page,
      size: size,
      fromJson: DiscussionPostSummary.fromJson,
    );
  }

  Future<DiscussionPostDetail> fetchDiscussionDetail(String id) async {
    final response = await dio.get<dynamic>(
      '/api/v1/community/discussions/${Uri.encodeComponent(id)}',
    );
    final data = unwrapApiData<dynamic>(response.data);
    return DiscussionPostDetail.fromJson(
      Map<String, dynamic>.from(data as Map),
    );
  }

  Future<DiscussionPostDetail> createDiscussion({
    required String postType,
    required String title,
    required String bodyMarkdown,
    String? attachedArchiveFrameId,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/community/discussions',
      data: {
        'postType': postType,
        'title': title.trim(),
        'bodyMarkdown': bodyMarkdown.trim(),
        if (attachedArchiveFrameId != null &&
            attachedArchiveFrameId.trim().isNotEmpty)
          'attachedArchiveFrameId': attachedArchiveFrameId.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    return DiscussionPostDetail.fromJson(
      Map<String, dynamic>.from(data as Map),
    );
  }

  Future<AcceptAnswerResult> acceptAnswer({
    required String discussionId,
    required String commentId,
  }) async {
    final response = await dio.patch<dynamic>(
      '/api/v1/community/discussions/${Uri.encodeComponent(discussionId)}/accept-answer',
      data: {'commentId': commentId},
    );
    final data = unwrapApiData<dynamic>(response.data);
    return AcceptAnswerResult.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<ApiPage<WorkshopItem>> fetchWorkshops({
    String? workshopType,
    String status = 'UPCOMING',
    bool freeOnly = false,
    int page = 0,
    int size = 15,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/community/workshops',
      queryParameters: {
        if (workshopType != null && workshopType.isNotEmpty)
          'workshopType': workshopType,
        'status': status,
        if (freeOnly) 'freeOnly': true,
        'page': page,
        'size': size,
      },
    );
    return _parsePage(
      response.data,
      page: page,
      size: size,
      fromJson: WorkshopItem.fromJson,
    );
  }

  Future<WorkshopRegistrationTicket> registerWorkshop(String workshopId) async {
    final response = await dio.post<dynamic>(
      '/api/v1/community/workshops/${Uri.encodeComponent(workshopId)}/register',
    );
    final data = unwrapApiData<dynamic>(response.data);
    return WorkshopRegistrationTicket.fromJson(
      Map<String, dynamic>.from(data as Map),
    );
  }

  Future<ApiPage<CommunityComment>> fetchComments({
    required String targetType,
    required String targetId,
    int page = 0,
    int size = 30,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/community/comments',
      queryParameters: {
        'targetType': targetType,
        'targetId': targetId,
        'page': page,
        'size': size,
      },
    );
    return _parsePage(
      response.data,
      page: page,
      size: size,
      fromJson: CommunityComment.fromJson,
    );
  }

  Future<CommunityComment> createComment({
    required String targetType,
    required String targetId,
    String? parentCommentId,
    required String content,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/community/comments',
      data: {
        'targetType': targetType,
        'targetId': targetId,
        if (parentCommentId != null && parentCommentId.isNotEmpty)
          'parentCommentId': parentCommentId,
        'content': content.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    return CommunityComment.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<ReactionUpdatedResult> toggleReaction({
    required String targetType,
    required String targetId,
    required String reactionType,
    required bool active,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/community/reactions',
      data: {
        'targetType': targetType,
        'targetId': targetId,
        'reactionType': reactionType,
        'active': active,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    return ReactionUpdatedResult.fromJson(
      Map<String, dynamic>.from(data as Map),
    );
  }

  Future<ContentReportResult> submitReport({
    required String targetType,
    required String targetId,
    required String reasonCode,
    required String details,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/community/reports',
      data: {
        'targetType': targetType,
        'targetId': targetId,
        'reasonCode': reasonCode,
        'details': details.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    return ContentReportResult.fromJson(
      Map<String, dynamic>.from(data as Map),
    );
  }

  ApiPage<T> _parsePage<T>(
    dynamic payload, {
    required int page,
    required int size,
    required T Function(Map<String, dynamic>) fromJson,
  }) {
    final data = unwrapApiData<dynamic>(payload);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (raw) => fromJson(Map<String, dynamic>.from(raw as Map)),
      );
    }
    if (data is List) {
      final items = data
          .whereType<Map>()
          .map((e) => fromJson(Map<String, dynamic>.from(e)))
          .toList();
      return ApiPage<T>(
        items: items,
        page: page,
        size: size,
        totalElements: items.length,
        totalPages: items.isEmpty ? 0 : 1,
        hasNext: false,
        hasPrevious: page > 0,
      );
    }
    return ApiPage<T>(
      items: const [],
      page: page,
      size: size,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    );
  }
}

final workshopTicketLocalStoreProvider = Provider<WorkshopTicketLocalStore>(
  (ref) => SecureWorkshopTicketLocalStore(),
);

final communityRepositoryProvider = Provider<CommunityRepository>((ref) {
  return CommunityRepository(dio: ref.watch(dioProvider));
});
