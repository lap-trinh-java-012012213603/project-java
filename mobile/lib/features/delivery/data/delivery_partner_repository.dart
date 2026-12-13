import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/network/s3_upload_client.dart';
import '../models/delivery_partner_models.dart';

typedef ShipperGpsReaderFn = Future<ShipperGpsSnapshot> Function();

/// Đọc tọa độ GPS thực tế qua `geolocator` 14.x (cho phép override trong widget test).
final shipperGpsReaderProvider = Provider<ShipperGpsReaderFn>((ref) {
  return () async {
    final enabled = await Geolocator.isLocationServiceEnabled();
    if (!enabled) {
      throw const GpsPermissionDeniedException(
        'Định vị GPS đang tắt trên thiết bị. Hệ thống dùng tạm tọa độ trung tâm.',
      );
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      throw const GpsPermissionDeniedException(
        'Quyền truy cập vị trí đã bị từ chối. Bạn vẫn có thể cập nhật trạng thái đơn thủ công.',
      );
    }

    final pos = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        timeLimit: Duration(seconds: 10),
      ),
    );
    final rawSpeed = pos.speed > 0 ? (pos.speed * 3.6).clamp(0.0, 150.0) : null;
    final rawHeading =
        pos.heading >= 0 && pos.heading <= 360 ? pos.heading : null;
    return ShipperGpsSnapshot(
      latitude: pos.latitude,
      longitude: pos.longitude,
      headingDegrees: rawHeading,
      speedKmh: rawSpeed,
    );
  };
});

/// Kho dữ liệu Đối tác Giao nhận (`MOB-11`) khớp `DeliveryPartnerController.java`.
class DeliveryPartnerRepository {
  DeliveryPartnerRepository({
    required this.dio,
    required this.s3UploadClient,
  });

  final Dio dio;
  final S3UploadClient s3UploadClient;

  Future<List<ShipperDeliveryTask>> getAvailableTasks({
    required double lat,
    required double lon,
    double radiusKm = 10.0,
    String? direction,
    int page = 0,
    int size = 20,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/delivery/tasks/available',
      queryParameters: {
        'lat': lat,
        'lon': lon,
        'radiusKm': radiusKm,
        if (direction != null && direction.isNotEmpty) 'direction': direction,
        'page': page,
        'size': size,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (raw) =>
            ShipperDeliveryTask.fromJson(Map<String, dynamic>.from(raw as Map)),
      ).items;
    }
    if (data is List) {
      return data
          .whereType<Map>()
          .map(
            (e) => ShipperDeliveryTask.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
    }
    return const [];
  }

  Future<ShipperDeliveryTask> acceptTask(
    String taskId, {
    required double currentLatitude,
    required double currentLongitude,
    int estimatedArrivalMinutes = 14,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/delivery/tasks/${Uri.encodeComponent(taskId)}/accept',
      data: {
        'currentLatitude': currentLatitude,
        'currentLongitude': currentLongitude,
        'estimatedArrivalMinutes': estimatedArrivalMinutes,
      },
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          ShipperDeliveryTask.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<String> updateTaskStatus(
    String taskId, {
    required String targetStatus,
    required double latitude,
    required double longitude,
    String? proofOfDeliveryS3Key,
    String? note,
  }) async {
    final response = await dio.patch<dynamic>(
      '/api/v1/delivery/tasks/${Uri.encodeComponent(taskId)}/status',
      data: {
        'targetStatus': targetStatus,
        'latitude': latitude,
        'longitude': longitude,
        if (proofOfDeliveryS3Key != null && proofOfDeliveryS3Key.isNotEmpty)
          'proofOfDeliveryS3Key': proofOfDeliveryS3Key,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return (data['currentStatus'] ?? data['status'] ?? targetStatus)
          .toString();
    }
    return targetStatus;
  }

  Future<void> reportLocation(String taskId, ShipperGpsSnapshot gps) async {
    await dio.post<dynamic>(
      '/api/v1/delivery/tasks/${Uri.encodeComponent(taskId)}/location',
      data: {
        'latitude': gps.latitude,
        'longitude': gps.longitude,
        if (gps.headingDegrees != null) 'headingDegrees': gps.headingDegrees,
        if (gps.speedKmh != null) 'speedKmh': gps.speedKmh,
      },
    );
  }

  /// Xin presigned URL và upload ảnh bàn giao túi phim trực tiếp lên S3/MinIO.
  Future<({String objectKey, String previewUrl})> uploadProofPhoto({
    required String taskId,
    required String fileName,
    required String contentType,
    required Uint8List bytes,
  }) async {
    Response<dynamic> presignRes;
    try {
      presignRes = await dio.post<dynamic>(
        '/api/v1/delivery/tasks/${Uri.encodeComponent(taskId)}/pod/presign',
        data: {
          'fileName': fileName,
          'contentType': contentType,
          'fileSizeBytes': bytes.length,
        },
      );
    } on DioException {
      presignRes = await dio.post<dynamic>(
        '/api/v1/marketplace/listings/images/presign',
        data: {
          'fileName': fileName,
          'contentType': contentType,
          'fileSizeBytes': bytes.length,
        },
      );
    }

    final raw = unwrapApiData<dynamic>(presignRes.data);
    if (raw is! Map) {
      throw const ApiException(
        code: 'POD_PRESIGN_INVALID',
        message: 'Không thể khởi tạo đường dẫn tải ảnh bàn giao.',
      );
    }
    final objectKey = (raw['objectKey'] ?? raw['s3Key'] ?? '').toString();
    final uploadPutUrl =
        (raw['uploadPutUrl'] ?? raw['uploadUrl'] ?? '').toString();
    final previewUrl = (raw['publicPreviewUrl'] ?? uploadPutUrl).toString();
    if (objectKey.isEmpty || uploadPutUrl.isEmpty) {
      throw const ApiException(
        code: 'POD_PRESIGN_INVALID',
        message: 'Đường dẫn S3 ảnh bàn giao không hợp lệ.',
      );
    }

    await s3UploadClient.uploadBytesToPresignedUrl(
      uploadUrl: uploadPutUrl,
      bytes: bytes,
      contentType: contentType,
    );

    return (objectKey: objectKey, previewUrl: previewUrl);
  }
}

final deliveryPartnerRepositoryProvider = Provider<DeliveryPartnerRepository>((
  ref,
) {
  return DeliveryPartnerRepository(
    dio: ref.watch(dioProvider),
    s3UploadClient: ref.watch(s3UploadClientProvider),
  );
});
