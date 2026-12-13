/// Bộ lọc chiều vận chuyển cuộn phim / thiết bị dành cho Đối tác Giao nhận (`MOB-11`).
enum ShipperDirectionFilter {
  all('', 'Tất cả tuyến'),
  customerToLab('CUSTOMER_TO_LAB', 'Khách → Phòng Lab'),
  labToCustomer('LAB_TO_CUSTOMER', 'Phòng Lab → Khách');

  const ShipperDirectionFilter(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

class DeliveryContactPoint {
  const DeliveryContactPoint({
    this.contactName,
    this.contactPhone,
    this.fullAddress,
    this.latitude,
    this.longitude,
  });

  final String? contactName;
  final String? contactPhone;
  final String? fullAddress;
  final double? latitude;
  final double? longitude;

  String displayLine(String fallbackTitle) {
    final parts = <String>[
      if (contactName != null && contactName!.trim().isNotEmpty)
        contactName!.trim(),
      if (fullAddress != null && fullAddress!.trim().isNotEmpty)
        fullAddress!.trim(),
    ];
    return parts.isNotEmpty ? parts.join(' — ') : fallbackTitle;
  }

  factory DeliveryContactPoint.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const DeliveryContactPoint();
    return DeliveryContactPoint(
      contactName: _strOrNull(json['contactName'] ?? json['recipientName']),
      contactPhone: _strOrNull(json['contactPhone'] ?? json['recipientPhone']),
      fullAddress: _strOrNull(json['fullAddress']),
      latitude: _toDoubleOrNull(json['latitude']),
      longitude: _toDoubleOrNull(json['longitude']),
    );
  }
}

class ShipperGpsSnapshot {
  const ShipperGpsSnapshot({
    required this.latitude,
    required this.longitude,
    this.headingDegrees,
    this.speedKmh,
  });

  final double latitude;
  final double longitude;
  final double? headingDegrees;
  final double? speedKmh;

  static const ShipperGpsSnapshot defaultSaigon = ShipperGpsSnapshot(
    latitude: 10.7769,
    longitude: 106.7009,
  );
}

class GpsPermissionDeniedException implements Exception {
  const GpsPermissionDeniedException(this.message);
  final String message;

  @override
  String toString() => message;
}

class ShipperDeliveryTask {
  const ShipperDeliveryTask({
    required this.taskId,
    required this.referenceType,
    required this.referenceId,
    required this.direction,
    required this.provider,
    required this.status,
    required this.shippingFeeVnd,
    required this.pickupContactAddress,
    required this.dropoffContactAddress,
    this.externalTrackingId,
    this.distanceToPickupKm,
    this.estimatedRouteDistanceKm,
    this.itemSummaryVi,
    this.qrVerified = false,
    this.proofOfDeliveryS3Key,
    this.proofPreviewUrl,
    this.createdAt,
    this.updatedAt,
  });

  final String taskId;
  final String? externalTrackingId;
  final String referenceType;
  final String referenceId;
  final String direction;
  final String provider;
  final String status;
  final num shippingFeeVnd;
  final double? distanceToPickupKm;
  final double? estimatedRouteDistanceKm;
  final DeliveryContactPoint pickupContactAddress;
  final DeliveryContactPoint dropoffContactAddress;
  final String? itemSummaryVi;
  final bool qrVerified;
  final String? proofOfDeliveryS3Key;
  final String? proofPreviewUrl;
  final String? createdAt;
  final String? updatedAt;

  String get displayCode {
    if (externalTrackingId != null && externalTrackingId!.trim().isNotEmpty) {
      return externalTrackingId!.trim();
    }
    if (taskId.length >= 8) {
      return 'DLV-${taskId.substring(0, 8).toUpperCase()}';
    }
    return 'DLV-$taskId';
  }

  bool get isDelivered => status.trim().toUpperCase() == 'DELIVERED';

  bool get isToLab => direction.trim().toUpperCase() == 'CUSTOMER_TO_LAB';

  String get pickupHeadingVi =>
      isToLab ? 'Điểm lấy phim (Khách hàng)' : 'Điểm lấy phim (Phòng Lab)';

  String get dropoffHeadingVi =>
      isToLab ? 'Điểm giao Lab' : 'Điểm giao trả Khách hàng';

  String get summaryCareLabelVi {
    if (itemSummaryVi != null && itemSummaryVi!.trim().isNotEmpty) {
      return itemSummaryVi!.trim();
    }
    if (referenceType.toUpperCase().contains('MARKET')) {
      return 'Thiết bị máy ảnh cơ học — Vận chuyển nhẹ tay chống sốc';
    }
    return isToLab
        ? 'Túi cuộn phim chưa tráng gửi buồng tối'
        : 'Túi phim âm bản đã tráng trả khách';
  }

  double get routeDistanceKm =>
      estimatedRouteDistanceKm ?? distanceToPickupKm ?? 3.2;

  int get estimatedMinutes => (routeDistanceKm * 4.2).round().clamp(6, 55);

  /// Trạng thái đích tiếp theo khi bấm nút CTA chính (`PATCH /status`).
  String? get nextTargetStatus {
    switch (status.trim().toUpperCase()) {
      case 'PENDING_ASSIGNMENT':
      case 'ASSIGNED':
      case 'DRIVER_ASSIGNED':
        return 'PICKED_UP';
      case 'PICKED_UP':
        return 'IN_TRANSIT';
      case 'IN_TRANSIT':
        return 'DELIVERED';
      default:
        return null;
    }
  }

