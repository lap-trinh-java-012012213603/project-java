import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../models/notification_models.dart';

class NotificationRepository {
  NotificationRepository({required this.dio});

  final Dio dio;

  Future<NotificationPageData> getMyNotifications({
    bool unreadOnly = false,
    int page = 0,
    int size = 20,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/notifications',
      queryParameters: {
        'unreadOnly': unreadOnly,
        'page': page,
        'size': size,
      },
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          NotificationPageData.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<void> markAsRead(String id) async {
    await dio.patch<dynamic>('/api/v1/notifications/$id/read');
  }

  Future<void> markAllAsRead() async {
    await dio.patch<dynamic>('/api/v1/notifications/read-all');
  }

  Future<void> registerDeviceToken({
    required String devicePlatform,
    required String fcmToken,
  }) async {
    await dio.post<dynamic>(
      '/api/v1/notifications/device-tokens',
      data: {
        'devicePlatform': devicePlatform.trim().toUpperCase(),
        'fcmToken': fcmToken.trim(),
      },
    );
  }

  Future<void> deactivateDeviceToken({required String fcmToken}) async {
    await dio.delete<dynamic>(
      '/api/v1/notifications/device-tokens',
      data: {'fcmToken': fcmToken.trim()},
    );
  }
}

final notificationRepositoryProvider = Provider<NotificationRepository>((ref) {
  return NotificationRepository(dio: ref.watch(dioProvider));
});
