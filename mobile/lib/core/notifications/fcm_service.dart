import 'dart:async';
import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/notifications/data/notification_repository.dart';
import '../router/app_router.dart';
import '../router/app_routes.dart';
import '../storage/auth_session.dart';

const String kAnalogNotificationChannelId = 'analoghub_high_importance';
const String kAnalogNotificationChannelName = 'Thông báo AnalogHub';
const String kAnalogNotificationChannelDescription =
    'Cập nhật tiến độ tráng phim, tin nhắn giao lưu, kho ảnh và chuyến giao hàng.';

const String _definedFirebaseApiKey = String.fromEnvironment('FIREBASE_API_KEY');
const String _definedFirebaseAppId = String.fromEnvironment('FIREBASE_APP_ID');
const String _definedFirebaseSenderId = String.fromEnvironment(
  'FIREBASE_MESSAGING_SENDER_ID',
);
const String _definedFirebaseProjectId = String.fromEnvironment(
  'FIREBASE_PROJECT_ID',
);

/// Top-level background handler bắt buộc cho FCM isolate khi app ở nền/tắt.
@pragma('vm:entry-point')
Future<void> analogHubFirebaseBackgroundHandler(RemoteMessage message) async {
  // Hệ điều hành đã tự hiển thị notification payload khi app ở nền/tắt.
}

/// Ánh xạ nền tảng hiện tại sang `DevicePlatform` ở Backend (`WEB | ANDROID | IOS`).
String? resolveDevicePlatformName(
  TargetPlatform platform, {
  bool isWeb = kIsWeb,
}) {
  if (isWeb) return 'WEB';
  switch (platform) {
    case TargetPlatform.android:
      return 'ANDROID';
    case TargetPlatform.iOS:
      return 'IOS';
    case TargetPlatform.fuchsia:
    case TargetPlatform.linux:
    case TargetPlatform.macOS:
    case TargetPlatform.windows:
      return null;
  }
}

/// Kiểm tra độ dài FCM token khớp ràng buộc `@Size(min = 32, max = 512)` của Backend.
bool isValidFcmToken(String? token) {
  final trimmed = token?.trim() ?? '';
  return trimmed.length >= 32 && trimmed.length <= 512;
}

class NotificationNavigationTarget {
  const NotificationNavigationTarget({
    required this.location,
    this.requiresShipperMode = false,
  });

  final String location;
  final bool requiresShipperMode;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        (other is NotificationNavigationTarget &&
            other.location == location &&
            other.requiresShipperMode == requiresShipperMode);
  }

  @override
  int get hashCode => Object.hash(location, requiresShipperMode);

  @override
  String toString() =>
      'NotificationNavigationTarget(location: $location, requiresShipperMode: $requiresShipperMode)';
}

String? _readPayloadField(
  Map<String, dynamic> data,
  List<String> candidateKeys,
) {
  for (final key in candidateKeys) {
    final direct = data[key];
    if (direct != null) {
      final text = direct.toString().trim();
      if (text.isNotEmpty) return text;
    }
  }
  final lowerMap = <String, dynamic>{
    for (final entry in data.entries) entry.key.toLowerCase(): entry.value,
  };
  for (final key in candidateKeys) {
    final matched = lowerMap[key.toLowerCase()];
    if (matched != null) {
      final text = matched.toString().trim();
      if (text.isNotEmpty) return text;
    }
  }
  return null;
}

