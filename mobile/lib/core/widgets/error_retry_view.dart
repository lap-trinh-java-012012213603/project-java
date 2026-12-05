import 'package:material_ui/material_ui.dart';

import '../theme/analog_colors.dart';
import '../theme/analog_theme.dart';
import 'analog_button.dart';

/// Khung hiển thị lỗi thân thiện kèm nút thử lại.
class ErrorRetryView extends StatelessWidget {
  const ErrorRetryView({
    super.key,
    required this.message,
    this.title = 'Không thể tải dữ liệu',
    this.retryLabel = 'Thử lại',
    this.onRetry,
  });

  final String title;
  final String message;
  final String retryLabel;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        margin: const EdgeInsets.all(20),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 28),
        decoration: BoxDecoration(
          color: AnalogColors.surface,
          borderRadius: BorderRadius.circular(AnalogRadii.card),
          border: Border.all(color: AnalogColors.border),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: AnalogColors.brickBg,
                shape: BoxShape.circle,
                border: Border.all(
                  color: AnalogColors.brick.withValues(alpha: 0.2),
                ),
              ),
              child: const Icon(
                Icons.error_outline_rounded,
                color: AnalogColors.brick,
                size: 24,
              ),
            ),
            const SizedBox(height: 14),
            Text(
              title,
              textAlign: TextAlign.center,
              style: AnalogTheme.editorialStyle(
                fontSize: 18,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            if (onRetry != null) ...[
              const SizedBox(height: 18),
              AnalogButton(
                label: retryLabel,
                leadingIcon: Icons.refresh_rounded,
                onPressed: onRetry,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
