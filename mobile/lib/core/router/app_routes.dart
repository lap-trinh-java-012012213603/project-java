/// Định tuyến tập trung toàn ứng dụng Mobile AnalogHub.
abstract final class AppRoutes {
  // Xác thực (MOB-02 sẽ thay màn hình thật vào các route này)
  static const String login = '/login';
  static const String register = '/register';
  static const String forgotPassword = '/forgot-password';

  // Photographer 5-tab Shell
  static const String explore = '/explore';
  static const String marketplace = '/marketplace';
  static const String archive = '/archive';
  static const String aiAssistant = '/ai';
  static const String profile = '/profile';

  // Shipper 4-tab Shell (yêu cầu role DELIVERY_PARTNER)
  static const String shipperPrefix = '/shipper';
  static const String shipperAvailable = '/shipper/available';
  static const String shipperActive = '/shipper/active';
  static const String shipperEarnings = '/shipper/earnings';
  static const String shipperAccount = '/shipper/account';
}
