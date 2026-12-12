/// Các model dữ liệu cho phân hệ Khám phá Phòng Lab & Chi tiết Lab (`MOB-03`, `MOB-04`).
///
/// Đồng bộ trực tiếp với Backend `SearchController`, `FilmLabPublicController`,
/// `FilmStockCatalogController` và `LabReviewController`.

enum LabSortBy {
  rating('RATING', 'Đánh giá cao'),
  distance('DISTANCE', 'Gần tôi nhất'),
  priceAsc('PRICE_ASC', 'Giá tốt nhất'),
  turnaroundAsc('TURNAROUND_ASC', 'Trả ảnh nhanh');

  const LabSortBy(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

/// 3 ngữ cảnh tìm kiếm trên thanh tìm kiếm nổi màn Trang chủ (khớp Stitch `63e477e169754d7eab5ef217d89e703a`).
enum HomeSearchContext {
  labs('Phòng Lab', 'Tìm tên tiệm, quận, máy Noritsu / Frontier...'),
  marketplace('Chợ máy', 'Tìm Nikon FM2, Canon AE-1, ống kính 50mm...'),
  ai('Hỏi AI', 'Hỏi chọn phim chụp đêm, công thức tráng C-41...');

  const HomeSearchContext(this.label, this.hintText);
  final String label;
  final String hintText;
}

int _toInt(dynamic value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? fallback;
  return fallback;
}

num? _toNumOrNull(dynamic value) {
  if (value == null) return null;
  if (value is num) return value;
  if (value is String) return num.tryParse(value.trim());
  return null;
}

double? _toDoubleOrNull(dynamic value) {
  if (value == null) return null;
  if (value is double) return value;
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value.trim());
  return null;
}

List<String> _toStringList(dynamic value) {
  if (value is List) {
    return value
        .map((e) => e?.toString().trim() ?? '')
        .where((e) => e.isNotEmpty)
        .toList();
  }
  return const [];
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

class LabSearchFilter {
  const LabSearchFilter({
    this.query = '',
    this.provinceCode,
    this.lat,
    this.lon,
    this.radiusKm,
    this.formats = const [],
    this.processes = const [],
    this.scannerModels = const [],
    this.onlyAccepting = false,
    this.printingOnly = false,
    this.sortBy = LabSortBy.rating,
  });

  final String query;
  final String? provinceCode;
  final double? lat;
  final double? lon;
  final double? radiusKm;
  final List<String> formats;
  final List<String> processes;
  final List<String> scannerModels;
  final bool onlyAccepting;
  final bool printingOnly;
  final LabSortBy sortBy;

  bool get hasGpsLocation => lat != null && lon != null;

  int get activeFilterCount {
    var count = 0;
    if (hasGpsLocation) count++;
    count += processes.length;
    count += scannerModels.length;
    count += formats.length;
    if (printingOnly) count++;
    if (onlyAccepting) count++;
    return count;
  }

  Map<String, dynamic> toQueryParameters({int page = 0, int size = 12}) {
    final map = <String, dynamic>{
      'page': page,
      'size': size,
      'sortBy': sortBy.wireValue,
    };
    if (query.trim().isNotEmpty) map['q'] = query.trim();
    if (provinceCode != null && provinceCode!.isNotEmpty) {
      map['provinceCode'] = provinceCode;
    }
    if (lat != null && lon != null) {
      map['lat'] = lat;
      map['lon'] = lon;
      map['radiusKm'] = radiusKm ?? 25.0;
    }
    if (formats.isNotEmpty) map['formats'] = formats;
    if (processes.isNotEmpty) map['processes'] = processes;
    if (scannerModels.isNotEmpty) map['scannerModels'] = scannerModels;
    if (onlyAccepting) map['onlyAccepting'] = true;
    return map;
  }

  LabSearchFilter copyWith({
    String? query,
    String? provinceCode,
    bool clearProvince = false,
    double? lat,
    double? lon,
    double? radiusKm,
    bool clearLocation = false,
    List<String>? formats,
    List<String>? processes,
    List<String>? scannerModels,
    bool? onlyAccepting,
    bool? printingOnly,
    LabSortBy? sortBy,
  }) {
    return LabSearchFilter(
      query: query ?? this.query,
      provinceCode: clearProvince ? null : (provinceCode ?? this.provinceCode),
      lat: clearLocation ? null : (lat ?? this.lat),
      lon: clearLocation ? null : (lon ?? this.lon),
      radiusKm: clearLocation ? null : (radiusKm ?? this.radiusKm),
      formats: formats ?? this.formats,
      processes: processes ?? this.processes,
      scannerModels: scannerModels ?? this.scannerModels,
      onlyAccepting: onlyAccepting ?? this.onlyAccepting,
      printingOnly: printingOnly ?? this.printingOnly,
      sortBy: sortBy ?? this.sortBy,
    );
  }
}

class LabSearchHit {
  const LabSearchHit({
    required this.labId,
    required this.slug,
    required this.name,
    required this.fullAddress,
    this.bio,
    this.districtCode,
    this.provinceCode,
    this.latitude,
    this.longitude,
    this.distanceKm,
    this.coverImageUrl,
    this.supportedFormats = const ['FMT_135'],
    this.supportedProcesses = const ['C41'],
    this.scannerModels = const ['NORITSU_HS1800'],
    this.minPriceVnd,
    this.maxPriceVnd,
    this.estimatedTurnaroundHours,
    this.isAcceptingOrders = true,
    this.avgRating = 4.8,
    this.reviewCount = 0,
    this.supportsPrinting = false,
  });

  final String labId;
  final String slug;
  final String name;
  final String fullAddress;
  final String? bio;
  final String? districtCode;
  final String? provinceCode;
  final double? latitude;
  final double? longitude;
  final double? distanceKm;
  final String? coverImageUrl;
  final List<String> supportedFormats;
  final List<String> supportedProcesses;
  final List<String> scannerModels;
  final num? minPriceVnd;
  final num? maxPriceVnd;
  final int? estimatedTurnaroundHours;
  final bool isAcceptingOrders;
  final double avgRating;
  final int reviewCount;
  final bool supportsPrinting;

  bool get hasCoordinates => latitude != null && longitude != null;

  factory LabSearchHit.fromJson(Map<String, dynamic> json) {
    final location = json['location'];
    double? lat = _toDoubleOrNull(json['latitude']);
    double? lon = _toDoubleOrNull(json['longitude']);
    if (location is Map) {
      lat ??= _toDoubleOrNull(location['lat'] ?? location['latitude']);
      lon ??= _toDoubleOrNull(location['lon'] ?? location['longitude']);
    }

    final processes = _toStringList(json['supportedProcesses']);
    final hasPrint =
        json['supportsPrinting'] == true ||
        processes.any((p) => p.toUpperCase().contains('PRINT')) ||
        (json['bio']?.toString().toLowerCase().contains('in ảnh') ?? false);

    return LabSearchHit(
      labId: (json['labId'] ?? json['id'] ?? '').toString(),
      slug: (json['slug'] ?? json['labId'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? 'Phòng Lab AnalogHub').toString(),
      fullAddress: (json['fullAddress'] ?? '').toString(),
      bio: _nonEmptyString(json['bio']),
      districtCode: _nonEmptyString(json['districtCode']),
      provinceCode: _nonEmptyString(json['provinceCode']),
      latitude: lat,
      longitude: lon,
      distanceKm: _toDoubleOrNull(json['distanceKm']),
      coverImageUrl: _nonEmptyString(json['coverImageUrl']),
      supportedFormats: _toStringList(json['supportedFormats']),
      supportedProcesses: processes,
      scannerModels: _toStringList(json['scannerModels']),
      minPriceVnd: _toNumOrNull(json['minPriceVnd']),
      maxPriceVnd: _toNumOrNull(json['maxPriceVnd']),
      estimatedTurnaroundHours: json['estimatedTurnaroundHours'] != null
          ? _toInt(json['estimatedTurnaroundHours'], fallback: 24)
          : null,
      isAcceptingOrders: json['isAcceptingOrders'] != false,
      avgRating: _toDoubleOrNull(json['avgRating']) ?? 4.8,
      reviewCount: _toInt(json['reviewCount']),
      supportsPrinting: hasPrint,
    );
  }
}

class LabAutocompleteSuggestion {
  const LabAutocompleteSuggestion({
    required this.labId,
    required this.slug,
    required this.name,
    this.highlightedName,
    this.shortAddress,
    this.avgRating,
    this.minPriceVnd,
    this.isAcceptingOrders = true,
  });

  final String labId;
  final String slug;
  final String name;
  final String? highlightedName;
  final String? shortAddress;
  final double? avgRating;
  final num? minPriceVnd;
  final bool isAcceptingOrders;

  factory LabAutocompleteSuggestion.fromJson(Map<String, dynamic> json) {
    return LabAutocompleteSuggestion(
      labId: (json['labId'] ?? json['id'] ?? '').toString(),
      slug: (json['slug'] ?? json['labId'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      highlightedName: _nonEmptyString(json['highlightedName']),
      shortAddress: _nonEmptyString(json['shortAddress']),
      avgRating: _toDoubleOrNull(json['avgRating']),
      minPriceVnd: _toNumOrNull(json['minPriceVnd']),
      isAcceptingOrders: json['isAcceptingOrders'] != false,
    );
  }
}

class LabEntity {
  const LabEntity({
    required this.id,
    required this.ownerUserId,
    required this.slug,
    required this.name,
    required this.fullAddress,
    this.bio,
    this.phone,
    this.districtCode,
    this.provinceCode,
    this.latitude,
    this.longitude,
    this.status = 'ACTIVE',
    this.avgRating = 4.9,
    this.reviewCount = 0,
    this.coverImageUrl,
    this.galleryImageUrls = const [],
    this.scannerModels = const [],
    this.operatingHoursLabel,
  });

  final String id;
  final String ownerUserId;
  final String slug;
  final String name;
  final String fullAddress;
  final String? bio;
  final String? phone;
  final String? districtCode;
  final String? provinceCode;
  final double? latitude;
  final double? longitude;
  final String status;
  final double avgRating;
  final int reviewCount;
  final String? coverImageUrl;
  final List<String> galleryImageUrls;
  final List<String> scannerModels;
  final String? operatingHoursLabel;

  factory LabEntity.fromJson(Map<String, dynamic> json) {
    final cover = _nonEmptyString(json['coverImageUrl']);
    final gallery = _toStringList(json['galleryImageUrls']);
    return LabEntity(
      id: (json['id'] ?? json['labId'] ?? '').toString(),
      ownerUserId: (json['ownerUserId'] ?? '').toString(),
      slug: (json['slug'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? 'Phòng Lab AnalogHub').toString(),
      fullAddress: (json['fullAddress'] ?? '').toString(),
      bio: _nonEmptyString(json['bio']),
      phone: _nonEmptyString(json['phone']),
      districtCode: _nonEmptyString(json['districtCode']),
      provinceCode: _nonEmptyString(json['provinceCode']),
      latitude: _toDoubleOrNull(json['latitude']),
      longitude: _toDoubleOrNull(json['longitude']),
      status: (json['status'] ?? 'ACTIVE').toString(),
      avgRating: _toDoubleOrNull(json['avgRating']) ?? 4.8,
      reviewCount: _toInt(json['reviewCount']),
      coverImageUrl: cover,
      galleryImageUrls: gallery.isNotEmpty
          ? gallery
          : (cover != null ? [cover] : const []),
      scannerModels: _toStringList(json['scannerModels']),
      operatingHoursLabel: _nonEmptyString(json['operatingHoursLabel']),
    );
  }
}

class ServicePackageItem {
  const ServicePackageItem({
    required this.id,
    required this.labId,
    required this.categoryCode,
    required this.name,
    required this.filmFormat,
    required this.processType,
    required this.scanResolution,
    required this.unitPriceVnd,
    this.devFeeVnd = 0,
    this.scanFeeVnd = 0,
    this.estimatedHours = 24,
    this.isActive = true,
  });

  final String id;
  final String labId;
  final String categoryCode;
  final String name;
  final String filmFormat;
  final String processType;
  final String scanResolution;
  final num unitPriceVnd;
  final num devFeeVnd;
  final num scanFeeVnd;
  final int estimatedHours;
  final bool isActive;

  bool get isPrintingPackage =>
      categoryCode.toUpperCase().contains('PRINT') ||
      processType.toUpperCase().contains('PRINT') ||
      name.toLowerCase().contains('in ảnh');

  factory ServicePackageItem.fromJson(Map<String, dynamic> json) {
    final devFee = _toNumOrNull(json['devFeeVnd']) ?? 0;
    final scanFee = _toNumOrNull(json['scanFeeVnd']) ?? 0;
    final unit = _toNumOrNull(json['unitPriceVnd']) ?? (devFee + scanFee);
    return ServicePackageItem(
      id: (json['id'] ?? '').toString(),
      labId: (json['labId'] ?? '').toString(),
      categoryCode: (json['categoryCode'] ?? 'DEV_SCAN').toString(),
      name: (json['name'] ?? 'Gói tráng & quét phim').toString(),
      filmFormat: (json['filmFormat'] ?? 'FMT_135').toString(),
      processType: (json['processType'] ?? 'C41').toString(),
      scanResolution: (json['scanResolution'] ?? 'STD_2000').toString(),
      unitPriceVnd: unit,
      devFeeVnd: devFee,
      scanFeeVnd: scanFee,
      estimatedHours: _toInt(json['estimatedHours'], fallback: 24),
      isActive: json['isActive'] != false && json['active'] != false,
    );
  }
}

class LabCapacityRuleItem {
  const LabCapacityRuleItem({
    required this.id,
    required this.processType,
    this.dailyCapacityRolls = 60,
    this.baseTurnaroundHours = 24,
    this.isAcceptingOrders = true,
  });

  final String id;
  final String processType;
  final int dailyCapacityRolls;
  final int baseTurnaroundHours;
  final bool isAcceptingOrders;

  factory LabCapacityRuleItem.fromJson(Map<String, dynamic> json) {
    return LabCapacityRuleItem(
      id: (json['id'] ?? '').toString(),
      processType: (json['processType'] ?? 'C41').toString(),
      dailyCapacityRolls: _toInt(
        json['maxDailyRolls'] ?? json['dailyCapacityRolls'],
        fallback: 60,
      ),
      baseTurnaroundHours: _toInt(json['baseTurnaroundHours'], fallback: 24),
      isAcceptingOrders: json['isAcceptingOrders'] != false,
    );
  }
}

class LabDetailData {
  const LabDetailData({
    required this.lab,
    required this.packages,
    this.capacities = const [],
  });

  final LabEntity lab;
  final List<ServicePackageItem> packages;
  final List<LabCapacityRuleItem> capacities;

  bool get isAcceptingAnyOrder =>
      capacities.isEmpty || capacities.any((c) => c.isAcceptingOrders);

  num? get minPriceVnd {
    if (packages.isEmpty) return null;
    return packages
        .map((p) => p.unitPriceVnd)
        .reduce((a, b) => a < b ? a : b);
  }

  factory LabDetailData.fromJson(Map<String, dynamic> json) {
    final labMap = json['lab'] is Map
        ? Map<String, dynamic>.from(json['lab'] as Map)
        : json;
    final rawPkgs = json['packages'];
    final packages = rawPkgs is List
        ? rawPkgs
            .whereType<Map>()
            .map((e) => ServicePackageItem.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : <ServicePackageItem>[];
    final rawCaps = json['capacities'];
    final capacities = rawCaps is List
        ? rawCaps
            .whereType<Map>()
            .map(
              (e) => LabCapacityRuleItem.fromJson(Map<String, dynamic>.from(e)),
            )
            .toList()
        : <LabCapacityRuleItem>[];
    return LabDetailData(
      lab: LabEntity.fromJson(labMap),
      packages: packages,
      capacities: capacities,
    );
  }
}

class FilmStockItem {
  const FilmStockItem({
    required this.id,
    required this.code,
    required this.brand,
    required this.name,
    required this.iso,
    required this.filmFormat,
    required this.processType,
    this.colorBalance,
    this.grainLevel,
  });

  final String id;
  final String code;
  final String brand;
  final String name;
  final int iso;
  final String filmFormat;
  final String processType;
  final String? colorBalance;
  final String? grainLevel;

  String get displayLabel => '$brand $name (ISO $iso)';

  factory FilmStockItem.fromJson(Map<String, dynamic> json) {
    return FilmStockItem(
      id: (json['id'] ?? '').toString(),
      code: (json['code'] ?? '').toString(),
      brand: (json['brand'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      iso: _toInt(json['iso'], fallback: 400),
      filmFormat: (json['filmFormat'] ?? 'FMT_135').toString(),
      processType: (json['processType'] ?? 'C41').toString(),
      colorBalance: _nonEmptyString(json['colorBalance']),
      grainLevel: _nonEmptyString(json['grainLevel']),
    );
  }
}

class LabReviewItem {
  const LabReviewItem({
    required this.id,
    required this.labId,
    required this.authorName,
    required this.rating,
    required this.comment,
    this.authorAvatarUrl,
    this.orderId,
    this.hasPhotos = false,
    this.samplePhotoUrls = const [],
    this.filmStockLabel,
    this.scannerLabel,
    this.createdAt,
  });

  final String id;
  final String labId;
  final String authorName;
  final int rating;
  final String comment;
  final String? authorAvatarUrl;
  final String? orderId;
  final bool hasPhotos;
  final List<String> samplePhotoUrls;
  final String? filmStockLabel;
  final String? scannerLabel;
  final DateTime? createdAt;

  factory LabReviewItem.fromJson(Map<String, dynamic> json) {
    final photos = _toStringList(json['samplePhotoUrls']);
    return LabReviewItem(
      id: (json['id'] ?? '').toString(),
      labId: (json['labId'] ?? '').toString(),
      authorName:
          (json['customerName'] ?? json['authorName'] ?? 'Nhiếp ảnh gia')
              .toString(),
      authorAvatarUrl: _nonEmptyString(json['customerAvatarUrl']),
      orderId: _nonEmptyString(json['orderId']),
      rating: _toInt(json['rating'], fallback: 5),
      comment: (json['comment'] ?? '').toString(),
      hasPhotos: json['hasPhotos'] == true || photos.isNotEmpty,
      samplePhotoUrls: photos,
      filmStockLabel: _nonEmptyString(json['filmStockLabel']),
      scannerLabel: _nonEmptyString(json['scannerLabel']),
      createdAt: _parseDate(json['createdAt']),
    );
  }
}

class LabReviewListData {
  const LabReviewListData({
    required this.avgRating,
    required this.totalReviews,
    required this.ratingDistribution,
    required this.items,
  });

  final double avgRating;
  final int totalReviews;
  final Map<int, int> ratingDistribution;
  final List<LabReviewItem> items;

  factory LabReviewListData.fromJson(Map<String, dynamic> json) {
    final dist = <int, int>{5: 0, 4: 0, 3: 0, 2: 0, 1: 0};
    final rawDist = json['ratingDistribution'];
    if (rawDist is Map) {
      rawDist.forEach((key, value) {
        final star = int.tryParse(key.toString());
        if (star != null && star >= 1 && star <= 5) {
          dist[star] = _toInt(value);
        }
      });
    }

    final rawReviews = json['reviews'];
    List<LabReviewItem> items = const [];
    if (rawReviews is Map) {
      final rawList = rawReviews['items'] ?? rawReviews['item'];
      if (rawList is List) {
        items = rawList
            .whereType<Map>()
            .map((e) => LabReviewItem.fromJson(Map<String, dynamic>.from(e)))
            .toList();
      }
    } else if (rawReviews is List) {
      items = rawReviews
          .whereType<Map>()
          .map((e) => LabReviewItem.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }

    return LabReviewListData(
      avgRating: _toDoubleOrNull(json['avgRating']) ?? 4.9,
      totalReviews: _toInt(json['totalReviews'], fallback: items.length),
      ratingDistribution: dist,
      items: items,
    );
  }
}
