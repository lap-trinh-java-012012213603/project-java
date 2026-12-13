import '../../../core/utils/formatters.dart';

/// Tính tỉ lệ khung hình tự nhiên từ kích thước gốc (`widthPx / heightPx`) để
/// hiển thị đúng ảnh 35mm ngang (`3:2`), khổ trung vuông (`1:1`) hoặc dọc (`2:3`)
/// mà không bị cắt xén khung hình (`MOB-06`).
double resolveNaturalAspectRatio({int? widthPx, int? heightPx}) {
  if (widthPx != null && heightPx != null && widthPx > 0 && heightPx > 0) {
    final ratio = widthPx / heightPx;
    return ratio.clamp(0.55, 2.2);
  }
  return 1.5; // Mặc định tỉ lệ phim 35mm chuẩn 3:2
}

String buildPublicAlbumShareUrl(String albumId) {
  return 'https://analoghub.vn/archive/albums/${Uri.encodeComponent(albumId)}';
}

int? _toIntOrNull(dynamic value) {
  if (value == null) return null;
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim());
  return null;
}

double? _toDoubleOrNull(dynamic value) {
  if (value == null) return null;
  if (value is double) return value;
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value.trim());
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

class ArchiveAlbum {
  const ArchiveAlbum({
    required this.id,
    required this.title,
    this.description,
    this.visibility = 'PRIVATE',
    this.createdAt,
  });

  final String id;
  final String title;
  final String? description;
  final String visibility;
  final DateTime? createdAt;

  bool get isPublic => visibility.toUpperCase() == 'PUBLIC';

  ArchiveAlbum copyWith({
    String? title,
    String? description,
    String? visibility,
  }) {
    return ArchiveAlbum(
      id: id,
      title: title ?? this.title,
      description: description ?? this.description,
      visibility: visibility ?? this.visibility,
      createdAt: createdAt,
    );
  }

  factory ArchiveAlbum.fromJson(Map<String, dynamic> json) {
    return ArchiveAlbum(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? 'Album ảnh phim').toString(),
      description: _nonEmptyString(json['description']),
      visibility: (json['visibility'] ?? 'PRIVATE').toString().toUpperCase(),
      createdAt: _parseDate(json['createdAt']),
    );
  }
}

class FrameExifNotes {
  const FrameExifNotes({
    this.aperture,
    this.shutterSpeed,
    this.locationNote,
    this.personalNote,
  });

  final String? aperture;
  final String? shutterSpeed;
  final String? locationNote;
  final String? personalNote;

  bool get isEmpty =>
      (aperture == null || aperture!.isEmpty) &&
      (shutterSpeed == null || shutterSpeed!.isEmpty) &&
      (locationNote == null || locationNote!.isEmpty) &&
      (personalNote == null || personalNote!.isEmpty);

  Map<String, dynamic> toJson() {
    return {
      if (aperture != null && aperture!.trim().isNotEmpty)
        'aperture': aperture!.trim(),
      if (shutterSpeed != null && shutterSpeed!.trim().isNotEmpty)
        'shutterSpeed': shutterSpeed!.trim(),
      if (locationNote != null && locationNote!.trim().isNotEmpty)
        'locationNote': locationNote!.trim(),
      if (personalNote != null && personalNote!.trim().isNotEmpty)
        'personalNote': personalNote!.trim(),
    };
  }

  factory FrameExifNotes.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const FrameExifNotes();
    return FrameExifNotes(
      aperture: _nonEmptyString(json['aperture']),
      shutterSpeed: _nonEmptyString(json['shutterSpeed']),
      locationNote: _nonEmptyString(json['locationNote']),
      personalNote: _nonEmptyString(json['personalNote']),
    );
  }
}

class ArchiveFrame {
  const ArchiveFrame({
    required this.id,
    required this.frameNumber,
    this.webUrl,
    this.thumbUrl,
    this.widthPx,
    this.heightPx,
    this.sizeBytes,
    this.qcStatus,
    this.exifNotes = const FrameExifNotes(),
    this.isFavorite = false,
  });

