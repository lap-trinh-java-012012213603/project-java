import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/utils/vn_locations.dart';
import '../../../../core/widgets/widgets.dart';
import '../../../orders_wallet/presentation/controllers/orders_wallet_controllers.dart';
import '../../models/filmlab_models.dart';
import '../controllers/filmlab_controllers.dart';

/// Màn hình Bản đồ Khám phá Phòng Lab toàn màn hình với pin giá Terracotta (`MOB-03`).
class LabMapFullscreenScreen extends ConsumerStatefulWidget {
  const LabMapFullscreenScreen({super.key});

  @override
  ConsumerState<LabMapFullscreenScreen> createState() =>
      _LabMapFullscreenScreenState();
}

class _LabMapFullscreenScreenState
    extends ConsumerState<LabMapFullscreenScreen> {
  final MapController _mapController = MapController();

  static const LatLng _defaultCenter = LatLng(10.7769, 106.7009);

  LatLng _resolveCenter(LabDiscoveryState state) {
    final selected = state.selectedMapLab;
    if (selected != null && selected.hasCoordinates) {
      return LatLng(selected.latitude!, selected.longitude!);
    }
    if (state.filter.hasGpsLocation) {
      return LatLng(state.filter.lat!, state.filter.lon!);
    }
    for (final p in vnProvinces) {
      if (p.code == state.filter.provinceCode) {
        return LatLng(p.lat, p.lon);
      }
    }
    return _defaultCenter;
  }

  void _focusLab(LabSearchHit lab) {
    ref.read(labDiscoveryControllerProvider.notifier).selectMapLab(lab.labId);
    if (lab.hasCoordinates) {
      _mapController.move(LatLng(lab.latitude!, lab.longitude!), 14.2);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(labDiscoveryControllerProvider);
    final notifier = ref.read(labDiscoveryControllerProvider.notifier);
    final tileProvider = ref.watch(mapTileProviderProvider);
    final selectedLab = state.selectedMapLab;
    final geoLabs = state.items.where((l) => l.hasCoordinates).toList();
    final center = _resolveCenter(state);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Bản đồ Phòng Lab'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: ActionChip(
              key: const Key('fullscreen_map_near_me_btn'),
              avatar: state.isLocatingGps
                  ? const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AnalogColors.terracottaCta,
                      ),
                    )
                  : Icon(
                      Icons.my_location_rounded,
                      size: 16,
                      color: state.filter.hasGpsLocation
                          ? AnalogColors.terracottaCta
                          : AnalogColors.inkSecondary,
                    ),
              label: Text(
                state.filter.hasGpsLocation ? 'Đang định vị' : 'Gần tôi',
              ),
              backgroundColor: state.filter.hasGpsLocation
                  ? AnalogColors.terracottaSubtle
                  : AnalogColors.pill,
              onPressed: state.isLocatingGps ? null : notifier.toggleNearMe,
            ),
          ),
        ],
      ),
      body: Stack(
        children: [
          FlutterMap(
            key: const Key('fullscreen_labs_flutter_map'),
            mapController: _mapController,
            options: MapOptions(initialCenter: center, initialZoom: 13.0),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.analoghub.mobile',
                tileProvider: tileProvider,
              ),
              MarkerLayer(
                markers: [
                  if (state.filter.hasGpsLocation)
                    Marker(
                      point: LatLng(state.filter.lat!, state.filter.lon!),
                      width: 22,
                      height: 22,
                      child: Container(
                        decoration: BoxDecoration(
                          color: AnalogColors.linkBlue,
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 3),
                        ),
                      ),
                    ),
                  for (final lab in geoLabs)
                    Marker(
                      point: LatLng(lab.latitude!, lab.longitude!),
                      width: 78,
                      height: 36,
                      child: GestureDetector(
                        key: Key('map_price_pin_${lab.labId}'),
                        onTap: () => _focusLab(lab),
                        child: _TerracottaPricePin(
                          label: formatCompactVnd(lab.minPriceVnd),
                          selected: selectedLab?.labId == lab.labId,
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),

          // Dải lọc nhanh trên bản đồ
          Positioned(
            top: 12,
            left: 12,
            right: 12,
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _MapQuickChip(
                    label: 'C-41',
                    selected: state.filter.processes.contains('C41'),
                    onTap: () => notifier.toggleProcess('C41'),
                  ),
                  const SizedBox(width: 8),
                  _MapQuickChip(
                    label: 'ECN-2',
                    selected: state.filter.processes.contains('ECN2'),
                    onTap: () => notifier.toggleProcess('ECN2'),
                  ),
                  const SizedBox(width: 8),
                  _MapQuickChip(
                    label: 'Đen trắng',
                    selected: state.filter.processes.contains('BW'),
                    onTap: () => notifier.toggleProcess('BW'),
                  ),
                  const SizedBox(width: 8),
                  _MapQuickChip(
                    label: 'Noritsu',
                    selected: state.filter.scannerModels.contains('NORITSU'),
                    onTap: () => notifier.toggleScanner('NORITSU'),
                  ),
                  const SizedBox(width: 8),
                  _MapQuickChip(
                    label: 'Frontier',
                    selected: state.filter.scannerModels.contains('FRONTIER'),
                    onTap: () => notifier.toggleScanner('FRONTIER'),
                  ),
                ],
              ),
            ),
          ),

          // Bottom sheet thẻ Lab đang chọn
          if (selectedLab != null)
            Positioned(
              left: 16,
              right: 16,
              bottom: 16,
              child: SafeArea(
                top: false,
                child: _SelectedLabMapSheetCard(
                  lab: selectedLab,
                  onOpenDetail: () =>
                      context.push(AppRoutes.labDetailPath(selectedLab.slug)),
                  onQuickBook: () =>
                      context.push(AppRoutes.bookingWizardPath(selectedLab.slug)),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _TerracottaPricePin extends StatelessWidget {
  const _TerracottaPricePin({required this.label, required this.selected});

  final String label;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    return AnimatedScale(
      scale: selected ? 1.08 : 1.0,
      duration: const Duration(milliseconds: 160),
      child: Container(
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
        decoration: BoxDecoration(
          color: selected ? AnalogColors.ink : AnalogColors.terracottaCta,
          borderRadius: BorderRadius.circular(AnalogRadii.pill),
          border: Border.all(color: Colors.white, width: 2),
          boxShadow: AnalogColors.cardShadow,
        ),
        child: Text(
          label,
          maxLines: 1,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: Colors.white,
            fontWeight: FontWeight.w700,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ),
    );
  }
}

class _MapQuickChip extends StatelessWidget {
  const _MapQuickChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AnalogColors.terracottaCta : AnalogColors.canvas,
      elevation: 2,
      borderRadius: BorderRadius.circular(AnalogRadii.pill),
      child: InkWell(
        borderRadius: BorderRadius.circular(AnalogRadii.pill),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Text(
            label,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: selected ? Colors.white : AnalogColors.ink,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
    );
  }
}

class _SelectedLabMapSheetCard extends StatelessWidget {
  const _SelectedLabMapSheetCard({
    required this.lab,
    required this.onOpenDetail,
    required this.onQuickBook,
  });

  final LabSearchHit lab;
  final VoidCallback onOpenDetail;
  final VoidCallback onQuickBook;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('map_selected_lab_sheet'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.modal),
        border: Border.all(color: AnalogColors.border),
        boxShadow: AnalogColors.cardShadow,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      lab.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AnalogTheme.editorialStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      lab.fullAddress,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              if (lab.isAcceptingOrders)
                const AnalogBadge(
                  label: 'Đang nhận phim',
                  variant: AnalogBadgeVariant.sage,
                  compact: true,
                ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              AnalogBadge(
                label: '${lab.avgRating.toStringAsFixed(1)} (${lab.reviewCount})',
                icon: Icons.star_rounded,
                variant: AnalogBadgeVariant.terracotta,
                compact: true,
              ),
              if (lab.distanceKm != null)
                AnalogBadge(
                  label: '${lab.distanceKm!.toStringAsFixed(1)} km',
                  icon: Icons.place_outlined,
                  variant: AnalogBadgeVariant.neutral,
                  compact: true,
                ),
              if (lab.estimatedTurnaroundHours != null)
                AnalogBadge(
                  label: 'Trả ảnh ${lab.estimatedTurnaroundHours}h',
                  icon: Icons.schedule_rounded,
                  variant: AnalogBadgeVariant.neutral,
                  compact: true,
                ),
              AnalogBadge(
                label: 'Từ ${formatVnd(lab.minPriceVnd)}',
                variant: AnalogBadgeVariant.outline,
                compact: true,
              ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: AnalogButton(
                  label: 'Chi tiết Lab',
                  variant: AnalogButtonVariant.outline,
                  size: AnalogButtonSize.sm,
                  onPressed: onOpenDetail,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: AnalogButton(
                  label: 'Đặt lịch ngay',
                  size: AnalogButtonSize.sm,
                  onPressed: onQuickBook,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