/// Ánh xạ payload thông báo (FCM `data` hoặc `actionPayload`) sang route nội bộ tương ứng.
NotificationNavigationTarget resolveNotificationNavigationTarget(
  Map<String, dynamic> data, {
  String? notificationType,
  bool canUseShipperMode = false,
}) {
  final targetScreen = _readPayloadField(data, const [
    'targetScreen',
    'target_screen',
    'screen',
  ])?.toUpperCase();
  final orderId = _readPayloadField(data, const ['orderId', 'order_id']);
  final marketOrderId = _readPayloadField(data, const [
    'marketOrderId',
    'market_order_id',
  ]);
  final conversationId = _readPayloadField(data, const [
    'conversationId',
    'conversation_id',
  ]);
  final rollId = _readPayloadField(data, const ['rollId', 'roll_id']);
  final listingId = _readPayloadField(data, const ['listingId', 'listing_id']);
  final deliveryTaskId = _readPayloadField(data, const [
    'deliveryTaskId',
    'delivery_task_id',
    'taskId',
  ]);
  final slug = _readPayloadField(data, const ['slug']);
  final articleId = _readPayloadField(data, const ['articleId', 'article_id']);

  if (targetScreen == 'SHIPPER_AVAILABLE_TASKS' ||
      targetScreen == 'SHIPPER_TASK_AVAILABLE' ||
      targetScreen == 'SHIPPER_ORDER' ||
      targetScreen == 'DELIVERY_TASK_AVAILABLE' ||
      targetScreen == 'SHIPPER_AVAILABLE') {
    return canUseShipperMode
        ? const NotificationNavigationTarget(
            location: AppRoutes.shipperAvailable,
            requiresShipperMode: true,
          )
        : const NotificationNavigationTarget(location: AppRoutes.notifications);
  }

  if (targetScreen == 'SHIPPER_ACTIVE' ||
      targetScreen == 'SHIPPER_ACTIVE_DELIVERY' ||
      targetScreen == 'DELIVERY_TASK_ACTIVE') {
    if (canUseShipperMode) {
      return const NotificationNavigationTarget(
        location: AppRoutes.shipperActive,
        requiresShipperMode: true,
      );
    }
    return NotificationNavigationTarget(
      location: orderId != null
          ? AppRoutes.labOrderDetailPath(orderId)
          : AppRoutes.ordersWalletTabPath('lab'),
    );
  }

  if (targetScreen == 'DELIVERY_TRACKING') {
    if (canUseShipperMode && deliveryTaskId != null) {
      return const NotificationNavigationTarget(
        location: AppRoutes.shipperActive,
        requiresShipperMode: true,
      );
    }
    if (marketOrderId != null) {
      return NotificationNavigationTarget(
        location: AppRoutes.marketOrderDetailPath(marketOrderId),
      );
    }
    if (orderId != null) {
      return NotificationNavigationTarget(
        location: AppRoutes.labOrderDetailPath(orderId),
      );
    }
    return NotificationNavigationTarget(
      location: AppRoutes.ordersWalletTabPath('lab'),
    );
  }

  if (targetScreen == 'LAB_ORDER_DETAIL' || targetScreen == 'LAB_QR_CHECKIN') {
    return NotificationNavigationTarget(
      location: orderId != null
          ? AppRoutes.labOrderDetailPath(orderId)
          : AppRoutes.ordersWalletTabPath('lab'),
    );
  }

  if (targetScreen == 'ROLL_PROGRESS_DETAIL') {
    if (orderId != null) {
      return NotificationNavigationTarget(
        location: AppRoutes.labOrderDetailPath(orderId),
      );
    }
    if (rollId != null) {
      return NotificationNavigationTarget(
        location: AppRoutes.archiveRollDetailPath(rollId),
      );
    }
    return NotificationNavigationTarget(
      location: AppRoutes.ordersWalletTabPath('lab'),
    );
  }

  if (targetScreen == 'MARKETPLACE_ORDER_DETAIL') {
    final resolvedId = marketOrderId ?? orderId;
    return NotificationNavigationTarget(
      location: resolvedId != null
          ? AppRoutes.marketOrderDetailPath(resolvedId)
          : AppRoutes.ordersWalletTabPath('market'),
    );
  }

  if (targetScreen == 'MARKETPLACE_SELLER_ORDERS') {
    return NotificationNavigationTarget(
      location: AppRoutes.ordersWalletTabPath('market'),
    );
  }

  if (targetScreen == 'WALLET_DETAIL' ||
      targetScreen == 'TRANSACTION_DETAIL' ||
      targetScreen == 'PAYMENT_RETRY' ||
      targetScreen == 'PAYOUT_HISTORY') {
    return NotificationNavigationTarget(
      location: AppRoutes.ordersWalletTabPath('wallet'),
    );
  }

  if (targetScreen == 'CHAT_CONVERSATION' ||
      targetScreen == 'CHAT_ROOM' ||
      targetScreen == 'CHAT') {
    return NotificationNavigationTarget(
      location: conversationId != null
          ? AppRoutes.chatRoomPath(conversationId)
          : AppRoutes.messages,
    );
  }

  if (targetScreen == 'ARCHIVE_ROLL_DETAIL' ||
      targetScreen == 'DIGITAL_ARCHIVE' ||
      targetScreen == 'ARCHIVE' ||
      targetScreen == 'SCAN_READY') {
    return NotificationNavigationTarget(
      location: rollId != null
          ? AppRoutes.archiveRollDetailPath(rollId)
          : AppRoutes.archive,
    );
  }

  if (targetScreen == 'MARKETPLACE_LISTING_DETAIL' ||
      targetScreen == 'MARKETPLACE_LISTING_OFFERS' ||
      targetScreen == 'MARKETPLACE_CHECKOUT') {
    return NotificationNavigationTarget(
      location: listingId != null
          ? AppRoutes.marketplaceDetailPath(listingId)
          : AppRoutes.marketplace,
    );
  }

  if (targetScreen == 'MARKETPLACE_MY_LISTINGS') {
    return const NotificationNavigationTarget(location: AppRoutes.marketplace);
  }

  if (targetScreen == 'COMMUNITY_ARTICLE_DETAIL') {
    final key = slug ?? articleId;
    if (key != null) {
      return NotificationNavigationTarget(
        location: AppRoutes.communityArticleDetailPath(key),
      );
    }
    return const NotificationNavigationTarget(location: AppRoutes.community);
  }

  if (targetScreen == 'COMMUNITY_ARTICLES') {
    return const NotificationNavigationTarget(location: AppRoutes.community);
  }

  if (targetScreen == 'WORKSHOP_TICKET') {
    return const NotificationNavigationTarget(
      location: AppRoutes.myWorkshopTickets,
    );
  }

  if (targetScreen == 'ROLE_APPLICATION_STATUS') {
    return const NotificationNavigationTarget(
      location: AppRoutes.roleApplications,
    );
  }

  if (targetScreen == 'PROFILE_ROLES') {
    return const NotificationNavigationTarget(location: AppRoutes.profile);
  }

  if (targetScreen == 'HOME') {
    return const NotificationNavigationTarget(location: AppRoutes.explore);
  }

  if (conversationId != null) {
    return NotificationNavigationTarget(
      location: AppRoutes.chatRoomPath(conversationId),
    );
  }
  if (marketOrderId != null) {
    return NotificationNavigationTarget(
      location: AppRoutes.marketOrderDetailPath(marketOrderId),
    );
  }
  if (orderId != null) {
    return NotificationNavigationTarget(
      location: AppRoutes.labOrderDetailPath(orderId),
    );
  }
  if (rollId != null) {
    return NotificationNavigationTarget(
      location: AppRoutes.archiveRollDetailPath(rollId),
    );
  }
  if (deliveryTaskId != null && canUseShipperMode) {
    return const NotificationNavigationTarget(
      location: AppRoutes.shipperActive,
      requiresShipperMode: true,
    );
  }
  if (listingId != null) {
    return NotificationNavigationTarget(
      location: AppRoutes.marketplaceDetailPath(listingId),
    );
  }

  final upperType = (notificationType ?? '').toUpperCase();
  if (upperType.contains('CHAT') || upperType.contains('MESSAGE')) {
    return const NotificationNavigationTarget(location: AppRoutes.messages);
  }

  return const NotificationNavigationTarget(location: AppRoutes.notifications);
}

