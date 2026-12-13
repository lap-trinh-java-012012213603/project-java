import 'package:intl/intl.dart';

/// Bộ định dạng tiền tệ, ngày giờ và nhãn tiếng Việt chuẩn AnalogHub.
///
/// Tuân thủ chính sách nội dung người dùng cuối trên Stitch: không hiển thị
/// raw enum backend (`FMT_135`, `C41`, `NEAR_MINT`, `PENDING_PAYMENT`...).
final NumberFormat _vndNumberFormat = NumberFormat('#,##0', 'vi_VN');

String formatVnd(num? amount, {String? freeLabel}) {
  if (amount == null || amount.isNaN || amount.isInfinite) {
    return 'Liên hệ';
  }
  if (amount == 0 && freeLabel != null) {
    return freeLabel;
  }
  return '${_vndNumberFormat.format(amount.round())} ₫';
}

/// Rút gọn hiển thị giá trên pin bản đồ (vd: `65000` -> `65k`, `1200000` -> `1,2tr`).
String formatCompactVnd(num? amount) {
  if (amount == null || amount.isNaN || amount.isInfinite) {
    return 'Liên hệ';
  }
  final rounded = amount.round();
  if (rounded >= 1000000) {
    final millions = rounded / 1000000;
    final formatted = millions == millions.roundToDouble()
        ? millions.toInt().toString()
        : millions.toStringAsFixed(1).replaceAll('.', ',');
    return '${formatted}tr';
  }
  if (rounded >= 1000) {
    return '${(rounded / 1000).round()}k';
  }
  return '$rounded ₫';
}

DateTime? _parseDate(Object? value) {
  if (value == null) return null;
  if (value is DateTime) return value.toLocal();
  if (value is String && value.trim().isNotEmpty) {
    return DateTime.tryParse(value.trim())?.toLocal();
  }
  return null;
}

String _twoDigits(int value) => value.toString().padLeft(2, '0');

String formatDateVi(Object? value) {
  final date = _parseDate(value);
  if (date == null) return '';
  return '${_twoDigits(date.day)}/${_twoDigits(date.month)}/${date.year}';
}

String formatMonthYearVi(Object? value) {
  final date = _parseDate(value);
  if (date == null) return 'Thành viên mới';
  return 'Thành viên từ thg ${date.month}, ${date.year}';
}

String formatDateTimeVi(Object? value) {
  final date = _parseDate(value);
  if (date == null) return '';
  return '${_twoDigits(date.hour)}:${_twoDigits(date.minute)} '
      '${_twoDigits(date.day)}/${_twoDigits(date.month)}/${date.year}';
}

String formatRelativeTimeVi(Object? value, {DateTime? now}) {
  final date = _parseDate(value);
  if (date == null) return '';
  final diff = (now ?? DateTime.now()).difference(date);
  if (diff.inMinutes < 1) return 'Vừa xong';
  if (diff.inMinutes < 60) return '${diff.inMinutes} phút trước';
  if (diff.inHours < 24) return '${diff.inHours} giờ trước';
  if (diff.inDays < 30) return '${diff.inDays} ngày trước';
  return formatDateVi(date);
}

String formatDaysRemainingVi(Object? value, {DateTime? now}) {
  final target = _parseDate(value);
  if (target == null) return '';
  final diffHours = target.difference(now ?? DateTime.now()).inHours;
  final diffDays = (diffHours / 24).ceil();
  if (diffDays <= 0) return 'Sắp hết hạn lưu bản gốc';
  return 'Lưu bản gốc thêm $diffDays ngày';
}

String formatCountdown72h(Object? deadline, {DateTime? now}) {
  final target = _parseDate(deadline);
  if (target == null) return 'Đang trong 72h kiểm tra máy';
  final diff = target.difference(now ?? DateTime.now());
  if (diff.inSeconds <= 0) return 'Đã hết hạn 72h kiểm tra';
  final hours = diff.inHours;
  final minutes = diff.inMinutes.remainder(60);
  return 'Còn $hours giờ $minutes phút kiểm tra máy';
}

