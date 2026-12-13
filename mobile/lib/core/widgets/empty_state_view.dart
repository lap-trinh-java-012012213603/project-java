import 'package:material_ui/material_ui.dart';

import '../theme/analog_colors.dart';
import '../theme/analog_theme.dart';
import 'analog_button.dart';

/// Khung trạng thái trống đồng bộ phong cách Warm Editorial Minimalism.
class EmptyStateView extends StatelessWidget {
  const EmptyStateView({
    super.key,
    required this.title,
    required this.description,
    this.icon = Icons.camera_roll_outlined,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String description;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        margin: const EdgeInsets.all(20),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
        decoration: BoxDecoration(
          color: AnalogColors.surface,
          borderRadius: BorderRadius.circular(AnalogRadii.card),
          border: Border.all(color: AnalogColors.border),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: AnalogColors.canvas,
                shape: BoxShape.circle,
                border: Border.all(color: AnalogColors.border),
              ),
              child: Icon(icon, color: AnalogColors.terracottaAccent, size: 24),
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
              description,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 18),
              AnalogButton(label: actionLabel!, onPressed: onAction),
            ],
          ],
        ),
      ),
    );
  }
}