class IncomingPushNotification {
  const IncomingPushNotification({
    this.title,
    this.body,
    this.data = const {},
    this.notificationType,
  });

  final String? title;
  final String? body;
  final Map<String, dynamic> data;
  final String? notificationType;
}

/// Giao diện trừu tượng tách plugin Firebase/LocalNotification để kiểm thử đơn vị.
abstract class FcmPlatformBridge {
  Future<bool> ensureFirebaseReady();
  Future<bool> requestPermission();
  Future<String?> getToken();
  Stream<String> get onTokenRefresh;
  Stream<IncomingPushNotification> get onForegroundMessage;
  Stream<Map<String, dynamic>> get onNotificationOpenedApp;
  Future<Map<String, dynamic>?> getInitialNotificationData();
  Future<void> initLocalNotifications({
    required void Function(String? payload) onSelectPayload,
  });
  Future<void> showLocalNotification({
    required int id,
    required String title,
    required String body,
    required String payload,
  });
}

class _LiveFcmPlatformBridge implements FcmPlatformBridge {
  final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();

  @override
  Future<bool> ensureFirebaseReady() async {
    final platformName = resolveDevicePlatformName(defaultTargetPlatform);
    if (platformName == null) {
      return false;
    }

    try {
      if (Firebase.apps.isEmpty) {
        final hasDefines =
            _definedFirebaseApiKey.isNotEmpty &&
            _definedFirebaseAppId.isNotEmpty &&
            _definedFirebaseSenderId.isNotEmpty &&
            _definedFirebaseProjectId.isNotEmpty;
        if (hasDefines) {
          await Firebase.initializeApp(
            options: const FirebaseOptions(
              apiKey: _definedFirebaseApiKey,
              appId: _definedFirebaseAppId,
              messagingSenderId: _definedFirebaseSenderId,
              projectId: _definedFirebaseProjectId,
            ),
          );
        } else {
          await Firebase.initializeApp();
        }
      }

      try {
        FirebaseMessaging.onBackgroundMessage(
          analogHubFirebaseBackgroundHandler,
        );
      } catch (_) {
        // Bỏ qua trên nền tảng không hỗ trợ isolate nền (ví dụ Web).
      }

      try {
        await FirebaseMessaging.instance
            .setForegroundNotificationPresentationOptions(
              alert: true,
              badge: true,
              sound: true,
            );
      } catch (_) {
        // Chỉ áp dụng cho Apple/iOS.
      }

      return Firebase.apps.isNotEmpty;
    } catch (error) {
      debugPrint(
        '[FCM] Firebase chưa được cấu hình trên thiết bị, bỏ qua Push: $error',
      );
      return false;
    }
  }