String formatFileSizeVi(int? bytes) {
  if (bytes == null || bytes <= 0) return '0 MB';
  const kb = 1024;
  const mb = 1024 * 1024;
  const gb = 1024 * 1024 * 1024;
  if (bytes < mb) {
    final value = (bytes / kb).round();
    return '${value < 1 ? 1 : value} KB';
  }
  if (bytes < gb) {
    return '${(bytes / mb).toStringAsFixed(1)} MB';
  }
  return '${(bytes / gb).toStringAsFixed(2)} GB';
}

const Map<String, String> _filmFormatLabels = {
  'FMT_135': 'Phim 35mm',
  '135': 'Phim 35mm',
  '35MM': 'Phim 35mm',
  'FMT_120': 'Khổ trung 120',
  '120': 'Khổ trung 120',
  'FMT_SHEET': 'Phim tấm khổ lớn',
  'FMT_110': 'Phim bỏ túi 110',
  'HALF_FRAME': 'Nửa khung 35mm',
};

String formatFilmFormatLabel(String? code) {
  if (code == null || code.isEmpty) return 'Phim cuộn';
  return _filmFormatLabels[code.toUpperCase()] ?? 'Phim cuộn';
}

const Map<String, String> _processLabels = {
  'C41': 'Phim màu C-41',
  'ECN2': 'Điện ảnh ECN-2',
  'BW': 'Đen trắng thủ công',
  'B_W': 'Đen trắng thủ công',
  'E6': 'Phim dương bản E-6',
};

String formatProcessLabel(String? code) {
  if (code == null || code.isEmpty) return 'Tráng tiêu chuẩn';
  return _processLabels[code.toUpperCase()] ?? 'Tráng tiêu chuẩn';
}

const Map<String, String> _scanResolutionLabels = {
  'NONE': 'Chỉ tráng (Không scan)',
  'STD_2000': 'Tiêu chuẩn (JPEG 2000px)',
  'HIGH_4000': 'Độ nét cao (JPEG 4000px)',
  'ULTRA_TIFF_6000': 'Chuyên nghiệp (TIFF 6000px)',
  'STD_JPEG': 'Tiêu chuẩn (JPEG)',
  'STANDARD': 'Tiêu chuẩn (JPEG)',
  'HIGH_JPEG': 'Độ nét cao (JPEG lớn)',
  'HIGH': 'Độ nét cao (JPEG lớn)',
  'TIFF_16BIT': 'Chuyên nghiệp (TIFF 16-bit)',
  'HIGH_TIFF': 'Chuyên nghiệp (TIFF 16-bit)',
  'SUPER_RES': 'Siêu nét khổ lớn',
};

String formatScanResolutionLabel(String? code) {
  if (code == null || code.isEmpty) return 'Tiêu chuẩn (JPEG)';
  return _scanResolutionLabels[code.toUpperCase()] ??
      'Quét ảnh số chất lượng cao';
}

const Map<String, String> _conditionGradeLabels = {
  'MINT': 'Sưu tầm như mới (99%)',
  'NEAR_MINT': 'Rất đẹp (97–98%)',
  'EXCELLENT': 'Ngoại hình đẹp (93–95%)',
  'VERY_GOOD': 'Hoạt động hoàn hảo (90%)',
  'USER_GOOD': 'Hoạt động tốt, trầy nhẹ',
  'GOOD': 'Hoạt động ổn định',
  'FAIR': 'Cần bảo dưỡng thêm',
  'FOR_PARTS': 'Lấy linh kiện / Trưng bày',
};

String formatConditionGradeLabel(String? code) {
  if (code == null || code.isEmpty) return 'Đã kiểm tra cơ tốc';
  return _conditionGradeLabels[code.toUpperCase()] ?? 'Đã kiểm tra cơ tốc';
}