  final String id;
  final int frameNumber;
  final String? webUrl;
  final String? thumbUrl;
  final int? widthPx;
  final int? heightPx;
  final int? sizeBytes;
  final String? qcStatus;
  final FrameExifNotes exifNotes;
  final bool isFavorite;

  String get displayImageUrl => webUrl ?? thumbUrl ?? '';
  String get previewThumbUrl => thumbUrl ?? webUrl ?? '';
  String get frameLabel => '#${frameNumber.toString().padLeft(2, '0')}';

  double get naturalAspectRatio =>
      resolveNaturalAspectRatio(widthPx: widthPx, heightPx: heightPx);

  ArchiveFrame copyWith({
    bool? isFavorite,
    FrameExifNotes? exifNotes,
    String? qcStatus,
  }) {
    return ArchiveFrame(
      id: id,
      frameNumber: frameNumber,
      webUrl: webUrl,
      thumbUrl: thumbUrl,
      widthPx: widthPx,
      heightPx: heightPx,
      sizeBytes: sizeBytes,
      qcStatus: qcStatus ?? this.qcStatus,
      exifNotes: exifNotes ?? this.exifNotes,
      isFavorite: isFavorite ?? this.isFavorite,
    );
  }

  factory ArchiveFrame.fromJson(Map<String, dynamic> json) {
    final rawExif = json['exifMetadata'];
    return ArchiveFrame(
      id: (json['id'] ?? '').toString(),
      frameNumber: _toIntOrNull(json['frameNumber']) ?? 1,
      webUrl: _nonEmptyString(json['webUrl']),
      thumbUrl: _nonEmptyString(json['thumbUrl']),
      widthPx: _toIntOrNull(json['widthPx']),
      heightPx: _toIntOrNull(json['heightPx']),
      sizeBytes: _toIntOrNull(json['sizeBytes']),
      qcStatus: _nonEmptyString(json['qcStatus']),
      exifNotes: rawExif is Map
          ? FrameExifNotes.fromJson(Map<String, dynamic>.from(rawExif))
          : const FrameExifNotes(),
      isFavorite: json['isFavorite'] == true || json['favorite'] == true,
    );
  }
}

class ArchiveRoll {
  const ArchiveRoll({
    required this.id,
    required this.rollTitle,
    this.albumId,
    this.cameraModel,
    this.lensModel,
    this.shotIso,
    this.shotDate,
    this.processType,
    this.scanScannerModel,
    this.contactSheetUrl,
    this.frameCount = 0,
    this.totalSizeBytes,
    this.rawExpiresAt,
    this.createdAt,
    this.frames = const [],
  });

  final String id;
  final String? albumId;
  final String rollTitle;
  final String? cameraModel;
  final String? lensModel;
  final int? shotIso;
  final String? shotDate;
  final String? processType;
  final String? scanScannerModel;
  final String? contactSheetUrl;
  final int frameCount;
  final int? totalSizeBytes;
  final DateTime? rawExpiresAt;
  final DateTime? createdAt;
  final List<ArchiveFrame> frames;

  String? get coverThumbUrl =>
      frames.isNotEmpty ? frames.first.previewThumbUrl : contactSheetUrl;

  ArchiveRoll copyWith({
    String? albumId,
    bool clearAlbumId = false,
    String? rollTitle,
    String? cameraModel,
    String? lensModel,
    int? shotIso,
    String? shotDate,
    String? scanScannerModel,
    String? contactSheetUrl,
    List<ArchiveFrame>? frames,
  }) {
    return ArchiveRoll(
      id: id,
      albumId: clearAlbumId ? null : (albumId ?? this.albumId),
      rollTitle: rollTitle ?? this.rollTitle,
      cameraModel: cameraModel ?? this.cameraModel,
      lensModel: lensModel ?? this.lensModel,
      shotIso: shotIso ?? this.shotIso,
      shotDate: shotDate ?? this.shotDate,
      processType: processType,
      scanScannerModel: scanScannerModel ?? this.scanScannerModel,
      contactSheetUrl: contactSheetUrl ?? this.contactSheetUrl,
      frameCount: frames?.length ?? frameCount,
      totalSizeBytes: totalSizeBytes,
      rawExpiresAt: rawExpiresAt,
      createdAt: createdAt,
      frames: frames ?? this.frames,
    );
  }

