import '../../auth_profile/models/auth_profile_models.dart';
import '../../filmlab/models/filmlab_models.dart';

/// Phí giao nhận hai chiều chuẩn cho đơn tráng phim (khớp Backend BookingService).
const num kLabDeliveryFeeVnd = 30000;

enum FulfillmentInOption {
  selfDropOff('SELF_DROP_OFF', 'Tự mang phim tới Lab', 'Miễn phí · Nhận mã QR gửi phim tại quầy'),
  pickupDelivery('PICKUP_DELIVERY', 'Shipper đến lấy phim tận nơi', 'Có hộp bảo quản chống nắng nóng (+30.000 ₫)');

  const FulfillmentInOption(this.wireValue, this.title, this.subtitle);
  final String wireValue;
  final String title;
  final String subtitle;
}

enum FulfillmentOutOption {
  digitalOnly('DIGITAL_ONLY', 'Chỉ nhận ảnh số qua Kho ảnh', 'Trả ảnh nhanh vào Kho ảnh số, giữ hoặc hủy phim gốc theo chọn'),
  selfPickupNegative('SELF_PICKUP_NEGATIVE', 'Tự ghé Lab lấy lại phim âm bản', 'Lab cắt 6 khung & bọc sleeve chống trầy miễn phí'),
  returnDeliveryNegative('RETURN_DELIVERY_NEGATIVE', 'Giao trả phim âm bản tận nơi', 'Shipper giao trả tận tay sau khi hoàn tất scan');

  const FulfillmentOutOption(this.wireValue, this.title, this.subtitle);
  final String wireValue;
  final String title;
  final String subtitle;
}

enum NegativeHandlingPolicyOption {
  hold30Days('HOLD_30_DAYS', 'Lab giữ hộ phim gốc miễn phí 30 ngày'),
  returnImmediately('RETURN_IMMEDIATELY', 'Trả phim gốc ngay sau khi tráng & quét'),
  disposeAfterScan('DISPOSE_AFTER_SCAN', 'Không cần giữ lại phim âm bản sau khi quét');

