import '../../../core/widgets/analog_badge.dart';
import 'orders_wallet_models.dart';

/// Danh sách ngân hàng phổ biến cho biểu mẫu rút tiền AnalogHub.
const List<({String code, String label})> bankOptions = [
  (code: 'VCB', label: 'Vietcombank (VCB)'),
  (code: 'TCB', label: 'Techcombank (TCB)'),
  (code: 'MB', label: 'MB Bank (MB)'),
  (code: 'ACB', label: 'ACB'),
  (code: 'TPB', label: 'TPBank (TPB)'),
  (code: 'BIDV', label: 'BIDV'),
  (code: 'VPB', label: 'VPBank (VPB)'),
  (code: 'VIB', label: 'VIB'),
  (code: 'MSB', label: 'MSB'),
  (code: 'OCB', label: 'OCB'),
  (code: 'SHB', label: 'SHB'),
  (code: 'SACOMBANK', label: 'Sacombank'),
];

const List<String> labDisputeReasons = [
  'DAMAGED_NEGATIVE',
  'SEVERE_SCAN_DEFECT',
  'SLA_EXTREME_DELAY',
];

const List<String> marketDisputeReasons = [
  'ITEM_NOT_AS_DESCRIBED',
  'SHUTTER_METER_DEFECT',
  'COUNTERFEIT_OR_MISSING_ITEM',
];

