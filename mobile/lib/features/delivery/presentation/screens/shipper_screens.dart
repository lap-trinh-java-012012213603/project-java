import 'dart:typed_data';

import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mime/mime.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_session.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import '../../models/delivery_partner_models.dart';
import '../controllers/delivery_partner_controllers.dart';
import '../widgets/shipper_shared_widgets.dart';

class PickedProofPhoto {
  const PickedProofPhoto({
    required this.fileName,
    required this.contentType,
    required this.bytes,
  });

  final String fileName;
  final String contentType;
  final Uint8List bytes;
}

typedef ProofPhotoPickerFn = Future<PickedProofPhoto?> Function();

/// Cho phép override hàm chụp ảnh bàn giao trong widget test.
final shipperProofPhotoPickerProvider = Provider<ProofPhotoPickerFn>((ref) {
  return () async {
    final picker = ImagePicker();
    final shot = await picker.pickImage(
      source: ImageSource.camera,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 84,
    );
    if (shot == null) return null;
    final bytes = await shot.readAsBytes();
    final name = shot.name.isNotEmpty ? shot.name : 'handover_proof.jpg';
    return PickedProofPhoto(
      fileName: name,
      contentType: lookupMimeType(name) ?? 'image/jpeg',
      bytes: bytes,
    );
  };
});

/// Cho phép tắt MobileScanner platform view trong widget test khi mở sheet QR.
final shipperLiveQrCameraEnabledProvider = Provider<bool>((ref) => true);

// =============================================================================
// TAB 1: Đơn quanh đây (`/shipper/available`)
// =============================================================================

class ShipperAvailableTasksScreen extends ConsumerWidget {
  const ShipperAvailableTasksScreen({super.key});

