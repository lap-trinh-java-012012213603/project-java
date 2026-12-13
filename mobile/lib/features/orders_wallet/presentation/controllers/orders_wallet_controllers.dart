import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:stomp_dart_client/stomp_dart_client.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/realtime/stomp_client_manager.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../auth_profile/presentation/controllers/auth_profile_controllers.dart';
import '../../data/orders_wallet_repository.dart';
import '../../models/orders_wallet_formatters.dart';
import '../../models/orders_wallet_models.dart';

/// Cho phép override `TileProvider` của `flutter_map` trong widget test để tránh gọi mạng OSM.
final mapTileProviderProvider = Provider<TileProvider?>((ref) => null);

// ---------------------------------------------------------------------------
// 1. Danh sách Đơn Lab
// ---------------------------------------------------------------------------

class LabOrdersState {
  const LabOrdersState({
    this.orders = const [],
    this.labInfoById = const {},
    this.searchQuery = '',
    this.statusFilter = OrderStatusFilter.all,
    this.isLoading = false,
    this.errorMessage,
  });

  final List<LabOrder> orders;
  final Map<String, LabBasicInfo> labInfoById;
  final String searchQuery;
  final OrderStatusFilter statusFilter;
  final bool isLoading;
  final String? errorMessage;

  List<LabOrder> get filteredOrders {
    final query = searchQuery.trim().toLowerCase();
    return orders.where((order) {
      if (!matchesOrderStatusFilter(order.status, statusFilter)) {
        return false;
      }
      if (query.isEmpty) return true;
      final codeMatch = order.orderCode.toLowerCase().contains(query);
      final labMatch = (order.labName ?? '').toLowerCase().contains(query);
      final pkgMatch = order.items.any(
        (item) => item.packageNameSnapshot.toLowerCase().contains(query),
      );
      return codeMatch || labMatch || pkgMatch;
    }).toList();
  }

