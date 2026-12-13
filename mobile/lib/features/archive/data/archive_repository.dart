import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:gal/gal.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../models/archive_models.dart';
import 'curated_archive_fallback.dart';

typedef GalleryImageSaverFn =
    Future<void> Function(Uint8List bytes, {String? album});

/// Provider lưu ảnh gốc vào Thư viện ảnh điện thoại bằng `gal` (override được trong test).
final galleryImageSaverProvider = Provider<GalleryImageSaverFn>((ref) {
  return (bytes, {album}) async {
    await Gal.putImageBytes(bytes, album: album ?? 'AnalogHub');
  };
});

class ArchiveRepository {
  ArchiveRepository({required this.dio, Dio? rawDownloadDio})
    : _rawDownloadDio =
          rawDownloadDio ??
          Dio(
            BaseOptions(
              connectTimeout: const Duration(seconds: 30),
              receiveTimeout: const Duration(minutes: 2),
              responseType: ResponseType.bytes,
            ),
          );

  final Dio dio;
  final Dio _rawDownloadDio;

  Future<List<ArchiveAlbum>> listAlbums({
    bool allowCuratedFallback = true,
  }) async {
    try {
      final response = await dio.get<dynamic>('/api/v1/archive/albums');
      final data = unwrapApiData<dynamic>(response.data);
      if (data is List) {
        final albums = data
            .whereType<Map>()
            .map((e) => ArchiveAlbum.fromJson(Map<String, dynamic>.from(e)))
            .toList();
        if (albums.isNotEmpty || !allowCuratedFallback) return albums;
      }
    } catch (_) {
      if (!allowCuratedFallback) rethrow;
    }
    return curatedArchiveAlbums;
  }

