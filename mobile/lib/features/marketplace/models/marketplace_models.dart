import '../../../core/utils/formatters.dart';
import '../../../core/utils/vn_locations.dart';

/// Các tùy chọn sắp xếp danh sách thiết bị trên Chợ C2C.
enum ListingSortOption {
  newest('NEWEST', 'Mới đăng nhất'),
  priceAsc('PRICE_ASC', 'Giá thấp → cao'),
  priceDesc('PRICE_DESC', 'Giá cao → thấp');

  const ListingSortOption(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

/// Bộ lọc trạng thái trong tab "Tin đăng của tôi".
enum MyListingStatusFilter {
  all('', 'Tất cả'),
  active('ACTIVE', 'Đang bán'),
  reserved('RESERVED', 'Đang giữ cọc'),
  sold('SOLD', 'Đã bán'),
  draft('DRAFT', 'Bản nháp');

  const MyListingStatusFilter(this.wireValue, this.label);
  final String wireValue;
  final String label;

  bool matches(String? rawStatus) {
    if (this == MyListingStatusFilter.all) return true;
    final normalized = (rawStatus ?? 'ACTIVE').trim().toUpperCase();
    if (this == MyListingStatusFilter.active) {
      return normalized == 'ACTIVE' || normalized == 'PUBLISHED';
    }
    return normalized == wireValue;
  }
}

/// Đơn vị vận chuyển hỗ trợ giao máy C2C có bảo vệ Escrow 72h.
enum MarketDeliveryProvider {
  internalDriver(
    'INTERNAL_DRIVER',
    'Đối tác AnalogHub',
    'Chuyên chở thiết bị phim chống sốc',
  ),
  ahamove('AHAMOVE', 'Ahamove Tức thì', 'Giao nhanh nội thành có bảo hiểm'),
  lalamove('LALAMOVE', 'Lalamove 2 bánh', 'Thùng giữ nhiệt chống ẩm & nắng');

  const MarketDeliveryProvider(this.wireValue, this.label, this.subtitle);
  final String wireValue;
  final String label;
  final String subtitle;
}

/// Hình thức thương lượng / đề nghị giao lưu trên Chợ C2C.
enum MarketOfferType {
  price('PRICE', 'Trả giá tiền mặt'),
  swap('SWAP', 'Đổi ngang thiết bị'),
  swapWithCash('SWAP_WITH_CASH', 'Đổi máy + bù thêm tiền');

  const MarketOfferType(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

class TechnicalSpecs {
  const TechnicalSpecs({
    this.shutterSpeedAccuracy,
    this.lightMeterStatus,
    this.opticsCondition,
    this.lightSealCondition,
    this.mountType,
    this.serialNumber,
  });

  final String? shutterSpeedAccuracy;
  final String? lightMeterStatus;
  final String? opticsCondition;
  final String? lightSealCondition;
  final String? mountType;
  final String? serialNumber;

  /// Sinh danh sách chip kiểm tra cơ học ngắn gọn cho thẻ tin đăng (khớp Stitch).
  List<String> get summaryChips {
    final chips = <String>[];
    if (_hasText(shutterSpeedAccuracy)) {
      chips.add('Màn trập chuẩn');
    }
    if (_hasText(lightMeterStatus)) {
      chips.add('Đo sáng hoạt động');
    }
    if (_hasText(opticsCondition)) {
      chips.add('Kính sạch không mốc');
    }
    if (chips.isEmpty && _hasText(lightSealCondition)) {
      chips.add('Mút chắn sáng kín');
    }
    if (chips.isEmpty) {
      chips.addAll(const ['Đã kiểm tra cơ tốc', 'Bảo vệ 72h']);
    }
    return chips.take(3).toList();
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      if (_hasText(shutterSpeedAccuracy))
        'shutterSpeedAccuracy': shutterSpeedAccuracy!.trim(),
      if (_hasText(lightMeterStatus))
        'lightMeterStatus': lightMeterStatus!.trim(),
      if (_hasText(opticsCondition)) 'opticsCondition': opticsCondition!.trim(),
      if (_hasText(lightSealCondition))
        'lightSealCondition': lightSealCondition!.trim(),
      if (_hasText(mountType)) 'mountType': mountType!.trim(),
      if (_hasText(serialNumber)) 'serialNumber': serialNumber!.trim(),
    };
  }

  factory TechnicalSpecs.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const TechnicalSpecs();
    return TechnicalSpecs(
      shutterSpeedAccuracy: _strOrNull(json['shutterSpeedAccuracy']),
      lightMeterStatus: _strOrNull(json['lightMeterStatus']),
      opticsCondition: _strOrNull(json['opticsCondition']),
      lightSealCondition: _strOrNull(json['lightSealCondition']),
      mountType: _strOrNull(json['mountType']),
      serialNumber: _strOrNull(json['serialNumber']),
    );
  }
}

class ListingImage {
  const ListingImage({
    required this.id,
    required this.imageUrl,
    this.s3Key,
    this.sortOrder = 0,
  });

  final String id;
  final String? s3Key;
  final String imageUrl;
  final int sortOrder;

  factory ListingImage.fromJson(Map<String, dynamic> json) {
    return ListingImage(
      id: (json['id'] ?? json['s3Key'] ?? '').toString(),
      s3Key: _strOrNull(json['s3Key'] ?? json['objectKey']),
      imageUrl: (json['imageUrl'] ?? json['publicPreviewUrl'] ?? '').toString(),
      sortOrder: _toInt(json['sortOrder']),
    );
  }
}

class SellerProfileSummary {
  const SellerProfileSummary({
    required this.userId,
    required this.fullName,
    this.avatarUrl,
    this.joinedAt,
    this.avgSellerRating = 5.0,
    this.totalCompletedSales = 0,
    this.itemAsDescribedRate = 100,
  });

  final String userId;
  final String fullName;
  final String? avatarUrl;
  final String? joinedAt;
  final double avgSellerRating;
  final int totalCompletedSales;
  final double itemAsDescribedRate;

  String get subtitleVi {
    final ratingStr = avgSellerRating.toStringAsFixed(1);
    final rateInt = itemAsDescribedRate.round().clamp(0, 100);
    return '$ratingStr ★ · $rateInt% đúng mô tả';
  }

  factory SellerProfileSummary.fromJson(Map<String, dynamic>? json) {
    if (json == null) {
      return const SellerProfileSummary(
        userId: '',
        fullName: 'Thành viên AnalogHub',
      );
    }
    final rawRate = _toDouble(json['itemAsDescribedRate'], fallback: 100);
    final normalizedRate = rawRate <= 1.0 && rawRate > 0 ? rawRate * 100 : rawRate;
    return SellerProfileSummary(
      userId: (json['userId'] ?? json['id'] ?? '').toString(),
      fullName: _strOrFallback(json['fullName'], 'Thành viên AnalogHub'),
      avatarUrl: _strOrNull(json['avatarUrl']),
      joinedAt: _strOrNull(json['joinedAt']),
      avgSellerRating: _toDouble(json['avgSellerRating'], fallback: 4.9),
      totalCompletedSales: _toInt(json['totalCompletedSales']),
      itemAsDescribedRate: normalizedRate,
    );
  }
}

class SellerReviewItem {
  const SellerReviewItem({
    required this.reviewId,
    required this.buyerFullName,
    required this.rating,
    required this.itemAsDescribed,
    required this.comment,
    this.createdAt,
  });

  final String reviewId;
  final String buyerFullName;
  final int rating;
  final bool itemAsDescribed;
  final String comment;
  final String? createdAt;

  factory SellerReviewItem.fromJson(Map<String, dynamic> json) {
    return SellerReviewItem(
      reviewId: (json['reviewId'] ?? json['id'] ?? '').toString(),
      buyerFullName: _strOrFallback(json['buyerFullName'], 'Người mua đã xác thực'),
      rating: _toInt(json['rating'], fallback: 5).clamp(1, 5),
      itemAsDescribed: json['itemAsDescribed'] != false,
      comment: (json['comment'] ?? '').toString(),
      createdAt: _strOrNull(json['createdAt']),
    );
  }
}

class ViewerOfferSummary {
  const ViewerOfferSummary({
    required this.offerId,
    required this.offerType,
    required this.status,
    this.offeredPriceVnd,
    this.cashTopupVnd,
    this.expiresAt,
  });

  final String offerId;
  final String offerType;
  final num? offeredPriceVnd;
  final num? cashTopupVnd;
  final String status;
  final String? expiresAt;

  factory ViewerOfferSummary.fromJson(Map<String, dynamic> json) {
    return ViewerOfferSummary(
      offerId: (json['offerId'] ?? json['id'] ?? '').toString(),
      offerType: (json['offerType'] ?? 'PRICE').toString(),
      offeredPriceVnd: _toNumOrNull(json['offeredPriceVnd']),
      cashTopupVnd: _toNumOrNull(json['cashTopupVnd']),
      status: (json['status'] ?? 'PENDING').toString(),
      expiresAt: _strOrNull(json['expiresAt']),
    );
  }
}

class ListingSummary {
  const ListingSummary({
    required this.listingId,
    required this.slug,
    required this.title,
    required this.category,
    required this.brand,
    required this.modelName,
    required this.conditionGrade,
    required this.priceVnd,
    this.sellerUserId,
    this.sellerFullName,
    this.sellerAvatarUrl,
    this.sellerRating = 4.9,
    this.sellerDescribedRate = 100,
    this.allowPriceOffer = true,
    this.allowSwap = false,
    this.preferredSwapItems,
    this.thumbnailUrl,
    this.imageCount = 1,
    this.provinceCode,
    this.districtCode,
    this.status = 'ACTIVE',
    this.technicalSpecs = const TechnicalSpecs(),
    this.createdAt,
    this.isDemo = false,
  });

  final String listingId;
  final String? sellerUserId;
  final String? sellerFullName;
  final String? sellerAvatarUrl;
  final double sellerRating;
  final int sellerDescribedRate;
  final String slug;
  final String title;
  final String category;
  final String brand;
  final String modelName;
  final String conditionGrade;
  final num priceVnd;
  final bool allowPriceOffer;
  final bool allowSwap;
  final String? preferredSwapItems;
  final String? thumbnailUrl;
  final int imageCount;
  final String? provinceCode;
  final String? districtCode;
  final String status;
  final TechnicalSpecs technicalSpecs;
  final String? createdAt;
  final bool isDemo;

  String get routeIdentifier => slug.trim().isNotEmpty ? slug : listingId;

  bool get isAvailableForPurchase {
    final normalized = status.trim().toUpperCase();
    return normalized == 'ACTIVE' || normalized == 'PUBLISHED';
  }

  String get locationLabel {
    final area = formatLocationArea(
      provinceCode: provinceCode,
      districtCode: districtCode,
    );
    return area == 'Việt Nam' && (provinceCode == null || provinceCode!.isEmpty)
        ? 'TP. Hồ Chí Minh'
        : area;
  }

  String get statusLabelVi => formatListingStatusLabel(status);

  factory ListingSummary.fromJson(Map<String, dynamic> json) {
    final id = (json['listingId'] ?? json['id'] ?? '').toString();
    final imagesRaw = json['images'];
    String? fallbackThumb;
    var count = 1;
    if (imagesRaw is List && imagesRaw.isNotEmpty) {
      count = imagesRaw.length;
      final first = imagesRaw.first;
      if (first is Map) {
        fallbackThumb = _strOrNull(first['imageUrl']);
      }
    }
    final sellerMap = json['sellerProfile'] is Map
        ? Map<String, dynamic>.from(json['sellerProfile'] as Map)
        : null;
    final specsMap = json['technicalSpecs'] is Map
        ? Map<String, dynamic>.from(json['technicalSpecs'] as Map)
        : null;

    return ListingSummary(
      listingId: id,
      sellerUserId:
          _strOrNull(json['sellerUserId']) ?? _strOrNull(sellerMap?['userId']),
      sellerFullName: _strOrNull(json['sellerFullName']) ??
          _strOrNull(sellerMap?['fullName']),
      sellerAvatarUrl: _strOrNull(json['sellerAvatarUrl']) ??
          _strOrNull(sellerMap?['avatarUrl']),
      sellerRating: _toDouble(sellerMap?['avgSellerRating'], fallback: 4.9),
      sellerDescribedRate:
          _toInt(sellerMap?['itemAsDescribedRate'], fallback: 100),
      slug: _strOrFallback(json['slug'], id),
      title: _strOrFallback(json['title'], 'Thiết bị máy ảnh phim'),
      category: _strOrFallback(json['category'], 'CAMERA_BODY'),
      brand: _strOrFallback(json['brand'], 'Analog'),
      modelName: _strOrFallback(json['modelName'], ''),
      conditionGrade: _strOrFallback(json['conditionGrade'], 'NEAR_MINT'),
      priceVnd: _toNum(json['priceVnd']),
      allowPriceOffer: json['allowPriceOffer'] != false,
      allowSwap: json['allowSwap'] == true,
      preferredSwapItems: _strOrNull(json['preferredSwapItems']),
      thumbnailUrl: _strOrNull(json['thumbnailUrl']) ?? fallbackThumb,
      imageCount: _toInt(json['imageCount'], fallback: count).clamp(1, 20),
      provinceCode: _strOrNull(json['provinceCode']),
      districtCode: _strOrNull(json['districtCode']),
      status: _strOrFallback(json['status'], 'ACTIVE'),
      technicalSpecs: TechnicalSpecs.fromJson(specsMap),
      createdAt: _strOrNull(json['createdAt']),
      isDemo: json['isDemo'] == true,
    );
  }
}

class ListingDetail {
  const ListingDetail({
    required this.id,
    required this.slug,
    required this.title,
    required this.description,
    required this.category,
    required this.brand,
    required this.modelName,
    required this.conditionGrade,
    required this.technicalSpecs,
    required this.priceVnd,
    required this.provinceCode,
    required this.districtCode,
    required this.status,
    required this.images,
    required this.sellerProfile,
    this.allowPriceOffer = true,
    this.allowSwap = false,
    this.preferredSwapItems,
    this.sellerReviews = const [],
    this.activeOfferCount = 0,
    this.viewerActiveOffer,
    this.version = 0,
    this.createdAt,
    this.isDemo = false,
  });

  final String id;
  final String slug;
  final String title;
  final String description;
  final String category;
  final String brand;
  final String modelName;
  final String conditionGrade;
  final TechnicalSpecs technicalSpecs;
  final num priceVnd;
  final bool allowPriceOffer;
  final bool allowSwap;
  final String? preferredSwapItems;
  final String provinceCode;
  final String districtCode;
  final String status;
  final List<ListingImage> images;
  final SellerProfileSummary sellerProfile;
  final List<SellerReviewItem> sellerReviews;
  final int activeOfferCount;
  final ViewerOfferSummary? viewerActiveOffer;
  final int version;
  final String? createdAt;
  final bool isDemo;

  bool get isSold => status.trim().toUpperCase() == 'SOLD';

  bool get isReserved => status.trim().toUpperCase() == 'RESERVED';

  bool get isAvailableForPurchase {
    final normalized = status.trim().toUpperCase();
    return normalized == 'ACTIVE' || normalized == 'PUBLISHED';
  }

  String get locationLabel => formatLocationArea(
        provinceCode: provinceCode,
        districtCode: districtCode,
      );

  ListingSummary toSummary() {
    return ListingSummary(
      listingId: id,
      sellerUserId: sellerProfile.userId,
      sellerFullName: sellerProfile.fullName,
      sellerAvatarUrl: sellerProfile.avatarUrl,
      sellerRating: sellerProfile.avgSellerRating,
      sellerDescribedRate: sellerProfile.itemAsDescribedRate.round(),
      slug: slug,
      title: title,
      category: category,
      brand: brand,
      modelName: modelName,
      conditionGrade: conditionGrade,
      priceVnd: priceVnd,
      allowPriceOffer: allowPriceOffer,
      allowSwap: allowSwap,
      preferredSwapItems: preferredSwapItems,
      thumbnailUrl: images.isNotEmpty ? images.first.imageUrl : null,
      imageCount: images.isEmpty ? 1 : images.length,
      provinceCode: provinceCode,
      districtCode: districtCode,
      status: status,
      technicalSpecs: technicalSpecs,
      createdAt: createdAt,
      isDemo: isDemo,
    );
  }

  factory ListingDetail.fromJson(Map<String, dynamic> json) {
    final rawImages = json['images'];
    final parsedImages = rawImages is List
        ? rawImages
              .whereType<Map>()
              .map((e) => ListingImage.fromJson(Map<String, dynamic>.from(e)))
              .toList()
        : <ListingImage>[];
    parsedImages.sort((a, b) => a.sortOrder.compareTo(b.sortOrder));

    final rawReviews = json['sellerReviews'];
    final parsedReviews = rawReviews is List
        ? rawReviews
              .whereType<Map>()
              .map(
                (e) => SellerReviewItem.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList()
        : <SellerReviewItem>[];

    final id = (json['id'] ?? json['listingId'] ?? '').toString();

    return ListingDetail(
      id: id,
      slug: _strOrFallback(json['slug'], id),
      title: _strOrFallback(json['title'], 'Thiết bị máy ảnh phim'),
      description: _strOrFallback(json['description'], ''),
      category: _strOrFallback(json['category'], 'CAMERA_BODY'),
      brand: _strOrFallback(json['brand'], 'Analog'),
      modelName: _strOrFallback(json['modelName'], ''),
      conditionGrade: _strOrFallback(json['conditionGrade'], 'NEAR_MINT'),
      technicalSpecs: TechnicalSpecs.fromJson(
        json['technicalSpecs'] is Map
            ? Map<String, dynamic>.from(json['technicalSpecs'] as Map)
            : null,
      ),
      priceVnd: _toNum(json['priceVnd']),
      allowPriceOffer: json['allowPriceOffer'] != false,
      allowSwap: json['allowSwap'] == true,
      preferredSwapItems: _strOrNull(json['preferredSwapItems']),
      provinceCode: _strOrFallback(json['provinceCode'], '79'),
      districtCode: _strOrFallback(json['districtCode'], '770'),
      status: _strOrFallback(json['status'], 'ACTIVE'),
      images: parsedImages,
      sellerProfile: SellerProfileSummary.fromJson(
        json['sellerProfile'] is Map
            ? Map<String, dynamic>.from(json['sellerProfile'] as Map)
            : null,
      ),
      sellerReviews: parsedReviews,
      activeOfferCount: _toInt(json['activeOfferCount']),
      viewerActiveOffer: json['viewerActiveOffer'] is Map
          ? ViewerOfferSummary.fromJson(
              Map<String, dynamic>.from(json['viewerActiveOffer'] as Map),
            )
          : null,
      version: _toInt(json['version']),
      createdAt: _strOrNull(json['createdAt']),
      isDemo: json['isDemo'] == true,
    );
  }
}

class ListingSearchFilter {
  const ListingSearchFilter({
    this.query = '',
    this.category,
    this.conditionGrade,
    this.minPriceVnd,
    this.maxPriceVnd,
    this.provinceCode,
    this.allowSwapOnly = false,
    this.sortBy = ListingSortOption.newest,
  });

  final String query;
  final String? category;
  final String? conditionGrade;
  final num? minPriceVnd;
  final num? maxPriceVnd;
  final String? provinceCode;
  final bool allowSwapOnly;
  final ListingSortOption sortBy;

  bool get hasActiveFilters =>
      query.trim().isNotEmpty ||
      (category != null && category!.isNotEmpty) ||
      (conditionGrade != null && conditionGrade!.isNotEmpty) ||
      minPriceVnd != null ||
      maxPriceVnd != null ||
      (provinceCode != null && provinceCode!.isNotEmpty) ||
      allowSwapOnly;

  int get advancedFilterCount {
    var count = 0;
    if (conditionGrade != null && conditionGrade!.isNotEmpty) count++;
    if (minPriceVnd != null || maxPriceVnd != null) count++;
    if (provinceCode != null && provinceCode!.isNotEmpty) count++;
    if (allowSwapOnly) count++;
    if (sortBy != ListingSortOption.newest) count++;
    return count;
  }

  ListingSearchFilter copyWith({
    String? query,
    String? category,
    bool clearCategory = false,
    String? conditionGrade,
    bool clearConditionGrade = false,
    num? minPriceVnd,
    bool clearMinPrice = false,
    num? maxPriceVnd,
    bool clearMaxPrice = false,
    String? provinceCode,
    bool clearProvince = false,
    bool? allowSwapOnly,
    ListingSortOption? sortBy,
  }) {
    return ListingSearchFilter(
      query: query ?? this.query,
      category: clearCategory ? null : (category ?? this.category),
      conditionGrade:
          clearConditionGrade ? null : (conditionGrade ?? this.conditionGrade),
      minPriceVnd: clearMinPrice ? null : (minPriceVnd ?? this.minPriceVnd),
      maxPriceVnd: clearMaxPrice ? null : (maxPriceVnd ?? this.maxPriceVnd),
      provinceCode: clearProvince ? null : (provinceCode ?? this.provinceCode),
      allowSwapOnly: allowSwapOnly ?? this.allowSwapOnly,
      sortBy: sortBy ?? this.sortBy,
    );
  }
}

class UploadedListingPhoto {
  const UploadedListingPhoto({
    required this.objectKey,
    required this.previewUrl,
  });

  final String objectKey;
  final String previewUrl;
}

class UpsertListingPayload {
  const UpsertListingPayload({
    required this.title,
    required this.description,
    required this.category,
    required this.brand,
    required this.modelName,
    required this.conditionGrade,
    required this.technicalSpecs,
    required this.priceVnd,
    required this.allowPriceOffer,
    required this.allowSwap,
    required this.provinceCode,
    required this.districtCode,
    required this.imageS3Keys,
    this.preferredSwapItems,
    this.publishImmediately = true,
    this.status = 'ACTIVE',
    this.version = 0,
  });

  final String title;
  final String description;
  final String category;
  final String brand;
  final String modelName;
  final String conditionGrade;
  final TechnicalSpecs technicalSpecs;
  final num priceVnd;
  final bool allowPriceOffer;
  final bool allowSwap;
  final String? preferredSwapItems;
  final String provinceCode;
  final String districtCode;
  final List<String> imageS3Keys;
  final bool publishImmediately;
  final String status;
  final int version;

  Map<String, dynamic> toCreateJson() => {
        'title': title.trim(),
        'description': description.trim(),
        'category': category,
        'brand': brand.trim(),
        'modelName': modelName.trim(),
        'conditionGrade': conditionGrade,
        'technicalSpecs': technicalSpecs.toJson(),
        'priceVnd': priceVnd.round(),
        'allowPriceOffer': allowPriceOffer,
        'allowSwap': allowSwap,
        if (_hasText(preferredSwapItems))
          'preferredSwapItems': preferredSwapItems!.trim(),
        'provinceCode': provinceCode,
        'districtCode': districtCode,
        'imageS3Keys': imageS3Keys,
        'publishImmediately': publishImmediately,
      };

  Map<String, dynamic> toUpdateJson() => {
        'title': title.trim(),
        'description': description.trim(),
        'category': category,
        'brand': brand.trim(),
        'modelName': modelName.trim(),
        'conditionGrade': conditionGrade,
        'technicalSpecs': technicalSpecs.toJson(),
        'priceVnd': priceVnd.round(),
        'allowPriceOffer': allowPriceOffer,
        'allowSwap': allowSwap,
        if (_hasText(preferredSwapItems))
          'preferredSwapItems': preferredSwapItems!.trim(),
        'provinceCode': provinceCode,
        'districtCode': districtCode,
        'imageS3Keys': imageS3Keys,
        'status': status,
        'version': version,
      };
}

class CreateOfferPayload {
  const CreateOfferPayload({
    required this.offerType,
    this.offeredPriceVnd,
    this.swapOfferedListingId,
    this.swapItemDescription,
    this.cashTopupVnd,
    this.messageToSeller,
  });

  final MarketOfferType offerType;
  final num? offeredPriceVnd;
  final String? swapOfferedListingId;
  final String? swapItemDescription;
  final num? cashTopupVnd;
  final String? messageToSeller;

  Map<String, dynamic> toJson() => {
        'offerType': offerType.wireValue,
        if (offeredPriceVnd != null) 'offeredPriceVnd': offeredPriceVnd!.round(),
        if (_hasText(swapOfferedListingId))
          'swapOfferedListingId': swapOfferedListingId!.trim(),
        if (_hasText(swapItemDescription))
          'swapItemDescription': swapItemDescription!.trim(),
        if (cashTopupVnd != null) 'cashTopupVnd': cashTopupVnd!.round(),
        if (_hasText(messageToSeller))
          'messageToSeller': messageToSeller!.trim(),
      };
}

class OfferCreatedResult {
  const OfferCreatedResult({
    required this.offerId,
    required this.listingId,
    required this.offerType,
    required this.status,
    required this.conversationId,
    this.offeredPriceVnd,
    this.swapItemDescription,
    this.cashTopupVnd,
  });

  final String offerId;
  final String listingId;
  final String offerType;
  final num? offeredPriceVnd;
  final String? swapItemDescription;
  final num? cashTopupVnd;
  final String status;
  final String conversationId;

  factory OfferCreatedResult.fromJson(Map<String, dynamic> json) {
    return OfferCreatedResult(
      offerId: (json['offerId'] ?? json['id'] ?? '').toString(),
      listingId: (json['listingId'] ?? '').toString(),
      offerType: (json['offerType'] ?? 'PRICE').toString(),
      offeredPriceVnd: _toNumOrNull(json['offeredPriceVnd']),
      swapItemDescription: _strOrNull(json['swapItemDescription']),
      cashTopupVnd: _toNumOrNull(json['cashTopupVnd']),
      status: (json['status'] ?? 'PENDING').toString(),
      conversationId: (json['conversationId'] ?? '').toString(),
    );
  }
}

class OfferSummaryItem {
  const OfferSummaryItem({
    required this.offerId,
    required this.listingId,
    required this.buyerUserId,
    required this.buyerFullName,
    required this.offerType,
    required this.status,
    this.buyerAvatarUrl,
    this.offeredPriceVnd,
    this.swapItemDescription,
    this.cashTopupVnd,
    this.counterAmountVnd,
    this.createdAt,
  });

  final String offerId;
  final String listingId;
  final String buyerUserId;
  final String buyerFullName;
  final String? buyerAvatarUrl;
  final String offerType;
  final num? offeredPriceVnd;
  final String? swapItemDescription;
  final num? cashTopupVnd;
  final num? counterAmountVnd;
  final String status;
  final String? createdAt;

  bool get isPending {
    final s = status.trim().toUpperCase();
    return s == 'PENDING' || s == 'SUBMITTED';
  }

  String get headlineVi {
    final type = offerType.trim().toUpperCase();
    if (type == 'SWAP') {
      return 'Đổi ngang: ${swapItemDescription ?? 'Thiết bị phim'}';
    }
    if (type == 'SWAP_WITH_CASH') {
      final topup = cashTopupVnd != null && cashTopupVnd! > 0
          ? ' + bù ${formatVnd(cashTopupVnd)}'
          : '';
      return 'Đổi ${swapItemDescription ?? 'thiết bị'}$topup';
    }
    if (counterAmountVnd != null && counterAmountVnd! > 0) {
      return 'Giá đề nghị: ${formatVnd(offeredPriceVnd)} · Phản hồi: ${formatVnd(counterAmountVnd)}';
    }
    return 'Trả giá: ${formatVnd(offeredPriceVnd)}';
  }

  factory OfferSummaryItem.fromJson(Map<String, dynamic> json) {
    final buyer = json['buyer'] is Map
        ? Map<String, dynamic>.from(json['buyer'] as Map)
        : null;
    return OfferSummaryItem(
      offerId: (json['offerId'] ?? json['id'] ?? '').toString(),
      listingId: (json['listingId'] ?? '').toString(),
      buyerUserId:
          (buyer?['userId'] ?? json['buyerUserId'] ?? '').toString(),
      buyerFullName: _strOrFallback(
        buyer?['fullName'] ?? json['buyerFullName'],
        'Người mua AnalogHub',
      ),
      buyerAvatarUrl: _strOrNull(buyer?['avatarUrl']),
      offerType: (json['offerType'] ?? 'PRICE').toString(),
      offeredPriceVnd: _toNumOrNull(json['offeredPriceVnd']),
      swapItemDescription: _strOrNull(json['swapItemDescription']),
      cashTopupVnd: _toNumOrNull(json['cashTopupVnd']),
      counterAmountVnd: _toNumOrNull(json['counterAmountVnd']),
      status: (json['status'] ?? 'PENDING').toString(),
      createdAt: _strOrNull(json['createdAt']),
    );
  }
}

class ShippingFeeQuote {
  const ShippingFeeQuote({
    required this.estimatedFeeVnd,
    required this.distanceKm,
    required this.provider,
    required this.isInterProvince,
  });

  final num estimatedFeeVnd;
  final double distanceKm;
  final MarketDeliveryProvider provider;
  final bool isInterProvince;

  static ShippingFeeQuote deterministic({
    String? sellerProvinceCode,
    String? buyerProvinceCode,
    required MarketDeliveryProvider provider,
  }) {
    final sameProvince =
        _hasText(sellerProvinceCode) &&
        _hasText(buyerProvinceCode) &&
        sellerProvinceCode!.trim() == buyerProvinceCode!.trim();

    final fee = switch ((sameProvince, provider)) {
      (true, MarketDeliveryProvider.internalDriver) => 28000,
      (true, MarketDeliveryProvider.ahamove) => 32000,
      (true, MarketDeliveryProvider.lalamove) => 35000,
      (false, MarketDeliveryProvider.internalDriver) => 48000,
      (false, MarketDeliveryProvider.ahamove) => 55000,
      (false, MarketDeliveryProvider.lalamove) => 58000,
    };

    return ShippingFeeQuote(
      estimatedFeeVnd: fee,
      distanceKm: sameProvince ? 6.4 : 42.0,
      provider: provider,
      isInterProvince: !sameProvince,
    );
  }

  factory ShippingFeeQuote.fromJson(
    Map<String, dynamic> json, {
    required MarketDeliveryProvider fallbackProvider,
    bool fallbackInterProvince = false,
  }) {
    final rawProv = (json['provider'] ?? fallbackProvider.wireValue)
        .toString()
        .toUpperCase();
    final matched = MarketDeliveryProvider.values.firstWhere(
      (p) => p.wireValue == rawProv,
      orElse: () => fallbackProvider,
    );
    return ShippingFeeQuote(
      estimatedFeeVnd: _toNum(json['estimatedFeeVnd'], fallback: 32000),
      distanceKm: _toDouble(json['distanceKm'], fallback: 6.4),
      provider: matched,
      isInterProvince: json['isInterProvince'] is bool
          ? json['isInterProvince'] as bool
          : fallbackInterProvince,
    );
  }
}

class MarketOrderCreated {
  const MarketOrderCreated({
    required this.id,
    required this.orderCode,
    required this.buyerUserId,
    required this.sellerUserId,
    required this.itemTotalVnd,
    required this.shippingFeeVnd,
    required this.totalPayableVnd,
    required this.status,
    this.paymentPurpose = 'MARKETPLACE_ORDER',
  });

  final String id;
  final String orderCode;
  final String buyerUserId;
  final String sellerUserId;
  final num itemTotalVnd;
  final num shippingFeeVnd;
  final num totalPayableVnd;
  final String status;
  final String paymentPurpose;

  factory MarketOrderCreated.fromJson(Map<String, dynamic> json) {
    return MarketOrderCreated(
      id: (json['id'] ?? '').toString(),
      orderCode: (json['orderCode'] ?? '').toString(),
      buyerUserId: (json['buyerUserId'] ?? '').toString(),
      sellerUserId: (json['sellerUserId'] ?? '').toString(),
      itemTotalVnd: _toNum(json['itemTotalVnd']),
      shippingFeeVnd: _toNum(json['shippingFeeVnd']),
      totalPayableVnd: _toNum(json['totalPayableVnd']),
      status: _strOrFallback(json['status'], 'PENDING_PAYMENT'),
      paymentPurpose: _strOrFallback(
        json['paymentPurpose'],
        'MARKETPLACE_ORDER',
      ),
    );
  }
}

String formatListingStatusLabel(String? status) {
  switch ((status ?? 'ACTIVE').trim().toUpperCase()) {
    case 'ACTIVE':
    case 'PUBLISHED':
      return 'Đang bán';
    case 'RESERVED':
      return 'Đang giữ cọc 72h';
    case 'SOLD':
      return 'Đã bán';
    case 'DRAFT':
      return 'Bản nháp';
    case 'HIDDEN':
    case 'REMOVED':
      return 'Đã tạm ẩn';
    default:
      return 'Đang bán';
  }
}

String formatOfferStatusLabel(String? status) {
  switch ((status ?? 'PENDING').trim().toUpperCase()) {
    case 'ACCEPTED':
      return 'Đã đồng ý';
    case 'REJECTED':
    case 'DECLINED':
      return 'Đã từ chối';
    case 'COUNTERED':
      return 'Đã trả giá lại';
    case 'CANCELLED':
      return 'Đã thu hồi';
    case 'EXPIRED':
      return 'Đã hết hạn';
    default:
      return 'Đang chờ phản hồi';
  }
}

bool _hasText(String? v) => v != null && v.trim().isNotEmpty;

String? _strOrNull(Object? v) {
  if (v == null) return null;
  final s = v.toString().trim();
  return s.isEmpty ? null : s;
}

String _strOrFallback(Object? v, String fallback) => _strOrNull(v) ?? fallback;

int _toInt(Object? v, {int fallback = 0}) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? fallback;
  return fallback;
}

double _toDouble(Object? v, {double fallback = 0}) {
  if (v is double) return v;
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v) ?? fallback;
  return fallback;
}

num _toNum(Object? v, {num fallback = 0}) {
  if (v is num) return v;
  if (v is String) return num.tryParse(v) ?? fallback;
  return fallback;
}

num? _toNumOrNull(Object? v) {
  if (v == null) return null;
  if (v is num) return v;
  if (v is String) return num.tryParse(v);
  return null;
}
