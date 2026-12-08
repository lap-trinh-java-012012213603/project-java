/// Các tab chính trên màn Đơn hàng & Ví (`MOB-05`).
enum OrdersWalletTab {
  lab,
  market,
  wallet;

  static OrdersWalletTab fromQuery(String? raw) {
    return switch (raw?.toLowerCase().trim()) {
      'market' => OrdersWalletTab.market,
      'wallet' => OrdersWalletTab.wallet,
      _ => OrdersWalletTab.lab,
    };
  }

  String get queryValue => name;
}

/// Bộ lọc trạng thái đơn hàng theo chip ngang.
enum OrderStatusFilter {
  all,
  pendingPayment,
  processing,
  completed,
  cancelled,
}

/// Vai trò trong Chợ C2C.
enum MarketOrderRole {
  buyer('BUYER'),
  seller('SELLER');

  const MarketOrderRole(this.wireValue);
  final String wireValue;
}

/// Hai tab lịch sử trong Ví AnalogHub.
enum WalletHistoryTab { ledger, payouts }

int _toInt(dynamic value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? fallback;
  return fallback;
}

num _toNum(dynamic value, {num fallback = 0}) {
  if (value is num) return value;
  if (value is String) return num.tryParse(value.trim()) ?? fallback;
  return fallback;
}

double? _toDoubleOrNull(dynamic value) {
  if (value == null) return null;
  if (value is double) return value;
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value.trim());
  return null;
}

DateTime? _parseDate(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value.toLocal();
  if (value is String && value.trim().isNotEmpty) {
    return DateTime.tryParse(value.trim())?.toLocal();
  }
  return null;
}

String? _nonEmptyString(dynamic value) {
  if (value == null) return null;
  final s = value.toString().trim();
  return s.isEmpty ? null : s;
}

/// Gói dịch vụ trong một đơn tráng & quét phim.
class LabOrderItem {
  const LabOrderItem({
    required this.id,
    required this.servicePackageId,
    this.filmStockId,
    required this.packageNameSnapshot,
    required this.filmFormat,
    required this.processType,
    required this.scanResolution,
    required this.rollQuantity,
    required this.unitPriceSnapshotVnd,
    this.pushPullStops = 0,
    this.specialInstructions,
    this.printFeeVnd = 0,
  });

  final String id;
  final String servicePackageId;
  final String? filmStockId;
  final String packageNameSnapshot;
  final String filmFormat;
  final String processType;
  final String scanResolution;
  final int rollQuantity;
  final num unitPriceSnapshotVnd;
  final int pushPullStops;
  final String? specialInstructions;
  final num printFeeVnd;

  factory LabOrderItem.fromJson(Map<String, dynamic> json) {
    return LabOrderItem(
      id: (json['id'] ?? '').toString(),
      servicePackageId: (json['servicePackageId'] ?? '').toString(),
      filmStockId: _nonEmptyString(json['filmStockId']),
      packageNameSnapshot:
          (json['packageNameSnapshot'] ?? 'Gói tráng & quét phim').toString(),
      filmFormat: (json['filmFormat'] ?? 'FMT_135').toString(),
      processType: (json['processType'] ?? 'C41').toString(),
      scanResolution: (json['scanResolution'] ?? 'STD_2000').toString(),
      rollQuantity: _toInt(json['rollQuantity'], fallback: 1),
      unitPriceSnapshotVnd: _toNum(json['unitPriceSnapshotVnd']),
      pushPullStops: _toInt(json['pushPullStops']),
      specialInstructions: _nonEmptyString(json['specialInstructions']),
      printFeeVnd: _toNum(json['printFeeVnd']),
    );
  }
}

/// Tiến độ realtime của từng cuộn phim trong phòng tối (STOMP `/topic/orders/{id}/rolls`).
class FilmRollLiveStatus {
  const FilmRollLiveStatus({
    required this.id,
    required this.orderId,
    this.orderItemId,
    this.labId,
    required this.rollCode,
    this.qrToken,
    required this.filmFormat,
    required this.processType,
    required this.scanResolution,
    this.pushPullStops = 0,
    required this.status,
    this.isBlankRoll = false,
    this.checkedInAt,
    this.slaDeadlineAt,
    this.slaBreachNotified = false,
    this.completedAt,
  });

  final String id;
  final String orderId;
  final String? orderItemId;
  final String? labId;
  final String rollCode;
  final String? qrToken;
  final String filmFormat;
  final String processType;
  final String scanResolution;
  final int pushPullStops;
  final String status;
  final bool isBlankRoll;
  final DateTime? checkedInAt;
  final DateTime? slaDeadlineAt;
  final bool slaBreachNotified;
  final DateTime? completedAt;

