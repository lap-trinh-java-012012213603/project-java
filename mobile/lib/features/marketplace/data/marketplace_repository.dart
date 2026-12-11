import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_envelope.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/network/s3_upload_client.dart';
import '../models/marketplace_models.dart';

/// Kho dữ liệu Chợ máy ảnh C2C (`MOB-07`): tìm kiếm, chi tiết, đăng/sửa tin kèm ảnh S3,
/// thương lượng trả giá/đổi máy, ước tính phí giao hàng và tạo đơn bảo vệ Escrow 72h.
class MarketplaceRepository {
  MarketplaceRepository({required this.dio, required this.s3UploadClient});

  final Dio dio;
  final S3UploadClient s3UploadClient;

  Future<ApiPage<ListingSummary>> searchListings(
    ListingSearchFilter filter, {
    int page = 0,
    int size = 12,
  }) async {
    final queryParams = <String, dynamic>{
      if (filter.query.trim().isNotEmpty) 'q': filter.query.trim(),
      if (filter.category != null && filter.category!.isNotEmpty)
        'category': filter.category,
      if (filter.conditionGrade != null && filter.conditionGrade!.isNotEmpty)
        'conditionGrades': [filter.conditionGrade],
      if (filter.minPriceVnd != null) 'minPriceVnd': filter.minPriceVnd!.round(),
      if (filter.maxPriceVnd != null) 'maxPriceVnd': filter.maxPriceVnd!.round(),
      if (filter.allowSwapOnly) 'allowSwap': true,
      if (filter.provinceCode != null && filter.provinceCode!.isNotEmpty)
        'provinceCode': filter.provinceCode,
      'sortBy': filter.sortBy.wireValue,
      'page': page,
      'size': size,
    };

    final response = await dio.get<dynamic>(
      '/api/v1/search/listings',
      queryParameters: queryParams,
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (raw) => ListingSummary.fromJson(Map<String, dynamic>.from(raw as Map)),
      );
    }
    if (data is List) {
      final items = data
          .whereType<Map>()
          .map((e) => ListingSummary.fromJson(Map<String, dynamic>.from(e)))
          .toList();
      return ApiPage<ListingSummary>(
        items: items,
        page: page,
        size: size,
        totalElements: items.length,
        totalPages: items.isEmpty ? 0 : 1,
        hasNext: false,
        hasPrevious: page > 0,
      );
    }
    return const ApiPage<ListingSummary>(
      items: [],
      page: 0,
      size: 12,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    );
  }

  Future<ListingDetail> getListingDetail(String slugOrId) async {
    final response = await dio.get<dynamic>(
      '/api/v1/marketplace/listings/${Uri.encodeComponent(slugOrId)}',
    );
    return unwrapApiData(
      response.data,
      (raw) => ListingDetail.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<ApiPage<ListingSummary>> getMyListings({
    int page = 0,
    int size = 20,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/marketplace/listings/me',
      queryParameters: {'page': page, 'size': size},
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (raw) => ListingSummary.fromJson(Map<String, dynamic>.from(raw as Map)),
      );
    }
    if (data is List) {
      final items = data
          .whereType<Map>()
          .map((e) => ListingSummary.fromJson(Map<String, dynamic>.from(e)))
          .toList();
      return ApiPage<ListingSummary>(
        items: items,
        page: page,
        size: size,
        totalElements: items.length,
        totalPages: items.isEmpty ? 0 : 1,
        hasNext: false,
        hasPrevious: page > 0,
      );
    }
    return const ApiPage<ListingSummary>(
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    );
  }

  /// Xin Presigned PUT URL và đẩy bytes ảnh trực tiếp lên S3/MinIO qua [S3UploadClient]
  /// (không gắn header Authorization / Idempotency-Key).
  Future<UploadedListingPhoto> uploadListingPhoto({
    required String fileName,
    required String contentType,
    required Uint8List bytes,
  }) async {
    final presignRes = await dio.post<dynamic>(
      '/api/v1/marketplace/listings/images/presign',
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
        message: 'Không thể khởi tạo đường dẫn tải ảnh thiết bị.',
      );
    }
    final objectKey = (raw['objectKey'] ?? raw['s3Key'] ?? '').toString();
    final uploadPutUrl =
        (raw['uploadPutUrl'] ?? raw['uploadUrl'] ?? '').toString();
    final previewUrl =
        (raw['publicPreviewUrl'] ?? uploadPutUrl).toString();
    if (objectKey.isEmpty || uploadPutUrl.isEmpty) {
      throw const ApiException(
        code: 'PRESIGN_INVALID',
        message: 'Đường dẫn tải ảnh S3 không hợp lệ.',
      );
    }

    await s3UploadClient.uploadBytesToPresignedUrl(
      uploadUrl: uploadPutUrl,
      bytes: bytes,
      contentType: contentType,
    );
    return UploadedListingPhoto(objectKey: objectKey, previewUrl: previewUrl);
  }

  Future<ListingDetail> createListing(UpsertListingPayload payload) async {
    final response = await dio.post<dynamic>(
      '/api/v1/marketplace/listings',
      data: payload.toCreateJson(),
    );
    return unwrapApiData(
      response.data,
      (raw) => ListingDetail.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<void> updateListing(
    String listingId,
    UpsertListingPayload payload,
  ) async {
    await dio.put<dynamic>(
      '/api/v1/marketplace/listings/${Uri.encodeComponent(listingId)}',
      data: payload.toUpdateJson(),
    );
  }

  Future<void> deleteListing(String listingId) async {
    await dio.delete<dynamic>(
      '/api/v1/marketplace/listings/${Uri.encodeComponent(listingId)}',
    );
  }

  Future<OfferCreatedResult> submitOffer(
    String listingId,
    CreateOfferPayload payload,
  ) async {
    final response = await dio.post<dynamic>(
      '/api/v1/marketplace/listings/${Uri.encodeComponent(listingId)}/offers',
      data: payload.toJson(),
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          OfferCreatedResult.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<List<OfferSummaryItem>> getListingOffers(
    String listingId, {
    String? status,
  }) async {
    final response = await dio.get<dynamic>(
      '/api/v1/marketplace/listings/${Uri.encodeComponent(listingId)}/offers',
      queryParameters: {
        if (status != null && status.isNotEmpty) 'status': status,
        'page': 0,
        'size': 20,
      },
    );
    final data = unwrapApiData<dynamic>(response.data);
    if (data is Map) {
      return ApiPage.fromJson(
        Map<String, dynamic>.from(data),
        (raw) =>
            OfferSummaryItem.fromJson(Map<String, dynamic>.from(raw as Map)),
      ).items;
    }
    if (data is List) {
      return data
          .whereType<Map>()
          .map((e) => OfferSummaryItem.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return const [];
  }

  Future<void> respondToOffer(
    String offerId, {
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

  Future<ShippingFeeQuote> estimateShippingFee({
    String? sellerProvinceCode,
    String? buyerProvinceCode,
    required MarketDeliveryProvider provider,
  }) async {
    final fallback = ShippingFeeQuote.deterministic(
      sellerProvinceCode: sellerProvinceCode,
      buyerProvinceCode: buyerProvinceCode,
      provider: provider,
    );
    try {
      final response = await dio.get<dynamic>(
        '/api/v1/delivery/estimate',
        queryParameters: {
          if (sellerProvinceCode != null && sellerProvinceCode.isNotEmpty)
            'sellerProvinceCode': sellerProvinceCode,
          if (buyerProvinceCode != null && buyerProvinceCode.isNotEmpty)
            'buyerProvinceCode': buyerProvinceCode,
          'provider': provider.wireValue,
        },
      );
      final data = unwrapApiData<dynamic>(response.data);
      if (data is Map) {
        return ShippingFeeQuote.fromJson(
          Map<String, dynamic>.from(data),
          fallbackProvider: provider,
          fallbackInterProvince: fallback.isInterProvince,
        );
      }
      return fallback;
    } catch (_) {
      return fallback;
    }
  }

  Future<MarketOrderCreated> createMarketOrder({
    required String listingId,
    required String shippingAddressId,
    required MarketDeliveryProvider deliveryProvider,
    String? acceptedOfferId,
    String? buyerNote,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/marketplace/orders',
      data: {
        'listingId': listingId,
        if (acceptedOfferId != null && acceptedOfferId.isNotEmpty)
          'acceptedOfferId': acceptedOfferId,
        'shippingAddressId': shippingAddressId,
        'deliveryProvider': deliveryProvider.wireValue,
        if (buyerNote != null && buyerNote.trim().isNotEmpty)
          'buyerNote': buyerNote.trim(),
      },
    );
    return unwrapApiData(
      response.data,
      (raw) =>
          MarketOrderCreated.fromJson(Map<String, dynamic>.from(raw as Map)),
    );
  }

  Future<void> reportListing({
    required String listingId,
    required String reasonCode,
    required String details,
  }) async {
    await dio.post<dynamic>(
      '/api/v1/community/reports',
      data: {
        'targetType': 'MARKETPLACE_LISTING',
        'targetId': listingId,
        'reasonCode': reasonCode,
        'details': details.trim(),
      },
    );
  }

  Future<String?> openListingConversation({
    required String listingId,
    required String sellerUserId,
    required String listingTitle,
    String? initialMessage,
  }) async {
    final response = await dio.post<dynamic>(
      '/api/v1/conversations',
      data: {
        'contextType': 'MARKET_LISTING',
        'contextReferenceId': listingId,
        'recipientUserId': sellerUserId,
        'contextTitleSnapshot': listingTitle,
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
}

final marketplaceRepositoryProvider = Provider<MarketplaceRepository>((ref) {
  return MarketplaceRepository(
    dio: ref.watch(dioProvider),
    s3UploadClient: ref.watch(s3UploadClientProvider),
  );
});
