import 'package:material_ui/material_ui.dart';

import '../theme/analog_colors.dart';

/// Hiển thị hoặc cho phép chọn đánh giá 1–5 sao theo phong cách AnalogHub.
///
/// - Khi [onChanged] là `null`: chế độ chỉ đọc (có thể kèm [reviewCount]).
/// - Khi [onChanged] khác `null`: chế độ chạm chọn sao cho màn đánh giá Lab / Chợ.
class InteractiveStarRating extends StatelessWidget {
  const InteractiveStarRating({
    super.key,
    required this.rating,
    this.maxStars = 5,
    this.starSize = 20,
    this.onChanged,
    this.reviewCount,
    this.showNumericValue = false,
  });

  final double rating;
  final int maxStars;
  final double starSize;
  final ValueChanged<int>? onChanged;
  final int? reviewCount;
  final bool showNumericValue;

  @override
  Widget build(BuildContext context) {
    final isInteractive = onChanged != null;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (int i = 1; i <= maxStars; i++)
          _StarItem(
            index: i,
            filled: i <= rating.round(),
            size: starSize,
            interactive: isInteractive,
            onTap: isInteractive ? () => onChanged!(i) : null,
          ),
        if (showNumericValue) ...[
          const SizedBox(width: 6),
          Text(
            rating.toStringAsFixed(1),
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: AnalogColors.ink,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
        if (reviewCount != null && reviewCount! > 0) ...[
          const SizedBox(width: 4),
          Text(
            '($reviewCount đánh giá)',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      ],
    );
  }
}

class _StarItem extends StatelessWidget {
  const _StarItem({
    required this.index,
    required this.filled,
    required this.size,
    required this.interactive,
    this.onTap,
  });

  final int index;
  final bool filled;
  final double size;
  final bool interactive;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final icon = Icon(
      filled ? Icons.star_rounded : Icons.star_outline_rounded,
      size: size,
      color: filled ? AnalogColors.terracottaAccent : AnalogColors.borderStrong,
    );

    if (!interactive) {
      return Padding(
        padding: const EdgeInsets.only(right: 1),
        child: icon,
      );
    }

    return Semantics(
      button: true,
      label: 'Đánh giá $index sao',
      child: InkWell(
        borderRadius: BorderRadius.circular(AnalogRadii.pill),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(6),
          child: icon,
        ),
      ),
    );
  }
}
