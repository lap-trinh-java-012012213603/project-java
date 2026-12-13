/// Định tuyến tập trung toàn ứng dụng Mobile AnalogHub.
abstract final class AppRoutes {
  // Xác thực (MOB-02)
  static const String login = '/login';
  static const String register = '/register';
  static const String forgotPassword = '/forgot-password';

  // Photographer 5-tab Shell
  static const String explore = '/explore';
  static const String marketplace = '/marketplace';
  static const String archive = '/archive';
  static const String aiAssistant = '/ai';
  static const String profile = '/profile';

  // Khám phá Phòng Lab, Bản đồ & Đặt lịch tráng phim (MOB-03, MOB-04)
  static const String labMap = '/explore/map';
  static const String labDetail = '/labs/:slugOrId';
  static const String bookingWizard = '/labs/:slugOrId/book';

  static String labDetailPath(String slugOrId) =>
      '/labs/${Uri.encodeComponent(slugOrId)}';
  static String bookingWizardPath(String slugOrId) =>
      '/labs/${Uri.encodeComponent(slugOrId)}/book';

  // Kho ảnh số & Chi tiết cuộn phim (MOB-06)
  static const String archiveRollDetail = '/archive/rolls/:rollId';

  static String archiveRollDetailPath(String rollId) =>
      '/archive/rolls/${Uri.encodeComponent(rollId)}';

  // Màn hình phụ thuộc Hồ sơ & Thông báo (MOB-02)
  static const String addresses = '/profile/addresses';
  static const String roleApplications = '/profile/role-applications';
  static const String notifications = '/notifications';

  // Đơn hàng, Theo dõi buồng tối 6 bước, Mã QR & Ví AnalogHub (MOB-05)
  static const String ordersWallet = '/orders-wallet';
  static const String labOrderDetail = '/orders-wallet/lab/:orderId';
  static const String marketOrderDetail = '/orders-wallet/market/:orderId';

  static String ordersWalletTabPath(String tab) => '$ordersWallet?tab=$tab';
  static String labOrderDetailPath(String orderId) =>
      '/orders-wallet/lab/$orderId';
  static String marketOrderDetailPath(String orderId) =>
      '/orders-wallet/market/$orderId';

  // Chợ máy ảnh C2C & Bảo vệ 72h (MOB-07)
  static const String marketplaceCreate = '/marketplace/create';
  static const String marketplaceDetail = '/marketplace/listings/:slugOrId';
  static const String marketplaceEdit =
      '/marketplace/listings/:listingId/edit';

  static String marketplaceDetailPath(String slugOrId) =>
      '/marketplace/listings/${Uri.encodeComponent(slugOrId)}';
  static String marketplaceEditPath(String listingId) =>
      '/marketplace/listings/${Uri.encodeComponent(listingId)}/edit';

  // Nhắn tin & Đàm phán giao lưu STOMP (MOB-08)
  static const String messages = '/messages';
  static const String chatRoom = '/messages/:conversationId';

  static String chatRoomPath(
    String conversationId, {
    String? counterpartyName,
    String? counterpartyRole,
    String? contextTitle,
    num? contextPriceVnd,
    String? contextImageUrl,
    String? contextType,
    String? contextReferenceId,
  }) {
    final query = <String, String>{
      if (counterpartyName != null && counterpartyName.isNotEmpty)
        'name': counterpartyName,
      if (counterpartyRole != null && counterpartyRole.isNotEmpty)
        'role': counterpartyRole,
      if (contextTitle != null && contextTitle.isNotEmpty)
        'ctxTitle': contextTitle,
      if (contextPriceVnd != null) 'ctxPrice': '${contextPriceVnd.round()}',
      if (contextImageUrl != null && contextImageUrl.isNotEmpty)
        'ctxImg': contextImageUrl,
      if (contextType != null && contextType.isNotEmpty)
        'ctxType': contextType,
      if (contextReferenceId != null && contextReferenceId.isNotEmpty)
        'ctxRef': contextReferenceId,
    };
    final base = '/messages/${Uri.encodeComponent(conversationId)}';
    if (query.isEmpty) return base;
    return Uri(path: base, queryParameters: query).toString();
  }

  // Cộng đồng Phim, Cẩm nang Chuyên gia & Vé Workshop QR (MOB-10)
  static const String community = '/community';
  static const String communityArticleDetail = '/community/articles/:slugOrId';
  static const String communityDiscussionDetail = '/community/discussions/:id';
  static const String myWorkshopTickets = '/community/my-tickets';

  static String communityTabPath(String tab) => '$community?tab=$tab';
  static String communityArticleDetailPath(String slugOrId) =>
      '/community/articles/${Uri.encodeComponent(slugOrId)}';
  static String communityDiscussionDetailPath(String id) =>
      '/community/discussions/${Uri.encodeComponent(id)}';

  // Shipper 4-tab Shell (yêu cầu role DELIVERY_PARTNER)
  static const String shipperPrefix = '/shipper';
  static const String shipperAvailable = '/shipper/available';
  static const String shipperActive = '/shipper/active';
  static const String shipperEarnings = '/shipper/earnings';
  static const String shipperAccount = '/shipper/account';
}