  LabOrdersState copyWith({
    List<LabOrder>? orders,
    Map<String, LabBasicInfo>? labInfoById,
    String? searchQuery,
    OrderStatusFilter? statusFilter,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return LabOrdersState(
      orders: orders ?? this.orders,
      labInfoById: labInfoById ?? this.labInfoById,
      searchQuery: searchQuery ?? this.searchQuery,
      statusFilter: statusFilter ?? this.statusFilter,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class LabOrdersController extends Notifier<LabOrdersState> {
  @override
  LabOrdersState build() {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return const LabOrdersState();
    }
    Future.microtask(load);
    return const LabOrdersState(isLoading: true);
  }

  Future<void> load() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final repo = ref.read(ordersWalletRepositoryProvider);
      final rawOrders = await repo.getMyLabOrders();
      final labCache = Map<String, LabBasicInfo>.from(state.labInfoById);

      final missingLabIds = rawOrders
          .map((o) => o.labId)
          .where((id) => id.isNotEmpty && !labCache.containsKey(id))
          .toSet();

      if (missingLabIds.isNotEmpty) {
        final infos = await Future.wait(
          missingLabIds.map(repo.getLabBasicInfo),
        );
        for (final info in infos) {
          if (info != null && info.labId.isNotEmpty) {
            labCache[info.labId] = info;
          }
        }
      }

      final hydrated = rawOrders.map((order) {
        final info = labCache[order.labId];
        if (info == null) return order;
        return order.copyWith(
          labName: order.labName ?? info.name,
          labOwnerUserId: order.labOwnerUserId ?? info.ownerUserId,
          labLatitude: order.labLatitude ?? info.latitude,
          labLongitude: order.labLongitude ?? info.longitude,
        );
      }).toList()
        ..sort((a, b) {
          final da = a.createdAt?.millisecondsSinceEpoch ?? 0;
          final db = b.createdAt?.millisecondsSinceEpoch ?? 0;
          return db.compareTo(da);
        });

      state = state.copyWith(
        orders: hydrated,
        labInfoById: labCache,
        isLoading: false,
        clearError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  void setSearchQuery(String query) {
    if (query == state.searchQuery) return;
    state = state.copyWith(searchQuery: query);
  }

  void setStatusFilter(OrderStatusFilter filter) {
    if (filter == state.statusFilter) return;
    state = state.copyWith(statusFilter: filter);
  }

  void applyUpdatedOrder(LabOrder updated) {
    final index = state.orders.indexWhere((o) => o.id == updated.id);
    if (index == -1) return;
    final next = List<LabOrder>.from(state.orders);
    next[index] = updated;
    state = state.copyWith(orders: next);
  }

  Future<LabOrder> cancelOrder(String orderId, String reason) async {
    final updated = await ref
        .read(ordersWalletRepositoryProvider)
        .cancelLabOrder(orderId, reason);
    final existingIndex = state.orders.indexWhere((o) => o.id == orderId);
    final existing = existingIndex >= 0 ? state.orders[existingIndex] : null;
    final merged = existing == null
        ? updated
        : updated.copyWith(
            labName: updated.labName ?? existing.labName,
            labOwnerUserId: updated.labOwnerUserId ?? existing.labOwnerUserId,
            labLatitude: updated.labLatitude ?? existing.labLatitude,
            labLongitude: updated.labLongitude ?? existing.labLongitude,
          );
    applyUpdatedOrder(merged);
    return merged;
  }
}

final labOrdersControllerProvider =
    NotifierProvider<LabOrdersController, LabOrdersState>(
      LabOrdersController.new,
    );

// ---------------------------------------------------------------------------
// 2. Chi tiết Đơn Lab + Realtime STOMP 6 bước buồng tối & GPS Shipper
// ---------------------------------------------------------------------------

class LabOrderDetailState {
  const LabOrderDetailState({
    required this.orderId,
    this.order,
    this.labInfo,
    this.deliveryTask,
    this.isLoading = false,
    this.isMutating = false,
    this.isRealtimeConnected = false,
    this.lastRealtimeUpdateAt,
    this.errorMessage,
  });

  final String orderId;
  final LabOrder? order;
  final LabBasicInfo? labInfo;
  final DeliveryTaskDetail? deliveryTask;
  final bool isLoading;
  final bool isMutating;
  final bool isRealtimeConnected;
  final DateTime? lastRealtimeUpdateAt;
  final String? errorMessage;

  int get currentStageIndex {
    final current = order;
    if (current == null) return 1;
    return resolveDarkroomStageIndex(current.status, current.rolls);
  }

  LabOrderDetailState copyWith({
    LabOrder? order,
    LabBasicInfo? labInfo,
    DeliveryTaskDetail? deliveryTask,
    bool? isLoading,
    bool? isMutating,
    bool? isRealtimeConnected,
    DateTime? lastRealtimeUpdateAt,
    String? errorMessage,
    bool clearError = false,
  }) {
    return LabOrderDetailState(
      orderId: orderId,
      order: order ?? this.order,
      labInfo: labInfo ?? this.labInfo,
      deliveryTask: deliveryTask ?? this.deliveryTask,
      isLoading: isLoading ?? this.isLoading,
      isMutating: isMutating ?? this.isMutating,
      isRealtimeConnected: isRealtimeConnected ?? this.isRealtimeConnected,
      lastRealtimeUpdateAt: lastRealtimeUpdateAt ?? this.lastRealtimeUpdateAt,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class LabOrderDetailController extends Notifier<LabOrderDetailState> {
  LabOrderDetailController(this.orderId);

  final String orderId;

  VoidCallback? _unsubOrderStatus;
  VoidCallback? _unsubOrderRolls;
  VoidCallback? _unsubDeliveryLocation;
  String? _subscribedDeliveryTaskId;
  VoidCallback? _connectionListenerRemover;

  @override
  LabOrderDetailState build() {
    ref.onDispose(_cleanupSubscriptions);

    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return LabOrderDetailState(orderId: orderId);
    }

    _subscribeOrderTopics();
    Future.microtask(load);

    final stomp = ref.read(stompClientManagerProvider);
    return LabOrderDetailState(
      orderId: orderId,
      isLoading: true,
      isRealtimeConnected: stomp.isConnected,
    );
  }

  void _subscribeOrderTopics() {
    _cleanupSubscriptions();
    final stomp = ref.read(stompClientManagerProvider);

    void onConnChanged() {
      state = state.copyWith(isRealtimeConnected: stomp.isConnected);
    }

    stomp.connectionState.addListener(onConnChanged);
    _connectionListenerRemover = () =>
        stomp.connectionState.removeListener(onConnChanged);

    _unsubOrderStatus = stomp.subscribe(
      StompTopics.orderStatus(orderId),
      _onOrderOrRollFrame,
    );
    _unsubOrderRolls = stomp.subscribe(
      StompTopics.orderRolls(orderId),
      _onOrderOrRollFrame,
    );
  }

  void _syncDeliveryLocationSubscription(String? taskId) {
    if (taskId == null || taskId.isEmpty) return;
    if (_subscribedDeliveryTaskId == taskId) return;

    _unsubDeliveryLocation?.call();
    _subscribedDeliveryTaskId = taskId;
    final stomp = ref.read(stompClientManagerProvider);
    _unsubDeliveryLocation = stomp.subscribe(
      StompTopics.deliveryLocation(taskId),
      _onDeliveryLocationFrame,
    );
  }

  void _cleanupSubscriptions() {
    _unsubOrderStatus?.call();
    _unsubOrderStatus = null;
    _unsubOrderRolls?.call();
    _unsubOrderRolls = null;
    _unsubDeliveryLocation?.call();
    _unsubDeliveryLocation = null;
    _subscribedDeliveryTaskId = null;
    _connectionListenerRemover?.call();
    _connectionListenerRemover = null;
  }

  void _onOrderOrRollFrame(StompFrame frame) {
    final body = frame.body;
    if (body == null || body.trim().isEmpty) return;
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map) {
        handleOrderOrRollPayload(Map<String, dynamic>.from(decoded));
      }
    } catch (_) {
      // Bỏ qua frame STOMP sai định dạng JSON.
    }
  }

  void _onDeliveryLocationFrame(StompFrame frame) {
    final body = frame.body;
    if (body == null || body.trim().isEmpty) return;
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map) {
        handleDeliveryLocationPayload(Map<String, dynamic>.from(decoded));
      }
    } catch (_) {
      // Bỏ qua frame vị trí GPS không hợp lệ.
    }
  }

  /// Cập nhật tiến độ buồng tối từ STOMP (`/topic/orders/{id}` hoặc `/rolls`).
  void handleOrderOrRollPayload(Map<String, dynamic> payload) {
    final currentOrder = state.order;
    if (currentOrder == null) return;

    final rollCode = payload['rollCode']?.toString();
    final isRollPayload =
        (rollCode != null && rollCode.isNotEmpty) ||
        payload.containsKey('filmRollId') ||
        payload.containsKey('slaDeadlineAt');

    var nextOrder = currentOrder;
    if (isRollPayload) {
      final incomingRoll = FilmRollLiveStatus.fromJson(payload);
      final updatedRolls = List<FilmRollLiveStatus>.from(currentOrder.rolls);
      final idx = updatedRolls.indexWhere(
        (r) =>
            (incomingRoll.id.isNotEmpty && r.id == incomingRoll.id) ||
            (incomingRoll.rollCode.isNotEmpty &&
                r.rollCode == incomingRoll.rollCode),
      );
      if (idx >= 0) {
        updatedRolls[idx] = incomingRoll;
      } else {
        updatedRolls.add(incomingRoll);
      }

      // Tự đồng bộ trạng thái tổng thể nếu payload cuộn tiến lên bước mới hơn.
      final mappedOrderStatus = _deriveOrderStatusFromRoll(
        currentOrder.status,
        updatedRolls,
      );
      nextOrder = currentOrder.copyWith(
        status: mappedOrderStatus,
        rolls: updatedRolls,
      );
    } else {
      final newStatus = payload['status']?.toString();
      final nextPickupTask = payload['pickupDeliveryTaskId']?.toString();
      final nextReturnTask = payload['returnDeliveryTaskId']?.toString();
      nextOrder = currentOrder.copyWith(
        status: (newStatus != null && newStatus.isNotEmpty)
            ? newStatus
            : currentOrder.status,
        pickupDeliveryTaskId: nextPickupTask ?? currentOrder.pickupDeliveryTaskId,
        returnDeliveryTaskId: nextReturnTask ?? currentOrder.returnDeliveryTaskId,
      );
    }

    state = state.copyWith(
      order: nextOrder,
      lastRealtimeUpdateAt: DateTime.now(),
    );
    ref.read(labOrdersControllerProvider.notifier).applyUpdatedOrder(nextOrder);

    final taskId = nextOrder.activeDeliveryTaskId;
    if (taskId != null && taskId != _subscribedDeliveryTaskId) {
      _syncDeliveryLocationSubscription(taskId);
      Future.microtask(() => _refreshDeliveryTask(taskId));
    }
  }

  /// Cập nhật tọa độ tài xế realtime từ STOMP (`/topic/delivery/{taskId}/location`).
  void handleDeliveryLocationPayload(Map<String, dynamic> payload) {
    final location = DeliveryLiveLocation.tryFromJson(payload);
    final task = state.deliveryTask;
    if (location == null || task == null) return;
    final incomingStatus = payload['status']?.toString();
    state = state.copyWith(
      deliveryTask: task.copyWith(
        status: (incomingStatus != null && incomingStatus.isNotEmpty)
            ? incomingStatus
            : task.status,
        latestLiveLocation: location,
      ),
      lastRealtimeUpdateAt: DateTime.now(),
    );
  }

  String _deriveOrderStatusFromRoll(
    String currentOrderStatus,
    List<FilmRollLiveStatus> rolls,
  ) {
    if (currentOrderStatus.toUpperCase() == 'CANCELLED' ||
        currentOrderStatus.toUpperCase() == 'REFUNDED') {
      return currentOrderStatus;
    }
    final rollStage = resolveDarkroomStageIndex(currentOrderStatus, rolls);
    final orderStage = resolveDarkroomStageIndex(currentOrderStatus, const []);
    if (rollStage <= orderStage) return currentOrderStatus;
    return switch (rollStage) {
      3 => 'CHECKED_IN',
      4 => 'IN_LAB_PROCESSING',
      5 => 'SCANNING',
      6 => 'SCAN_DELIVERED',
      _ => currentOrderStatus,
    };
  }

  Future<void> _refreshDeliveryTask(String taskId) async {
    try {
      final task = await ref
          .read(ordersWalletRepositoryProvider)
          .getDeliveryTask(taskId);
      state = state.copyWith(deliveryTask: task);
    } catch (_) {
      // Không chặn màn chi tiết đơn nếu API tracking tạm thời chưa sẵn sàng.
    }
  }

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }
    try {
      final repo = ref.read(ordersWalletRepositoryProvider);
      final order = await repo.getLabOrder(orderId);
      final labInfo = await repo.getLabBasicInfo(order.labId);

      final hydratedOrder = labInfo == null
          ? order
          : order.copyWith(
              labName: order.labName ?? labInfo.name,
              labOwnerUserId: order.labOwnerUserId ?? labInfo.ownerUserId,
              labLatitude: order.labLatitude ?? labInfo.latitude,
              labLongitude: order.labLongitude ?? labInfo.longitude,
            );

      DeliveryTaskDetail? deliveryTask = state.deliveryTask;
      final taskId = hydratedOrder.activeDeliveryTaskId;
      if (taskId != null && taskId.isNotEmpty) {
        _syncDeliveryLocationSubscription(taskId);
        try {
          deliveryTask = await repo.getDeliveryTask(taskId);
        } catch (_) {
          // Giữ giao diện chi tiết đơn sạch sẽ ngay cả khi vận đơn chưa có.
        }
      }

      state = state.copyWith(
        order: hydratedOrder,
        labInfo: labInfo,
        deliveryTask: deliveryTask,
        isLoading: false,
        clearError: true,
      );
      ref
          .read(labOrdersControllerProvider.notifier)
          .applyUpdatedOrder(hydratedOrder);
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> cancelOrder(String reason) async {
    state = state.copyWith(isMutating: true);
    try {
      final updated = await ref
          .read(labOrdersControllerProvider.notifier)
          .cancelOrder(orderId, reason);
      state = state.copyWith(order: updated, isMutating: false);
      ref.read(walletControllerProvider.notifier).load();
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> submitLabReview({
    required int rating,
    required String comment,
  }) async {
    final order = state.order;
    if (order == null) return;
    state = state.copyWith(isMutating: true);
    try {
      await ref.read(ordersWalletRepositoryProvider).submitLabReview(
            labId: order.labId,
            orderId: order.id,
            rating: rating,
            comment: comment,
          );
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> openDispute({
    required String reasonCategory,
    required String claimDescription,
    required num requestedRefundAmountVnd,
  }) async {
    final order = state.order;
    if (order == null) return;
    state = state.copyWith(isMutating: true);
    try {
      await ref.read(ordersWalletRepositoryProvider).openDispute(
            disputeType: 'LAB_ORDER_DISPUTE',
            referenceOrderId: order.id,
            reasonCategory: reasonCategory,
            claimDescription: claimDescription,
            requestedRefundAmountVnd: requestedRefundAmountVnd,
          );
      await load(silent: true);
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<CheckoutResult> createPaymentCheckout({
    required String gatewayProvider,
  }) async {
    final order = state.order;
    if (order == null) {
      throw const ApiException(
        code: 'ORDER_NOT_LOADED',
        message: 'Chưa tải được thông tin đơn hàng.',
      );
    }
    var payeeId = order.labOwnerUserId ?? state.labInfo?.ownerUserId;
    if (payeeId == null || payeeId.isEmpty) {
      final info = await ref
          .read(ordersWalletRepositoryProvider)
          .getLabBasicInfo(order.labId);
      payeeId = info?.ownerUserId;
    }
    if (payeeId == null || payeeId.isEmpty) {
      throw const ApiException(
        code: 'LAB_PAYEE_MISSING',
        message: 'Không xác định được tài khoản nhận thanh toán của Phòng Lab.',
      );
    }

    state = state.copyWith(isMutating: true);
    try {
      final result = await ref
          .read(ordersWalletRepositoryProvider)
          .createCheckout(
            paymentPurpose: 'LAB_ORDER',
            referenceId: order.id,
            referenceCode: order.orderCode,
            payeeUserId: payeeId,
            amountVnd: order.totalAmountVnd,
            gatewayProvider: gatewayProvider,
          );
      if (gatewayProvider == 'INTERNAL_WALLET' &&
          result.status.toUpperCase() == 'SUCCEEDED') {
        await load(silent: true);
        ref.read(walletControllerProvider.notifier).load();
      }
      return result;
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<String?> openChatWithLab() async {
    final order = state.order;
    if (order == null) return null;
    var recipientId = order.labOwnerUserId ?? state.labInfo?.ownerUserId;
    if (recipientId == null || recipientId.isEmpty) {
      final info = await ref
          .read(ordersWalletRepositoryProvider)
          .getLabBasicInfo(order.labId);
      recipientId = info?.ownerUserId;
    }
    if (recipientId == null || recipientId.isEmpty) {
      throw const ApiException(
        code: 'LAB_OWNER_MISSING',
        message: 'Không tìm thấy chủ Phòng Lab để bắt đầu trò chuyện.',
      );
    }
    return ref.read(ordersWalletRepositoryProvider).openOrderConversation(
          contextType: 'LAB_ORDER',
          contextReferenceId: order.id,
          recipientUserId: recipientId,
          contextTitleSnapshot:
              'Đơn ${order.orderCode} — ${order.labName ?? "Phòng Lab"}',
        );
  }
}

final labOrderDetailControllerProvider = NotifierProvider.autoDispose
    .family<LabOrderDetailController, LabOrderDetailState, String>(
      LabOrderDetailController.new,
    );

// ---------------------------------------------------------------------------
// 3. Danh sách & Chi tiết Đơn Chợ C2C (Buyer & Seller)
// ---------------------------------------------------------------------------

class MarketOrdersState {
  const MarketOrdersState({
    this.role = MarketOrderRole.buyer,
    this.orders = const [],
    this.searchQuery = '',
    this.statusFilter = OrderStatusFilter.all,
    this.isLoading = false,
    this.errorMessage,
  });

  final MarketOrderRole role;
  final List<MarketOrderSummary> orders;
  final String searchQuery;
  final OrderStatusFilter statusFilter;
  final bool isLoading;
  final String? errorMessage;

  List<MarketOrderSummary> get filteredOrders {
    final query = searchQuery.trim().toLowerCase();
    return orders.where((order) {
      if (!matchesOrderStatusFilter(order.status, statusFilter)) {
        return false;
      }
      if (query.isEmpty) return true;
      return order.orderCode.toLowerCase().contains(query) ||
          order.primaryItemTitle.toLowerCase().contains(query) ||
          order.counterpartyName.toLowerCase().contains(query);
    }).toList();
  }

  MarketOrdersState copyWith({
    MarketOrderRole? role,
    List<MarketOrderSummary>? orders,
    String? searchQuery,
    OrderStatusFilter? statusFilter,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return MarketOrdersState(
      role: role ?? this.role,
      orders: orders ?? this.orders,
      searchQuery: searchQuery ?? this.searchQuery,
      statusFilter: statusFilter ?? this.statusFilter,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class MarketOrdersController extends Notifier<MarketOrdersState> {
  @override
  MarketOrdersState build() {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return const MarketOrdersState();
    }
    Future.microtask(load);
    return const MarketOrdersState(isLoading: true);
  }

  Future<void> load() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final page = await ref
          .read(ordersWalletRepositoryProvider)
          .getMyMarketOrders(role: state.role);
      state = state.copyWith(
        orders: page.items,
        isLoading: false,
        clearError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> setRole(MarketOrderRole role) async {
    if (role == state.role) return;
    state = state.copyWith(role: role);
    await load();
  }

  void setSearchQuery(String query) {
    if (query == state.searchQuery) return;
    state = state.copyWith(searchQuery: query);
  }

  void setStatusFilter(OrderStatusFilter filter) {
    if (filter == state.statusFilter) return;
    state = state.copyWith(statusFilter: filter);
  }

  Future<void> confirmReceived(String orderId, {String? inspectionNote}) async {
    await ref
        .read(ordersWalletRepositoryProvider)
        .confirmMarketOrderReceived(orderId, inspectionNote: inspectionNote);
    await load();
    ref.read(walletControllerProvider.notifier).load();
  }

  Future<void> submitSellerReview({
    required String orderId,
    required int rating,
    required bool itemAsDescribed,
    required String comment,
  }) async {
    await ref.read(ordersWalletRepositoryProvider).createSellerReview(
          orderId,
          rating: rating,
          itemAsDescribed: itemAsDescribed,
          comment: comment,
        );
  }

  Future<void> shipOrder({
    required String orderId,
    required String pickupAddressId,
    required List<String> packagingVideoOrPhotoKeys,
    String? sellerPickupNote,
  }) async {
    await ref.read(ordersWalletRepositoryProvider).shipMarketOrder(
          orderId,
          pickupAddressId: pickupAddressId,
          packagingVideoOrPhotoKeys: packagingVideoOrPhotoKeys,
          sellerPickupNote: sellerPickupNote,
        );
    await load();
  }

  Future<void> openDispute({
    required String orderId,
    required String reasonCategory,
    required String claimDescription,
    required num requestedRefundAmountVnd,
  }) async {
    await ref.read(ordersWalletRepositoryProvider).openDispute(
          disputeType: 'MARKETPLACE_ORDER_DISPUTE',
          referenceOrderId: orderId,
          reasonCategory: reasonCategory,
          claimDescription: claimDescription,
          requestedRefundAmountVnd: requestedRefundAmountVnd,
        );
    await load();
  }
}

final marketOrdersControllerProvider =
    NotifierProvider<MarketOrdersController, MarketOrdersState>(
      MarketOrdersController.new,
    );

class MarketOrderDetailState {
  const MarketOrderDetailState({
    required this.orderId,
    this.detail,
    this.isLoading = false,
    this.isMutating = false,
    this.errorMessage,
  });

  final String orderId;
  final MarketOrderDetail? detail;
  final bool isLoading;
  final bool isMutating;
  final String? errorMessage;

  MarketOrderDetailState copyWith({
    MarketOrderDetail? detail,
    bool? isLoading,
    bool? isMutating,
    String? errorMessage,
    bool clearError = false,
  }) {
    return MarketOrderDetailState(
      orderId: orderId,
      detail: detail ?? this.detail,
      isLoading: isLoading ?? this.isLoading,
      isMutating: isMutating ?? this.isMutating,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class MarketOrderDetailController extends Notifier<MarketOrderDetailState> {
  MarketOrderDetailController(this.orderId);

  final String orderId;

  @override
  MarketOrderDetailState build() {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return MarketOrderDetailState(orderId: orderId);
    }
    Future.microtask(load);
    return MarketOrderDetailState(orderId: orderId, isLoading: true);
  }

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }
    try {
      final detail = await ref
          .read(ordersWalletRepositoryProvider)
          .getMarketOrderDetail(orderId);
      state = state.copyWith(detail: detail, isLoading: false, clearError: true);
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> confirmReceived({String? inspectionNote}) async {
    state = state.copyWith(isMutating: true);
    try {
      await ref
          .read(marketOrdersControllerProvider.notifier)
          .confirmReceived(orderId, inspectionNote: inspectionNote);
      await load(silent: true);
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> shipOrder({
    required String pickupAddressId,
    required List<String> packagingVideoOrPhotoKeys,
    String? sellerPickupNote,
  }) async {
    state = state.copyWith(isMutating: true);
    try {
      await ref.read(marketOrdersControllerProvider.notifier).shipOrder(
            orderId: orderId,
            pickupAddressId: pickupAddressId,
            packagingVideoOrPhotoKeys: packagingVideoOrPhotoKeys,
            sellerPickupNote: sellerPickupNote,
          );
      await load(silent: true);
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> submitSellerReview({
    required int rating,
    required bool itemAsDescribed,
    required String comment,
  }) async {
    state = state.copyWith(isMutating: true);
    try {
      await ref
          .read(marketOrdersControllerProvider.notifier)
          .submitSellerReview(
            orderId: orderId,
            rating: rating,
            itemAsDescribed: itemAsDescribed,
            comment: comment,
          );
      await load(silent: true);
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<void> openDispute({
    required String reasonCategory,
    required String claimDescription,
    required num requestedRefundAmountVnd,
  }) async {
    state = state.copyWith(isMutating: true);
    try {
      await ref.read(marketOrdersControllerProvider.notifier).openDispute(
            orderId: orderId,
            reasonCategory: reasonCategory,
            claimDescription: claimDescription,
            requestedRefundAmountVnd: requestedRefundAmountVnd,
          );
      await load(silent: true);
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }

  Future<CheckoutResult> createPaymentCheckout({
    required String gatewayProvider,
  }) async {
    final detail = state.detail;
    if (detail == null) {
      throw const ApiException(
        code: 'ORDER_NOT_LOADED',
        message: 'Chưa tải được thông tin đơn hàng.',
      );
    }
    state = state.copyWith(isMutating: true);
    try {
      final result = await ref
          .read(ordersWalletRepositoryProvider)
          .createCheckout(
            paymentPurpose: 'MARKETPLACE_ORDER',
            referenceId: detail.id,
            referenceCode: detail.orderCode,
            payeeUserId: detail.seller.userId,
            amountVnd: detail.financials.totalPayableVnd,
            gatewayProvider: gatewayProvider,
          );
      if (gatewayProvider == 'INTERNAL_WALLET' &&
          result.status.toUpperCase() == 'SUCCEEDED') {
        await load(silent: true);
        ref.read(marketOrdersControllerProvider.notifier).load();
        ref.read(walletControllerProvider.notifier).load();
      }
      return result;
    } finally {
      state = state.copyWith(isMutating: false);
    }
  }
}

final marketOrderDetailControllerProvider = NotifierProvider.autoDispose
    .family<MarketOrderDetailController, MarketOrderDetailState, String>(
      MarketOrderDetailController.new,
    );

// ---------------------------------------------------------------------------
// 4. Ví AnalogHub, Biến động số dư & Lệnh rút tiền
// ---------------------------------------------------------------------------

class WalletState {
  const WalletState({
    this.summary,
    this.ledgerItems = const [],
    this.ledgerPage = 0,
    this.ledgerHasNext = false,
    this.ledgerDirectionFilter,
    this.payouts = const [],
    this.payoutsPage = 0,
    this.payoutsHasNext = false,
    this.activeHistoryTab = WalletHistoryTab.ledger,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.errorMessage,
  });

  final WalletSummary? summary;
  final List<WalletLedgerEntry> ledgerItems;
  final int ledgerPage;
  final bool ledgerHasNext;
  final String? ledgerDirectionFilter;
  final List<PayoutItem> payouts;
  final int payoutsPage;
  final bool payoutsHasNext;
  final WalletHistoryTab activeHistoryTab;
  final bool isLoading;
  final bool isLoadingMore;
  final String? errorMessage;

  WalletState copyWith({
    WalletSummary? summary,
    List<WalletLedgerEntry>? ledgerItems,
    int? ledgerPage,
    bool? ledgerHasNext,
    String? ledgerDirectionFilter,
    bool clearDirectionFilter = false,
    List<PayoutItem>? payouts,
    int? payoutsPage,
    bool? payoutsHasNext,
    WalletHistoryTab? activeHistoryTab,
    bool? isLoading,
    bool? isLoadingMore,
    String? errorMessage,
    bool clearError = false,
  }) {
    return WalletState(
      summary: summary ?? this.summary,
      ledgerItems: ledgerItems ?? this.ledgerItems,
      ledgerPage: ledgerPage ?? this.ledgerPage,
      ledgerHasNext: ledgerHasNext ?? this.ledgerHasNext,
      ledgerDirectionFilter: clearDirectionFilter
          ? null
          : (ledgerDirectionFilter ?? this.ledgerDirectionFilter),
      payouts: payouts ?? this.payouts,
      payoutsPage: payoutsPage ?? this.payoutsPage,
      payoutsHasNext: payoutsHasNext ?? this.payoutsHasNext,
      activeHistoryTab: activeHistoryTab ?? this.activeHistoryTab,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class WalletController extends Notifier<WalletState> {
  @override
  WalletState build() {
    final isAuthenticated = ref.watch(
      authSessionProvider.select((s) => s.isAuthenticated),
    );
    if (!isAuthenticated) {
      return const WalletState();
    }
    Future.microtask(load);
    return const WalletState(isLoading: true);
  }

  Future<void> load() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final repo = ref.read(ordersWalletRepositoryProvider);
      final results = await Future.wait<dynamic>([
        repo.getMyWallet(),
        repo.getMyWalletLedger(
          entryDirection: state.ledgerDirectionFilter,
          page: 0,
          size: 20,
        ),
        repo.getMyPayouts(page: 0, size: 20),
      ]);

      final summary = results[0] as WalletSummary;
      final ledgerPage = results[1] as ApiPage<WalletLedgerEntry>;
      final payoutsPage = results[2] as ApiPage<PayoutItem>;

      state = state.copyWith(
        summary: summary,
        ledgerItems: ledgerPage.items,
        ledgerPage: ledgerPage.page,
        ledgerHasNext: ledgerPage.hasNext,
        payouts: payoutsPage.items,
        payoutsPage: payoutsPage.page,
        payoutsHasNext: payoutsPage.hasNext,
        isLoading: false,
        clearError: true,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  void setActiveHistoryTab(WalletHistoryTab tab) {
    if (tab == state.activeHistoryTab) return;
    state = state.copyWith(activeHistoryTab: tab);
  }

  Future<void> setLedgerDirectionFilter(String? direction) async {
    if (direction == state.ledgerDirectionFilter) return;
    state = state.copyWith(
      ledgerDirectionFilter: direction,
      clearDirectionFilter: direction == null,
      isLoading: true,
    );
    try {
      final ledgerPage = await ref
          .read(ordersWalletRepositoryProvider)
          .getMyWalletLedger(entryDirection: direction, page: 0, size: 20);
      state = state.copyWith(
        ledgerItems: ledgerPage.items,
        ledgerPage: ledgerPage.page,
        ledgerHasNext: ledgerPage.hasNext,
        isLoading: false,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<void> loadMoreLedger() async {
    if (state.isLoadingMore || !state.ledgerHasNext) return;
    state = state.copyWith(isLoadingMore: true);
    try {
      final next = await ref
          .read(ordersWalletRepositoryProvider)
          .getMyWalletLedger(
            entryDirection: state.ledgerDirectionFilter,
            page: state.ledgerPage + 1,
            size: 20,
          );
      state = state.copyWith(
        ledgerItems: [...state.ledgerItems, ...next.items],
        ledgerPage: next.page,
        ledgerHasNext: next.hasNext,
        isLoadingMore: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMore: false);
    }
  }

  Future<void> loadMorePayouts() async {
    if (state.isLoadingMore || !state.payoutsHasNext) return;
    state = state.copyWith(isLoadingMore: true);
    try {
      final next = await ref
          .read(ordersWalletRepositoryProvider)
          .getMyPayouts(page: state.payoutsPage + 1, size: 20);
      state = state.copyWith(
        payouts: [...state.payouts, ...next.items],
        payoutsPage: next.page,
        payoutsHasNext: next.hasNext,
        isLoadingMore: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMore: false);
    }
  }

  Future<PayoutItem> requestPayout({
    required num amountVnd,
    required String bankCode,
    required String bankAccountNo,
    required String bankAccountName,
  }) async {
    final created = await ref
        .read(ordersWalletRepositoryProvider)
        .requestPayout(
          amountVnd: amountVnd,
          bankCode: bankCode,
          bankAccountNo: bankAccountNo,
          bankAccountName: bankAccountName,
        );
    await load();
    ref.invalidate(profileControllerProvider);
    return created;
  }

  Future<CheckoutResult> initiateWalletTopup(num amountVnd) async {
    final user = ref.read(authSessionProvider).user;
    final userId = user?.id ?? state.summary?.ownerUserId;
    if (userId == null || userId.isEmpty) {
      throw const ApiException(
        code: 'UNAUTHORIZED',
        message: 'Vui lòng đăng nhập lại trước khi nạp tiền vào ví.',
      );
    }

    final refId = (state.summary?.walletId.isNotEmpty ?? false)
        ? state.summary!.walletId
        : userId;
    final shortCode =
        'TOPUP-${DateTime.now().millisecondsSinceEpoch.toString().substring(5)}';

    return ref.read(ordersWalletRepositoryProvider).createCheckout(
          paymentPurpose: 'WALLET_TOPUP',
          referenceId: refId,
          referenceCode: shortCode,
          payeeUserId: userId,
          amountVnd: amountVnd,
          gatewayProvider: 'VNPAY',
        );
  }
}

final walletControllerProvider =
    NotifierProvider<WalletController, WalletState>(WalletController.new);
