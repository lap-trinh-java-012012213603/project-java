import 'package:dio/dio.dart';

/// Ngoại lệ API đã chuẩn hóa mã lỗi & thông điệp tiếng Việt thân thiện.
class ApiException implements Exception {
  const ApiException({
    required this.message,
    this.code,
    this.statusCode,
    this.fieldErrors = const [],
  });

  final String message;
  final String? code;
  final int? statusCode;
  final List<ApiFieldError> fieldErrors;

  @override
  String toString() =>
      'ApiException(statusCode: $statusCode, code: $code, message: $message)';
}

class ApiFieldError {
  const ApiFieldError({required this.field, required this.message});

  final String field;
  final String message;

  factory ApiFieldError.fromJson(Map<String, dynamic> json) {
    return ApiFieldError(
      field: (json['field'] ?? '').toString(),
      message: (json['message'] ?? '').toString(),
    );
  }
}

/// Bóc dữ liệu tương thích cả phong bì `ApiResponse<T>` (`{success, code, message, data}`)
/// lẫn DTO/List/primitive trần từ Backend.
T unwrapApiData<T>(dynamic payload, [T Function(dynamic raw)? fromJson]) {
  dynamic resolved = payload;

  if (payload is Map &&
      payload.containsKey('success') &&
      payload.containsKey('data')) {
    final success = payload['success'];
    if (success == false) {
      final code = (payload['code'] ?? payload['errorCode'])?.toString();
      final serverMessage = payload['message']?.toString();
      throw ApiException(
        code: code,
        message: _resolveFriendlyMessage(code, serverMessage),
      );
    }
    resolved = payload['data'];
  }

  if (fromJson != null) {
    return fromJson(resolved);
  }
  return resolved as T;
}

/// Dữ liệu phân trang tương thích cả key `items` lẫn `item` từ backend.
class ApiPage<T> {
  const ApiPage({
    required this.items,
    required this.page,
    required this.size,
    required this.totalElements,
    required this.totalPages,
    required this.hasNext,
    required this.hasPrevious,
  });

  final List<T> items;
  final int page;
  final int size;
  final int totalElements;
  final int totalPages;
  final bool hasNext;
  final bool hasPrevious;

  factory ApiPage.fromJson(
    Map<String, dynamic> json,
    T Function(dynamic item) itemFromJson,
  ) {
    final rawItems = json['items'] ?? json['item'];
    final items = rawItems is List
        ? rawItems.map(itemFromJson).toList()
        : <T>[];
    final page = _toInt(json['page']);
    final size = _toInt(json['size'], fallback: 20);
    final totalElements = _toInt(json['totalElements'], fallback: items.length);
    final totalPages = _toInt(
      json['totalPages'],
      fallback: size > 0 ? (totalElements / size).ceil() : 0,
    );
    return ApiPage<T>(
      items: items,
      page: page,
      size: size,
      totalElements: totalElements,
      totalPages: totalPages,
      hasNext: json['hasNext'] is bool
          ? json['hasNext'] as bool
          : page + 1 < totalPages,
      hasPrevious: json['hasPrevious'] is bool
          ? json['hasPrevious'] as bool
          : page > 0,
    );
  }

  static int _toInt(dynamic value, {int fallback = 0}) {
    if (value is int) return value;
    if (value is num) return value.toInt();
    if (value is String) return int.tryParse(value) ?? fallback;
    return fallback;
  }
}

class ApiCursorPage<T> {
  const ApiCursorPage({
    required this.items,
    required this.nextCursor,
    required this.hasMore,
    required this.limit,
  });

  final List<T> items;
  final String? nextCursor;
  final bool hasMore;
  final int limit;

  factory ApiCursorPage.fromJson(
    Map<String, dynamic> json,
    T Function(dynamic item) itemFromJson,
  ) {
    final rawItems = json['items'];
    return ApiCursorPage<T>(
      items: rawItems is List ? rawItems.map(itemFromJson).toList() : <T>[],
      nextCursor: json['nextCursor']?.toString(),
      hasMore: json['hasMore'] == true,
      limit: json['limit'] is num ? (json['limit'] as num).toInt() : 20,
    );
  }
}