  factory ArchiveRoll.fromJson(Map<String, dynamic> json) {
    final rawFrames = json['frames'];
    final frames = rawFrames is List
        ? (rawFrames
              .whereType<Map>()
              .map((e) => ArchiveFrame.fromJson(Map<String, dynamic>.from(e)))
              .toList()
            ..sort((a, b) => a.frameNumber.compareTo(b.frameNumber)))
        : <ArchiveFrame>[];

    return ArchiveRoll(
      id: (json['id'] ?? '').toString(),
      albumId: _nonEmptyString(json['albumId']),
      rollTitle: (json['rollTitle'] ?? 'Cuộn phim chưa đặt tên').toString(),
      cameraModel: _nonEmptyString(json['cameraModel']),
      lensModel: _nonEmptyString(json['lensModel']),
      shotIso: _toIntOrNull(json['shotIso']),
      shotDate: _nonEmptyString(json['shotDate']),
      processType: _nonEmptyString(json['processType']),
      scanScannerModel: _nonEmptyString(json['scanScannerModel']),
      contactSheetUrl: _nonEmptyString(json['contactSheetUrl']),
      frameCount: _toIntOrNull(json['frameCount']) ?? frames.length,
      totalSizeBytes: _toIntOrNull(json['totalSizeBytes']),
      rawExpiresAt: _parseDate(json['rawExpiresAt']),
      createdAt: _parseDate(json['createdAt']),
      frames: frames,
    );
  }
}

/// Báo cáo chẩn đoán chất lượng ảnh scan 2 tầng (CV + Vision LLM) chuẩn tiếng Việt
/// thân thiện người dùng cuối (dùng chung cho `MOB-06` và `MOB-09`).
class ScanQualityReport {
  const ScanQualityReport({
    required this.summaryLabel,
    required this.sharpnessVi,
    required this.exposureVi,
    required this.colorVi,
    required this.surfaceVi,
    required this.visionCritiqueVi,
    required this.recommendedActionVi,
    this.originHintVi,
    this.overallScore,
    this.analyzedAtLabel,
  });

  final String summaryLabel;
  final String sharpnessVi;
  final String exposureVi;
  final String colorVi;
  final String surfaceVi;
  final String visionCritiqueVi;
  final String recommendedActionVi;
  final String? originHintVi;
  final double? overallScore;
  final String? analyzedAtLabel;