  @override
  Future<bool> requestPermission() async {
    final settings = await FirebaseMessaging.instance.requestPermission(
      alert: true,
      badge: true,
      sound: true,
    );
    if (defaultTargetPlatform == TargetPlatform.android) {
      await _localNotifications
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >()
          ?.requestNotificationsPermission();
    }
    return settings.authorizationStatus == AuthorizationStatus.authorized ||
        settings.authorizationStatus == AuthorizationStatus.provisional;
  }

  @override
  Future<String?> getToken() {
    // Backend `RegisterDeviceTokenRequest` yêu cầu FCM registration token 32..512 ký tự (register() chỉ trả FID 22 ký tự).
    // ignore: deprecated_member_use
    return FirebaseMessaging.instance.getToken();
  }

  @override
  Stream<String> get onTokenRefresh {
    // Theo dõi vòng đời rotation của FCM registration token thay vì FID.
    // ignore: deprecated_member_use
    return FirebaseMessaging.instance.onTokenRefresh;
  }

  @override
  Stream<IncomingPushNotification> get onForegroundMessage {
    return FirebaseMessaging.onMessage.map((message) {
      final data = Map<String, dynamic>.from(message.data);
      return IncomingPushNotification(
        title: message.notification?.title ?? data['title']?.toString(),
        body: message.notification?.body ?? data['body']?.toString(),
        data: data,
        notificationType: data['notificationType']?.toString(),
      );
    });
  }

  @override
  Stream<Map<String, dynamic>> get onNotificationOpenedApp {
    return FirebaseMessaging.onMessageOpenedApp.map(
      (message) => Map<String, dynamic>.from(message.data),
    );
  }

  @override
  Future<Map<String, dynamic>?> getInitialNotificationData() async {
    final initial = await FirebaseMessaging.instance.getInitialMessage();
    if (initial == null) return null;
    return Map<String, dynamic>.from(initial.data);
  }

  @override
  Future<void> initLocalNotifications({
    required void Function(String? payload) onSelectPayload,
  }) async {
    const initSettings = InitializationSettings(
      android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      iOS: DarwinInitializationSettings(
        requestAlertPermission: false,
        requestBadgePermission: false,
        requestSoundPermission: false,
      ),
    );

    await _localNotifications.initialize(
      settings: initSettings,
      onDidReceiveNotificationResponse: (response) {
        onSelectPayload(response.payload);
      },
    );

    await _localNotifications
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >()
        ?.createNotificationChannel(
          const AndroidNotificationChannel(
            kAnalogNotificationChannelId,
            kAnalogNotificationChannelName,
            description: kAnalogNotificationChannelDescription,
            importance: Importance.high,
          ),
        );

    final launchDetails = await _localNotifications
        .getNotificationAppLaunchDetails();
    final launchPayload = launchDetails?.notificationResponse?.payload;
    if ((launchDetails?.didNotificationLaunchApp ?? false) &&
        launchPayload != null &&
        launchPayload.isNotEmpty) {
      onSelectPayload(launchPayload);
    }
  }