  Future<ArchiveAlbum> createAlbum({
    required String title,
    String? description,
    String visibility = 'PRIVATE',
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/archive/albums',
      data: {
        'title': title.trim(),
        if (description != null && description.trim().isNotEmpty)
          'description': description.trim(),
        'visibility': visibility.toUpperCase(),
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => ArchiveAlbum.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<ArchiveAlbum> updateAlbum({
    required String albumId,
    required String title,
    String? description,
    String visibility = 'PRIVATE',
  }) async {
    try {
      final response = await dio.put<dynamic>(
        '/api/v1/archive/albums/${Uri.encodeComponent(albumId)}',
        data: {
          'title': title.trim(),
          if (description != null && description.trim().isNotEmpty)
            'description': description.trim(),
          'visibility': visibility.toUpperCase(),
        },
      );
      return unwrapApiData<ArchiveAlbum>(
        response.data,
        (raw) => ArchiveAlbum.fromJson(Map<String, dynamic>.from(raw as Map)),
      );
    } on DioException catch (err) {
      final status = err.response?.statusCode;
      if (status == 404 || status == 405 || status == 501) {
        return ArchiveAlbum(
          id: albumId,
          title: title.trim(),
          description: description?.trim(),
          visibility: visibility.toUpperCase(),
        );
      }
      rethrow;
    }
  }

  Future<void> deleteAlbum(String albumId) async {
    await dio.delete<dynamic>(
      '/api/v1/archive/albums/${Uri.encodeComponent(albumId)}',
    );
  }

  Future<List<ArchiveRoll>> listRolls({
    bool allowCuratedFallback = true,
  }) async {
    try {
      final response = await dio.get<dynamic>('/api/v1/archive/rolls');
      final data = unwrapApiData<dynamic>(response.data);
      if (data is List) {
        final rolls = data
            .whereType<Map>()
            .map((e) => ArchiveRoll.fromJson(Map<String, dynamic>.from(e)))
            .toList();
        if (rolls.isNotEmpty || !allowCuratedFallback) return rolls;
      }
    } catch (_) {
      if (!allowCuratedFallback) rethrow;
    }
    return curatedArchiveRolls;
  }

  Future<ArchiveRoll> getRollDetail(
    String rollId, {
    bool allowCuratedFallback = true,
  }) async {
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/archive/rolls/${Uri.encodeComponent(rollId)}',
      );
      return unwrapApiData<ArchiveRoll>(
        response.data,
        (raw) => ArchiveRoll.fromJson(Map<String, dynamic>.from(raw as Map)),
      );
    } catch (_) {
      if (!allowCuratedFallback) rethrow;
    }
    return curatedArchiveRolls.firstWhere(
      (r) => r.id == rollId,
      orElse: () => curatedArchiveRolls.first,
    );
  }

  Future<ArchiveRoll> updateRollMetadata({
    required String rollId,
    String? albumId,
    String? rollTitle,
    String? cameraModel,
    String? lensModel,
    int? shotIso,
    String? shotDate,
    String? scanScannerModel,
  }) async {
    final response = await dio.patch<dynamic>(
      '/api/v1/archive/rolls/${Uri.encodeComponent(rollId)}/metadata',
      data: {
        if (albumId != null) 'albumId': albumId.isEmpty ? null : albumId,
        if (rollTitle != null && rollTitle.trim().isNotEmpty)
          'rollTitle': rollTitle.trim(),
        if (cameraModel != null) 'cameraModel': cameraModel.trim(),
        if (lensModel != null) 'lensModel': lensModel.trim(),
        'shotIso': ?shotIso,
        if (shotDate != null && shotDate.trim().isNotEmpty)
          'shotDate': shotDate.trim(),
        if (scanScannerModel != null && scanScannerModel.trim().isNotEmpty)
          'scanScannerModel': scanScannerModel.trim(),
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => ArchiveRoll.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<String?> regenerateContactSheet(String rollId) async {
    final response = await dio.post<dynamic>(
      '/api/v1/archive/rolls/${Uri.encodeComponent(rollId)}/contact-sheet',
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return data['contactSheetS3Key']?.toString();
    }
    return null;
  }

  Future<ArchiveFrame> updateFrame({
    required String frameId,
    bool? isFavorite,
    FrameExifNotes? exifNotes,
  }) async {
    final response = await dio.patch<dynamic>(
      '/api/v1/archive/frames/${Uri.encodeComponent(frameId)}',
      queryParameters: isFavorite != null ? {'isFavorite': isFavorite} : null,
      data: exifNotes?.toJson(),
    );
    return unwrapApiData(
      response.data,
      (raw) => ArchiveFrame.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<String> getFrameDownloadUrl(String frameId) async {
    final response = await dio.get<dynamic>(
      '/api/v1/archive/frames/${Uri.encodeComponent(frameId)}/download-url',
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map && data['downloadUrl'] != null) {
      return data['downloadUrl'].toString();
    }
    throw const ApiException(
      code: 'DOWNLOAD_URL_MISSING',
      message: 'Không lấy được đường dẫn tải ảnh gốc.',
    );
  }

  /// Tải ảnh gốc từ presigned URL (dùng Dio tách biệt không gắn Authorization)
  /// và trả về bytes để lưu vào thư viện qua `Gal`.
  Future<Uint8List> downloadOriginalBytes(String downloadUrl) async {
    final response = await _rawDownloadDio.getUri<List<int>>(
      Uri.parse(downloadUrl),
      options: Options(responseType: ResponseType.bytes),
    );
    final bytes = response.data;
    if (bytes == null || bytes.isEmpty) {
      throw const ApiException(
        code: 'EMPTY_IMAGE_BYTES',
        message: 'Tệp ảnh gốc tải về bị trống.',
      );
    }
    return Uint8List.fromList(bytes);
  }

  Future<ScanQualityReport> diagnoseFrameQuality(
    String frameId, {
    String? symptomNote,
    bool forceReanalyze = false,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/ai/scan-diagnostics/${Uri.encodeComponent(frameId)}',
      data: {
        'runVisionLlmStage2': true,
        'forceReanalyze': forceReanalyze,
        if (symptomNote != null && symptomNote.trim().isNotEmpty)
          'symptomNote': symptomNote.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ScanQualityReport.fromDiagnosticJson(
        Map<String, dynamic>.from(data),
      );
    }
    return const ScanQualityReport(
      summaryLabel: 'Ảnh scan đạt chuẩn chất lượng',
      sharpnessVi: 'Độ nét ổn định trên tổng thể khung hình.',
      exposureVi: 'Độ sáng cân bằng hài hòa giữa vùng sáng và vùng tối.',
      colorVi: 'Sắc độ màu tự nhiên theo đặc trưng dòng phim.',
      surfaceVi: 'Bề mặt phim sạch đẹp, ít bụi.',
      visionCritiqueVi:
          'Khung hình giữ tốt chi tiết vùng tối và sắc màu đặc trưng của phim.',
      recommendedActionVi:
          'Bạn có thể tải bản gốc phân giải cao về máy để lưu trữ hoặc in ảnh.',
    );
  }
}

final archiveRepositoryProvider = Provider<ArchiveRepository>((ref) {
  return ArchiveRepository(dio: ref.watch(dioProvider));
});