  factory ScanQualityReport.fromDiagnosticJson(Map<String, dynamic> json) {
    final cv = json['stage1ClassicalCvMetrics'] is Map
        ? Map<String, dynamic>.from(json['stage1ClassicalCvMetrics'] as Map)
        : const <String, dynamic>{};
    final vision = json['stage2VisionDiagnostic'] is Map
        ? Map<String, dynamic>.from(json['stage2VisionDiagnostic'] as Map)
        : const <String, dynamic>{};

    final sharpness = _toDoubleOrNull(cv['laplacianSharpnessScore']);
    final darkRatio = _toDoubleOrNull(cv['darkPixelRatio']);
    final brightRatio = _toDoubleOrNull(cv['brightPixelRatio']);
    final meanLum = _toDoubleOrNull(cv['exposureMeanLuminance']);
    final colorCast = _toDoubleOrNull(cv['colorCastCieScore']);
    final dustCount = _toIntOrNull(cv['dustScratchBlobCount']);

    final rawStatus = (json['updatedArchiveQcStatus'] ?? 'PASSED')
        .toString()
        .toUpperCase();
    final summaryLabel = switch (rawStatus) {
      'PASSED' || 'GOOD' => 'Ảnh scan đạt chuẩn chất lượng',
      'WARNING' || 'MINOR_ISSUES' => 'Ảnh đẹp · Có lưu ý nhỏ về ánh sáng/bụi',
      'FAILED' || 'NEEDS_RESCAN' => 'Gợi ý kiểm tra lại bản quét cùng Lab',
      _ => 'Đã phân tích chất lượng khung hình',
    };

    final sharpnessVi = sharpness == null
        ? 'Độ nét ổn định trên tổng thể khung hình.'
        : (sharpness >= 85
              ? 'Độ nét rất tốt, chi tiết chủ thể tái tạo sắc sảo.'
              : (sharpness >= 55
                    ? 'Độ nét cân bằng, giữ trọn chất quang học của ống kính phim.'
                    : 'Khung hình hơi mềm nét nhẹ, thường do tốc độ chậm hoặc lấy nét lệch nhẹ.'));

    final exposureVi = (darkRatio != null && darkRatio > 0.42)
        ? 'Vùng tối chiếm tỷ lệ khá lớn, chi tiết trong bóng râm hơi chìm.'
        : ((brightRatio != null && brightRatio > 0.35)
              ? 'Vùng sáng khá gắt, nên chú ý giữ chi tiết ở nền trời hoặc nguồn sáng mạnh.'
              : ((meanLum != null && meanLum < 55)
                    ? 'Tổng thể thiên tối nhẹ theo không khí thiếu sáng.'
                    : 'Độ sáng cân bằng hài hòa giữa vùng sáng và vùng tối.'));

    final colorVi = colorCast == null
        ? 'Sắc độ màu tự nhiên theo đặc trưng dòng phim.'
        : (colorCast <= 6
              ? 'Cân bằng màu hài hòa, tông da và bầu trời chuyển sắc tự nhiên.'
              : (colorCast <= 14
                    ? 'Có sắc thái ngả tông nhẹ tạo chất hoài cổ đặc trưng.'
                    : 'Ám màu khá rõ, có thể cân bằng trắng nhẹ nếu thích tông trung tính.'));

    final surfaceVi = (dustCount == null || dustCount <= 2)
        ? 'Bề mặt phim sạch đẹp, không thấy bụi hay vết xước gây chú ý.'
        : (dustCount <= 8
              ? 'Có vài đốm bụi nhỏ li ti, bình thường với ảnh tráng thủ công.'
              : 'Có một số vết bụi hoặc xước nhẹ trên bề mặt phim sau quét.');

    final originKey = (vision['defectAttribution'] ?? '')
        .toString()
        .trim()
        .toUpperCase();
    const originMap = {
      'CAMERA_EXPOSURE':
          'Nguyên nhân nhiều khả năng đến từ cách đo sáng hoặc tốc độ màn trập.',
      'CAMERA_MECHANICAL':
          'Có thể liên quan đến cơ tốc màn trập hoặc mút chắn sáng trên thân máy.',
      'PHOTOGRAPHER_SHOOTING_ERROR':
          'Liên quan tới khâu đo sáng hoặc lấy nét khi bấm máy.',
      'LAB_CHEMISTRY':
          'Gợi ý kiểm tra bước tráng hóa chất cùng Phòng Lab nếu lặp lại trên nhiều khung.',
      'LAB_SCANNER':
          'Nếu thấy vệt sọc lạ trên nhiều tấm liền nhau, bạn có thể nhắn Lab kiểm tra máy quét.',
      'LAB_SCANNER_DEFECT':
          'Dấu hiệu bụi/vệt sọc ở khâu quét; bạn có thể nhắn tiệm quét lại khung hình này.',
    };

    return ScanQualityReport(
      summaryLabel: summaryLabel,
      sharpnessVi: sharpnessVi,
      exposureVi: exposureVi,
      colorVi: colorVi,
      surfaceVi: surfaceVi,
      visionCritiqueVi:
          _nonEmptyString(vision['visionCritiqueVi']) ??
          'Khung hình đã được phân tích tổng thể về độ nét, ánh sáng, cân bằng màu và bề mặt phim.',
      recommendedActionVi:
          _nonEmptyString(vision['recommendedActionVi']) ??
          'Bạn có thể giữ nguyên chất ảnh phim tự nhiên hoặc tải bản gốc về máy để hậu kỳ nhẹ.',
      originHintVi: originMap[originKey],
      overallScore: _toDoubleOrNull(json['overallQualityScore']),
      analyzedAtLabel: formatDateTimeVi(json['analyzedAt']),
    );
  }
}