  @override
  Future<void> showLocalNotification({
    required int id,
    required String title,
    required String body,
    required String payload,
  }) async {
    const details = NotificationDetails(
      android: AndroidNotificationDetails(
        kAnalogNotificationChannelId,
        kAnalogNotificationChannelName,
        channelDescription: kAnalogNotificationChannelDescription,
        importance: Importance.high,
        priority: Priority.high,
      ),
      iOS: DarwinNotificationDetails(),
    );

    await _localNotifications.show(
      id: id,
      title: title,
      body: body,
      notificationDetails: details,
      payload: payload,
    );
  }
}

/// Quản lý vòng đời FCM Push + Local Notifications dạng conditional.
class FcmService {
  FcmService({
    required this.repository,
    FcmPlatformBridge? bridge,
    required this.readAuthSession,
    required this.switchAppMode,
    required this.navigate,
    this.platformOverride,
    this.isWebOverride,
  }) : _bridge = bridge ?? _LiveFcmPlatformBridge();

  final NotificationRepository repository;
  final FcmPlatformBridge _bridge;
  final AuthSessionState Function() readAuthSession;
  final bool Function(AppMode mode) switchAppMode;
  final void Function(NotificationNavigationTarget target) navigate;
  final TargetPlatform? platformOverride;
  final bool? isWebOverride;

  bool _initialized = false;
  bool _isFirebaseAvailable = false;
  String? _lastRegisteredToken;
  int _localNotificationSeq = 1;

  StreamSubscription<String>? _tokenRefreshSub;
  StreamSubscription<IncomingPushNotification>? _foregroundMsgSub;
  StreamSubscription<Map<String, dynamic>>? _openedAppSub;

  bool get isFirebaseAvailable => _isFirebaseAvailable;
  String? get lastRegisteredToken => _lastRegisteredToken;

  Future<bool> initialize() async {
    if (_initialized) return _isFirebaseAvailable;
    _initialized = true;

    final ready = await _bridge.ensureFirebaseReady();
    if (!ready) {
      _isFirebaseAvailable = false;
      return false;
    }

    _isFirebaseAvailable = true;

    await _bridge.initLocalNotifications(
      onSelectPayload: _handleSerializedPayloadTap,
    );

    _foregroundMsgSub = _bridge.onForegroundMessage.listen(
      _handleForegroundMessage,
    );
    _openedAppSub = _bridge.onNotificationOpenedApp.listen(
      (data) => handleNotificationTap(data),
    );
    _tokenRefreshSub = _bridge.onTokenRefresh.listen(
      (token) => unawaited(_registerTokenIfAuthenticated(token)),
    );

    final initialData = await _bridge.getInitialNotificationData();
    if (initialData != null && initialData.isNotEmpty) {
      handleNotificationTap(initialData);
    }

    if (readAuthSession().isAuthenticated) {
      await syncTokenForCurrentSession();
    }

    return true;
  }

  Future<void> syncWithAuthSession({
    AuthSessionState? previous,
    required AuthSessionState next,
  }) async {
    if (!next.isAuthenticated) {
      _lastRegisteredToken = null;
      return;
    }
    if (previous?.isAuthenticated != true || _lastRegisteredToken == null) {
      await syncTokenForCurrentSession();
    }
  }

  Future<bool> syncTokenForCurrentSession() async {
    if (!_isFirebaseAvailable || !readAuthSession().isAuthenticated) {
      return false;
    }

    final granted = await _bridge.requestPermission();
    if (!granted) {
      return false;
    }

    final token = await _bridge.getToken();
    return _registerTokenIfAuthenticated(token);
  }

