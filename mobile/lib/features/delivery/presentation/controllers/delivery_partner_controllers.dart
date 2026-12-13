import 'dart:async';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/storage/auth_session.dart';
import '../../data/delivery_partner_repository.dart';
import '../../models/delivery_partner_models.dart';

/// Chu kỳ tự động đẩy tọa độ GPS khi đang trong chuyến giao phim.
final shipperGpsIntervalProvider = Provider<Duration?>(
  (ref) => const Duration(seconds: 20),
);

class ShipperPartnerState {
  const ShipperPartnerState({
    this.isOnline = true,
    this.directionFilter = ShipperDirectionFilter.all,
    this.availableTasks = const [],
    this.activeTask,
    this.completedTasks = const [],
    this.todayEarningsVnd = 0,
    this.currentGps = ShipperGpsSnapshot.defaultSaigon,
    this.gpsPermissionWarning,
    this.lastGpsSyncedAt,
    this.isLoadingAvailable = false,
    this.isAccepting = false,
    this.isUpdatingStatus = false,
    this.isUploadingProof = false,
    this.errorMessage,
  });

  final bool isOnline;
  final ShipperDirectionFilter directionFilter;
  final List<ShipperDeliveryTask> availableTasks;
  final ShipperDeliveryTask? activeTask;
  final List<ShipperDeliveryTask> completedTasks;
  final num todayEarningsVnd;
  final ShipperGpsSnapshot currentGps;
  final String? gpsPermissionWarning;
  final String? lastGpsSyncedAt;
  final bool isLoadingAvailable;
  final bool isAccepting;
  final bool isUpdatingStatus;
  final bool isUploadingProof;
  final String? errorMessage;

  List<ShipperDeliveryTask> get filteredAvailableTasks {
    if (directionFilter == ShipperDirectionFilter.all) {
      return availableTasks;
    }
    return availableTasks
        .where(
          (t) =>
              t.direction.toUpperCase() ==
              directionFilter.wireValue.toUpperCase(),
        )
        .toList();
  }

