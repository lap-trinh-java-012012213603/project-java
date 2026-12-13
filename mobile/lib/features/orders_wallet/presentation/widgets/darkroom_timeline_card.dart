import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/analog_colors.dart';
import '../../../../core/utils/formatters.dart';
import '../../models/orders_wallet_formatters.dart';
import '../../models/orders_wallet_models.dart';

class _TimelineStageSpec {
  const _TimelineStageSpec({
    required this.step,
    required this.label,
    this.timeText,
  });

  final int step;
  final String label;
  final String? timeText;
}

/// Timeline buồng tối 6 bước cập nhật realtime (khớp Stitch `7da26fa3aab64966ab629ec3b2d15c3f`).
class DarkroomTimelineCard extends StatelessWidget {
  const DarkroomTimelineCard({
    super.key,
    required this.order,
    this.isRealtimeConnected = false,
    this.lastRealtimeUpdateAt,
    this.compact = false,
  });

  final LabOrder order;
  final bool isRealtimeConnected;
  final DateTime? lastRealtimeUpdateAt;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final activeStage = resolveDarkroomStageIndex(order.status, order.rolls);
    final upperStatus = order.status.toUpperCase();
    final isTerminal =
        upperStatus == 'CANCELLED' ||
        upperStatus == 'REFUNDED' ||
        upperStatus == 'DISPUTED';

    final processShort = switch (order.primaryProcessType.toUpperCase()) {
      'ECN2' => 'ECN-2',
      'BW' || 'B_W' => 'Đen trắng',
      'E6' => 'E-6',
      _ => 'C-41',
    };

    final checkedInAt = order.rolls
        .map((r) => r.checkedInAt)
        .whereType<DateTime>()
        .firstOrNull;
    final completedAt = order.rolls
        .map((r) => r.completedAt)
        .whereType<DateTime>()
        .firstOrNull;

    final stages = <_TimelineStageSpec>[
      _TimelineStageSpec(
        step: 1,
        label: 'Đã đặt',
        timeText: formatShortTimeDateVi(order.createdAt),
      ),
      _TimelineStageSpec(
        step: 2,
        label: order.fulfillmentIn.toUpperCase() == 'PICKUP_DELIVERY'
            ? 'Shipper lấy phim'
            : 'Gửi phim tới Lab',
      ),
      _TimelineStageSpec(
        step: 3,
        label: 'Đã check-in QR',
        timeText: formatShortTimeDateVi(checkedInAt),
      ),
      _TimelineStageSpec(
        step: 4,
        label: 'Đang tráng $processShort',
        timeText: activeStage == 4 && lastRealtimeUpdateAt != null
            ? formatShortTimeDateVi(lastRealtimeUpdateAt)
            : null,
      ),
      const _TimelineStageSpec(step: 5, label: 'Đang Scan'),
      _TimelineStageSpec(
        step: 6,
        label: 'Trả ảnh Kho số',
        timeText: completedAt != null
            ? formatShortTimeDateVi(completedAt)
            : (order.estimatedCompletionAt != null
                  ? 'Dự kiến ${formatShortTimeDateVi(order.estimatedCompletionAt)}'
                  : null),
      ),
    ];

    return Container(
      padding: EdgeInsets.all(compact ? 14 : 16),
      decoration: BoxDecoration(
        color: AnalogColors.canvas,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
        boxShadow: AnalogColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Tiến độ phòng tối',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: isRealtimeConnected
                          ? AnalogColors.sage
                          : AnalogColors.terracottaAccent,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 5),
                  Text(
                    isRealtimeConnected ? 'Cập nhật trực tiếp' : 'Đồng bộ tự động',
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: isRealtimeConnected
                          ? AnalogColors.sage
                          : AnalogColors.inkSecondary,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ],
              ),
            ],
          ),
          if (isTerminal) ...[
            const SizedBox(height: 10),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: AnalogColors.brickBg,
                borderRadius: BorderRadius.circular(AnalogRadii.control),
                border: Border.all(
                  color: AnalogColors.brick.withValues(alpha: 0.25),
                ),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.info_outline_rounded,
                    size: 18,
                    color: AnalogColors.brick,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      formatLabOrderStatusLabel(order.status),
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AnalogColors.brick,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 14),
          for (int i = 0; i < stages.length; i++)
            _TimelineRow(
              spec: stages[i],
              isLast: i == stages.length - 1,
              state: activeStage == 0
                  ? _StageVisualState.pending
                  : (stages[i].step < activeStage
                        ? _StageVisualState.completed
                        : (stages[i].step == activeStage
                              ? _StageVisualState.active
                              : _StageVisualState.pending)),
            ),
        ],
      ),
    );
  }
}