  Future<bool> _registerTokenIfAuthenticated(String? rawToken) async {
    if (!readAuthSession().isAuthenticated || !isValidFcmToken(rawToken)) {
      return false;
    }

    final platformName = resolveDevicePlatformName(
      platformOverride ?? defaultTargetPlatform,
      isWeb: isWebOverride ?? kIsWeb,
    );
    if (platformName == null) {
      return false;
    }

    final trimmed = rawToken!.trim();
    if (trimmed == _lastRegisteredToken) {
      return true;
    }

    try {
      await repository.registerDeviceToken(
        devicePlatform: platformName,
        fcmToken: trimmed,
      );
      _lastRegisteredToken = trimmed;
      return true;
    } catch (error) {
      debugPrint('[FCM] Đăng ký device token thất bại: $error');
      return false;
    }
  }

  Future<void> unregisterCurrentToken() async {
    final token = _lastRegisteredToken;
    _lastRegisteredToken = null;
    if (!isValidFcmToken(token)) {
      return;
    }
    try {
      await repository.deactivateDeviceToken(fcmToken: token!.trim());
    } catch (error) {
      debugPrint('[FCM] Hủy device token khi đăng xuất thất bại: $error');
    }
  }

  Future<void> _handleForegroundMessage(IncomingPushNotification message) async {
    final title = (message.title ?? '').trim();
    final body = (message.body ?? '').trim();
    if (title.isEmpty && body.isEmpty) {
      return;
    }

    final payloadMap = <String, dynamic>{
      ...message.data,
      if (message.notificationType != null &&
          !message.data.containsKey('notificationType'))
        'notificationType': message.notificationType,
    };

    await _bridge.showLocalNotification(
      id: _localNotificationSeq++,
      title: title.isNotEmpty ? title : 'AnalogHub',
      body: body,
      payload: jsonEncode(payloadMap),
    );
  }

  void _handleSerializedPayloadTap(String? rawPayload) {
    if (rawPayload == null || rawPayload.trim().isEmpty) return;
    try {
      final decoded = jsonDecode(rawPayload);
      if (decoded is Map) {
        final data = Map<String, dynamic>.from(decoded);
        handleNotificationTap(
          data,
          notificationType: data['notificationType']?.toString(),
        );
      }
    } catch (_) {
      // Bỏ qua payload không hợp lệ.
    }
  }

  NotificationNavigationTarget handleNotificationTap(
    Map<String, dynamic> data, {
    String? notificationType,
  }) {
    final session = readAuthSession();
    final target = resolveNotificationNavigationTarget(
      data,
      notificationType: notificationType,
      canUseShipperMode: session.canUseShipperMode,
    );

    if (target.requiresShipperMode && session.canUseShipperMode) {
      switchAppMode(AppMode.shipper);
    }
    navigate(target);
    return target;
  }

  Future<void> dispose() async {
    await _tokenRefreshSub?.cancel();
    await _foregroundMsgSub?.cancel();
    await _openedAppSub?.cancel();
  }
}

const Set<String> _shellRootPaths = {
  AppRoutes.explore,
  AppRoutes.marketplace,
  AppRoutes.archive,
  AppRoutes.aiAssistant,
  AppRoutes.profile,
  AppRoutes.shipperAvailable,
  AppRoutes.shipperActive,
  AppRoutes.shipperEarnings,
  AppRoutes.shipperAccount,
};

bool isShellRootLocation(String location) {
  final path = Uri.tryParse(location)?.path ?? location;
  return _shellRootPaths.contains(path);
}

final fcmPlatformBridgeProvider = Provider<FcmPlatformBridge>(
  (ref) => _LiveFcmPlatformBridge(),
);

final fcmServiceProvider = Provider<FcmService>((ref) {
  final service = FcmService(
    repository: ref.watch(notificationRepositoryProvider),
    bridge: ref.watch(fcmPlatformBridgeProvider),
    readAuthSession: () => ref.read(authSessionProvider),
    switchAppMode: (mode) =>
        ref.read(authSessionProvider.notifier).switchMode(mode),
    navigate: (target) {
      final router = ref.read(appRouterProvider);
      if (target.requiresShipperMode || isShellRootLocation(target.location)) {
        router.go(target.location);
      } else {
        router.push(target.location);
      }
    },
  );
  ref.onDispose(() {
    unawaited(service.dispose());
  });
  return service;
});