  ShipperPartnerState copyWith({
    bool? isOnline,
    ShipperDirectionFilter? directionFilter,
    List<ShipperDeliveryTask>? availableTasks,
    ShipperDeliveryTask? activeTask,
    bool clearActiveTask = false,
    List<ShipperDeliveryTask>? completedTasks,
    num? todayEarningsVnd,
    ShipperGpsSnapshot? currentGps,
    String? gpsPermissionWarning,
    bool clearGpsWarning = false,
    String? lastGpsSyncedAt,
    bool? isLoadingAvailable,
    bool? isAccepting,
    bool? isUpdatingStatus,
    bool? isUploadingProof,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ShipperPartnerState(
      isOnline: isOnline ?? this.isOnline,
      directionFilter: directionFilter ?? this.directionFilter,
      availableTasks: availableTasks ?? this.availableTasks,
      activeTask: clearActiveTask ? null : (activeTask ?? this.activeTask),
      completedTasks: completedTasks ?? this.completedTasks,
      todayEarningsVnd: todayEarningsVnd ?? this.todayEarningsVnd,
      currentGps: currentGps ?? this.currentGps,
      gpsPermissionWarning: clearGpsWarning
          ? null
          : (gpsPermissionWarning ?? this.gpsPermissionWarning),
      lastGpsSyncedAt: lastGpsSyncedAt ?? this.lastGpsSyncedAt,
      isLoadingAvailable: isLoadingAvailable ?? this.isLoadingAvailable,
      isAccepting: isAccepting ?? this.isAccepting,
      isUpdatingStatus: isUpdatingStatus ?? this.isUpdatingStatus,
      isUploadingProof: isUploadingProof ?? this.isUploadingProof,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ShipperPartnerController extends Notifier<ShipperPartnerState> {
  Timer? _gpsTimer;

  @override
  ShipperPartnerState build() {
    final canShip = ref.watch(
      authSessionProvider.select(
        (s) => s.isAuthenticated && s.canUseShipperMode,
      ),
    );

    _stopGpsTimer();
    ref.onDispose(_stopGpsTimer);

    if (!canShip) {
      return const ShipperPartnerState();
    }

    Future.microtask(loadAvailableTasks);
    return const ShipperPartnerState(isLoadingAvailable: true);
  }

  Future<void> toggleOnline() async {
    final nextOnline = !state.isOnline;
    state = state.copyWith(isOnline: nextOnline);
    if (nextOnline) {
      await loadAvailableTasks();
    }
  }

  Future<void> setDirectionFilter(ShipperDirectionFilter filter) async {
    state = state.copyWith(directionFilter: filter);
    await loadAvailableTasks();
  }

  Future<void> loadAvailableTasks() async {
    if (!state.isOnline) {
      state = state.copyWith(isLoadingAvailable: false);
      return;
    }

    if (!ref.mounted) return;
    state = state.copyWith(isLoadingAvailable: true, clearError: true);
    final gps = await _readGpsGracefully();
    if (!ref.mounted) return;

    try {
      final tasks = await ref
          .read(deliveryPartnerRepositoryProvider)
          .getAvailableTasks(
            lat: gps.latitude,
            lon: gps.longitude,
            direction: state.directionFilter == ShipperDirectionFilter.all
                ? null
                : state.directionFilter.wireValue,
          );
      if (!ref.mounted) return;
      final activeId = state.activeTask?.taskId;
      final visible = activeId == null
          ? tasks
          : tasks.where((t) => t.taskId != activeId).toList();

      state = state.copyWith(
        availableTasks: visible,
        isLoadingAvailable: false,
        clearError: true,
      );
    } catch (error) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoadingAvailable: false,
        errorMessage: parseApiError(error),
      );
    }
  }

  Future<ShipperDeliveryTask> acceptTask(ShipperDeliveryTask candidate) async {
    state = state.copyWith(isAccepting: true, clearError: true);
    final gps = await _readGpsGracefully();
    try {
      final accepted = await ref
          .read(deliveryPartnerRepositoryProvider)
          .acceptTask(
            candidate.taskId,
            currentLatitude: gps.latitude,
            currentLongitude: gps.longitude,
            estimatedArrivalMinutes: candidate.estimatedMinutes,
          );

      final mergedTask = ShipperDeliveryTask(
        taskId: accepted.taskId.isNotEmpty ? accepted.taskId : candidate.taskId,
        externalTrackingId:
            accepted.externalTrackingId ?? candidate.externalTrackingId,
        referenceType: accepted.referenceType,
        referenceId: accepted.referenceId,
        direction: accepted.direction,
        provider: accepted.provider,
        status: accepted.status == 'PENDING_ASSIGNMENT'
            ? 'DRIVER_ASSIGNED'
            : accepted.status,
        shippingFeeVnd: accepted.shippingFeeVnd > 0
            ? accepted.shippingFeeVnd
            : candidate.shippingFeeVnd,
        distanceToPickupKm:
            accepted.distanceToPickupKm ?? candidate.distanceToPickupKm,
        estimatedRouteDistanceKm:
            accepted.estimatedRouteDistanceKm ??
            candidate.estimatedRouteDistanceKm,
        pickupContactAddress:
            accepted.pickupContactAddress.fullAddress != null
            ? accepted.pickupContactAddress
            : candidate.pickupContactAddress,
        dropoffContactAddress:
            accepted.dropoffContactAddress.fullAddress != null
            ? accepted.dropoffContactAddress
            : candidate.dropoffContactAddress,
        itemSummaryVi: accepted.itemSummaryVi ?? candidate.itemSummaryVi,
      );

      final remaining = state.availableTasks
          .where((t) => t.taskId != candidate.taskId)
          .toList();

      state = state.copyWith(
        activeTask: mergedTask,
        availableTasks: remaining,
        isAccepting: false,
        clearError: true,
      );

      _startGpsTimerIfNeeded();
      await pushGpsUpdateNow();
      return mergedTask;
    } finally {
      if (state.isAccepting) {
        state = state.copyWith(isAccepting: false);
      }
    }
  }

  /// Đối soát mã QR túi phim vừa quét được với chuyến giao đang thực hiện.
  bool verifyScannedBagQr(String scannedCode) {
    final active = state.activeTask;
    if (active == null) return false;
    final matched = active.matchesScannedQr(scannedCode);
    if (matched) {
      state = state.copyWith(activeTask: active.copyWith(qrVerified: true));
    }
    return matched;
  }

  Future<void> uploadProofOfDeliveryPhoto({
    required String fileName,
    required String contentType,
    required Uint8List bytes,
  }) async {
    final active = state.activeTask;
    if (active == null) return;

    state = state.copyWith(isUploadingProof: true, clearError: true);
    try {
      final uploaded = await ref
          .read(deliveryPartnerRepositoryProvider)
          .uploadProofPhoto(
            taskId: active.taskId,
            fileName: fileName,
            contentType: contentType,
            bytes: bytes,
          );
      state = state.copyWith(
        activeTask: active.copyWith(
          proofOfDeliveryS3Key: uploaded.objectKey,
          proofPreviewUrl: uploaded.previewUrl,
        ),
        isUploadingProof: false,
      );
    } finally {
      if (state.isUploadingProof) {
        state = state.copyWith(isUploadingProof: false);
      }
    }
  }

  /// Chuyển trạng thái chuyến giao theo chuỗi chuẩn:
  /// `DRIVER_ASSIGNED` -> `PICKED_UP` -> `IN_TRANSIT` -> `DELIVERED`.
  Future<String?> advanceActiveTaskStatus({String? note}) async {
    final active = state.activeTask;
    final target = active?.nextTargetStatus;
    if (active == null || target == null) return null;

    state = state.copyWith(isUpdatingStatus: true, clearError: true);
    final gps = await _readGpsGracefully();

    try {
      final newStatus = await ref
          .read(deliveryPartnerRepositoryProvider)
          .updateTaskStatus(
            active.taskId,
            targetStatus: target,
            latitude: gps.latitude,
            longitude: gps.longitude,
            proofOfDeliveryS3Key: active.proofOfDeliveryS3Key,
            note: note,
          );

      final updatedTask = active.copyWith(
        status: newStatus,
        updatedAt: DateTime.now().toUtc().toIso8601String(),
      );

      if (updatedTask.isDelivered) {
        _stopGpsTimer();
        state = state.copyWith(
          clearActiveTask: true,
          completedTasks: [updatedTask, ...state.completedTasks],
          todayEarningsVnd: state.todayEarningsVnd + updatedTask.shippingFeeVnd,
          isUpdatingStatus: false,
        );
      } else {
        state = state.copyWith(
          activeTask: updatedTask,
          isUpdatingStatus: false,
        );
      }
      return newStatus;
    } finally {
      if (state.isUpdatingStatus) {
        state = state.copyWith(isUpdatingStatus: false);
      }
    }
  }

  /// Gửi vị trí GPS hiện tại lên `/api/v1/delivery/tasks/{taskId}/location`.
  Future<bool> pushGpsUpdateNow() async {
    final active = state.activeTask;
    if (active == null || active.isDelivered) return false;

    final reader = ref.read(shipperGpsReaderProvider);
    try {
      final gps = await reader();
      await ref
          .read(deliveryPartnerRepositoryProvider)
          .reportLocation(active.taskId, gps);
      state = state.copyWith(
        currentGps: gps,
        clearGpsWarning: true,
        lastGpsSyncedAt: DateTime.now().toUtc().toIso8601String(),
      );
      return true;
    } on GpsPermissionDeniedException catch (denied) {
      state = state.copyWith(gpsPermissionWarning: denied.message);
      return false;
    } catch (_) {
      return false;
    }
  }

  Future<ShipperGpsSnapshot> _readGpsGracefully() async {
    try {
      final gps = await ref.read(shipperGpsReaderProvider)();
      state = state.copyWith(currentGps: gps, clearGpsWarning: true);
      return gps;
    } on GpsPermissionDeniedException catch (denied) {
      state = state.copyWith(gpsPermissionWarning: denied.message);
      return state.currentGps;
    } catch (_) {
      return state.currentGps;
    }
  }

  void _startGpsTimerIfNeeded() {
    _stopGpsTimer();
    final interval = ref.read(shipperGpsIntervalProvider);
    if (interval == null) return;
    _gpsTimer = Timer.periodic(interval, (_) {
      final active = state.activeTask;
      if (active == null || active.isDelivered) {
        _stopGpsTimer();
        return;
      }
      pushGpsUpdateNow();
    });
  }

  void _stopGpsTimer() {
    _gpsTimer?.cancel();
    _gpsTimer = null;
  }
}

final shipperPartnerControllerProvider =
    NotifierProvider<ShipperPartnerController, ShipperPartnerState>(
      ShipperPartnerController.new,
    );
