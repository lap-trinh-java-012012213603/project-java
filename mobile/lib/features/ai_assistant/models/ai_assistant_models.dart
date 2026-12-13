import '../../archive/models/archive_models.dart';

/// 3 chế độ hoạt động của Trợ lý Nhiếp ảnh AI (khớp Stitch `dfa566fa86554ef480cab008493cbfe8`).
enum AiAssistantMode {
  filmAdvisor('Tư vấn chọn phim', 'Mô tả bối cảnh chụp hoặc mở cấu hình nhanh...'),
  scanCritique('Nhận xét ảnh scan', 'Chọn ảnh từ Kho ảnh số hoặc ghi chú triệu chứng...'),
  darkroomRag('Hỏi đáp buồng tối', 'Hỏi công thức tráng C-41, ECN-2, đẩy sáng Push/Pull...');

  const AiAssistantMode(this.label, this.inputHint);
  final String label;
  final String inputHint;
}

enum LightingConditionOption {
  brightSunlight('BRIGHT_SUNLIGHT', 'Nắng gắt ban ngày'),
  overcastShade('OVERCAST_SHADE', 'Trời râm / Bóng mát'),
  goldenHour('GOLDEN_HOUR', 'Nắng vàng hoàng hôn'),
  indoorWarm('INDOOR_WARM', 'Trong nhà / Quán cà phê đèn vàng'),
  nightNeon('NIGHT_NEON', 'Phố đêm / Đèn Neon'),
  mixedLighting('MIXED_LIGHTING', 'Ánh sáng hỗn hợp');