  factory FilmRollLiveStatus.fromJson(Map<String, dynamic> json) {
    return FilmRollLiveStatus(
      id: (json['id'] ?? json['filmRollId'] ?? json['rollId'] ?? '').toString(),
      orderId: (json['orderId'] ?? '').toString(),
      orderItemId: _nonEmptyString(json['orderItemId']),
      labId: _nonEmptyString(json['labId']),
      rollCode: (json['rollCode'] ?? json['code'] ?? '').toString(),
      qrToken: _nonEmptyString(json['qrToken'] ?? json['qrCheckinToken']),
      filmFormat: (json['filmFormat'] ?? 'FMT_135').toString(),
      processType: (json['processType'] ?? 'C41').toString(),
      scanResolution: (json['scanResolution'] ?? 'STD_2000').toString(),
      pushPullStops: _toInt(json['pushPullStops']),
      status: (json['status'] ?? 'AWAITING_CHECKIN').toString(),
      isBlankRoll: json['isBlankRoll'] == true ||
          json['status']?.toString().toUpperCase() == 'BLANK_ROLL_DETECTED',
      checkedInAt: _parseDate(json['checkedInAt']),
      slaDeadlineAt: _parseDate(json['slaDeadlineAt']),
      slaBreachNotified: json['slaBreachNotified'] == true,
      completedAt: _parseDate(json['completedAt']),
    );
  }

  FilmRollLiveStatus copyWith({
    String? status,
    bool? isBlankRoll,
    DateTime? checkedInAt,
    DateTime? slaDeadlineAt,
    bool? slaBreachNotified,
    DateTime? completedAt,
  }) {
    return FilmRollLiveStatus(
      id: id,
      orderId: orderId,
      orderItemId: orderItemId,
      labId: labId,
      rollCode: rollCode,
      qrToken: qrToken,
      filmFormat: filmFormat,
      processType: processType,
      scanResolution: scanResolution,
      pushPullStops: pushPullStops,
      status: status ?? this.status,
      isBlankRoll: isBlankRoll ?? this.isBlankRoll,
      checkedInAt: checkedInAt ?? this.checkedInAt,
      slaDeadlineAt: slaDeadlineAt ?? this.slaDeadlineAt,
      slaBreachNotified: slaBreachNotified ?? this.slaBreachNotified,
      completedAt: completedAt ?? this.completedAt,
    );
  }
}

/// Đơn đặt lịch tráng & quét phim (`LabOrderResponse.java` + metadata phòng Lab & Delivery).
class LabOrder {
  const LabOrder({
    required this.id,
    required this.orderCode,
    required this.customerId,
    required this.labId,
    this.labName,
    this.labOwnerUserId,
    this.labLatitude,
    this.labLongitude,
    required this.status,
    required this.fulfillmentIn,
    required this.fulfillmentOut,
    required this.negativeHandlingPolicy,
    required this.totalRolls,
    required this.subtotalVnd,
    required this.deliveryFeeVnd,
    required this.discountVnd,
    required this.totalAmountVnd,
    this.estimatedCompletionAt,
    this.paymentExpiresAt,
    this.createdAt,
    this.items = const [],
    this.rolls = const [],
    this.pickupDeliveryTaskId,
    this.returnDeliveryTaskId,
  });

  final String id;
  final String orderCode;
  final String customerId;
  final String labId;
  final String? labName;
  final String? labOwnerUserId;
  final double? labLatitude;
  final double? labLongitude;
  final String status;
  final String fulfillmentIn;
  final String fulfillmentOut;
  final String negativeHandlingPolicy;
  final int totalRolls;
  final num subtotalVnd;
  final num deliveryFeeVnd;
  final num discountVnd;
  final num totalAmountVnd;
  final DateTime? estimatedCompletionAt;
  final DateTime? paymentExpiresAt;
  final DateTime? createdAt;
  final List<LabOrderItem> items;
  final List<FilmRollLiveStatus> rolls;
  final String? pickupDeliveryTaskId;
  final String? returnDeliveryTaskId;

  String? get activeDeliveryTaskId {
    final upper = status.toUpperCase();
    if (upper == 'SCAN_DELIVERED' ||
        upper == 'RETURNING_NEGATIVE' ||
        upper == 'COMPLETED') {
      return returnDeliveryTaskId ?? pickupDeliveryTaskId;
    }
    return pickupDeliveryTaskId ?? returnDeliveryTaskId;
  }