  String get statusBadgeLabelVi {
    switch (status.trim().toUpperCase()) {
      case 'DRIVER_ASSIGNED':
      case 'ASSIGNED':
        return 'Đang đến lấy';
      case 'PICKED_UP':
        return 'Đã lấy túi phim';
      case 'IN_TRANSIT':
        return 'Đang giao trên đường';
      case 'DELIVERED':
        return 'Đã bàn giao';
      default:
        return 'Chờ nhận chuyến';
    }
  }

  String get primaryCtaLabelVi {
    switch (nextTargetStatus) {
      case 'PICKED_UP':
        return 'Xác nhận đã lấy cuộn phim';
      case 'IN_TRANSIT':
        return isToLab
            ? 'Bắt đầu giao tới Phòng Lab'
            : 'Bắt đầu giao trả Khách hàng';
      case 'DELIVERED':
        return 'Xác nhận đã bàn giao hoàn tất';
      default:
        return 'Chuyến giao đã hoàn tất';
    }
  }

  /// Đối soát mã QR quét từ túi phim với mã vận đơn / mã tham chiếu đơn hàng.
  bool matchesScannedQr(String rawValue) {
    final cleaned = rawValue.trim().toUpperCase();
    if (cleaned.isEmpty) return false;
    final candidates = <String>[
      if (externalTrackingId != null) externalTrackingId!.trim().toUpperCase(),
      displayCode.toUpperCase(),
      referenceId.trim().toUpperCase(),
      taskId.trim().toUpperCase(),
    ].where((c) => c.isNotEmpty);

    for (final target in candidates) {
      if (cleaned == target ||
          cleaned.contains(target) ||
          target.contains(cleaned)) {
        return true;
      }
    }
    return false;
  }

  ShipperDeliveryTask copyWith({
    String? status,
    String? externalTrackingId,
    bool? qrVerified,
    String? proofOfDeliveryS3Key,
    String? proofPreviewUrl,
    String? updatedAt,
  }) {
    return ShipperDeliveryTask(
      taskId: taskId,
      externalTrackingId: externalTrackingId ?? this.externalTrackingId,
      referenceType: referenceType,
      referenceId: referenceId,
      direction: direction,
      provider: provider,
      status: status ?? this.status,
      shippingFeeVnd: shippingFeeVnd,
      distanceToPickupKm: distanceToPickupKm,
      estimatedRouteDistanceKm: estimatedRouteDistanceKm,
      pickupContactAddress: pickupContactAddress,
      dropoffContactAddress: dropoffContactAddress,
      itemSummaryVi: itemSummaryVi,
      qrVerified: qrVerified ?? this.qrVerified,
      proofOfDeliveryS3Key: proofOfDeliveryS3Key ?? this.proofOfDeliveryS3Key,
      proofPreviewUrl: proofPreviewUrl ?? this.proofPreviewUrl,
      createdAt: createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  factory ShipperDeliveryTask.fromJson(Map<String, dynamic> json) {
    return ShipperDeliveryTask(
      taskId: (json['taskId'] ?? json['id'] ?? '').toString(),
      externalTrackingId: _strOrNull(
        json['externalTrackingId'] ?? json['orderCodeLabel'],
      ),
      referenceType: _strOrFallback(json['referenceType'], 'LAB_ORDER'),
      referenceId: (json['referenceId'] ?? '').toString(),
      direction: _strOrFallback(json['direction'], 'CUSTOMER_TO_LAB'),
      provider: _strOrFallback(json['provider'], 'INTERNAL_DRIVER'),
      status: _strOrFallback(
        json['status'] ?? json['currentStatus'],
        'PENDING_ASSIGNMENT',
      ),
      shippingFeeVnd: _toNum(json['shippingFeeVnd'], fallback: 30000),
      distanceToPickupKm: _toDoubleOrNull(json['distanceToPickupKm']),
      estimatedRouteDistanceKm: _toDoubleOrNull(
        json['estimatedRouteDistanceKm'],
      ),
      pickupContactAddress: DeliveryContactPoint.fromJson(
        json['pickupContactAddress'] is Map
            ? Map<String, dynamic>.from(json['pickupContactAddress'] as Map)
            : null,
      ),
      dropoffContactAddress: DeliveryContactPoint.fromJson(
        json['dropoffContactAddress'] is Map
            ? Map<String, dynamic>.from(json['dropoffContactAddress'] as Map)
            : null,
      ),
      itemSummaryVi: _strOrNull(json['itemSummaryVi']),
      proofOfDeliveryS3Key: _strOrNull(json['proofOfDeliveryS3Key']),
      proofPreviewUrl: _strOrNull(json['proofOfDeliveryPresignedUrl']),
      createdAt: _strOrNull(json['createdAt']),
      updatedAt: _strOrNull(json['updatedAt'] ?? json['loggedAt']),
    );
  }
}

String? _strOrNull(Object? v) {
  if (v == null) return null;
  final s = v.toString().trim();
  return s.isEmpty ? null : s;
}

String _strOrFallback(Object? v, String fallback) => _strOrNull(v) ?? fallback;

double? _toDoubleOrNull(Object? v) {
  if (v == null) return null;
  if (v is double) return v;
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

num _toNum(Object? v, {num fallback = 0}) {
  if (v is num) return v;
  if (v is String) return num.tryParse(v) ?? fallback;
  return fallback;
}
