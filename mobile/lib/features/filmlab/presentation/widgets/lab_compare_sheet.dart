import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/widgets.dart';
import '../../models/filmlab_models.dart';

/// Bottom sheet so sánh 2–3 Phòng Lab cạnh nhau (giá, máy scan, quy trình, SLA).
Future<void> showLabCompareSheet(
  BuildContext context, {
  required List<LabSearchHit> labs,
  required ValueChanged<LabSearchHit> onOpenDetail,
  required ValueChanged<LabSearchHit> onQuickBook,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => LabCompareSheet(
      labs: labs,
      onOpenDetail: onOpenDetail,
      onQuickBook: onQuickBook,
    ),
  );
}

class LabCompareSheet extends StatelessWidget {
  const LabCompareSheet({
    super.key,
    required this.labs,
    required this.onOpenDetail,
    required this.onQuickBook,
  });

  final List<LabSearchHit> labs;
  final ValueChanged<LabSearchHit> onOpenDetail;
  final ValueChanged<LabSearchHit> onQuickBook;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: AnalogColors.borderStrong,
                borderRadius: BorderRadius.circular(AnalogRadii.pill),
              ),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'So sánh Phòng Lab (${labs.length})',
                      style: AnalogTheme.editorialStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Đối chiếu bảng giá, máy quét, quy trình và thời gian trả ảnh.',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Flexible(
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (int i = 0; i < labs.length; i++) ...[
                      if (i > 0) const SizedBox(width: 12),
                      SizedBox(
                        width: 236,
                        child: _LabCompareColumn(
                          lab: labs[i],
                          onOpenDetail: () {
                            Navigator.of(context).pop();
                            onOpenDetail(labs[i]);
                          },
                          onQuickBook: () {
                            Navigator.of(context).pop();
                            onQuickBook(labs[i]);
                          },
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

class _LabCompareColumn extends StatelessWidget {
  const _LabCompareColumn({
    required this.lab,
    required this.onOpenDetail,
    required this.onQuickBook,
  });

  final LabSearchHit lab;
  final VoidCallback onOpenDetail;
  final VoidCallback onQuickBook;

  @override
  Widget build(BuildContext context) {
    final scanners = lab.scannerModels.map(formatScannerLabel).join(' · ');
    final processes = lab.supportedProcesses
        .map(formatProcessLabel)
        .join(', ');
    final formats = lab.supportedFormats.map(formatFilmFormatLabel).join(', ');

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AnalogColors.surface,
        borderRadius: BorderRadius.circular(AnalogRadii.card),
        border: Border.all(color: AnalogColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            lab.name,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AnalogTheme.editorialStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              const Icon(
                Icons.star_rounded,
                size: 15,
                color: AnalogColors.terracottaAccent,
              ),
              const SizedBox(width: 4),
              Text(
                '${lab.avgRating.toStringAsFixed(1)} (${lab.reviewCount})',
                style: Theme.of(
                  context,
                ).textTheme.labelMedium?.copyWith(color: AnalogColors.ink),
              ),
              const Spacer(),
              if (lab.isAcceptingOrders)
                const AnalogBadge(
                  label: 'Đang nhận',
                  variant: AnalogBadgeVariant.sage,
                  compact: true,
                ),
            ],
          ),
          const Divider(height: 20),
          _CompareMetricRow(
            label: 'Giá khởi điểm',
            value: formatVnd(lab.minPriceVnd),
            highlight: true,
          ),
          const SizedBox(height: 10),
          _CompareMetricRow(
            label: 'Thời gian trả ảnh (SLA)',
            value: lab.estimatedTurnaroundHours != null
                ? 'Khoảng ${lab.estimatedTurnaroundHours} giờ'
                : 'Trong 24 giờ',
          ),
          const SizedBox(height: 10),
          _CompareMetricRow(
            label: 'Hệ máy quét',
            value: scanners.isNotEmpty ? scanners : 'Noritsu / Frontier',
          ),
          const SizedBox(height: 10),
          _CompareMetricRow(
            label: 'Quy trình hỗ trợ',
            value: processes.isNotEmpty ? processes : 'C-41',
          ),
          const SizedBox(height: 10),
          _CompareMetricRow(
            label: 'Khổ phim & In ảnh',
            value:
                '${formats.isNotEmpty ? formats : '35mm'}${lab.supportsPrinting ? ' · Có in ảnh' : ''}',
          ),
          const Spacer(),
          const SizedBox(height: 14),
          AnalogButton(
            label: 'Đặt lịch ngay',
            fullWidth: true,
            size: AnalogButtonSize.sm,
            onPressed: onQuickBook,
          ),
          const SizedBox(height: 8),
          AnalogButton(
            label: 'Xem chi tiết',
            variant: AnalogButtonVariant.outline,
            fullWidth: true,
            size: AnalogButtonSize.sm,
            onPressed: onOpenDetail,
          ),
        ],
      ),
    );
  }
}

class _CompareMetricRow extends StatelessWidget {
  const _CompareMetricRow({
    required this.label,
    required this.value,
    this.highlight = false,
  });

  final String label;
  final String value;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 2),
        Text(
          value,
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: highlight ? AnalogColors.terracottaCta : AnalogColors.ink,
            fontWeight: highlight ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
      ],
    );
  }
}