  bool get hasDeliveryLeg {
    return fulfillmentIn.toUpperCase() == 'PICKUP_DELIVERY' ||
        fulfillmentOut.toUpperCase() == 'RETURN_DELIVERY_NEGATIVE' ||
        activeDeliveryTaskId != null;
  }

  String get primaryProcessType {
    if (items.isNotEmpty) return items.first.processType;
    if (rolls.isNotEmpty) return rolls.first.processType;
    return 'C41';
  }

  String get summaryTitle {
    if (items.isEmpty) {
      return 'Tráng & quét $totalRolls cuộn phim';
    }
    if (items.length == 1) {
      return '${items.first.packageNameSnapshot} (${items.first.rollQuantity} cuộn)';
    }
    return 'Tráng & quét $totalRolls cuộn phim (${items.length} gói)';
  }

  factory LabOrder.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final rawRolls = json['rolls'];
    return LabOrder(
      id: (json['id'] ?? '').toString(),
      orderCode: (json['orderCode'] ?? '').toString(),
      customerId: (json['customerId'] ?? '').toString(),
      labId: (json['labId'] ?? '').toString(),
      labName: _nonEmptyString(json['labName']),
      labOwnerUserId: _nonEmptyString(json['labOwnerUserId']),
      labLatitude: _toDoubleOrNull(json['labLatitude']),
      labLongitude: _toDoubleOrNull(json['labLongitude']),
      status: (json['status'] ?? 'PENDING_PAYMENT').toString(),
      fulfillmentIn: (json['fulfillmentIn'] ?? 'SELF_DROP_OFF').toString(),
      fulfillmentOut: (json['fulfillmentOut'] ?? 'DIGITAL_ONLY').toString(),
      negativeHandlingPolicy:
          (json['negativeHandlingPolicy'] ?? 'HOLD_30_DAYS').toString(),
      totalRolls: _toInt(json['totalRolls'], fallback: 1),
      subtotalVnd: _toNum(json['subtotalVnd']),
      deliveryFeeVnd: _toNum(json['deliveryFeeVnd']),
      discountVnd: _toNum(json['discountVnd']),
      totalAmountVnd: _toNum(json['totalAmountVnd']),
      estimatedCompletionAt: _parseDate(json['estimatedCompletionAt']),
      paymentExpiresAt: _parseDate(json['paymentExpiresAt']),
      createdAt: _parseDate(json['createdAt']),
      items: rawItems is List
          ? rawItems
              .whereType<Map>()
              .map((e) => LabOrderItem.fromJson(Map<String, dynamic>.from(e)))
              .toList()
          : const [],
      rolls: rawRolls is List
          ? rawRolls
              .whereType<Map>()
              .map(
                (e) =>
                    FilmRollLiveStatus.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList()
          : const [],
      pickupDeliveryTaskId: _nonEmptyString(json['pickupDeliveryTaskId']),
      returnDeliveryTaskId: _nonEmptyString(json['returnDeliveryTaskId']),
    );
  }

  LabOrder copyWith({
    String? labName,
    String? labOwnerUserId,
    double? labLatitude,
    double? labLongitude,
    String? status,
    List<FilmRollLiveStatus>? rolls,
    String? pickupDeliveryTaskId,
    String? returnDeliveryTaskId,
  }) {
    return LabOrder(
      id: id,
      orderCode: orderCode,
      customerId: customerId,
      labId: labId,
      labName: labName ?? this.labName,
      labOwnerUserId: labOwnerUserId ?? this.labOwnerUserId,
      labLatitude: labLatitude ?? this.labLatitude,
      labLongitude: labLongitude ?? this.labLongitude,
      status: status ?? this.status,
      fulfillmentIn: fulfillmentIn,
      fulfillmentOut: fulfillmentOut,
      negativeHandlingPolicy: negativeHandlingPolicy,
      totalRolls: totalRolls,
      subtotalVnd: subtotalVnd,
      deliveryFeeVnd: deliveryFeeVnd,
      discountVnd: discountVnd,
      totalAmountVnd: totalAmountVnd,
      estimatedCompletionAt: estimatedCompletionAt,
      paymentExpiresAt: paymentExpiresAt,
      createdAt: createdAt,
      items: items,
      rolls: rolls ?? this.rolls,
      pickupDeliveryTaskId: pickupDeliveryTaskId ?? this.pickupDeliveryTaskId,
      returnDeliveryTaskId: returnDeliveryTaskId ?? this.returnDeliveryTaskId,
    );
  }
}

/// Thông tin phòng Lab lấy từ `/api/v1/labs/{labId}` để hiển thị tên, chủ Lab & tọa độ bản đồ.
class LabBasicInfo {
  const LabBasicInfo({
    required this.labId,
    required this.ownerUserId,
    required this.name,
    required this.fullAddress,
    this.phone,
    this.latitude,
    this.longitude,
  });