/// Chuẩn hóa tên chủ tài khoản về chữ in hoa ASCII không dấu khớp `@Pattern("^[A-Z ]+$")`.
String normalizeBankAccountName(String raw) {
  const diacriticGroups = <String, String>{
    'àáạảãâầấậẩẫăằắặẳẵ': 'a',
    'ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ': 'A',
    'èéẹẻẽêềếệểễ': 'e',
    'ÈÉẸẺẼÊỀẾỆỂỄ': 'E',
    'ìíịỉĩ': 'i',
    'ÌÍỊỈĨ': 'I',
    'òóọỏõôồốộổỗơờớợởỡ': 'o',
    'ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ': 'O',
    'ùúụủũưừứựửữ': 'u',
    'ÙÚỤỦŨƯỪỨỰỬỮ': 'U',
    'ỳýỵỷỹ': 'y',
    'ỲÝỴỶỸ': 'Y',
    'đ': 'd',
    'Đ': 'D',
  };

  final buffer = StringBuffer();
  for (final rune in raw.runes) {
    final ch = String.fromCharCode(rune);
    String? mapped;
    for (final entry in diacriticGroups.entries) {
      if (entry.key.contains(ch)) {
        mapped = entry.value;
        break;
      }
    }
    buffer.write(mapped ?? ch);
  }

  return buffer
      .toString()
      .toUpperCase()
      .replaceAll(RegExp(r'[^A-Z ]'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

String formatFulfillmentInLabel(String? code) {
  return switch (code?.toUpperCase()) {
    'PICKUP_DELIVERY' => 'Shipper đến lấy phim tận nơi',
    _ => 'Tự mang phim đến tiệm Lab',
  };
}

String formatFulfillmentOutLabel(String? code) {
  return switch (code?.toUpperCase()) {
    'SELF_PICKUP_NEGATIVE' => 'Tự ghé tiệm nhận phim gốc',
    'RETURN_DELIVERY_NEGATIVE' => 'Giao trả phim gốc tận nhà',
    _ => 'Chỉ nhận ảnh số Online',
  };
}

String formatRollStatusLabel(String? status) {
  return switch (status?.toUpperCase()) {
    'AWAITING_CHECKIN' => 'Chờ check-in quầy Lab',
    'CHECKED_IN' => 'Đã check-in QR',
    'DEVELOPING' => 'Đang tráng hóa chất',
    'WASHING_DRYING' => 'Đang rửa & sấy khô',
    'SCANNING' => 'Đang quét ảnh số',
    'POST_PROCESSING_QC' => 'Đang chỉnh màu & kiểm tra',
    'COMPLETED' => 'Đã hoàn thành',
    'BLANK_ROLL_DETECTED' => 'Cuộn trắng — Hoàn 100% phí scan',
    'NEGATIVE_RETURNED' => 'Đã giao trả phim gốc',
    'CANCELLED' => 'Đã hủy cuộn',
    _ => 'Đang xử lý',
  };
}

String formatPayoutStatusLabel(String? status) {
  return switch (status?.toUpperCase()) {
    'PENDING_APPROVAL' || 'PENDING' => 'Đang chờ đối soát chuyển khoản',
    'PROCESSING' => 'Đang chuyển khoản về ngân hàng',
    'COMPLETED' || 'SETTLED' => 'Đã chuyển về ngân hàng thành công',
    'REJECTED' => 'Yêu cầu rút tiền bị từ chối',
    _ => 'Đang xử lý',
  };
}

AnalogBadgeVariant payoutStatusVariant(String? status) {
  return switch (status?.toUpperCase()) {
    'COMPLETED' || 'SETTLED' => AnalogBadgeVariant.sage,
    'REJECTED' => AnalogBadgeVariant.brick,
    'PROCESSING' => AnalogBadgeVariant.terracotta,
    _ => AnalogBadgeVariant.amber,
  };
}

String formatDeliveryProviderLabel(String? provider) {
  return switch (provider?.toUpperCase()) {
    'AHAMOVE' => 'Tài xế Ahamove',
    'LALAMOVE' => 'Tài xế Lalamove',
    'INTERNAL_DRIVER' => 'Đối tác Giao nhận AnalogHub',
    'MOCK' => 'Đối tác Giao nhận thử nghiệm',
    _ => 'Đối tác Giao nhận',
  };
}

String formatDeliveryStatusLabel(String? status) {
  return switch (status?.toUpperCase()) {
    'CREATED' || 'SEARCHING_DRIVER' => 'Đang tìm tài xế gần bạn',
    'DRIVER_ASSIGNED' => 'Tài xế đã nhận chuyến',
    'PICKED_UP' => 'Đã lấy phim / thiết bị',
    'IN_TRANSIT' => 'Đang trên đường giao',
    'DELIVERED' => 'Đã giao tận nơi',
    'FAILED' => 'Giao nhận gặp sự cố',
    'CANCELLED' => 'Đã hủy chuyến giao',
    _ => 'Đang điều phối giao nhận',
  };
}

String formatDisputeReasonLabel(String? code) {
  return switch (code?.toUpperCase()) {
    'DAMAGED_NEGATIVE' => 'Phim gốc bị xước hoặc hư hại',
    'SEVERE_SCAN_DEFECT' => 'File ảnh scan lỗi màu hoặc sọc nặng',
    'SLA_EXTREME_DELAY' => 'Trễ hẹn trả ảnh quá lâu',
    'ITEM_NOT_AS_DESCRIBED' => 'Ngoại hình hoặc thấu kính không đúng mô tả',
    'SHUTTER_METER_DEFECT' => 'Cơ tốc màn trập hoặc đo sáng gặp lỗi',
    'COUNTERFEIT_OR_MISSING_ITEM' => 'Thiếu phụ kiện hoặc sai thiết bị',
    _ => 'Yêu cầu hỗ trợ đơn hàng',
  };
}

String formatShortTimeDateVi(DateTime? date) {
  if (date == null) return '';
  final local = date.toLocal();
  final hh = local.hour.toString().padLeft(2, '0');
  final mm = local.minute.toString().padLeft(2, '0');
  final dd = local.day.toString().padLeft(2, '0');
  final mo = local.month.toString().padLeft(2, '0');
  return '$hh:$mm · $dd/$mo';
}

bool matchesOrderStatusFilter(String? rawStatus, OrderStatusFilter filter) {
  if (filter == OrderStatusFilter.all) return true;
  final s = (rawStatus ?? '').toUpperCase();
  return switch (filter) {
    OrderStatusFilter.all => true,
    OrderStatusFilter.pendingPayment => s == 'PENDING_PAYMENT',
    OrderStatusFilter.completed => s == 'COMPLETED',
    OrderStatusFilter.cancelled => s == 'CANCELLED' || s == 'REFUNDED',
    OrderStatusFilter.processing =>
      s != 'PENDING_PAYMENT' &&
          s != 'COMPLETED' &&
          s != 'CANCELLED' &&
          s != 'REFUNDED',
  };
}

bool canCancelLabOrder(String? status) {
  final s = (status ?? '').toUpperCase();
  return s == 'PENDING_PAYMENT' ||
      s == 'PAID_WAITING_FILM' ||
      s == 'CONFIRMED' ||
      s == 'AWAITING_DROP_OFF';
}

bool canReviewLabOrder(String? status) {
  final s = (status ?? '').toUpperCase();
  return s == 'COMPLETED' || s == 'SCAN_DELIVERED';
}

bool canDisputeLabOrder(String? status) {
  final s = (status ?? '').toUpperCase();
  return s == 'IN_DELIVERY_TO_LAB' ||
      s == 'IN_LAB_PROCESSING' ||
      s == 'SCAN_DELIVERED' ||
      s == 'RETURNING_NEGATIVE' ||
      s == 'RECEIVED_AT_LAB' ||
      s == 'CHECKED_IN' ||
      s == 'DEVELOPING' ||
      s == 'SCANNING' ||
      s == 'COMPLETED';
}

bool canSellerShipMarketOrder(String? status) {
  final s = (status ?? '').toUpperCase();
  return s == 'ESCROW_HELD_AWAITING_SHIP' ||
      s == 'ESCROW_HELD' ||
      s == 'PAID' ||
      s == 'AWAITING_SHIPMENT';
}

bool canBuyerConfirmMarketOrder(String? status) {
  final s = (status ?? '').toUpperCase();
  return s == 'DELIVERED_INSPECTING' || s == 'DELIVERED';
}

AnalogBadgeVariant badgeVariantForOrderStatus(String? status) {
  final s = (status ?? '').toUpperCase();
  if (s == 'COMPLETED' || s == 'SCAN_DELIVERED') {
    return AnalogBadgeVariant.sage;
  }
  if (s == 'CANCELLED' || s == 'REFUNDED' || s == 'DISPUTED') {
    return AnalogBadgeVariant.brick;
  }
  if (s == 'PENDING_PAYMENT' ||
      s == 'DELIVERED_INSPECTING' ||
      s == 'DELIVERED' ||
      s == 'PAID_WAITING_FILM') {
    return AnalogBadgeVariant.amber;
  }
  return AnalogBadgeVariant.terracotta;
}

int _rollStatusToStage(String? status) {
  return switch ((status ?? '').toUpperCase()) {
    'AWAITING_CHECKIN' => 2,
    'CHECKED_IN' => 3,
    'DEVELOPING' || 'WASHING_DRYING' => 4,
    'SCANNING' || 'POST_PROCESSING_QC' => 5,
    'COMPLETED' || 'NEGATIVE_RETURNED' || 'BLANK_ROLL_DETECTED' => 6,
    _ => 1,
  };
}

/// Quy đổi trạng thái đơn Lab + tiến độ cuộn phim realtime về 6 bước buồng tối (1..6).
/// Trả về `0` nếu đơn đã hủy hoặc hoàn tiền.
int resolveDarkroomStageIndex(
  String orderStatus,
  List<FilmRollLiveStatus> rolls,
) {
  final s = orderStatus.toUpperCase();
  if (s == 'CANCELLED' || s == 'REFUNDED') {
    return 0;
  }

  final orderStage = switch (s) {
    'PENDING_PAYMENT' || 'PAID_WAITING_FILM' || 'CONFIRMED' => 1,
    'IN_DELIVERY_TO_LAB' || 'IN_TRANSIT_TO_LAB' || 'AWAITING_DROP_OFF' => 2,
    'RECEIVED_AT_LAB' || 'CHECKED_IN' => 3,
    'IN_LAB_PROCESSING' || 'DEVELOPING' || 'WASHING_DRYING' => 4,
    'SCANNING' || 'POST_PROCESSING_QC' || 'UPLOADED' => 5,
    'SCAN_DELIVERED' ||
    'RETURNING_NEGATIVE' ||
    'COMPLETED' ||
    'NEGATIVE_RETURNED' =>
      6,
    _ => 1,
  };

  var maxRollStage = 0;
  for (final roll in rolls) {
    if (roll.status.toUpperCase() == 'CANCELLED') continue;
    final st = _rollStatusToStage(roll.status);
    if (st > maxRollStage) {
      maxRollStage = st;
    }
  }

  return orderStage >= maxRollStage ? orderStage : maxRollStage;
}
