import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/theme/analog_colors.dart';
import '../../models/orders_wallet_formatters.dart';
import '../../models/orders_wallet_models.dart';
import '../controllers/orders_wallet_controllers.dart';

/// Thẻ theo dõi tài xế kèm bản đồ `flutter_map` thu gọn (khớp Stitch `7da26fa3aab64966ab629ec3b2d15c3f`).
class DriverTrackingCard extends ConsumerWidget {
  const DriverTrackingCard({
    super.key,
    required this.order,
    this.deliveryTask,
  });

  final LabOrder order;
  final DeliveryTaskDetail? deliveryTask;

  static const LatLng _defaultSaigonCenter = LatLng(10.7769, 106.7009);

  Future<void> _callDriver(BuildContext context, String phone) async {
    final uri = Uri(scheme: 'tel', path: phone.trim());
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    } else if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Số điện thoại tài xế: $phone')),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tileProvider = ref.watch(mapTileProviderProvider);
    final driver = deliveryTask?.assignedDriver;
    final driverLoc = deliveryTask?.latestLiveLocation;
    final labCenter =
        (order.labLatitude != null && order.labLongitude != null)
            ? LatLng(order.labLatitude!, order.labLongitude!)
            : _defaultSaigonCenter;
    final mapCenter = driverLoc != null
        ? LatLng(driverLoc.latitude, driverLoc.longitude)
        : labCenter;

    final providerText = deliveryTask != null
        ? formatDeliveryProviderLabel(deliveryTask!.provider)
        : 'Giao nhận AnalogHub';

    final statusSubtitle = driver != null
        ? '${driver.fullName} · ${formatDeliveryStatusLabel(deliveryTask?.status)}'
        : (deliveryTask != null
              ? formatDeliveryStatusLabel(deliveryTask!.status)
              : 'Đang chờ điều phối tài xế lấy / giao phim');

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: AnalogColors.terracottaFixed.withValues(alpha: 0.7),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.two_wheeler_rounded,
                  size: 19,
                  color: AnalogColors.terracottaCta,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      providerText,
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: AnalogColors.inkSecondary,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      statusSubtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              if (driver?.phoneNumber != null)
                IconButton(
                  tooltip: 'Gọi tài xế',
                  onPressed: () => _callDriver(context, driver!.phoneNumber!),
                  icon: const Icon(
                    Icons.call_outlined,
                    size: 20,
                    color: AnalogColors.terracottaCta,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: BorderRadius.circular(AnalogRadii.control),
            child: Container(
              height: 148,
              decoration: BoxDecoration(
                color: AnalogColors.surface,
                border: Border.all(color: AnalogColors.border),
                borderRadius: BorderRadius.circular(AnalogRadii.control),
              ),
              child: FlutterMap(
                key: const Key('driver_tracking_mini_map'),
                options: MapOptions(
                  initialCenter: mapCenter,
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
                  MarkerLayer(
                    markers: [
                      Marker(
                        point: labCenter,
                        width: 34,
                        height: 34,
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
                      if (driverLoc != null)
                        Marker(
                          point: LatLng(
                            driverLoc.latitude,
                            driverLoc.longitude,
                          ),
                          width: 36,
                          height: 36,
                          child: Container(
                            decoration: BoxDecoration(
                              color: AnalogColors.terracottaCta,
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
            ),
          ),
          if (deliveryTask?.externalTrackingId != null) ...[
            const SizedBox(height: 8),
            Text(
              'Mã vận đơn: ${deliveryTask!.externalTrackingId}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ],
      ),
    );
  }
}
