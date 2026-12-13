import 'package:material_ui/material_ui.dart';

import '../theme/analog_colors.dart';
import '../theme/analog_theme.dart';

/// Biểu trưng tia sáng khẩu độ (aperture/starburst) thương hiệu AnalogHub.
class AnalogMark extends StatelessWidget {
  const AnalogMark({
    super.key,
    this.size = 24,
    this.color = AnalogColors.terracottaAccent,
  });

  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size.square(size),
      painter: _AnalogMarkPainter(color: color),
    );
  }
}

class _AnalogMarkPainter extends CustomPainter {
  const _AnalogMarkPainter({required this.color});

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / 32.0;
    final strokePaint = Paint()
      ..color = color
      ..strokeWidth = 2.4 * scale
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;

    Offset pt(double x, double y) => Offset(x * scale, y * scale);

    canvas.drawLine(pt(16, 3), pt(16, 10), strokePaint);
    canvas.drawLine(pt(16, 22), pt(16, 29), strokePaint);
    canvas.drawLine(pt(3, 16), pt(10, 16), strokePaint);
    canvas.drawLine(pt(22, 16), pt(29, 16), strokePaint);
    canvas.drawLine(pt(6.8, 6.8), pt(11.8, 11.8), strokePaint);
    canvas.drawLine(pt(20.2, 20.2), pt(25.2, 25.2), strokePaint);
    canvas.drawLine(pt(25.2, 6.8), pt(20.2, 11.8), strokePaint);
    canvas.drawLine(pt(11.8, 20.2), pt(6.8, 25.2), strokePaint);

    final dotPaint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;
    canvas.drawCircle(pt(16, 16), 2.3 * scale, dotPaint);
  }

  @override
  bool shouldRepaint(covariant _AnalogMarkPainter oldDelegate) =>
      oldDelegate.color != color;
}

class AnalogLogo extends StatelessWidget {
  const AnalogLogo({
    super.key,
    this.showWordmark = true,
    this.iconSize = 24,
    this.fontSize = 20,
    this.subtitle,
  });

  final bool showWordmark;
  final double iconSize;
  final double fontSize;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        AnalogMark(size: iconSize),
        if (showWordmark) ...[
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'AnalogHub',
                style: AnalogTheme.editorialStyle(
                  fontSize: fontSize,
                  fontWeight: FontWeight.w600,
                  color: AnalogColors.ink,
                  letterSpacing: -0.3,
                  height: 1.1,
                ),
              ),
              if (subtitle != null)
                Text(
                  subtitle!,
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: AnalogColors.terracottaCta,
                    fontWeight: FontWeight.w600,
                  ),
                ),
            ],
          ),
        ],
      ],
    );
  }
}
