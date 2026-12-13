import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

import 'analog_colors.dart';

/// Chủ đề Warm Editorial Minimalism của AnalogHub.
///
/// - Tiêu đề/wordmark: `Source Serif 4`
/// - Nội dung UI, điều hướng, biểu mẫu, giá tiền: `Inter`
abstract final class AnalogTheme {
  static TextStyle editorialStyle({
    double fontSize = 20,
    FontWeight fontWeight = FontWeight.w500,
    Color color = AnalogColors.ink,
    double? height,
    double? letterSpacing,
  }) {
    return GoogleFonts.sourceSerif4(
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
      height: height,
      letterSpacing: letterSpacing,
    );
  }

  static ThemeData light() {
    final baseInter = GoogleFonts.interTextTheme();
    final textTheme = baseInter.copyWith(
      displayLarge: editorialStyle(
        fontSize: 32,
        fontWeight: FontWeight.w500,
        height: 1.2,
        letterSpacing: -0.4,
      ),
      displayMedium: editorialStyle(
        fontSize: 28,
        fontWeight: FontWeight.w500,
        height: 1.22,
        letterSpacing: -0.3,
      ),
      headlineLarge: editorialStyle(
        fontSize: 24,
        fontWeight: FontWeight.w500,
        height: 1.25,
        letterSpacing: -0.2,
      ),
      headlineMedium: editorialStyle(
        fontSize: 20,
        fontWeight: FontWeight.w500,
        height: 1.28,
      ),
      headlineSmall: editorialStyle(
        fontSize: 18,
        fontWeight: FontWeight.w500,
        height: 1.3,
      ),
      titleLarge: GoogleFonts.inter(
        fontSize: 17,
        fontWeight: FontWeight.w600,
        color: AnalogColors.ink,
        height: 1.35,
      ),
      titleMedium: GoogleFonts.inter(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        color: AnalogColors.ink,
        height: 1.35,
      ),
      titleSmall: GoogleFonts.inter(
        fontSize: 13,
        fontWeight: FontWeight.w600,
        color: AnalogColors.ink,
        height: 1.35,
      ),
      bodyLarge: GoogleFonts.inter(
        fontSize: 15,
        fontWeight: FontWeight.w400,
        color: AnalogColors.ink,
        height: 1.5,
      ),
      bodyMedium: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w400,
        color: AnalogColors.inkSecondary,
        height: 1.5,
      ),
      bodySmall: GoogleFonts.inter(
        fontSize: 12,
        fontWeight: FontWeight.w400,
        color: AnalogColors.inkMuted,
        height: 1.45,
      ),
      labelLarge: GoogleFonts.inter(
        fontSize: 14,
        fontWeight: FontWeight.w500,
        color: AnalogColors.ink,
      ),
      labelMedium: GoogleFonts.inter(
        fontSize: 12,
        fontWeight: FontWeight.w500,
        color: AnalogColors.inkSecondary,
      ),
      labelSmall: GoogleFonts.inter(
        fontSize: 11,
        fontWeight: FontWeight.w500,
        color: AnalogColors.inkMuted,
      ),
    );

    const colorScheme = ColorScheme(
      brightness: Brightness.light,
      primary: AnalogColors.terracottaCta,
      onPrimary: Colors.white,
      primaryContainer: AnalogColors.terracottaSubtle,
      onPrimaryContainer: AnalogColors.terracottaCta,
      secondary: AnalogColors.terracottaAccent,
      onSecondary: Colors.white,
      secondaryContainer: AnalogColors.terracottaFixed,
      onSecondaryContainer: AnalogColors.terracottaHover,
      tertiary: AnalogColors.sage,
      onTertiary: Colors.white,
      tertiaryContainer: AnalogColors.sageBg,
      onTertiaryContainer: AnalogColors.sage,
      error: AnalogColors.brick,
      onError: Colors.white,
      errorContainer: AnalogColors.brickBg,
      onErrorContainer: AnalogColors.brick,
      surface: AnalogColors.canvas,
      onSurface: AnalogColors.ink,
      onSurfaceVariant: AnalogColors.inkSecondary,
      surfaceContainerLowest: AnalogColors.canvas,
      surfaceContainerLow: AnalogColors.surface,
      surfaceContainer: AnalogColors.pill,
      outline: AnalogColors.borderStrong,
      outlineVariant: AnalogColors.border,
      shadow: Color(0x14000000),
      scrim: Color(0x66191919),
      inverseSurface: AnalogColors.ink,
      onInverseSurface: AnalogColors.canvas,
      inversePrimary: AnalogColors.terracottaAccent,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: AnalogColors.canvas,
      textTheme: textTheme,
      dividerColor: AnalogColors.border,
      dividerTheme: const DividerThemeData(
        color: AnalogColors.border,
        thickness: 1,
        space: 1,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: AnalogColors.canvas,
        foregroundColor: AnalogColors.ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: editorialStyle(
          fontSize: 20,
          fontWeight: FontWeight.w500,
          color: AnalogColors.ink,
        ),
        shape: const Border(
          bottom: BorderSide(color: AnalogColors.border, width: 1),
        ),
      ),
      cardTheme: CardThemeData(
        color: AnalogColors.canvas,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.card),
          side: const BorderSide(color: AnalogColors.border),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AnalogColors.canvas,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 12,
        ),
        hintStyle: textTheme.bodyMedium?.copyWith(color: AnalogColors.inkMuted),
        labelStyle: textTheme.bodyMedium,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.control),
          borderSide: const BorderSide(color: AnalogColors.borderStrong),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.control),
          borderSide: const BorderSide(color: AnalogColors.borderStrong),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.control),
          borderSide: const BorderSide(
            color: AnalogColors.terracottaAccent,
            width: 1.5,
          ),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.control),
          borderSide: const BorderSide(color: AnalogColors.brick),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.control),
          borderSide: const BorderSide(color: AnalogColors.brick, width: 1.5),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AnalogColors.terracottaCta,
          foregroundColor: Colors.white,
          elevation: 0,
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AnalogRadii.control),
          ),
          textStyle: GoogleFonts.inter(
            fontSize: 14,
            fontWeight: FontWeight.w500,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AnalogColors.ink,
          backgroundColor: AnalogColors.canvas,
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
          side: const BorderSide(color: AnalogColors.borderStrong),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AnalogRadii.control),
          ),
          textStyle: GoogleFonts.inter(
            fontSize: 14,
            fontWeight: FontWeight.w500,
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AnalogColors.terracottaCta,
          textStyle: GoogleFonts.inter(
            fontSize: 14,
            fontWeight: FontWeight.w500,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: AnalogColors.pill,
        selectedColor: AnalogColors.terracottaSubtle,
        side: const BorderSide(color: AnalogColors.border),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.pill),
        ),
        labelStyle: GoogleFonts.inter(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: AnalogColors.inkSecondary,
        ),
        secondaryLabelStyle: GoogleFonts.inter(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: AnalogColors.terracottaCta,
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AnalogColors.canvas,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AnalogRadii.modal),
          ),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: AnalogColors.ink,
        contentTextStyle: GoogleFonts.inter(fontSize: 13, color: Colors.white),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AnalogRadii.control),
        ),
      ),
    );
  }
}
