import 'package:material_ui/material_ui.dart';

/// Bảng màu Warm Editorial Minimalism đồng bộ Stitch (`assets/5352516456892879560`)
/// và Web Portal (`frontend/app/app.css`).
abstract final class AnalogColors {
  // Nền & bề mặt
  static const Color canvas = Color(0xFFFFFFFF);
  static const Color surface = Color(0xFFFAFAFA);
  static const Color pill = Color(0xFFF6F6F6);
  static const Color border = Color(0xFFEAEAEA);
  static const Color borderStrong = Color(0xFFE0E0E0);

  // Chữ ấm độ tương phản cao
  static const Color ink = Color(0xFF191919);
  static const Color inkSecondary = Color(0xFF5C5C5C);
  static const Color inkMuted = Color(0xFF8A8A8A);

  // Điểm nhấn Terracotta thương hiệu
  static const Color terracottaCta = Color(0xFFC6613F);
  static const Color terracottaAccent = Color(0xFFD97757);
  static const Color terracottaHover = Color(0xFFB05233);
  static const Color terracottaSubtle = Color(0xFFFDF3EF);
  static const Color terracottaFixed = Color(0xFFFFDBD0);

  // Liên kết & trạng thái ngữ nghĩa dịu nhẹ
  static const Color linkBlue = Color(0xFF257DE0);
  static const Color sage = Color(0xFF2E7D5B);
  static const Color sageBg = Color(0xFFEDF7F2);
  static const Color amber = Color(0xFFB45309);
  static const Color amberBg = Color(0xFFFEF7EC);
  static const Color brick = Color(0xFFB91C1C);
  static const Color brickBg = Color(0xFFFEF2F2);

  // Bóng đổ nhẹ chuẩn editorial
  static const List<BoxShadow> cardShadow = [
    BoxShadow(
      color: Color(0x0D000000),
      blurRadius: 12,
      offset: Offset(0, 2),
    ),
  ];

  static const List<BoxShadow> navShadow = [
    BoxShadow(
      color: Color(0x0A000000),
      blurRadius: 12,
      offset: Offset(0, -2),
    ),
  ];
}

abstract final class AnalogRadii {
  static const double control = 8;
  static const double card = 14;
  static const double modal = 18;
  static const double pill = 999;
}
