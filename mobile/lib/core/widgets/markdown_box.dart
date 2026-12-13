import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../theme/analog_colors.dart';
import '../theme/analog_theme.dart';

/// Hiển thị nội dung Markdown (Cẩm nang Chuyên gia, câu trả lời Trợ lý AI)
/// với hệ chữ `Source Serif 4` cho tiêu đề và `Inter` cho đoạn văn.
class MarkdownBox extends StatelessWidget {
  const MarkdownBox({
    super.key,
    required this.data,
    this.selectable = true,
    this.onTapLink,
  });

  final String data;
  final bool selectable;
  final void Function(String text, String? href, String title)? onTapLink;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final textTheme = theme.textTheme;

    return MarkdownBody(
      data: data,
      selectable: selectable,
      onTapLink:
          onTapLink ??
          (text, href, title) async {
            if (href == null || href.isEmpty) return;
            final uri = Uri.tryParse(href);
            if (uri != null &&
                (uri.scheme == 'http' || uri.scheme == 'https')) {
              await launchUrl(uri, mode: LaunchMode.externalApplication);
            }
          },
      styleSheet: MarkdownStyleSheet(
        h1: AnalogTheme.editorialStyle(
          fontSize: 22,
          fontWeight: FontWeight.w600,
          height: 1.3,
        ),
        h2: AnalogTheme.editorialStyle(
          fontSize: 19,
          fontWeight: FontWeight.w600,
          height: 1.32,
        ),
        h3: AnalogTheme.editorialStyle(
          fontSize: 16.5,
          fontWeight: FontWeight.w600,
          height: 1.35,
        ),
        p: textTheme.bodyLarge?.copyWith(
          color: AnalogColors.ink,
          height: 1.6,
        ),
        listBullet: textTheme.bodyLarge?.copyWith(color: AnalogColors.ink),
        a: textTheme.bodyLarge?.copyWith(
          color: AnalogColors.linkBlue,
          decoration: TextDecoration.underline,
          decorationColor: AnalogColors.linkBlue,
        ),
        blockquote: textTheme.bodyMedium?.copyWith(
          color: AnalogColors.inkSecondary,
          fontStyle: FontStyle.italic,
          height: 1.55,
        ),
        blockquotePadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 10,
        ),
        blockquoteDecoration: BoxDecoration(
          color: AnalogColors.surface,
          border: const Border(
            left: BorderSide(color: AnalogColors.terracottaAccent, width: 3),
          ),
          borderRadius: BorderRadius.circular(AnalogRadii.control),
        ),
        code: textTheme.bodySmall?.copyWith(
          fontFamily: 'monospace',
          color: AnalogColors.ink,
          backgroundColor: AnalogColors.pill,
        ),
        codeblockPadding: const EdgeInsets.all(12),
        codeblockDecoration: BoxDecoration(
          color: AnalogColors.surface,
          borderRadius: BorderRadius.circular(AnalogRadii.control),
          border: Border.all(color: AnalogColors.border),
        ),
        horizontalRuleDecoration: const BoxDecoration(
          border: Border(
            top: BorderSide(color: AnalogColors.border, width: 1),
          ),
        ),
      ),
    );
  }
}