const Map<String, String> _categoryLabels = {
  'SLR': 'Máy SLR cơ học',
  'RANGEFINDER': 'Máy ngắm thẳng (Rangefinder)',
  'POINT_AND_SHOOT': 'Máy du lịch tự động',
  'MEDIUM_FORMAT': 'Máy khổ trung 120',
  'TLR': 'Máy hai mắt (TLR)',
  'CAMERA_BODY': 'Thân máy phim',
  'LENS': 'Ống kính rời',
  'FILM_ROLL': 'Cuộn phim lẻ',
  'FILM_STOCK': 'Cuộn phim lẻ',
  'FLASH_ACCESSORY': 'Đèn Flash & Phụ kiện',
  'DARKROOM_GEAR': 'Thiết bị buồng tối',
  'ACCESSORY': 'Phụ kiện & Đo sáng',
};

String formatCategoryLabel(String? code) {
  if (code == null || code.isEmpty) return 'Thiết bị phim';
  return _categoryLabels[code.toUpperCase()] ?? 'Thiết bị phim';
}

const Map<String, String> _labOrderStatusLabels = {
  'PENDING_PAYMENT': 'Chờ thanh toán',
  'PAID_WAITING_FILM': 'Đã thanh toán — Chờ gửi phim',
  'IN_DELIVERY_TO_LAB': 'Đang giao phim đến tiệm',
  'IN_LAB_PROCESSING': 'Đang tráng & quét tại buồng tối',
  'SCAN_DELIVERED': 'Đã trả ảnh số — Chờ nhận phim gốc',
  'RETURNING_NEGATIVE': 'Đang giao trả phim gốc',
  'CONFIRMED': 'Đã xác nhận, chờ gửi phim',
  'AWAITING_DROP_OFF': 'Chờ gửi phim tới tiệm',
  'IN_TRANSIT_TO_LAB': 'Đang giao phim đến tiệm',
  'RECEIVED_AT_LAB': 'Tiệm đã nhận cuộn phim',
  'CHECKED_IN': 'Đã tiếp nhận vào buồng tối',
  'DEVELOPING': 'Đang tráng hóa chất',
  'SCANNING': 'Đang quét ảnh số',
  'UPLOADED': 'Đang hoàn thiện ảnh',
  'COMPLETED': 'Đã trả ảnh vào Kho số',
  'CANCELLED': 'Đã hủy đơn',
  'DISPUTED': 'Đang hỗ trợ giải quyết khiếu nại',
  'REFUNDED': 'Đã hoàn tiền',
};

String formatLabOrderStatusLabel(String? status) {
  if (status == null || status.isEmpty) return 'Đang xử lý';
  return _labOrderStatusLabels[status.toUpperCase()] ?? 'Đang xử lý';
}

const Map<String, String> _marketOrderStatusLabels = {
  'PENDING_PAYMENT': 'Chờ thanh toán',
  'ESCROW_HELD': 'Đã thanh toán — Tiền được giữ bảo vệ',
  'ESCROW_HELD_AWAITING_SHIP': 'Đã thanh toán — Chờ người bán gửi máy',
  'PAID': 'Đã thanh toán — Chờ người bán gửi máy',
  'AWAITING_SHIPMENT': 'Người bán đang đóng gói',
  'SHIPPED': 'Đang giao đến bạn',
  'IN_TRANSIT': 'Đang giao đến bạn',
  'DELIVERED_INSPECTING': 'Đang trong 72h kiểm tra máy',
  'DELIVERED': 'Đang trong 72h kiểm tra máy',
  'COMPLETED': 'Giao dịch hoàn tất',
  'DISPUTED': 'Đang hỗ trợ giải quyết khiếu nại',
  'CANCELLED': 'Đã hủy đơn',
  'REFUNDED': 'Đã hoàn tiền cho người mua',
};

