import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mime/mime.dart';

import 'api_envelope.dart';

/// Client upload thẳng lên S3/MinIO bằng Presigned PUT URL.
///
/// Dùng một instance `Dio` hoàn toàn tách biệt — KHÔNG gắn `Authorization`
/// hay `Idempotency-Key` để tránh S3/MinIO từ chối chữ ký presigned.
class S3UploadClient {
  S3UploadClient({Dio? dio})
    : _dio =
          dio ??
          Dio(
            BaseOptions(
              connectTimeout: const Duration(seconds: 30),
              sendTimeout: const Duration(minutes: 2),
              receiveTimeout: const Duration(seconds: 30),
              validateStatus: (status) => status != null && status < 500,
            ),
          );

  final Dio _dio;

  Future<void> uploadBytesToPresignedUrl({
    required String uploadUrl,
    required Uint8List bytes,
    String contentType = 'application/octet-stream',
    ProgressCallback? onSendProgress,
  }) async {
    final response = await _dio.putUri<dynamic>(
      Uri.parse(uploadUrl),
      data: Stream.fromIterable([bytes]),
      onSendProgress: onSendProgress,
      options: Options(
        headers: {
          Headers.contentTypeHeader: contentType,
          Headers.contentLengthHeader: bytes.length,
        },
      ),
    );

    final statusCode = response.statusCode ?? 0;
    if (statusCode < 200 || statusCode >= 300) {
      throw ApiException(
        statusCode: statusCode,
        code: 'S3_UPLOAD_FAILED',
        message: 'Không thể tải tệp ảnh lên. Vui lòng thử lại.',
      );
    }
  }

  Future<void> uploadFileToPresignedUrl({
    required String uploadUrl,
    required File file,
    String? contentType,
    ProgressCallback? onSendProgress,
  }) async {
    final resolvedType =
        contentType ?? lookupMimeType(file.path) ?? 'application/octet-stream';
    final length = await file.length();

    final response = await _dio.putUri<dynamic>(
      Uri.parse(uploadUrl),
      data: file.openRead(),
      onSendProgress: onSendProgress,
      options: Options(
        headers: {
          Headers.contentTypeHeader: resolvedType,
          Headers.contentLengthHeader: length,
        },
      ),
    );

    final statusCode = response.statusCode ?? 0;
    if (statusCode < 200 || statusCode >= 300) {
      throw ApiException(
        statusCode: statusCode,
        code: 'S3_UPLOAD_FAILED',
        message: 'Không thể tải tệp ảnh lên. Vui lòng thử lại.',
      );
    }
  }
}

final s3UploadClientProvider = Provider<S3UploadClient>(
  (ref) => S3UploadClient(),
);
