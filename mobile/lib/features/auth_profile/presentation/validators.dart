/// Bộ kiểm tra hợp lệ biểu mẫu Auth & Sổ địa chỉ khớp 100% ràng buộc Backend
/// (`RegisterUserRequest.java`, `UpsertUserAddressRequest.java`).
abstract final class AuthValidators {
  static final RegExp _emailRegex = RegExp(
    r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$',
  );

  /// Số điện thoại di động Việt Nam: đầu `0` hoặc `+84` theo sau `3|5|7|8|9` + 8 chữ số.
  static final RegExp _vnPhoneRegex = RegExp(
    r'^(0|\+84)(3|5|7|8|9)[0-9]{8}$',
  );

  /// Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.
  static final RegExp _strongPasswordRegex = RegExp(
    r'^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&_#-])[A-Za-z\d@$!%*?&_#-]{8,72}$',
  );

  static String? validateEmail(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) {
      return 'Vui lòng nhập email của bạn.';
    }
    if (trimmed.length > 150 || !_emailRegex.hasMatch(trimmed)) {
      return 'Định dạng email chưa hợp lệ.';
    }
    return null;
  }

  static String? validateLoginPassword(String? value) {
    if (value == null || value.isEmpty) {
      return 'Vui lòng nhập mật khẩu.';
    }
    return null;
  }

  static String? validateStrongPassword(String? value) {
    final raw = value ?? '';
    if (raw.isEmpty) {
      return 'Vui lòng nhập mật khẩu.';
    }
    if (raw.length < 8 || raw.length > 72) {
      return 'Mật khẩu cần từ 8 đến 72 ký tự.';
    }
    if (!_strongPasswordRegex.hasMatch(raw)) {
      return 'Cần có chữ hoa, chữ thường, chữ số và ký tự đặc biệt (@\$!%*?&_#-).';
    }
    return null;
  }

  static String? validateConfirmPassword(String? value, String password) {
    if (value == null || value.isEmpty) {
      return 'Vui lòng nhập lại mật khẩu để xác nhận.';
    }
    if (value != password) {
      return 'Mật khẩu xác nhận chưa trùng khớp.';
    }
    return null;
  }

  static String? validateVnPhone(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) {
      return 'Vui lòng nhập số điện thoại.';
    }
    if (!_vnPhoneRegex.hasMatch(trimmed)) {
      return 'Số điện thoại Việt Nam chưa hợp lệ (vd: 0912345678).';
    }
    return null;
  }

  static String? validateFullName(String? value, {String label = 'Họ và tên'}) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) {
      return 'Vui lòng nhập $label.';
    }
    if (trimmed.length < 2 || trimmed.length > 120) {
      return '$label cần từ 2 đến 120 ký tự.';
    }
    return null;
  }

  static String? validateAddressDetail(String? value) {
    final trimmed = value?.trim() ?? '';
    if (trimmed.isEmpty) {
      return 'Vui lòng nhập số nhà, tên đường chi tiết.';
    }
    if (trimmed.length < 10 || trimmed.length > 300) {
      return 'Địa chỉ chi tiết cần từ 10 đến 300 ký tự.';
    }
    return null;
  }
}
