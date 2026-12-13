import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../../archive/data/archive_repository.dart';
import '../../archive/models/archive_models.dart';
import '../models/ai_assistant_models.dart';

class AiAssistantRepository {
  AiAssistantRepository({required this.dio, required this.archiveRepository});

  final Dio dio;
  final ArchiveRepository archiveRepository;

  Future<List<AiChatSessionSummary>> listSessions({
    int page = 0,
    int size = 20,
  }) async {
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/ai/chat/sessions',
        queryParameters: {'page': page, 'size': size},
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map && data['items'] is List) {
        return (data['items'] as List)
            .whereType<Map>()
            .map(
              (e) =>
                  AiChatSessionSummary.fromJson(Map<String, dynamic>.from(e)),
            )
            .toList();
      }
      if (data is List) {
        return data
            .whereType<Map>()
            .map(
              (e) =>
                  AiChatSessionSummary.fromJson(Map<String, dynamic>.from(e)),
            )
            .toList();
      }
    } catch (_) {
      // Trả danh sách rỗng an toàn nếu chưa đăng nhập hoặc server offline.
    }
    return const [];
  }

  Future<AiChatSessionSummary> createSession({String? title}) async {
    final response = await dio.post<dynamic>(
      '/api/v1/ai/chat/sessions',
      data: {
        if (title != null && title.trim().isNotEmpty) 'title': title.trim(),
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => AiChatSessionSummary.fromJson(
        Map<String, dynamic>.from(raw as Map),
      ),
    );
  }

  Future<List<AiChatMessageItem>> getSessionMessages(
    String sessionId, {
    int limit = 30,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/ai/chat/sessions/${Uri.encodeComponent(sessionId)}/messages',
      queryParameters: {'limit': limit},
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map && data['messages'] is List) {
      return (data['messages'] as List)
          .whereType<Map>()
          .map(
            (e) =>
                AiChatMessageItem.fromHistoryJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    }
    return const [];
  }

  /// Gửi câu hỏi RAG buồng tối (kèm xử lý timeout 120s an toàn khi Ollama bận).
  Future<AiChatMessageItem> sendRagQuestion({
    required String sessionId,
    required String question,
    int topK = 5,
  }) async {
    try {
      final response = await dio.post<dynamic>(
        '/api/v1/ai/chat/sessions/${Uri.encodeComponent(sessionId)}/messages',
        data: {'question': question.trim(), 'topK': topK},
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map) {
        return AiChatMessageItem.fromRagResponseJson(
          Map<String, dynamic>.from(data),
        );
      }
      throw const ApiException(
        code: 'AI_INVALID_RESPONSE',
        message: 'Phản hồi từ Trợ lý AI không hợp lệ.',
      );
    } on DioException catch (error) {
      if (error.type == DioExceptionType.receiveTimeout ||
          error.type == DioExceptionType.sendTimeout ||
          error.type == DioExceptionType.connectionTimeout) {
        throw const ApiException(
          code: 'AI_TIMEOUT',
          message:
              'Trợ lý AI (Ollama) đang xử lý câu hỏi chuyên sâu và hết thời gian chờ 120 giây. Bạn vui lòng thử lại sau ít giây nhé.',
        );
      }
      rethrow;
    }
  }

  Future<FilmAdvisorResult> adviseFilmStocks(FilmAdvisorQuery query) async {
    try {
      final filmFuture = dio.post<dynamic>(
        '/api/v1/ai/recommendations/film-stocks',
        data: query.toJson(),
      );
      final labsFuture = dio
          .get<dynamic>(
            '/api/v1/ai/recommendations/labs',
            queryParameters: {
              'filmFormat': query.filmFormat.wireValue,
              'limit': 3,
            },
          )
          .catchError(
            (_) => Response<dynamic>(requestOptions: RequestOptions()),
          );

      final responses = await Future.wait([filmFuture, labsFuture]);
      final filmRaw = unwrapApiData<dynamic>(responses[0].data);
      final labsRaw = responses[1].data != null
          ? unwrapApiData<dynamic>(responses[1].data)
          : null;

      final films = <RecommendedFilmStock>[];
      String summary =
          'Dưới đây là các dòng phim phù hợp nhất với ánh sáng và gu màu bạn chọn:';
      if (filmRaw is Map) {
        if (filmRaw['advisorSummary'] != null &&
            filmRaw['advisorSummary'].toString().trim().isNotEmpty) {
          summary = filmRaw['advisorSummary'].toString().trim();
        }
        final rawList = filmRaw['recommendedFilmStocks'];
        if (rawList is List) {
          films.addAll(
            rawList.whereType<Map>().map(
              (e) =>
                  RecommendedFilmStock.fromJson(Map<String, dynamic>.from(e)),
            ),
          );
        }
      }

      final labs = <RecommendedLabSuggestion>[];
      if (labsRaw is Map && labsRaw['recommendations'] is List) {
        labs.addAll(
          (labsRaw['recommendations'] as List).whereType<Map>().map(
            (e) =>
                RecommendedLabSuggestion.fromJson(Map<String, dynamic>.from(e)),
          ),
        );
      }

      if (films.isNotEmpty) {
        return FilmAdvisorResult(
          summary: summary,
          films: films,
          suggestedLabs: labs,
        );
      }
    } catch (_) {
      // Fallback sang bộ gợi ý biên tập chuẩn nếu backend chưa sẵn sàng.
    }

    return _buildFallbackFilmAdvice(query);
  }

  Future<ScanQualityReport> diagnoseFrame(
    String frameId, {
    String? symptomNote,
  }) {
    return archiveRepository.diagnoseFrameQuality(
      frameId,
      symptomNote: symptomNote,
    );
  }

  FilmAdvisorResult _buildFallbackFilmAdvice(FilmAdvisorQuery query) {
    final isLowLight =
        query.lightingCondition == LightingConditionOption.nightNeon ||
        query.lightingCondition == LightingConditionOption.indoorWarm;

    final films = isLowLight
        ? const [
            RecommendedFilmStock(
              rank: 1,
              brand: 'CineStill',
              name: '800T Tungsten',
              iso: 800,
              recommendedEiRating: 800,
              filmFormat: 'FMT_135',
              processType: 'C41',
              preferredScannerPairing: 'FRONTIER_SP3000',
              compatibleLabsCount: 9,
              exposureAdvice:
                  'Đo sáng theo đèn đường hoặc gương mặt chủ thể; máy sẽ tạo hiệu ứng quầng sáng halation điện ảnh rất đặc trưng.',
            ),
            RecommendedFilmStock(
              rank: 2,
              brand: 'Kodak',
              name: 'Portra 800',
              iso: 800,
              recommendedEiRating: 640,
              filmFormat: 'FMT_135',
              processType: 'C41',
              preferredScannerPairing: 'NORITSU_HS1800',
              compatibleLabsCount: 14,
              exposureAdvice:
                  'Đặt EI 640 (dư sáng 1/3 stop) giúp vùng tối trong quán cà phê đèn vàng mịn hạt và giữ màu da ấm áp.',
            ),
          ]
        : const [
            RecommendedFilmStock(
              rank: 1,
              brand: 'Kodak',
              name: 'Portra 400',
              iso: 400,
              recommendedEiRating: 320,
              filmFormat: 'FMT_135',
              processType: 'C41',
              preferredScannerPairing: 'FRONTIER_SP3000',
              compatibleLabsCount: 16,
              exposureAdvice:
                  'Đặt ISO máy ở 320–400 để sắc da hồng hào, chi tiết vùng sáng và bóng râm chuyển mượt tự nhiên.',
            ),
            RecommendedFilmStock(
              rank: 2,
              brand: 'Kodak',
              name: 'Gold 200',
              iso: 200,
              recommendedEiRating: 200,
              filmFormat: 'FMT_135',
              processType: 'C41',
              preferredScannerPairing: 'NORITSU_HS1800',
              compatibleLabsCount: 18,
              exposureAdvice:
                  'Ngân sách tiết kiệm cho dạo phố ban ngày, cho tông vàng nắng cổ điển dễ chụp.',
            ),
          ];

    return FilmAdvisorResult(
      summary:
          'Với bối cảnh "${query.shootingScenario}" (${query.lightingCondition.label.toLowerCase()}, ${query.filmFormat.label}), các dòng phim dưới đây mang lại độ ổn định màu cao nhất:',
      films: films,
      suggestedLabs: const [
        RecommendedLabSuggestion(
          slug: 'llab-saigon-quan-1',
          name: 'Llab Saigon — Buồng tối Quận 1',
          fullAddress: '42 Nguyễn Văn Tráng, Quận 1, TP. Hồ Chí Minh',
          avgRating: 4.9,
          minPriceVnd: 65000,
          turnaroundHours: 12,
          explanationVi: 'Tối ưu màu da trên Noritsu HS-1800 & Frontier SP-3000.',
        ),
      ],
    );
  }
}

final aiAssistantRepositoryProvider = Provider<AiAssistantRepository>((ref) {
  return AiAssistantRepository(
    dio: ref.watch(dioProvider),
    archiveRepository: ref.watch(archiveRepositoryProvider),
  );
});