String formatMarketOrderStatusLabel(String? status) {
  if (status == null || status.isEmpty) return 'Đang xử lý';
  return _marketOrderStatusLabels[status.toUpperCase()] ?? 'Đang xử lý';
}

const Map<String, String> _walletEntryLabels = {
  'ESCROW_IN': 'Tiền bảo vệ giao dịch tạm giữ',
  'ESCROW_RELEASE': 'Tiền bán thiết bị đã về ví',
  'PLATFORM_FEE': 'Phí dịch vụ nền tảng AnalogHub',
  'BLANK_ROLL_REFUND': 'Hoàn 100% phí quét cuộn phim trắng',
  'FULL_REFUND': 'Hoàn tiền đơn hàng',
  'PAYOUT_LOCK': 'Yêu cầu rút tiền về ngân hàng',
  'PAYOUT_SETTLE': 'Chuyển khoản về ngân hàng thành công',
  'WALLET_TOPUP': 'Nạp tiền vào ví AnalogHub',
};

String formatWalletEntryLabel(String? entryType) {
  if (entryType == null || entryType.isEmpty) return 'Giao dịch ví AnalogHub';
  return _walletEntryLabels[entryType.toUpperCase()] ??
      'Giao dịch ví AnalogHub';
}

const Map<String, String> _scannerLabels = {
  'NORITSU_HS1800': 'Noritsu HS-1800',
  'NORITSU_LS600': 'Noritsu LS-600',
  'FRONTIER_SP3000': 'Fuji Frontier SP-3000',
  'FRONTIER_SP500': 'Fuji Frontier SP-500',
  'HASSELBLAD_FLEXTIGHT': 'Hasselblad Flextight X5',
  'DSLR_SCAN': 'Số hóa chuẩn màu Full-Frame',
};

String formatScannerLabel(String? code) {
  if (code == null || code.trim().isEmpty) return 'Máy quét chuyên dụng';
  final normalized = code.trim().toUpperCase();
  if (_scannerLabels.containsKey(normalized)) {
    return _scannerLabels[normalized]!;
  }
  return code
      .trim()
      .replaceAll('_', ' ')
      .split(RegExp(r'\s+'))
      .map(
        (word) => word.isEmpty
            ? ''
            : '${word[0].toUpperCase()}${word.substring(1).toLowerCase()}',
      )
      .join(' ');
}

const Map<String, String> _negativePolicyLabels = {
  'HOLD_30_DAYS': 'Tiệm giữ hộ phim gốc miễn phí 30 ngày',
  'KEEP_AT_LAB_30_DAYS': 'Tiệm giữ hộ phim gốc miễn phí 30 ngày',
  'RETURN_IMMEDIATELY': 'Gửi trả phim gốc ngay sau khi quét',
  'DISPOSE_AFTER_SCAN': 'Không cần giữ lại phim gốc',
};

String formatNegativePolicyLabel(String? code) {
  if (code == null || code.isEmpty) {
    return 'Tiệm giữ hộ phim gốc miễn phí 30 ngày';
  }
  return _negativePolicyLabels[code.toUpperCase()] ??
      'Tiệm giữ hộ phim gốc miễn phí 30 ngày';
}

const Map<String, String> _colorToneLabels = {
  'WARM_PASTEL': 'Ấm áp, dịu mắt (Portra)',
  'VINTAGE_GREEN': 'Hoài cổ ngả xanh (Fuji)',
  'VIVID_SATURATED': 'Rực rỡ nịnh mắt (Ektar / Velvia)',
  'CINEMATIC_TUNGSTEN': 'Ánh đèn điện ảnh (Cinestill)',
  'HIGH_CONTRAST_BW': 'Đen trắng tương phản mạnh',
  'FINE_GRAIN_BW': 'Đen trắng hạt mịn',
};

String formatColorToneLabel(String? tone) {
  if (tone == null || tone.isEmpty) return 'Tự nhiên';
  return _colorToneLabels[tone.toUpperCase()] ?? 'Tự nhiên';
}