const Map<String, String> _errorMessageMap = {
  'UNAUTHORIZED': 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  'SEC_TOKEN_EXPIRED': 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  'SEC_TOKEN_MISSING': 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  'FORBIDDEN': 'Bạn không có quyền thực hiện thao tác này.',
  'TOKEN_REUSE_DETECTED':
      'Cảnh báo bảo mật: Vui lòng đăng nhập lại để bảo vệ tài khoản.',
  'IAM_REFRESH_TOKEN_REUSE_DETECTED':
      'Cảnh báo bảo mật: Vui lòng đăng nhập lại để bảo vệ tài khoản.',
  'SEC_ACCOUNT_SUSPENDED':
      'Tài khoản của bạn hiện đang tạm khóa. Vui lòng liên hệ hỗ trợ.',
  'LAB_CAPACITY_EXCEEDED':
      'Phòng Lab đã nhận đủ số cuộn phim trong ngày. Vui lòng chọn ngày hoặc tiệm khác.',
  'ORDER_PAYMENT_TIMEOUT':
      'Đơn hàng đã quá thời gian thanh toán 15 phút. Vui lòng đặt lại đơn mới.',
  'INSUFFICIENT_WALLET_BALANCE':
      'Số dư khả dụng trong ví hiện chưa đủ để thực hiện giao dịch này.',
  'ESCROW_HOLD_FROZEN':
      'Khoản tiền đơn hàng đang được tạm giữ để bộ phận hỗ trợ xác minh.',
  'DISPUTE_WINDOW_EXPIRED':
      'Đơn hàng đã quá thời hạn 72 giờ kiểm tra và gửi yêu cầu hỗ trợ.',
  'CV_IMAGE_UNREADABLE':
      'Tệp ảnh chưa rõ nét để Trợ lý AI phân tích. Vui lòng thử lại với tấm ảnh khác.',
  'RAG_NO_RELEVANT_KNOWLEDGE':
      'Trợ lý chưa tìm thấy tài liệu phù hợp cho câu hỏi này. Bạn hãy thử diễn đạt chi tiết hơn nhé.',
  'RATE_LIMIT_EXCEEDED':
      'Bạn đang thao tác hơi nhanh. Vui lòng chờ khoảng 1 phút rồi thử lại.',
  'CMN_RATE_LIMIT_EXCEEDED':
      'Bạn đang thao tác hơi nhanh. Vui lòng chờ khoảng 1 phút rồi thử lại.',
};

String _resolveFriendlyMessage(String? code, String? serverMessage) {
  if (code != null && _errorMessageMap.containsKey(code)) {
    return _errorMessageMap[code]!;
  }
  if (serverMessage != null && serverMessage.trim().isNotEmpty) {
    return serverMessage.trim();
  }
  return 'Đã có sự cố xảy ra. Vui lòng thử lại.';
}

/// Chuyển đổi bất kỳ lỗi Dio / ngoại lệ nào thành thông điệp tiếng Việt dễ hiểu.
String parseApiError(Object error) {
  if (error is ApiException) {
    return error.message;
  }
  if (error is DioException) {
    final data = error.response?.data;
    if (data is Map) {
      final code = (data['code'] ?? data['errorCode'])?.toString();
      final message = data['message']?.toString();
      return _resolveFriendlyMessage(code, message);
    }
    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout) {
      return 'Kết nối quá thời gian phản hồi. Vui lòng kiểm tra mạng và thử lại.';
    }
    if (error.type == DioExceptionType.connectionError) {
      return 'Không thể kết nối đến máy chủ AnalogHub. Vui lòng kiểm tra mạng.';
    }
    if (error.response?.statusCode == 500) {
      return 'Hệ thống đang bận xử lý. Vui lòng thử lại sau ít phút.';
    }
  }
  return 'Đã có sự cố xảy ra. Vui lòng thử lại.';
}