  Future<void> _handleAccept(
    BuildContext context,
    WidgetRef ref,
    ShipperDeliveryTask task,
  ) async {
    try {
      await ref
          .read(shipperPartnerControllerProvider.notifier)
          .acceptTask(task);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Đã nhận chuyến giao ${task.displayCode}. Đang mở lộ trình!',
          ),
        ),
      );
      context.go(AppRoutes.shipperActive);
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(shipperPartnerControllerProvider);
    final notifier = ref.read(shipperPartnerControllerProvider.notifier);
    final tasks = state.filteredAvailableTasks;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            ShipperTopHeader(
              isOnline: state.isOnline,
              todayEarningsVnd: state.todayEarningsVnd,
              onToggleOnline: notifier.toggleOnline,
            ),
            if (state.activeTask != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                child: InkWell(
                  onTap: () => context.go(AppRoutes.shipperActive),
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: AnalogColors.terracottaSubtle,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AnalogColors.terracottaCta.withValues(
                          alpha: 0.35,
                        ),
                      ),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.local_shipping_rounded,
                          size: 18,
                          color: AnalogColors.terracottaCta,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Đang thực hiện chuyến ${state.activeTask!.displayCode} · Chạm để xem bản đồ',
                            style: Theme.of(context).textTheme.labelMedium
                                ?.copyWith(
                                  color: AnalogColors.terracottaCta,
                                  fontWeight: FontWeight.w600,
                                ),
                          ),
                        ),
                        const Icon(
                          Icons.arrow_forward_rounded,
                          size: 16,
                          color: AnalogColors.terracottaCta,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            SizedBox(
              height: 46,
              child: ListView.separated(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 7,
                ),
                scrollDirection: Axis.horizontal,
                itemCount: ShipperDirectionFilter.values.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (context, index) {
                  final dir = ShipperDirectionFilter.values[index];
                  final selected = state.directionFilter == dir;
                  return InkWell(
                    key: Key('shipper_dir_chip_${dir.name}'),
                    onTap: () => notifier.setDirectionFilter(dir),
                    borderRadius: BorderRadius.circular(AnalogRadii.pill),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: selected
                            ? AnalogColors.terracottaCta
                            : AnalogColors.pill,
                        borderRadius: BorderRadius.circular(AnalogRadii.pill),
                        border: Border.all(
                          color: selected
                              ? AnalogColors.terracottaCta
                              : AnalogColors.border,
                        ),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        dir.label,
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          color: selected
                              ? Colors.white
                              : AnalogColors.inkSecondary,
                          fontSize: 12,
                          fontWeight: selected
                              ? FontWeight.w600
                              : FontWeight.w500,
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
            Expanded(
              child: !state.isOnline
                  ? EmptyStateView(
                      icon: Icons.pause_circle_outline_rounded,
                      title: 'Bạn đang ở chế độ Tạm nghỉ',
                      description:
                          'Bật lại công tắc "Đang nhận đơn" ở góc trên để xem các chuyến lấy/trả cuộn phim gần bạn.',
                      actionLabel: 'Bật nhận đơn ngay',
                      onAction: notifier.toggleOnline,
                    )
                  : state.isLoadingAvailable && tasks.isEmpty
                  ? const Center(
                      child: CircularProgressIndicator(
                        color: AnalogColors.terracottaCta,
                      ),
                    )
                  : state.errorMessage != null && tasks.isEmpty
                  ? ErrorRetryView(
                      message: state.errorMessage!,
                      onRetry: notifier.loadAvailableTasks,
                    )
                  : tasks.isEmpty
                  ? EmptyStateView(
                      icon: Icons.two_wheeler_rounded,
                      title: 'Chưa có chuyến giao mới quanh đây',
                      description:
                          'Kéo xuống để làm mới danh sách chuyến lấy cuộn phim gửi Phòng Lab trong bán kính 10 km.',
                      actionLabel: 'Làm mới danh sách',
                      onAction: notifier.loadAvailableTasks,
                    )
                  : RefreshIndicator(
                      color: AnalogColors.terracottaCta,
                      onRefresh: notifier.loadAvailableTasks,
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                        itemCount: tasks.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 12),
                        itemBuilder: (context, index) {
                          final task = tasks[index];
                          return _NearbyTaskCard(
                            task: task,
                            disabled:
                                state.isAccepting || state.activeTask != null,
                            onAccept: () => _handleAccept(context, ref, task),
                          );
                        },
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _NearbyTaskCard extends StatelessWidget {
  const _NearbyTaskCard({
    required this.task,
    required this.disabled,
    required this.onAccept,
  });

  final ShipperDeliveryTask task;
  final bool disabled;
  final VoidCallback onAccept;

  @override
  Widget build(BuildContext context) {
    final pickupShort = task.pickupContactAddress.displayLine('Điểm lấy phim');
    final dropoffShort = task.dropoffContactAddress.displayLine('Phòng Lab');

    return Container(
      key: Key('nearby_task_card_${task.taskId}'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AnalogColors.border),
        boxShadow: AnalogColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                formatVnd(task.shippingFeeVnd),
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: AnalogColors.terracottaCta,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(width: 6),
              Text(
                '· ${(task.distanceToPickupKm ?? task.routeDistanceKm).toStringAsFixed(1)} km',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const Spacer(),
              AnalogBadge(
                label: task.isToLab ? 'Khách → Lab' : 'Lab → Khách',
                variant: task.isToLab
                    ? AnalogBadgeVariant.terracotta
                    : AnalogBadgeVariant.sage,
                compact: true,
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            '$pickupShort → $dropoffShort',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            task.summaryCareLabelVi,
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Mã: ${task.displayCode}',
                style: Theme.of(context).textTheme.labelSmall,
              ),
              AnalogButton(
                key: Key('accept_task_btn_${task.taskId}'),
                label: 'Nhận đơn',
                size: AnalogButtonSize.sm,
                onPressed: disabled ? null : onAccept,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

// =============================================================================
// TAB 2: Đang giao (`ActiveDelivery` — `/shipper/active`) khớp Stitch
// =============================================================================

class ShipperActiveDeliveryScreen extends ConsumerWidget {
  const ShipperActiveDeliveryScreen({super.key});

  Future<void> _callContact(BuildContext context, String? phone) async {
    final cleaned = (phone ?? '').trim();
    if (cleaned.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Chưa có số điện thoại liên hệ.')),
      );
      return;
    }
    final uri = Uri(scheme: 'tel', path: cleaned);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    } else if (context.mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Số liên hệ: $cleaned')));
    }
  }

  Future<void> _smsOrMessageContact(BuildContext context, String? phone) async {
    final cleaned = (phone ?? '').trim();
    if (cleaned.isNotEmpty) {
      final uri = Uri(scheme: 'sms', path: cleaned);
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri);
        return;
      }
    }
    if (context.mounted) {
      context.push(AppRoutes.messages);
    }
  }

  Future<void> _scanBagQr(
    BuildContext context,
    WidgetRef ref,
    ShipperDeliveryTask task,
  ) async {
    final enableCam = ref.read(shipperLiveQrCameraEnabledProvider);
    final scanned = await showBagQrScannerSheet(
      context,
      expectedCode: task.displayCode,
      enableLiveCamera: enableCam,
    );
    if (scanned == null || !context.mounted) return;

    final matched = ref
        .read(shipperPartnerControllerProvider.notifier)
        .verifyScannedBagQr(scanned);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          matched
              ? 'Đã đối soát khớp mã QR túi phim ${task.displayCode}!'
              : 'Mã QR "$scanned" không khớp vận đơn ${task.displayCode}. Vui lòng kiểm tra lại.',
        ),
      ),
    );
  }

  Future<void> _captureProofPhoto(BuildContext context, WidgetRef ref) async {
    final picked = await ref.read(shipperProofPhotoPickerProvider)();
    if (picked == null || !context.mounted) return;

    try {
      await ref
          .read(shipperPartnerControllerProvider.notifier)
          .uploadProofOfDeliveryPhoto(
            fileName: picked.fileName,
            contentType: picked.contentType,
            bytes: picked.bytes,
          );
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Đã tải ảnh xác nhận bàn giao lên S3 thành công!'),
          ),
        );
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  Future<void> _advanceStatus(BuildContext context, WidgetRef ref) async {
    try {
      final nextStatus = await ref
          .read(shipperPartnerControllerProvider.notifier)
          .advanceActiveTaskStatus();
      if (!context.mounted || nextStatus == null) return;
      final done = nextStatus.toUpperCase() == 'DELIVERED';
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            done
                ? 'Đã hoàn tất bàn giao cuộn phim! Cước phí đã cộng vào thu nhập hôm nay.'
                : 'Đã cập nhật trạng thái vận đơn đồng bộ tới Khách hàng.',
          ),
        ),
      );
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(parseApiError(error))));
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(shipperPartnerControllerProvider);
    final notifier = ref.read(shipperPartnerControllerProvider.notifier);
    final tileProvider = ref.watch(mapTileProviderProvider);
    final active = state.activeTask;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            ShipperTopHeader(
              isOnline: state.isOnline,
              todayEarningsVnd: state.todayEarningsVnd,
              onToggleOnline: notifier.toggleOnline,
            ),
            Expanded(
              child: active == null
                  ? EmptyStateView(
                      icon: Icons.local_shipping_outlined,
                      title: 'Chưa có chuyến giao đang thực hiện',
                      description:
                          'Chọn một chuyến lấy hoặc trả cuộn phim ở mục "Đơn quanh đây" để mở bản đồ dẫn đường.',
                      actionLabel: 'Xem đơn quanh đây',
                      onAction: () => context.go(AppRoutes.shipperAvailable),
                    )
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
                      children: [
                        if (state.gpsPermissionWarning != null) ...[
                          Container(
                            key: const Key('shipper_gps_warning_banner'),
                            margin: const EdgeInsets.only(bottom: 12),
                            padding: const EdgeInsets.all(11),
                            decoration: BoxDecoration(
                              color: AnalogColors.amberBg,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: AnalogColors.amber.withValues(
                                  alpha: 0.3,
                                ),
                              ),
                            ),
                            child: Row(
                              children: [
                                const Icon(
                                  Icons.gps_off_rounded,
                                  size: 18,
                                  color: AnalogColors.amber,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    state.gpsPermissionWarning!,
                                    style: Theme.of(context).textTheme.bodySmall
                                        ?.copyWith(color: AnalogColors.amber),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],

                        // 1. Thẻ Bản đồ lộ trình Khách hàng ↔ Film Lab + Cảnh báo Amber khớp Stitch
                        _ActiveRouteMapCard(
                          task: active,
                          driverGps: state.currentGps,
                          tileProvider: tileProvider,
                        ),

                        const SizedBox(height: 16),

                        // 2. Thẻ Thao tác vận đơn, Quét QR, Chụp ảnh bàn giao & Nút chính Terracotta
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: AnalogColors.canvas,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: AnalogColors.border),
                            boxShadow: AnalogColors.cardShadow,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Mã vận đơn',
                                          style: Theme.of(
                                            context,
                                          ).textTheme.bodySmall,
                                        ),
                                        Text(
                                          active.displayCode,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: AnalogTheme.editorialStyle(
                                            fontSize: 18,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  AnalogBadge(
                                    label: active.statusBadgeLabelVi,
                                    variant: AnalogBadgeVariant.terracotta,
                                    compact: true,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 14),

                              // Liên hệ Gọi điện / Nhắn tin
                              Row(
                                children: [
                                  Expanded(
                                    child: AnalogButton(
                                      key: const Key('shipper_call_btn'),
                                      label: 'Gọi điện',
                                      variant: AnalogButtonVariant.outline,
                                      leadingIcon: Icons.call_outlined,
                                      onPressed: () => _callContact(
                                        context,
                                        active.pickupContactAddress
                                                .contactPhone ??
                                            active.dropoffContactAddress
                                                .contactPhone,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: AnalogButton(
                                      key: const Key('shipper_message_btn'),
                                      label: 'Nhắn tin',
                                      variant: AnalogButtonVariant.outline,
                                      leadingIcon:
                                          Icons.chat_bubble_outline_rounded,
                                      onPressed: () => _smsOrMessageContact(
                                        context,
                                        active.pickupContactAddress
                                                .contactPhone ??
                                            active.dropoffContactAddress
                                                .contactPhone,
                                      ),
                                    ),
                                  ),
                                ],
                              ),

                              const SizedBox(height: 10),

                              // Quét QR túi phim & Chụp ảnh bàn giao
                              Row(
                                children: [
                                  Expanded(
                                    child: AnalogButton(
                                      key: const Key('shipper_scan_qr_btn'),
                                      label: active.qrVerified
                                          ? 'Đã khớp QR túi'
                                          : 'Quét QR túi phim',
                                      variant: AnalogButtonVariant.secondary,
                                      leadingIcon: active.qrVerified
                                          ? Icons.verified_rounded
                                          : Icons.qr_code_scanner_rounded,
                                      onPressed: () =>
                                          _scanBagQr(context, ref, active),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: AnalogButton(
                                      key: const Key('shipper_pod_photo_btn'),
                                      label: active.proofOfDeliveryS3Key != null
                                          ? 'Đã có ảnh bàn giao'
                                          : 'Chụp ảnh bàn giao',
                                      variant: AnalogButtonVariant.secondary,
                                      isLoading: state.isUploadingProof,
                                      leadingIcon:
                                          active.proofOfDeliveryS3Key != null
                                          ? Icons.check_circle_outline_rounded
                                          : Icons.photo_camera_outlined,
                                      onPressed: () =>
                                          _captureProofPhoto(context, ref),
                                    ),
                                  ),
                                ],
                              ),

                              const SizedBox(height: 12),

                              // Đồng bộ GPS tức thì
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Text(
                                      state.lastGpsSyncedAt != null
                                          ? 'GPS đã đồng bộ ${formatRelativeTimeVi(state.lastGpsSyncedAt)}'
                                          : 'Định vị trực tuyến sẵn sàng gửi về khách hàng',
                                      style: Theme.of(
                                        context,
                                      ).textTheme.bodySmall,
                                    ),
                                  ),
                                  TextButton.icon(
                                    key: const Key('shipper_sync_gps_btn'),
                                    onPressed: notifier.pushGpsUpdateNow,
                                    icon: const Icon(
                                      Icons.my_location_rounded,
                                      size: 16,
                                    ),
                                    label: const Text('Gửi GPS'),
                                  ),
                                ],
                              ),

                              const SizedBox(height: 8),

                              // Full-width Terracotta Primary CTA
                              AnalogButton(
                                key: const Key('shipper_advance_status_btn'),
                                label: active.primaryCtaLabelVi,
                                trailingIcon: Icons.arrow_forward_rounded,
                                fullWidth: true,
                                size: AnalogButtonSize.lg,
                                isLoading: state.isUpdatingStatus,
                                onPressed: active.nextTargetStatus == null
                                    ? null
                                    : () => _advanceStatus(context, ref),
                              ),
                            ],
                          ),
                        ),

                        // 3. Đơn lấy/trả phim gần bạn khớp Stitch b824106e
                        if (state.availableTasks.isNotEmpty) ...[
                          const SizedBox(height: 20),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'Đơn lấy/trả phim gần bạn (${state.availableTasks.length})',
                                style: AnalogTheme.editorialStyle(
                                  fontSize: 17.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              TextButton(
                                onPressed: () =>
                                    context.go(AppRoutes.shipperAvailable),
                                child: const Text('Xem tất cả'),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          for (final nearby
                              in state.availableTasks.take(2)) ...[
                            Container(
                              margin: const EdgeInsets.only(bottom: 10),
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: AnalogColors.surface,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: AnalogColors.border),
                              ),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          '${nearby.pickupContactAddress.displayLine('Điểm lấy')} → ${nearby.dropoffContactAddress.displayLine('Điểm giao')}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: Theme.of(
                                            context,
                                          ).textTheme.titleSmall,
                                        ),
                                        const SizedBox(height: 3),
                                        Text(
                                          '${nearby.routeDistanceKm.toStringAsFixed(1)} km · ${formatVnd(nearby.shippingFeeVnd)}',
                                          style: Theme.of(context)
                                              .textTheme
                                              .bodySmall
                                              ?.copyWith(
                                                color:
                                                    AnalogColors.terracottaCta,
                                                fontWeight: FontWeight.w600,
                                              ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  AnalogButton(
                                    label: 'Xem đơn',
                                    variant: AnalogButtonVariant.outline,
                                    size: AnalogButtonSize.sm,
                                    onPressed: () =>
                                        context.go(AppRoutes.shipperAvailable),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ActiveRouteMapCard extends StatelessWidget {
  const _ActiveRouteMapCard({
    required this.task,
    required this.driverGps,
    required this.tileProvider,
  });

  final ShipperDeliveryTask task;
  final ShipperGpsSnapshot driverGps;
  final TileProvider? tileProvider;

  @override
  Widget build(BuildContext context) {
    final pickupLatLng = LatLng(
      task.pickupContactAddress.latitude ?? 10.7765,
      task.pickupContactAddress.longitude ?? 106.6885,
    );
    final dropoffLatLng = LatLng(
      task.dropoffContactAddress.latitude ?? 10.7875,
      task.dropoffContactAddress.longitude ?? 106.7052,
    );
    final driverLatLng = LatLng(driverGps.latitude, driverGps.longitude);

    return Container(
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AnalogColors.border),
        boxShadow: AnalogColors.cardShadow,
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: 176,
            child: Stack(
              fit: StackFit.expand,
              children: [
                FlutterMap(
                  key: const Key('shipper_active_route_map'),
                  options: MapOptions(
                    initialCenter: driverLatLng,
                    initialZoom: 13.5,
                    interactionOptions: const InteractionOptions(
                      flags: InteractiveFlag.pinchZoom | InteractiveFlag.drag,
                    ),
                  ),
                  children: [
                    TileLayer(
                      urlTemplate:
                          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'com.analoghub.mobile',
                      tileProvider: tileProvider,
                    ),
                    PolylineLayer(
                      polylines: [
                        Polyline(
                          points: [pickupLatLng, driverLatLng, dropoffLatLng],
                          strokeWidth: 4.0,
                          color: AnalogColors.terracottaCta,
                          borderStrokeWidth: 1.5,
                          borderColor: Colors.white,
                        ),
                      ],
                    ),
                    MarkerLayer(
                      markers: [
                        Marker(
                          point: pickupLatLng,
                          width: 32,
                          height: 32,
                          child: Container(
                            decoration: BoxDecoration(
                              color: AnalogColors.terracottaCta,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2),
                            ),
                            child: const Icon(
                              Icons.person_pin_circle_rounded,
                              size: 16,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        Marker(
                          point: dropoffLatLng,
                          width: 32,
                          height: 32,
                          child: Container(
                            decoration: BoxDecoration(
                              color: AnalogColors.sage,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2),
                            ),
                            child: const Icon(
                              Icons.storefront_rounded,
                              size: 16,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        Marker(
                          point: driverLatLng,
                          width: 36,
                          height: 36,
                          child: Container(
                            decoration: BoxDecoration(
                              color: AnalogColors.ink,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2),
                            ),
                            child: const Icon(
                              Icons.two_wheeler_rounded,
                              size: 18,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                Positioned(
                  top: 12,
                  left: 12,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.95),
                      borderRadius: BorderRadius.circular(AnalogRadii.pill),
                      border: Border.all(color: AnalogColors.border),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 7,
                          height: 7,
                          decoration: const BoxDecoration(
                            color: AnalogColors.terracottaCta,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          '${task.routeDistanceKm.toStringAsFixed(1)} km · ETA ${task.estimatedMinutes} phút',
                          style: const TextStyle(
                            color: AnalogColors.ink,
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(15),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Pickup Pin
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      margin: const EdgeInsets.only(top: 2),
                      width: 20,
                      height: 20,
                      decoration: const BoxDecoration(
                        color: AnalogColors.terracottaFixed,
                        shape: BoxShape.circle,
                      ),
                      child: Center(
                        child: Container(
                          width: 8,
                          height: 8,
                          decoration: const BoxDecoration(
                            color: AnalogColors.terracottaCta,
                            shape: BoxShape.circle,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            task.pickupHeadingVi.toUpperCase(),
                            style: Theme.of(context).textTheme.labelSmall
                                ?.copyWith(letterSpacing: 0.4),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            task.pickupContactAddress.displayLine(
                              'Điểm hẹn lấy cuộn phim',
                            ),
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                Padding(
                  padding: const EdgeInsets.only(left: 9.5, top: 4, bottom: 4),
                  child: Container(
                    width: 1.5,
                    height: 14,
                    color: AnalogColors.borderStrong,
                  ),
                ),
                // Dropoff Pin
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      margin: const EdgeInsets.only(top: 2),
                      width: 20,
                      height: 20,
                      decoration: const BoxDecoration(
                        color: AnalogColors.sageBg,
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.near_me_rounded,
                        size: 12,
                        color: AnalogColors.sage,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            task.dropoffHeadingVi.toUpperCase(),
                            style: Theme.of(context).textTheme.labelSmall
                                ?.copyWith(letterSpacing: 0.4),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            task.dropoffContactAddress.displayLine(
                              'Phòng Lab đối tác AnalogHub',
                            ),
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // Amber Special-care Warning Badge khớp Stitch 100%
                Container(
                  key: const Key('shipper_amber_care_warning'),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: AnalogColors.amberBg,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: AnalogColors.amber.withValues(alpha: 0.35),
                    ),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.warning_amber_rounded,
                        size: 18,
                        color: AnalogColors.amber,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Hàng nhạy sáng & nhiệt — Tránh nắng trực tiếp (${task.summaryCareLabelVi})',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(
                                color: AnalogColors.amber,
                                fontWeight: FontWeight.w600,
                              ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// =============================================================================
// TAB 3: Thu nhập (`/shipper/earnings`)
// =============================================================================

class ShipperEarningsScreen extends ConsumerWidget {
  const ShipperEarningsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(shipperPartnerControllerProvider);
    final notifier = ref.read(shipperPartnerControllerProvider.notifier);
    final walletBalance =
        ref.watch(walletControllerProvider).summary?.availableBalanceVnd ?? 0;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            ShipperTopHeader(
              isOnline: state.isOnline,
              todayEarningsVnd: state.todayEarningsVnd,
              onToggleOnline: notifier.toggleOnline,
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
                children: [
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      color: AnalogColors.surface,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AnalogColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Tổng kết thu nhập đối tác',
                          style: AnalogTheme.editorialStyle(fontSize: 19),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: _EarningMetricBox(
                                label: 'Chuyến hoàn tất hôm nay',
                                value: '${state.completedTasks.length} chuyến',
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: _EarningMetricBox(
                                label: 'Số dư Ví AnalogHub',
                                value: formatVnd(walletBalance),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        AnalogButton(
                          label: 'Mở Ví & Rút tiền về ngân hàng',
                          variant: AnalogButtonVariant.outline,
                          fullWidth: true,
                          leadingIcon: Icons.account_balance_wallet_outlined,
                          onPressed: () => context.push(
                            AppRoutes.ordersWalletTabPath('wallet'),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  Text(
                    'Lịch sử chuyến giao gần đây',
                    style: AnalogTheme.editorialStyle(fontSize: 18),
                  ),
                  const SizedBox(height: 10),
                  if (state.completedTasks.isEmpty)
                    const EmptyStateView(
                      icon: Icons.receipt_long_outlined,
                      title: 'Chưa có chuyến hoàn tất trong phiên này',
                      description:
                          'Khi bạn hoàn thành bàn giao cuộn phim, cước phí từng chuyến sẽ hiển thị minh bạch tại đây.',
                    )
                  else
                    for (final item in state.completedTasks)
                      Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(13),
                        decoration: BoxDecoration(
                          color: AnalogColors.canvas,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AnalogColors.border),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    item.displayCode,
                                    style: Theme.of(
                                      context,
                                    ).textTheme.titleSmall,
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    item.summaryCareLabelVi,
                                    style: Theme.of(
                                      context,
                                    ).textTheme.bodySmall,
                                  ),
                                ],
                              ),
                            ),
                            Text(
                              '+${formatVnd(item.shippingFeeVnd)}',
                              style: Theme.of(context).textTheme.titleSmall
                                  ?.copyWith(
                                    color: AnalogColors.sage,
                                    fontWeight: FontWeight.w700,
                                  ),
                            ),
                          ],
                        ),
                      ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EarningMetricBox extends StatelessWidget {
  const _EarningMetricBox({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 4),
          Text(
            value,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

// =============================================================================
// TAB 4: Tài khoản Đối tác (`/shipper/account` — có nút quay về Photographer)
// =============================================================================

class ShipperAccountScreen extends ConsumerWidget {
  const ShipperAccountScreen({super.key});

  void _switchBackToPhotographer(BuildContext context, WidgetRef ref) {
    ref.read(authSessionProvider.notifier).switchMode(AppMode.photographer);
    context.go(AppRoutes.explore);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authSessionProvider);
    final state = ref.watch(shipperPartnerControllerProvider);
    final notifier = ref.read(shipperPartnerControllerProvider.notifier);
    final user = session.user;

    return Scaffold(
      backgroundColor: AnalogColors.canvas,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            ShipperTopHeader(
              isOnline: state.isOnline,
              todayEarningsVnd: state.todayEarningsVnd,
              onToggleOnline: notifier.toggleOnline,
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                children: [
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AnalogColors.canvas,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AnalogColors.border),
                    ),
                    child: Row(
                      children: [
                        CircleAvatar(
                          radius: 26,
                          backgroundColor: AnalogColors.terracottaSubtle,
                          child: Text(
                            (user?.fullName.isNotEmpty ?? false)
                                ? user!.fullName.substring(0, 1).toUpperCase()
                                : 'S',
                            style: AnalogTheme.editorialStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                              color: AnalogColors.terracottaCta,
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                user?.fullName ?? 'Đối tác Giao nhận AnalogHub',
                                style: AnalogTheme.editorialStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                user?.email ?? '',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                              const SizedBox(height: 6),
                              const AnalogBadge(
                                label: 'Đối tác vận chuyển phim được chứng nhận',
                                variant: AnalogBadgeVariant.sage,
                                compact: true,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 16),

                  Container(
                    padding: const EdgeInsets.all(15),
                    decoration: BoxDecoration(
                      color: AnalogColors.amberBg,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: AnalogColors.amber.withValues(alpha: 0.3),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Quy chuẩn bảo quản cuộn phim nhạy sáng',
                          style: Theme.of(context).textTheme.titleSmall
                              ?.copyWith(color: AnalogColors.amber),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '• Đặt túi phim trong ngăn mát/túi cách nhiệt, tuyệt đối không phơi cốp xe nóng trên 40°C.\n'
                          '• Không mở nắp hộp nhựa 135 hoặc giấy niêm phong cuộn phim 120.\n'
                          '• Quét QR túi phim & chụp ảnh bàn giao rõ nét tại quầy Lab.',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(
                                color: AnalogColors.amber,
                                height: 1.5,
                              ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 20),

                  AnalogButton(
                    key: const Key('shipper_switch_to_photographer_btn'),
                    label: 'Quay về chế độ Nhiếp ảnh gia',
                    leadingIcon: Icons.camera_roll_outlined,
                    fullWidth: true,
                    size: AnalogButtonSize.lg,
                    onPressed: () => _switchBackToPhotographer(context, ref),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