  final String labId;
  final String ownerUserId;
  final String name;
  final String fullAddress;
  final String? phone;
  final double? latitude;
  final double? longitude;

  factory LabBasicInfo.fromDetailJson(Map<String, dynamic> json) {
    final labMap = json['lab'] is Map
        ? Map<String, dynamic>.from(json['lab'] as Map)
        : json;
    return LabBasicInfo(
      labId: (labMap['id'] ?? labMap['labId'] ?? '').toString(),
      ownerUserId: (labMap['ownerUserId'] ?? '').toString(),
      name: (labMap['name'] ?? 'Phòng Lab đối tác').toString(),
      fullAddress: (labMap['fullAddress'] ?? '').toString(),
      phone: _nonEmptyString(labMap['phone']),
      latitude: _toDoubleOrNull(labMap['latitude']),
      longitude: _toDoubleOrNull(labMap['longitude']),
    );
  }
}

class DeliveryDriverSummary {
  const DeliveryDriverSummary({
    required this.userId,
    required this.fullName,
    this.phoneNumber,
    this.avatarUrl,
  });

  final String userId;
  final String fullName;
  final String? phoneNumber;
  final String? avatarUrl;

  factory DeliveryDriverSummary.fromJson(Map<String, dynamic> json) {
    return DeliveryDriverSummary(
      userId: (json['userId'] ?? '').toString(),
      fullName: (json['fullName'] ?? 'Đối tác giao nhận').toString(),
      phoneNumber: _nonEmptyString(json['phoneNumber']),
      avatarUrl: _nonEmptyString(json['avatarUrl']),
    );
  }
}

class DeliveryLiveLocation {
  const DeliveryLiveLocation({
    required this.latitude,
    required this.longitude,
    this.headingDegrees,
    this.speedKmh,
    this.updatedAt,
  });

  final double latitude;
  final double longitude;
  final double? headingDegrees;
  final double? speedKmh;
  final DateTime? updatedAt;

  static DeliveryLiveLocation? tryFromJson(dynamic raw) {
    if (raw is! Map) return null;
    final lat = _toDoubleOrNull(raw['latitude'] ?? raw['lat']);
    final lon = _toDoubleOrNull(raw['longitude'] ?? raw['lon'] ?? raw['lng']);
    if (lat == null || lon == null) return null;
    return DeliveryLiveLocation(
      latitude: lat,
      longitude: lon,
      headingDegrees: _toDoubleOrNull(raw['headingDegrees']),
      speedKmh: _toDoubleOrNull(raw['speedKmh']),
      updatedAt: _parseDate(raw['updatedAt']),
    );
  }
}

class DeliveryTrackingLog {
  const DeliveryTrackingLog({
    required this.logId,
    required this.status,
    this.latitude,
    this.longitude,
    this.note,
    this.loggedAt,
  });

  final String logId;
  final String status;
  final double? latitude;
  final double? longitude;
  final String? note;
  final DateTime? loggedAt;

