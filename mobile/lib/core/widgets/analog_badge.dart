import 'package:material_ui/material_ui.dart';

import '../theme/analog_colors.dart';

enum AnalogBadgeVariant { terracotta, sage, amber, brick, neutral, outline }

/// Nhãn trạng thái dạng viên thuốc dịu nhẹ (Soft Semantic Pills) theo Stitch.
class AnalogBadge extends StatelessWidget {
  const AnalogBadge({
    super.key,
    required this.label,
    this.variant = AnalogBadgeVariant.neutral,
    this.icon,
    this.compact = false,
  });

  final String label;
  final AnalogBadgeVariant variant;
  final IconData? icon;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, border) = switch (variant) {
      AnalogBadgeVariant.terracotta => (
        AnalogColors.terracottaSubtle,
        AnalogColors.terracottaCta,
        AnalogColors.terracottaAccent.withValues(alpha: 0.25),
      ),
      AnalogBadgeVariant.sage => (
        AnalogColors.sageBg,
        AnalogColors.sage,
        AnalogColors.sage.withValues(alpha: 0.2),
      ),
      AnalogBadgeVariant.amber => (
        AnalogColors.amberBg,
        AnalogColors.amber,
        AnalogColors.amber.withValues(alpha: 0.2),
      ),
      AnalogBadgeVariant.brick => (
        AnalogColors.brickBg,
        AnalogColors.brick,
        AnalogColors.brick.withValues(alpha: 0.2),
      ),
      AnalogBadgeVariant.neutral => (
        AnalogColors.pill,
        AnalogColors.inkSecondary,
        AnalogColors.border,
      ),
      AnalogBadgeVariant.outline => (
        AnalogColors.canvas,
        AnalogColors.inkSecondary,
        AnalogColors.borderStrong,
      ),
    };

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 3 : 4,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AnalogRadii.pill),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: compact ? 12 : 13, color: fg),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: fg,
              fontSize: compact ? 11 : 12,
              fontWeight: FontWeight.w500,
              height: 1.2,
            ),
          ),
        ],
      ),
    );
  }
}
