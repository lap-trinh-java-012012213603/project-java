import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/network/s3_upload_client.dart';
import '../models/orders_wallet_formatters.dart';
import '../models/orders_wallet_models.dart';

/// Kho dữ liệu tập trung cho Đơn Lab, Đơn Chợ C2C, Giao nhận, Thanh toán VNPay,
/// Khiếu nại, Đánh giá và Ví AnalogHub.
class OrdersWalletRepository {
  OrdersWalletRepository({required this.dio, required this.s3UploadClient});

  final Dio dio;
  final S3UploadClient s3UploadClient;

  // --- Đơn tráng & quét phim (Lab Orders) ---

  Future<List<LabOrder>> getMyLabOrders() async {
    final response = await dio.get<dynamic>('/api/v1/bookings/orders/me');
    final data = unwrapApiData<dynamic>(response.data);
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => LabOrder.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    if (data is Map) {
      final page = ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (raw) => LabOrder.fromJson(Map<String, dynamic>.from(raw as Map)),
      );
      return page.items;
    }
    return const [];
  }

  Future<LabOrder> getLabOrder(String orderId) async {
    final response = await dio.get<dynamic>(
      '/api/v1/bookings/orders/${Uri.encodeComponent(orderId)}',
    );
    return unwrapApiData(
      response.data,
      (raw) => LabOrder.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<LabOrder> cancelLabOrder(String orderId, String reason) async {
    final response = await dio.post<dynamic>(
      '/api/v1/bookings/orders/${Uri.encodeComponent(orderId)}/cancel',
      data: {'reason': reason.trim()},
    );
    return unwrapApiData(
      response.data,
      (raw) => LabOrder.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<LabBasicInfo?> getLabBasicInfo(String labId) async {
    if (labId.trim().isEmpty) return null;
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/labs/${Uri.encodeComponent(labId)}',
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map) {
        return LabBasicInfo.fromDetailJson(Map<String, dynamic>.from(data));
      }
    } catch (_) {
      // Không chặn màn đơn hàng nếu lookup metadata Lab tạm thời lỗi.
    }
    return null;
  }

  Future<void> submitLabReview({
    required String labId,
    required String orderId,
    required int rating,
    required String comment,
  }) async {
    try {
      await dio.post<dynamic>(
        '/api/v1/labs/${Uri.encodeComponent(labId)}/reviews',
        data: {
          'orderId': orderId,
          'rating': rating,
          'comment': comment.trim(),
        },
      );
    } on DioException catch (error) {
      final status = error.response?.statusCode;
      if (status == 404 || status == 405) {
        throw const ApiException(
          code: 'FEATURE_PENDING_BACKEND',
          statusCode: 404,
          message:
              'Tính năng gửi đánh giá Phòng Lab đang được đồng bộ từ máy chủ.',
        );
      }
      rethrow;
    }
  }

  // --- Theo dõi vận đơn giao nhận ---

  Future<DeliveryTaskDetail> getDeliveryTask(String taskId) async {
    final response = await dio.get<dynamic>(
      '/api/v1/delivery/tasks/${Uri.encodeComponent(taskId)}',
    );
    return unwrapApiData(
      response.data,
      (raw) => DeliveryTaskDetail.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  // --- Thanh toán & VNPay ---

  Future<CheckoutResult> createCheckout({
    required String paymentPurpose,
    required String referenceId,
    required String referenceCode,
    required String payeeUserId,
    required num amountVnd,
    required String gatewayProvider,
    String? bankCode,
    String? returnUrlOverride,
    String locale = 'vn',
  }) async {
    final body = <String, dynamic>{
      'paymentPurpose': paymentPurpose,
      'referenceId': referenceId,
      'referenceCode': referenceCode,
      'payeeUserId': payeeUserId,
      'amountVnd': amountVnd,
      'gatewayProvider': gatewayProvider,
      'locale': locale,
      if (bankCode != null && bankCode.trim().isNotEmpty)
        'bankCode': bankCode.trim(),
      if (returnUrlOverride != null && returnUrlOverride.trim().isNotEmpty)
        'returnUrlOverride': returnUrlOverride.trim(),
    };

    final Response<dynamic> response;
    try {
      response = await dio.post<dynamic>(
        '/api/v1/payments/checkout-url',
        data: body,
      );
    } on DioException catch (error) {
      if (paymentPurpose == 'WALLET_TOPUP' &&
          error.response?.statusCode == 400) {
        final rawText = error.response?.data?.toString() ?? '';
        if (rawText.contains('PaymentPurpose') ||
            rawText.contains('WALLET_TOPUP')) {
          throw const ApiException(
            code: 'WALLET_TOPUP_PENDING_BACKEND',
            statusCode: 400,
            message:
                'Tính năng nạp tiền ví qua VNPay đang chờ cập nhật máy chủ (BE-05).',
          );
        }
      }
      rethrow;
    }
    return unwrapApiData<CheckoutResult>(
      response.data,
      (raw) => CheckoutResult.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<Map<String, dynamic>> confirmVnpayIpn(
    Map<String, String> vnpParams,
  ) async {
    final response = await dio.get<dynamic>(
      '/api/v1/webhooks/payment/vnpay-ipn',
      queryParameters: vnpParams,
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return Map<String, dynamic>.from(data);
    }
    return const {'RspCode': '99', 'Message': 'Unknown response'};
  }

  Future<TransactionStatus> getTransactionStatus(String txnCode) async {
    final response = await dio.get<dynamic>(
      '/api/v1/payments/transactions/${Uri.encodeComponent(txnCode)}',
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          TransactionStatus.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  // --- Đơn hàng Chợ C2C (Buyer & Seller) ---

  Future<ApiPage<MarketOrderSummary>> getMyMarketOrders({
    required MarketOrderRole role,
    String? status,
    int page = 0,
    int size = 20,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/marketplace/orders/me',
      queryParameters: {
        'role': role.wireValue,
        if (status != null && status.isNotEmpty) 'status': status,
        'page': page,
        'size': size,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (item) =>
            MarketOrderSummary.fromJson(Map<String, dynamic>.from(item as Map)),
      );
    }
    return const ApiPage(
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    );
  }

  Future<MarketOrderDetail> getMarketOrderDetail(String orderId) async {
    final response = await dio.get<dynamic>(
      '/api/v1/marketplace/orders/${Uri.encodeComponent(orderId)}',
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          MarketOrderDetail.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<void> confirmMarketOrderReceived(
    String orderId, {
    String? inspectionNote,
  }) async {
    final trimmed = inspectionNote?.trim();
    await dio.post<dynamic>(
      '/api/v1/marketplace/orders/${Uri.encodeComponent(orderId)}/confirm-received',
      data: {
        'inspectionNote': (trimmed != null && trimmed.isNotEmpty)
            ? trimmed
            : 'Đã kiểm tra máy ổn định, đúng mô tả',
      },
    );
  }

  Future<void> createSellerReview(
    String orderId, {
    required int rating,
    required bool itemAsDescribed,
    required String comment,
  }) async {
    await dio.post<dynamic>(
      '/api/v1/marketplace/orders/${Uri.encodeComponent(orderId)}/reviews',
      data: {
        'rating': rating,
        'itemAsDescribed': itemAsDescribed,
        'comment': comment.trim(),
      },
    );
  }

  /// Tải ảnh đóng gói lên S3 qua `/api/v1/marketplace/listings/images/presign`
  /// dùng [S3UploadClient] không gắn header auth/idempotency.
  Future<String> uploadPackagingPhoto({
    required String fileName,
    required String contentType,
    required Uint8List bytes,
  }) async {
    final presignResponse = await dio.post<dynamic>(
      '/api/v1/marketplace/listings/images/presign',
      data: {
        'fileName': fileName,
        'contentType': contentType,
        'fileSizeBytes': bytes.length,
      },
    );
    final raw = unwrapApiData<dynamic>(presignResponse.data);
    if (raw is! Map) {
      throw const ApiException(
        code: 'PRESIGN_INVALID',
        message: 'Không thể khởi tạo đường dẫn tải ảnh đóng gói.',
      );
    }
    final objectKey = (raw['objectKey'] ?? '').toString();
    final uploadPutUrl = (raw['uploadPutUrl'] ?? '').toString();
    if (objectKey.isEmpty || uploadPutUrl.isEmpty) {
      throw const ApiException(
        code: 'PRESIGN_INVALID',
        message: 'Đường dẫn tải ảnh đóng gói không hợp lệ.',
      );
    }

    await s3UploadClient.uploadBytesToPresignedUrl(
      uploadUrl: uploadPutUrl,
      bytes: bytes,
      contentType: contentType,
    );
    return objectKey;
  }

  Future<void> shipMarketOrder(
    String orderId, {
    required String pickupAddressId,
    required List<String> packagingVideoOrPhotoKeys,
    String? sellerPickupNote,
  }) async {
    final note = sellerPickupNote?.trim();
    await dio.post<dynamic>(
      '/api/v1/marketplace/orders/${Uri.encodeComponent(orderId)}/ship',
      data: {
        'pickupAddressId': pickupAddressId,
        'packagingVideoOrPhotoKeys': packagingVideoOrPhotoKeys,
        if (note != null && note.isNotEmpty) 'sellerPickupNote': note,
      },
    );
  }

  // --- Khiếu nại & Nhắn tin theo ngữ cảnh đơn ---

  Future<String?> openDispute({
    required String disputeType,
    required String referenceOrderId,
    required String reasonCategory,
    required String claimDescription,
    required num requestedRefundAmountVnd,
    List<String>? initialEvidenceS3Keys,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/disputes',
      data: {
        'disputeType': disputeType,
        'referenceOrderId': referenceOrderId,
        'reasonCategory': reasonCategory,
        'claimDescription': claimDescription.trim(),
        'requestedRefundAmountVnd': requestedRefundAmountVnd,
        if (initialEvidenceS3Keys != null && initialEvidenceS3Keys.isNotEmpty)
          'initialEvidenceS3Keys': initialEvidenceS3Keys,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return (data['id'] ?? data['disputeId'])?.toString();
    }
    return null;
  }

  Future<String?> openOrderConversation({
    required String contextType,
    required String contextReferenceId,
    required String recipientUserId,
    required String contextTitleSnapshot,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/conversations',
      data: {
        'contextType': contextType,
        'contextReferenceId': contextReferenceId,
        'recipientUserId': recipientUserId,
        'contextTitleSnapshot': contextTitleSnapshot,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return (data['id'] ?? data['conversationId'])?.toString();
    }
    return null;
  }

  // --- Ví AnalogHub & Lệnh rút tiền ---

  Future<WalletSummary> getMyWallet() async {
    final response = await dio.get<dynamic>('/api/v1/wallets/me');
    return unwrapApiData(
      response.data,
      (raw) => WalletSummary.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<ApiPage<WalletLedgerEntry>> getMyWalletLedger({
    String? entryDirection,
    int page = 0,
    int size = 20,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/wallets/me/ledger',
      queryParameters: {
        if (entryDirection != null && entryDirection.isNotEmpty)
          'entryDirection': entryDirection,
        'page': page,
        'size': size,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (item) =>
            WalletLedgerEntry.fromJson(Map<String, dynamic>.from(item as Map)),
      );
    }
    return const ApiPage(
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    );
  }

  Future<ApiPage<PayoutItem>> getMyPayouts({
    String? status,
    int page = 0,
    int size = 20,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/payouts/me',
      queryParameters: {
        if (status != null && status.isNotEmpty) 'status': status,
        'page': page,
        'size': size,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (item) => PayoutItem.fromJson(Map<String, dynamic>.from(item as Map)),
      );
    }
    return const ApiPage(
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    );
  }

  Future<PayoutItem> requestPayout({
    required num amountVnd,
    required String bankCode,
    required String bankAccountNo,
    required String bankAccountName,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/payouts',
      data: {
        'amountVnd': amountVnd,
        'bankCode': bankCode.trim().toUpperCase(),
        'bankAccountNo': bankAccountNo.replaceAll(RegExp(r'\s+'), ''),
        'bankAccountName': normalizeBankAccountName(bankAccountName),
      },
    );
    return unwrapApiData(
      response.data,
      (raw) => PayoutItem.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }
}

final ordersWalletRepositoryProvider = Provider<OrdersWalletRepository>((ref) {
  return OrdersWalletRepository(
    dio: ref.watch(dioProvider),
    s3UploadClient: ref.watch(s3UploadClientProvider),
  );
});
