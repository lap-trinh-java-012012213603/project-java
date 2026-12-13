import 'package:material_ui/material_ui.dart';

import '../theme/analog_colors.dart';

enum AnalogButtonVariant { primary, secondary, outline, ghost, danger }

enum AnalogButtonSize { sm, md, lg }

/// Nút bấm chuẩn Warm Editorial Minimalism dùng chung toàn app.
class AnalogButton extends StatelessWidget {
  const AnalogButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = AnalogButtonVariant.primary,
    this.size = AnalogButtonSize.md,
    this.isLoading = false,
    this.fullWidth = false,
    this.leadingIcon,
    this.trailingIcon,
  });

  final String label;
  final VoidCallback? onPressed;
  final AnalogButtonVariant variant;
  final AnalogButtonSize size;
  final bool isLoading;
  final bool fullWidth;
  final IconData? leadingIcon;
  final IconData? trailingIcon;

  @override
  Widget build(BuildContext context) {
    final effectiveOnPressed = isLoading ? null : onPressed;

    final (height, horizontalPad, fontSize, iconSize) = switch (size) {
      AnalogButtonSize.sm => (36.0, 12.0, 12.5, 15.0),
      AnalogButtonSize.md => (44.0, 16.0, 14.0, 17.0),
      AnalogButtonSize.lg => (50.0, 22.0, 15.0, 18.0),
    };

    final (bgColor, fgColor, borderSide) = switch (variant) {
      AnalogButtonVariant.primary => (
        AnalogColors.terracottaCta,
        Colors.white,
        BorderSide.none,
      ),
      AnalogButtonVariant.secondary => (
        AnalogColors.pill,
        AnalogColors.ink,
        const BorderSide(color: AnalogColors.border),
      ),
      AnalogButtonVariant.outline => (
        AnalogColors.canvas,
        AnalogColors.ink,
        const BorderSide(color: AnalogColors.borderStrong),
      ),
      AnalogButtonVariant.ghost => (
        Colors.transparent,
        AnalogColors.inkSecondary,
        BorderSide.none,
      ),
      AnalogButtonVariant.danger => (
        AnalogColors.brick,
        Colors.white,
        BorderSide.none,
      ),
    };

    final child = Row(
      mainAxisSize: fullWidth ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (isLoading) ...[
          SizedBox(
            width: iconSize,
            height: iconSize,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              valueColor: AlwaysStoppedAnimation<Color>(fgColor),
            ),
          ),
          const SizedBox(width: 8),
        ] else if (leadingIcon != null) ...[
          Icon(leadingIcon, size: iconSize, color: fgColor),
          const SizedBox(width: 7),
        ],
        Flexible(
          child: Text(
            label,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.labelLarge?.copyWith(
              color: fgColor,
              fontSize: fontSize,
              fontWeight: FontWeight.w500,
            ),
          ),
        ),
        if (!isLoading && trailingIcon != null) ...[
          const SizedBox(width: 7),
          Icon(trailingIcon, size: iconSize, color: fgColor),
        ],
      ],
    );

    final button = Material(
      color: effectiveOnPressed == null
          ? bgColor.withValues(alpha: 0.55)
          : bgColor,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AnalogRadii.control),
        side: borderSide,
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: effectiveOnPressed,
        child: Container(
          constraints: BoxConstraints(minHeight: height),
          padding: EdgeInsets.symmetric(horizontal: horizontalPad, vertical: 8),
          alignment: Alignment.center,
          child: child,
        ),
      ),
    );

    return fullWidth
        ? SizedBox(width: double.infinity, child: button)
        : button;
  }
}