  factory DeliveryTrackingLog.fromJson(Map<String, dynamic> json) {
    return DeliveryTrackingLog(
      logId: (json['logId'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      latitude: _toDoubleOrNull(json['latitude']),
      longitude: _toDoubleOrNull(json['longitude']),
      note: _nonEmptyString(json['note']),
      loggedAt: _parseDate(json['loggedAt']),
    );
  }
}

/// Chi tiết vận đơn giao nhận (`DeliveryTaskDetailResponse.java`).
class DeliveryTaskDetail {
  const DeliveryTaskDetail({
    required this.taskId,
    required this.referenceType,
    required this.referenceId,
    required this.direction,
    required this.provider,
    this.externalTrackingId,
    this.assignedDriver,
    this.pickupContactAddress = const {},
    this.dropoffContactAddress = const {},
    this.shippingFeeVnd = 0,
    required this.status,
    this.proofOfDeliveryPresignedUrl,
    this.pickupDeadlineAt,
    this.latestLiveLocation,
    this.trackingLogs = const [],
  });

  final String taskId;
  final String referenceType;
  final String referenceId;
  final String direction;
  final String provider;
  final String? externalTrackingId;
  final DeliveryDriverSummary? assignedDriver;
  final Map<String, dynamic> pickupContactAddress;
  final Map<String, dynamic> dropoffContactAddress;
  final num shippingFeeVnd;
  final String status;
  final String? proofOfDeliveryPresignedUrl;
  final DateTime? pickupDeadlineAt;
  final DeliveryLiveLocation? latestLiveLocation;
  final List<DeliveryTrackingLog> trackingLogs;

  factory DeliveryTaskDetail.fromJson(Map<String, dynamic> json) {
    final driverRaw = json['assignedDriver'];
    final logsRaw = json['trackingLogs'];
    return DeliveryTaskDetail(
      taskId: (json['taskId'] ?? '').toString(),
      referenceType: (json['referenceType'] ?? '').toString(),
      referenceId: (json['referenceId'] ?? '').toString(),
      direction: (json['direction'] ?? '').toString(),
      provider: (json['provider'] ?? 'INTERNAL_DRIVER').toString(),
      externalTrackingId: _nonEmptyString(json['externalTrackingId']),
      assignedDriver: driverRaw is Map
          ? DeliveryDriverSummary.fromJson(Map<String, dynamic>.from(driverRaw))
          : null,
      pickupContactAddress: json['pickupContactAddress'] is Map
          ? Map<String, dynamic>.from(json['pickupContactAddress'] as Map)
          : const {},
      dropoffContactAddress: json['dropoffContactAddress'] is Map
          ? Map<String, dynamic>.from(json['dropoffContactAddress'] as Map)
          : const {},
      shippingFeeVnd: _toNum(json['shippingFeeVnd']),
      status: (json['status'] ?? 'CREATED').toString(),
      proofOfDeliveryPresignedUrl: _nonEmptyString(
        json['proofOfDeliveryPresignedUrl'],
      ),
      pickupDeadlineAt: _parseDate(json['pickupDeadlineAt']),
      latestLiveLocation: DeliveryLiveLocation.tryFromJson(
        json['latestLiveLocation'],
      ),
      trackingLogs: logsRaw is List
          ? logsRaw
              .whereType<Map>()
              .map(
                (e) =>
                    DeliveryTrackingLog.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList()
          : const [],
    );
  }

  DeliveryTaskDetail copyWith({
    String? status,
    DeliveryLiveLocation? latestLiveLocation,
  }) {
    return DeliveryTaskDetail(
      taskId: taskId,
      referenceType: referenceType,
      referenceId: referenceId,
      direction: direction,
      provider: provider,
      externalTrackingId: externalTrackingId,
      assignedDriver: assignedDriver,
      pickupContactAddress: pickupContactAddress,
      dropoffContactAddress: dropoffContactAddress,
      shippingFeeVnd: shippingFeeVnd,
      status: status ?? this.status,
      proofOfDeliveryPresignedUrl: proofOfDeliveryPresignedUrl,
      pickupDeadlineAt: pickupDeadlineAt,
      latestLiveLocation: latestLiveLocation ?? this.latestLiveLocation,
      trackingLogs: trackingLogs,
    );
  }
}

/// Tóm tắt đơn hàng Chợ C2C (`MarketOrderSummaryResponse.java`).
class MarketOrderSummary {
  const MarketOrderSummary({
    required this.id,
    required this.orderCode,
    required this.orderType,
    required this.counterpartyUserId,
    required this.counterpartyName,
    this.counterpartyAvatarUrl,
    required this.primaryItemTitle,
    this.primaryItemThumbnailUrl,
    required this.totalPayableVnd,
    required this.status,
    this.inspectionDeadlineAt,
    this.createdAt,
  });

  final String id;
  final String orderCode;
  final String orderType;
  final String counterpartyUserId;
  final String counterpartyName;
  final String? counterpartyAvatarUrl;
  final String primaryItemTitle;
  final String? primaryItemThumbnailUrl;
  final num totalPayableVnd;
  final String status;
  final DateTime? inspectionDeadlineAt;
  final DateTime? createdAt;

  factory MarketOrderSummary.fromJson(Map<String, dynamic> json) {
    final counterparty = json['counterparty'] is Map
        ? Map<String, dynamic>.from(json['counterparty'] as Map)
        : const <String, dynamic>{};
    return MarketOrderSummary(
      id: (json['id'] ?? '').toString(),
      orderCode: (json['orderCode'] ?? '').toString(),
      orderType: (json['orderType'] ?? 'PURCHASE').toString(),
      counterpartyUserId: (counterparty['userId'] ?? '').toString(),
      counterpartyName: (counterparty['fullName'] ?? 'Thành viên AnalogHub')
          .toString(),
      counterpartyAvatarUrl: _nonEmptyString(counterparty['avatarUrl']),
      primaryItemTitle:
          (json['primaryItemTitle'] ?? 'Thiết bị nhiếp ảnh phim').toString(),
      primaryItemThumbnailUrl: _nonEmptyString(json['primaryItemThumbnailUrl']),
      totalPayableVnd: _toNum(json['totalPayableVnd']),
      status: (json['status'] ?? 'PENDING_PAYMENT').toString(),
      inspectionDeadlineAt: _parseDate(json['inspectionDeadlineAt']),
      createdAt: _parseDate(json['createdAt']),
    );
  }

  MarketOrderSummary copyWith({String? status}) {
    return MarketOrderSummary(
      id: id,
      orderCode: orderCode,
      orderType: orderType,
      counterpartyUserId: counterpartyUserId,
      counterpartyName: counterpartyName,
      counterpartyAvatarUrl: counterpartyAvatarUrl,
      primaryItemTitle: primaryItemTitle,
      primaryItemThumbnailUrl: primaryItemThumbnailUrl,
      totalPayableVnd: totalPayableVnd,
      status: status ?? this.status,
      inspectionDeadlineAt: inspectionDeadlineAt,
      createdAt: createdAt,
    );
  }
}

class MarketPartyContact {
  const MarketPartyContact({
    required this.userId,
    required this.fullName,
    this.phone,
  });

  final String userId;
  final String fullName;
  final String? phone;

  factory MarketPartyContact.fromJson(Map<String, dynamic> json) {
    return MarketPartyContact(
      userId: (json['userId'] ?? '').toString(),
      fullName: (json['fullName'] ?? '').toString(),
      phone: _nonEmptyString(json['phone']),
    );
  }
}

class MarketOrderLineItem {
  const MarketOrderLineItem({
    required this.listingId,
    required this.title,
    this.thumbnailUrl,
    required this.agreedPriceVnd,
    this.quantity = 1,
  });

  final String listingId;
  final String title;
  final String? thumbnailUrl;
  final num agreedPriceVnd;
  final int quantity;

  factory MarketOrderLineItem.fromJson(Map<String, dynamic> json) {
    return MarketOrderLineItem(
      listingId: (json['listingId'] ?? '').toString(),
      title: (json['titleSnapshot'] ?? json['title'] ?? 'Thiết bị phim')
          .toString(),
      thumbnailUrl: _nonEmptyString(
        json['thumbnailUrl'] ?? json['primaryImageUrl'],
      ),
      agreedPriceVnd: _toNum(json['agreedPriceVnd'] ?? json['unitPriceVnd']),
      quantity: _toInt(json['quantity'], fallback: 1),
    );
  }
}

class MarketOrderFinancials {
  const MarketOrderFinancials({
    required this.itemTotalVnd,
    required this.shippingFeeVnd,
    required this.totalPayableVnd,
    required this.escrowStatus,
    this.estimatedCommissionFeeVnd = 0,
    this.estimatedSellerNetPayoutVnd = 0,
  });

  final num itemTotalVnd;
  final num shippingFeeVnd;
  final num totalPayableVnd;
  final String escrowStatus;
  final num estimatedCommissionFeeVnd;
  final num estimatedSellerNetPayoutVnd;

  factory MarketOrderFinancials.fromJson(Map<String, dynamic> json) {
    return MarketOrderFinancials(
      itemTotalVnd: _toNum(json['itemTotalVnd']),
      shippingFeeVnd: _toNum(json['shippingFeeVnd']),
      totalPayableVnd: _toNum(json['totalPayableVnd']),
      escrowStatus: (json['escrowStatus'] ?? 'PENDING').toString(),
      estimatedCommissionFeeVnd: _toNum(json['estimatedCommissionFeeVnd']),
      estimatedSellerNetPayoutVnd: _toNum(json['estimatedSellerNetPayoutVnd']),
    );
  }
}

/// Chi tiết đơn hàng Chợ C2C (`MarketOrderDetailResponse.java`).
class MarketOrderDetail {
  const MarketOrderDetail({
    required this.id,
    required this.orderCode,
    required this.orderType,
    required this.status,
    required this.buyer,
    required this.seller,
    this.items = const [],
    required this.financials,
    this.conversationId,
    this.inspectionDeadlineAt,
    this.hasSubmittedReview = false,
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String orderCode;
  final String orderType;
  final String status;
  final MarketPartyContact buyer;
  final MarketPartyContact seller;
  final List<MarketOrderLineItem> items;
  final MarketOrderFinancials financials;
  final String? conversationId;
  final DateTime? inspectionDeadlineAt;
  final bool hasSubmittedReview;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  factory MarketOrderDetail.fromJson(Map<String, dynamic> json) {
    final buyerRaw = json['buyer'] is Map
        ? Map<String, dynamic>.from(json['buyer'] as Map)
        : const <String, dynamic>{};
    final sellerRaw = json['seller'] is Map
        ? Map<String, dynamic>.from(json['seller'] as Map)
        : const <String, dynamic>{};
    final financialsRaw = json['financials'] is Map
        ? Map<String, dynamic>.from(json['financials'] as Map)
        : const <String, dynamic>{};
    final itemsRaw = json['items'];
    return MarketOrderDetail(
      id: (json['id'] ?? '').toString(),
      orderCode: (json['orderCode'] ?? '').toString(),
      orderType: (json['orderType'] ?? 'PURCHASE').toString(),
      status: (json['status'] ?? 'PENDING_PAYMENT').toString(),
      buyer: MarketPartyContact.fromJson(buyerRaw),
      seller: MarketPartyContact.fromJson(sellerRaw),
      items: itemsRaw is List
          ? itemsRaw
              .whereType<Map>()
              .map(
                (e) =>
                    MarketOrderLineItem.fromJson(Map<String, dynamic>.from(e)),
              )
              .toList()
          : const [],
      financials: MarketOrderFinancials.fromJson(financialsRaw),
      conversationId: _nonEmptyString(json['conversationId']),
      inspectionDeadlineAt: _parseDate(json['inspectionDeadlineAt']),
      hasSubmittedReview: json['hasSubmittedReview'] == true,
      createdAt: _parseDate(json['createdAt']),
      updatedAt: _parseDate(json['updatedAt']),
    );
  }
}

/// Thông tin ví AnalogHub (`WalletSummaryResponse.java`).
class WalletSummary {
  const WalletSummary({
    required this.walletId,
    this.ownerUserId,
    this.walletType = 'PERSONAL',
    required this.availableBalanceVnd,
    required this.lockedBalanceVnd,
    required this.totalBalanceVnd,
    required this.pendingEscrowReceivableVnd,
    this.currency = 'VND',
    this.updatedAt,
  });

  final String walletId;
  final String? ownerUserId;
  final String walletType;
  final num availableBalanceVnd;
  final num lockedBalanceVnd;
  final num totalBalanceVnd;
  final num pendingEscrowReceivableVnd;
  final String currency;
  final DateTime? updatedAt;

  factory WalletSummary.fromJson(Map<String, dynamic> json) {
    final available = _toNum(
      json['availableBalanceVnd'] ?? json['availableBalance'],
    );
    final locked = _toNum(json['lockedBalanceVnd'] ?? json['lockedBalance']);
    final total = json['totalBalanceVnd'] != null
        ? _toNum(json['totalBalanceVnd'])
        : available + locked;
    return WalletSummary(
      walletId: (json['walletId'] ?? '').toString(),
      ownerUserId: _nonEmptyString(json['ownerUserId']),
      walletType: (json['walletType'] ?? 'PERSONAL').toString(),
      availableBalanceVnd: available,
      lockedBalanceVnd: locked,
      totalBalanceVnd: total,
      pendingEscrowReceivableVnd: _toNum(json['pendingEscrowReceivableVnd']),
      currency: (json['currency'] ?? 'VND').toString(),
      updatedAt: _parseDate(json['updatedAt']),
    );
  }
}

/// Bút toán biến động số dư (`WalletLedgerEntryDto.java`).
class WalletLedgerEntry {
  const WalletLedgerEntry({
    required this.ledgerEntryId,
    required this.entryDirection,
    required this.entryType,
    required this.amountVnd,
    required this.balanceAfterVnd,
    this.referenceType,
    this.referenceId,
    this.createdAt,
  });

  final String ledgerEntryId;
  final String entryDirection;
  final String entryType;
  final num amountVnd;
  final num balanceAfterVnd;
  final String? referenceType;
  final String? referenceId;
  final DateTime? createdAt;

  bool get isCredit => entryDirection.toUpperCase() == 'CREDIT';

  factory WalletLedgerEntry.fromJson(Map<String, dynamic> json) {
    return WalletLedgerEntry(
      ledgerEntryId: (json['ledgerEntryId'] ?? json['id'] ?? '').toString(),
      entryDirection: (json['entryDirection'] ?? 'CREDIT').toString(),
      entryType: (json['entryType'] ?? 'ESCROW_RELEASE').toString(),
      amountVnd: _toNum(json['amountVnd']),
      balanceAfterVnd: _toNum(json['balanceAfterVnd']),
      referenceType: _nonEmptyString(json['referenceType']),
      referenceId: _nonEmptyString(json['referenceId']),
      createdAt: _parseDate(json['createdAt']),
    );
  }
}

/// Yêu cầu rút tiền về ngân hàng (`PayoutSummaryDto.java` / `PayoutResponse.java`).
class PayoutItem {
  const PayoutItem({
    required this.payoutId,
    required this.amountVnd,
    required this.bankCode,
    required this.bankAccountNo,
    required this.bankAccountName,
    required this.status,
    this.bankTransferRef,
    this.createdAt,
    this.completedAt,
  });

  final String payoutId;
  final num amountVnd;
  final String bankCode;
  final String bankAccountNo;
  final String bankAccountName;
  final String status;
  final String? bankTransferRef;
  final DateTime? createdAt;
  final DateTime? completedAt;

  factory PayoutItem.fromJson(Map<String, dynamic> json) {
    return PayoutItem(
      payoutId: (json['payoutId'] ?? json['id'] ?? '').toString(),
      amountVnd: _toNum(json['amountVnd']),
      bankCode: (json['bankCode'] ?? '').toString(),
      bankAccountNo: (json['bankAccountNo'] ?? '').toString(),
      bankAccountName: (json['bankAccountName'] ?? '').toString(),
      status: (json['status'] ?? 'PENDING_APPROVAL').toString(),
      bankTransferRef: _nonEmptyString(json['bankTransferRef']),
      createdAt: _parseDate(json['createdAt']),
      completedAt: _parseDate(json['completedAt']),
    );
  }
}

/// Phản hồi khởi tạo thanh toán (`CheckoutResponse.java`).
class CheckoutResult {
  const CheckoutResult({
    required this.transactionId,
    required this.txnCode,
    required this.paymentPurpose,
    required this.referenceId,
    required this.gatewayProvider,
    required this.amountVnd,
    required this.status,
    this.checkoutUrl,
    this.expiresAt,
    this.paidAt,
  });

  final String transactionId;
  final String txnCode;
  final String paymentPurpose;
  final String referenceId;
  final String gatewayProvider;
  final num amountVnd;
  final String status;
  final String? checkoutUrl;
  final DateTime? expiresAt;
  final DateTime? paidAt;

  factory CheckoutResult.fromJson(Map<String, dynamic> json) {
    return CheckoutResult(
      transactionId: (json['transactionId'] ?? '').toString(),
      txnCode: (json['txnCode'] ?? '').toString(),
      paymentPurpose: (json['paymentPurpose'] ?? '').toString(),
      referenceId: (json['referenceId'] ?? '').toString(),
      gatewayProvider: (json['gatewayProvider'] ?? 'VNPAY').toString(),
      amountVnd: _toNum(json['amountVnd']),
      status: (json['status'] ?? 'INITIATED').toString(),
      checkoutUrl: _nonEmptyString(json['checkoutUrl']),
      expiresAt: _parseDate(json['expiresAt']),
      paidAt: _parseDate(json['paidAt']),
    );
  }
}

/// Trạng thái giao dịch thanh toán (`TransactionStatusResponse.java`).
class TransactionStatus {
  const TransactionStatus({
    required this.transactionId,
    required this.txnCode,
    required this.paymentPurpose,
    required this.referenceId,
    required this.gatewayProvider,
    this.gatewayTxnNo,
    required this.amountVnd,
    required this.status,
    this.paidAt,
  });

  final String transactionId;
  final String txnCode;
  final String paymentPurpose;
  final String referenceId;
  final String gatewayProvider;
  final String? gatewayTxnNo;
  final num amountVnd;
  final String status;
  final DateTime? paidAt;

  bool get isSucceeded => status.toUpperCase() == 'SUCCEEDED';

  factory TransactionStatus.fromJson(Map<String, dynamic> json) {
    return TransactionStatus(
      transactionId: (json['transactionId'] ?? '').toString(),
      txnCode: (json['txnCode'] ?? '').toString(),
      paymentPurpose: (json['paymentPurpose'] ?? '').toString(),
      referenceId: (json['referenceId'] ?? '').toString(),
      gatewayProvider: (json['gatewayProvider'] ?? 'VNPAY').toString(),
      gatewayTxnNo: _nonEmptyString(json['gatewayTxnNo']),
      amountVnd: _toNum(json['amountVnd']),
      status: (json['status'] ?? 'INITIATED').toString(),
      paidAt: _parseDate(json['paidAt']),
    );
  }
}

/// Kết quả trả về từ màn hình VNPay WebView.
class VnpayPaymentResult {
  const VnpayPaymentResult({
    required this.succeeded,
    this.cancelled = false,
    required this.message,
    this.txnCode,
    this.amountVnd,
  });

  final bool succeeded;
  final bool cancelled;
  final String message;
  final String? txnCode;
  final num? amountVnd;
}