enum _StageVisualState { completed, active, pending }

class _TimelineRow extends StatelessWidget {
  const _TimelineRow({
    required this.spec,
    required this.isLast,
    required this.state,
  });

  final _TimelineStageSpec spec;
  final bool isLast;
  final _StageVisualState state;

  @override
  Widget build(BuildContext context) {
    final lineColor = switch (state) {
      _StageVisualState.completed => AnalogColors.sage.withValues(alpha: 0.35),
      _StageVisualState.active => AnalogColors.borderStrong,
      _StageVisualState.pending => AnalogColors.border,
    };

    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 24,
            child: Column(
              children: [
                const SizedBox(height: 2),
                _StageNodeIcon(state: state),
                if (!isLast)
                  Expanded(
                    child: Container(
                      width: 1.5,
                      margin: const EdgeInsets.symmetric(vertical: 3),
                      color: lineColor,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: isLast ? 0 : 12),
              child: Container(
                padding: state == _StageVisualState.active
                    ? const EdgeInsets.symmetric(horizontal: 10, vertical: 7)
                    : const EdgeInsets.symmetric(vertical: 2),
                decoration: state == _StageVisualState.active
                    ? BoxDecoration(
                        color: AnalogColors.terracottaSubtle,
                        borderRadius: BorderRadius.circular(AnalogRadii.control),
                      )
                    : null,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.baseline,
                  textBaseline: TextBaseline.alphabetic,
                  children: [
                    Expanded(
                      child: Text(
                        spec.label,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          fontSize: 12.5,
                          fontWeight: switch (state) {
                            _StageVisualState.completed => FontWeight.w500,
                            _StageVisualState.active => FontWeight.w600,
                            _StageVisualState.pending => FontWeight.w400,
                          },
                          color: switch (state) {
                            _StageVisualState.completed => AnalogColors.ink,
                            _StageVisualState.active =>
                              AnalogColors.terracottaCta,
                            _StageVisualState.pending =>
                              AnalogColors.inkSecondary,
                          },
                        ),
                      ),
                    ),
                    if (spec.timeText != null && spec.timeText!.isNotEmpty) ...[
                      const SizedBox(width: 8),
                      Text(
                        spec.timeText!,
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                          fontSize: 11,
                          fontFeatures: const [FontFeature.tabularFigures()],
                          color: state == _StageVisualState.active
                              ? AnalogColors.terracottaCta
                              : AnalogColors.inkMuted,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StageNodeIcon extends StatelessWidget {
  const _StageNodeIcon({required this.state});

  final _StageVisualState state;

  @override
  Widget build(BuildContext context) {
    return switch (state) {
      _StageVisualState.completed => Container(
          width: 20,
          height: 20,
          decoration: const BoxDecoration(
            color: AnalogColors.sageBg,
            shape: BoxShape.circle,
          ),
          child: const Icon(
            Icons.check_rounded,
            size: 13,
            color: AnalogColors.sage,
          ),
        ),
      _StageVisualState.active => Container(
          width: 22,
          height: 22,
          decoration: BoxDecoration(
            color: AnalogColors.terracottaCta,
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: AnalogColors.terracottaFixed.withValues(alpha: 0.9),
                spreadRadius: 3,
              ),
            ],
          ),
          child: const Icon(
            Icons.science_outlined,
            size: 13,
            color: Colors.white,
          ),
        ),
      _StageVisualState.pending => Container(
          width: 20,
          height: 20,
          decoration: BoxDecoration(
            color: AnalogColors.pill,
            shape: BoxShape.circle,
            border: Border.all(color: AnalogColors.borderStrong),
          ),
          child: Center(
            child: Container(
              width: 6,
              height: 6,
              decoration: const BoxDecoration(
                color: AnalogColors.inkMuted,
                shape: BoxShape.circle,
              ),
            ),
          ),
        ),
    };
  }
}