  const NegativeHandlingPolicyOption(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

enum PrintPaperSize {
  size10x15('10x15', '10×15 cm', 90000),
  size13x18('13x18', '13×18 cm', 120000);

  const PrintPaperSize(this.wireValue, this.label, this.pricePerSetVnd);
  final String wireValue;
  final String label;
  final num pricePerSetVnd;
}

enum PrintPaperFinish {
  matte('MATTE', 'Giấy lụa (Matte)'),
  glossy('GLOSSY', 'Giấy bóng (Glossy)');

  const PrintPaperFinish(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

enum BookingPaymentGateway {
  internalWallet('INTERNAL_WALLET', 'Ví AnalogHub'),
  vnpay('VNPAY', 'Cổng thanh toán VNPay QR');

  const BookingPaymentGateway(this.wireValue, this.label);
  final String wireValue;
  final String label;
}

/// Ràng buộc loại bỏ các cặp lựa chọn mâu thuẫn giữa hình thức nhận phim gốc
/// và chính sách xử lý phim âm bản (`MOB-04`).
List<NegativeHandlingPolicyOption> allowedNegativePoliciesFor(
  FulfillmentOutOption out,
) {
  return switch (out) {
    FulfillmentOutOption.digitalOnly => const [
      NegativeHandlingPolicyOption.hold30Days,
      NegativeHandlingPolicyOption.disposeAfterScan,
    ],
    FulfillmentOutOption.selfPickupNegative => const [
      NegativeHandlingPolicyOption.hold30Days,
      NegativeHandlingPolicyOption.returnImmediately,
    ],
    FulfillmentOutOption.returnDeliveryNegative => const [
      NegativeHandlingPolicyOption.returnImmediately,
    ],
  };
}

/// Chuẩn hóa chính sách phim âm bản khi người dùng đổi hình thức nhận phim gốc.
NegativeHandlingPolicyOption sanitizeNegativePolicy(
  FulfillmentOutOption out,
  NegativeHandlingPolicyOption current,
) {
  final allowed = allowedNegativePoliciesFor(out);
  if (allowed.contains(current)) return current;
  return allowed.first;
}

bool requiresDeliveryAddress(
  FulfillmentInOption fulfillmentIn,
  FulfillmentOutOption fulfillmentOut,
) {
  return fulfillmentIn == FulfillmentInOption.pickupDelivery ||
      fulfillmentOut == FulfillmentOutOption.returnDeliveryNegative;
}

num calculateLabDeliveryFeeVnd(
  FulfillmentInOption fulfillmentIn,
  FulfillmentOutOption fulfillmentOut,
) {
  return requiresDeliveryAddress(fulfillmentIn, fulfillmentOut)
      ? kLabDeliveryFeeVnd
      : 0;
}

class PrintAddOnConfig {
  const PrintAddOnConfig({
    this.enabled = false,
    this.paperSize = PrintPaperSize.size10x15,
    this.finish = PrintPaperFinish.matte,
    this.copies = 1,
  });

  final bool enabled;
  final PrintPaperSize paperSize;
  final PrintPaperFinish finish;
  final int copies;

  num get feePerRollVnd => enabled ? paperSize.pricePerSetVnd * copies : 0;

  Map<String, dynamic>? toJson() {
    if (!enabled) return null;
    return {
      'enabled': true,
      'paperSize': paperSize.wireValue,
      'finish': finish.wireValue,
      'copies': copies,
    };
  }

  PrintAddOnConfig copyWith({
    bool? enabled,
    PrintPaperSize? paperSize,
    PrintPaperFinish? finish,
    int? copies,
  }) {
    return PrintAddOnConfig(
      enabled: enabled ?? this.enabled,
      paperSize: paperSize ?? this.paperSize,
      finish: finish ?? this.finish,
      copies: copies ?? this.copies,
    );
  }
}

class BookingRollGroupItem {
  const BookingRollGroupItem({
    required this.localId,
    required this.servicePackage,
    this.filmStockId,
    this.filmStockLabel,
    this.rollQuantity = 1,
    this.pushPullStops = 0,
    this.specialInstructions = '',
    this.printOptions = const PrintAddOnConfig(),
  });

  final String localId;
  final ServicePackageItem servicePackage;
  final String? filmStockId;
  final String? filmStockLabel;
  final int rollQuantity;
  final int pushPullStops;
  final String specialInstructions;
  final PrintAddOnConfig printOptions;

  num get baseSubtotalVnd => servicePackage.unitPriceVnd * rollQuantity;
  num get printSubtotalVnd => printOptions.feePerRollVnd * rollQuantity;
  num get lineTotalVnd => baseSubtotalVnd + printSubtotalVnd;

  Map<String, dynamic> toCreateOrderItemJson() {
    final trimmedNote = specialInstructions.trim();
    return {
      'servicePackageId': servicePackage.id,
      if (filmStockId != null && filmStockId!.isNotEmpty)
        'filmStockId': filmStockId,
      'rollQuantity': rollQuantity,
      'pushPullStops': pushPullStops,
      if (trimmedNote.isNotEmpty) 'specialInstructions': trimmedNote,
      if (printOptions.enabled) 'printOptions': printOptions.toJson(),
    };
  }

  BookingRollGroupItem copyWith({
    String? filmStockId,
    bool clearFilmStock = false,
    String? filmStockLabel,
    int? rollQuantity,
    int? pushPullStops,
    String? specialInstructions,
    PrintAddOnConfig? printOptions,
  }) {
    return BookingRollGroupItem(
      localId: localId,
      servicePackage: servicePackage,
      filmStockId: clearFilmStock ? null : (filmStockId ?? this.filmStockId),
      filmStockLabel: clearFilmStock
          ? null
          : (filmStockLabel ?? this.filmStockLabel),
      rollQuantity: rollQuantity ?? this.rollQuantity,
      pushPullStops: pushPullStops ?? this.pushPullStops,
      specialInstructions: specialInstructions ?? this.specialInstructions,
      printOptions: printOptions ?? this.printOptions,
    );
  }
}

class CreatedLabOrderResult {
  const CreatedLabOrderResult({
    required this.id,
    required this.orderCode,
    required this.labId,
    required this.status,
    required this.totalAmountVnd,
    required this.subtotalVnd,
    required this.deliveryFeeVnd,
    required this.totalRolls,
  });

  final String id;
  final String orderCode;
  final String labId;
  final String status;
  final num totalAmountVnd;
  final num subtotalVnd;
  final num deliveryFeeVnd;
  final int totalRolls;

  factory CreatedLabOrderResult.fromJson(Map<String, dynamic> json) {
    num toNum(dynamic v) {
      if (v is num) return v;
      if (v is String) return num.tryParse(v) ?? 0;
      return 0;
    }

    int toInt(dynamic v) {
      if (v is int) return v;
      if (v is num) return v.toInt();
      if (v is String) return int.tryParse(v) ?? 1;
      return 1;
    }

    return CreatedLabOrderResult(
      id: (json['id'] ?? '').toString(),
      orderCode: (json['orderCode'] ?? '').toString(),
      labId: (json['labId'] ?? '').toString(),
      status: (json['status'] ?? 'PENDING_PAYMENT').toString(),
      totalAmountVnd: toNum(json['totalAmountVnd']),
      subtotalVnd: toNum(json['subtotalVnd']),
      deliveryFeeVnd: toNum(json['deliveryFeeVnd']),
      totalRolls: toInt(json['totalRolls']),
    );
  }
}

/// Kiểm tra điều kiện khóa từng bước trong Stepper đặt lịch 3 bước (`MOB-04`).
class BookingStepValidationResult {
  const BookingStepValidationResult({required this.isValid, this.errorMessage});

  final bool isValid;
  final String? errorMessage;

  static const valid = BookingStepValidationResult(isValid: true);
}

BookingStepValidationResult validateBookingStep({
  required int stepIndex,
  required List<BookingRollGroupItem> items,
  required FulfillmentInOption fulfillmentIn,
  required FulfillmentOutOption fulfillmentOut,
  required NegativeHandlingPolicyOption negativePolicy,
  required UserAddress? selectedAddress,
  required BookingPaymentGateway paymentGateway,
  required num totalAmountVnd,
  required num availableWalletBalanceVnd,
}) {
  if (stepIndex == 0) {
    if (items.isEmpty) {
      return const BookingStepValidationResult(
        isValid: false,
        errorMessage: 'Vui lòng chọn ít nhất 1 gói tráng & quét phim.',
      );
    }
    if (items.any((i) => i.rollQuantity < 1)) {
      return const BookingStepValidationResult(
        isValid: false,
        errorMessage: 'Số lượng cuộn phim mỗi gói phải từ 1 trở lên.',
      );
    }
    return BookingStepValidationResult.valid;
  }

  if (stepIndex == 1) {
    final allowed = allowedNegativePoliciesFor(fulfillmentOut);
    if (!allowed.contains(negativePolicy)) {
      return const BookingStepValidationResult(
        isValid: false,
        errorMessage:
            'Chính sách bảo quản phim âm bản đang mâu thuẫn với cách nhận phim gốc.',
      );
    }
    if (requiresDeliveryAddress(fulfillmentIn, fulfillmentOut) &&
        selectedAddress == null) {
      return const BookingStepValidationResult(
        isValid: false,
        errorMessage:
            'Vui lòng chọn hoặc thêm mới địa chỉ nhận & trả phim để tiếp tục.',
      );
    }
    return BookingStepValidationResult.valid;
  }

  // Step 2: Thanh toán
  if (paymentGateway == BookingPaymentGateway.internalWallet &&
      availableWalletBalanceVnd < totalAmountVnd) {
    return const BookingStepValidationResult(
      isValid: false,
      errorMessage:
          'Số dư khả dụng trong Ví AnalogHub chưa đủ. Vui lòng chọn VNPay QR hoặc nạp thêm tiền.',
    );
  }
  return BookingStepValidationResult.valid;
}
