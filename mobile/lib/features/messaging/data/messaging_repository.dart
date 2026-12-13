import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/network/s3_upload_client.dart';
import '../../../core/realtime/stomp_client_manager.dart';
import '../models/messaging_models.dart';

/// Kho dữ liệu Nhắn tin & Đàm phán giao lưu STOMP (`MOB-08`):
/// Hộp thư hội thoại, tải lịch sử cursor pagination, đánh dấu đã đọc,
/// presign ảnh đính kèm `BE-05`, gửi STOMP `/app/chat.send` và phản hồi `OFFER_CARD`.
class MessagingRepository {
  MessagingRepository({
    required this.dio,
    required this.s3UploadClient,
    required this.stompManager,
    Uuid? uuid,
  }) : _uuid = uuid ?? const Uuid();

  final Dio dio;
  final S3UploadClient s3UploadClient;
  final StompClientManager stompManager;
  final Uuid _uuid;

  Future<ConversationInboxResult> getMyConversations({
    String? contextType,
    bool unreadOnly = false,
    int page = 0,
    int size = 30,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/conversations',
      queryParameters: {
        if (contextType != null && contextType.isNotEmpty)
          'contextType': contextType,
        'unreadOnly': unreadOnly,
        'page': page,
        'size': size,
      },
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          ConversationInboxResult.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<String?> openOrGetConversation({
    required String contextType,
    required String contextReferenceId,
    required String recipientUserId,
    String? contextTitleSnapshot,
    String? initialMessage,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/conversations',
      data: {
        'contextType': contextType,
        'contextReferenceId': contextReferenceId,
        'recipientUserId': recipientUserId,
        if (contextTitleSnapshot != null &&
            contextTitleSnapshot.trim().isNotEmpty)
          'contextTitleSnapshot': contextTitleSnapshot.trim(),
        if (initialMessage != null && initialMessage.trim().isNotEmpty)
          'initialMessage': initialMessage.trim(),
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return (data['conversationId'] ?? data['id'])?.toString();
    }
    return null;
  }

  Future<CursorMessagesResult> getConversationMessages(
    String conversationId, {
    String? beforeCursor,
    int limit = 40,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/conversations/${Uri.encodeComponent(conversationId)}/messages',
      queryParameters: {
        if (beforeCursor != null && beforeCursor.isNotEmpty)
          'beforeCursor': beforeCursor,
        'limit': limit,
      },
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          CursorMessagesResult.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<void> markConversationRead(String conversationId) async {
    await dio.patch<dynamic>(
      '/api/v1/conversations/${Uri.encodeComponent(conversationId)}/read',
    );
  }

  /// Xin Presigned PUT URL từ `POST /api/v1/conversations/{id}/attachments/presign` (`BE-05`)
  /// và tải thẳng bytes ảnh lên S3/MinIO qua [S3UploadClient].
  Future<UploadedChatAttachment> uploadChatAttachment({
    required String conversationId,
    required String fileName,
    required String contentType,
    required Uint8List bytes,
  }) async {
    if (bytes.length > 10 * 1024 * 1024) {
      throw const ApiException(
        code: 'ATTACHMENT_TOO_LARGE',
        message: 'Ảnh đính kèm trong trò chuyện không được vượt quá 10 MB.',
      );
    }

    final presignRes = await dio.post<dynamic>(
      '/api/v1/conversations/${Uri.encodeComponent(conversationId)}/attachments/presign',
      data: {
        'fileName': fileName,
        'contentType': contentType,
        'fileSizeBytes': bytes.length,
      },
    );
    final raw = unwrapApiData<dynamic>(presignRes.data);
    if (raw is! Map) {
      throw const ApiException(
        code: 'PRESIGN_INVALID',
        message: 'Không thể khởi tạo đường dẫn tải ảnh đính kèm.',
      );
    }

    final s3Key = (raw['s3Key'] ?? raw['objectKey'] ?? '').toString();
    final uploadUrl =
        (raw['uploadUrl'] ?? raw['uploadPutUrl'] ?? '').toString();
    final previewUrl = (raw['publicPreviewUrl'] ?? uploadUrl).toString();
    if (s3Key.isEmpty || uploadUrl.isEmpty) {
      throw const ApiException(
        code: 'PRESIGN_INVALID',
        message: 'Đường dẫn presign ảnh trò chuyện không hợp lệ.',
      );
    }

    await s3UploadClient.uploadBytesToPresignedUrl(
      uploadUrl: uploadUrl,
      bytes: bytes,
      contentType: contentType,
    );

    return UploadedChatAttachment(s3Key: s3Key, previewUrl: previewUrl);
  }

  /// Gửi tin nhắn văn bản qua STOMP `/app/chat.send` kèm `clientMessageId` UUIDv7 để chống trùng.
  ({String clientMessageId, bool published}) sendTextViaStomp({
    required String conversationId,
    required String content,
  }) {
    final clientMessageId = _uuid.v7();
    final published = stompManager.publish(StompTopics.appChatSend, {
      'clientMessageId': clientMessageId,
      'conversationId': conversationId,
      'messageType': 'TEXT',
      'content': content.trim(),
    });
    return (clientMessageId: clientMessageId, published: published);
  }

  /// Gửi tin nhắn ảnh (`ChatMessageType.IMAGE`) qua STOMP `/app/chat.send`
  /// khớp `SendChatMessagePayload.attachmentS3Keys` ở Backend.
  ({String clientMessageId, bool published}) sendImageViaStomp({
    required String conversationId,
    required String s3Key,
    required String previewUrl,
    String? caption,
  }) {
    final clientMessageId = _uuid.v7();
    final textContent =
        (caption != null && caption.trim().isNotEmpty)
            ? caption.trim()
            : previewUrl;
    final published = stompManager.publish(StompTopics.appChatSend, {
      'clientMessageId': clientMessageId,
      'conversationId': conversationId,
      'messageType': 'IMAGE',
      'content': textContent,
      'attachmentS3Keys': [s3Key],
    });
    return (clientMessageId: clientMessageId, published: published);
  }

  /// Phản hồi trực tiếp trên thẻ `OFFER_CARD` (`ACCEPT` / `COUNTER` / `REJECT`).
  Future<void> respondToOfferCard({
    required String offerId,
    required String action,
    num? counterAmountVnd,
    String? responseNote,
  }) async {
    await dio.patch<dynamic>(
      '/api/v1/marketplace/offers/${Uri.encodeComponent(offerId)}',
      data: {
        'action': action,
        if (counterAmountVnd != null)
          'counterAmountVnd': counterAmountVnd.round(),
        if (responseNote != null && responseNote.trim().isNotEmpty)
          'responseNote': responseNote.trim(),
      },
    );
  }
}

final messagingRepositoryProvider = Provider<MessagingRepository>((ref) {
  return MessagingRepository(
    dio: ref.watch(dioProvider),
    s3UploadClient: ref.watch(s3UploadClientProvider),
    stompManager: ref.watch(stompClientManagerProvider),
  );
});