  const LightingConditionOption(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

enum FilmFormatOption {
  fmt135('FMT_135', 'Phim 35mm'),
  fmt120('FMT_120', 'Khổ trung 120'),
  fmtSheet('FMT_SHEET', 'Phim tấm khổ lớn');

  const FilmFormatOption(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

enum ColorToneOption {
  warmPastel('WARM_PASTEL', 'Ấm áp dịu mắt (Portra)'),
  vintageGreen('VINTAGE_GREEN', 'Hoài cổ ngả xanh (Fuji)'),
  vividSaturated('VIVID_SATURATED', 'Rực rỡ nịnh mắt'),
  cinematicTungsten('CINEMATIC_TUNGSTEN', 'Đèn đêm điện ảnh (Tungsten)'),
  highContrastBw('HIGH_CONTRAST_BW', 'Đen trắng tương phản mạnh'),
  fineGrainBw('FINE_GRAIN_BW', 'Đen trắng hạt mịn');

  const ColorToneOption(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

int _toInt(dynamic value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? fallback;
  return fallback;
}

double? _toDoubleOrNull(dynamic value) {
  if (value == null) return null;
  if (value is double) return value;
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value.trim());
  return null;
}

num? _toNumOrNull(dynamic value) {
  if (value == null) return null;
  if (value is num) return value;
  if (value is String) return num.tryParse(value.trim());
  return null;
}

String? _nonEmptyString(dynamic value) {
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

class FilmAdvisorQuery {
  const FilmAdvisorQuery({
    required this.shootingScenario,
    required this.lightingCondition,
    required this.filmFormat,
    this.preferredColorTone,
    this.maxBudgetPerRollVnd,
  });

  final String shootingScenario;
  final LightingConditionOption lightingCondition;
  final FilmFormatOption filmFormat;
  final ColorToneOption? preferredColorTone;
  final int? maxBudgetPerRollVnd;

  Map<String, dynamic> toJson() {
    return {
      'shootingScenario': shootingScenario.trim(),
      'lightingCondition': lightingCondition.wireValue,
      'filmFormat': filmFormat.wireValue,
      if (preferredColorTone != null)
        'preferredColorTone': preferredColorTone!.wireValue,
      if (maxBudgetPerRollVnd != null)
        'maxBudgetPerRollVnd': maxBudgetPerRollVnd,
    };
  }
}

class RecommendedFilmStock {
  const RecommendedFilmStock({
    required this.rank,
    required this.brand,
    required this.name,
    required this.iso,
    required this.recommendedEiRating,
    required this.exposureAdvice,
    this.filmFormat,
    this.processType,
    this.preferredScannerPairing,
    this.compatibleLabsCount = 0,
  });

  final int rank;
  final String brand;
  final String name;
  final int iso;
  final int recommendedEiRating;
  final String exposureAdvice;
  final String? filmFormat;
  final String? processType;
  final String? preferredScannerPairing;
  final int compatibleLabsCount;

  factory RecommendedFilmStock.fromJson(Map<String, dynamic> json) {
    final iso = _toInt(json['iso'], fallback: 400);
    return RecommendedFilmStock(
      rank: _toInt(json['rank'], fallback: 1),
      brand: (json['brand'] ?? 'Kodak').toString(),
      name: (json['name'] ?? 'Portra 400').toString(),
      iso: iso,
      recommendedEiRating: _toInt(json['recommendedEiRating'], fallback: iso),
      exposureAdvice:
          _nonEmptyString(json['exposureAdvice']) ??
          'Đo sáng ưu tiên vùng tối (shadow) để giữ trọn chi tiết mượt mà trên nền phim.',
      filmFormat: _nonEmptyString(json['filmFormat']),
      processType: _nonEmptyString(json['processType']),
      preferredScannerPairing: _nonEmptyString(json['preferredScannerPairing']),
      compatibleLabsCount: _toInt(json['compatibleLabsCount']),
    );
  }
}

class RecommendedLabSuggestion {
  const RecommendedLabSuggestion({
    required this.slug,
    required this.name,
    required this.fullAddress,
    this.avgRating = 4.9,
    this.minPriceVnd,
    this.turnaroundHours,
    this.explanationVi,
  });

  final String slug;
  final String name;
  final String fullAddress;
  final double avgRating;
  final num? minPriceVnd;
  final int? turnaroundHours;
  final String? explanationVi;

  factory RecommendedLabSuggestion.fromJson(Map<String, dynamic> json) {
    return RecommendedLabSuggestion(
      slug: (json['slug'] ?? json['labId'] ?? '').toString(),
      name: (json['name'] ?? 'Phòng Lab AnalogHub').toString(),
      fullAddress: (json['fullAddress'] ?? '').toString(),
      avgRating: _toDoubleOrNull(json['avgRating']) ?? 4.8,
      minPriceVnd: _toNumOrNull(json['minPriceVnd']),
      turnaroundHours: json['estimatedTurnaroundHours'] != null
          ? _toInt(json['estimatedTurnaroundHours'])
          : null,
      explanationVi: _nonEmptyString(json['explanationVi']),
    );
  }
}

class FilmAdvisorResult {
  const FilmAdvisorResult({
    required this.summary,
    required this.films,
    this.suggestedLabs = const [],
  });

  final String summary;
  final List<RecommendedFilmStock> films;
  final List<RecommendedLabSuggestion> suggestedLabs;
}

class RagCitationItem {
  const RagCitationItem({
    required this.title,
    required this.quote,
    this.articleSlug,
    this.sourceType,
  });

  final String title;
  final String quote;
  final String? articleSlug;
  final String? sourceType;

  factory RagCitationItem.fromJson(Map<String, dynamic> json) {
    return RagCitationItem(
      title: (json['chunkTitle'] ?? json['title'] ?? 'Tài liệu buồng tối')
          .toString(),
      quote: (json['quote'] ?? json['snippet'] ?? '').toString(),
      articleSlug: _nonEmptyString(json['articleSlug']),
      sourceType: _nonEmptyString(json['sourceType']),
    );
  }
}

class AiChatSessionSummary {
  const AiChatSessionSummary({
    required this.sessionId,
    required this.title,
    this.messageCount = 0,
    this.updatedAt,
  });

  final String sessionId;
  final String title;
  final int messageCount;
  final DateTime? updatedAt;

  factory AiChatSessionSummary.fromJson(Map<String, dynamic> json) {
    return AiChatSessionSummary(
      sessionId: (json['sessionId'] ?? json['id'] ?? '').toString(),
      title: _nonEmptyString(json['title']) ?? 'Cuộc trò chuyện buồng tối',
      messageCount: _toInt(json['messageCount']),
      updatedAt: _parseDate(json['updatedAt'] ?? json['createdAt']),
    );
  }
}

class AiChatMessageItem {
  const AiChatMessageItem({
    required this.id,
    required this.isUser,
    required this.mode,
    required this.content,
    required this.createdAt,
    this.citations = const [],
    this.knowledgeGraphExpandedNodes = 0,
    this.safetyWarningAttached = false,
    this.safetyNoticeVi,
    this.abstained = false,
    this.abstentionReason,
    this.filmAdvisorResult,
    this.scanReport,
    this.attachedFrameLabel,
    this.attachedFrameThumbUrl,
  });

  final String id;
  final bool isUser;
  final AiAssistantMode mode;
  final String content;
  final DateTime createdAt;
  final List<RagCitationItem> citations;
  final int knowledgeGraphExpandedNodes;
  final bool safetyWarningAttached;
  final String? safetyNoticeVi;
  final bool abstained;
  final String? abstentionReason;
  final FilmAdvisorResult? filmAdvisorResult;
  final ScanQualityReport? scanReport;
  final String? attachedFrameLabel;
  final String? attachedFrameThumbUrl;

  factory AiChatMessageItem.fromHistoryJson(Map<String, dynamic> json) {
    final rawCitations = json['citations'];
    final citations = rawCitations is List
        ? rawCitations
            .whereType<Map>()
            .map((e) => RagCitationItem.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <RagCitationItem>[];
    final role = (json['senderRole'] ?? 'ASSISTANT').toString().toUpperCase();
    return AiChatMessageItem(
      id: (json['messageId'] ?? json['id'] ?? '').toString(),
      isUser: role == 'USER',
      mode: AiAssistantMode.darkroomRag,
      content: (json['content'] ?? '').toString(),
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now(),
      citations: citations,
      safetyWarningAttached: json['safetyWarningAttached'] == true,
      abstained: json['abstained'] == true,
    );
  }

  factory AiChatMessageItem.fromRagResponseJson(Map<String, dynamic> json) {
    final rawCitations = json['citations'];
    final citations = rawCitations is List
        ? rawCitations
            .whereType<Map>()
            .map((e) => RagCitationItem.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <RagCitationItem>[];

    final telemetry = json['retrievalTelemetry'] is Map
        ? Map<String, dynamic>.from(json['retrievalTelemetry'] as Map)
        : const <String, dynamic>{};
    final kgNodes = _toInt(telemetry['knowledgeGraphExpandedNodes']);

    return AiChatMessageItem(
      id: (json['assistantMessageId'] ??
              'ai-${DateTime.now().millisecondsSinceEpoch}')
          .toString(),
      isUser: false,
      mode: AiAssistantMode.darkroomRag,
      content: (json['answer'] ?? '').toString(),
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now(),
      citations: citations,
      knowledgeGraphExpandedNodes: kgNodes,
      safetyWarningAttached: json['safetyWarningAttached'] == true,
      safetyNoticeVi: _nonEmptyString(json['safetyNoticeVi']),
      abstained: json['abstained'] == true,
      abstentionReason: _nonEmptyString(json['abstentionReason']),
    );
  }
}
