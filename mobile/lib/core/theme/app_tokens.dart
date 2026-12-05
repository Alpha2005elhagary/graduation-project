import 'package:flutter/material.dart';

/// Design tokens mirroring `remix-ma3ak/src/index.css` so every screen uses the
/// exact same palette, borders and shadows as the web app (light + dark).
class AppTokens {
  AppTokens._();

  // Canvas / surfaces
  static const Color lightCanvas = Color(0xFFF6F8FB);
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightNested = Color(0xFFF8FAFC);

  static const Color darkCanvas = Color(0xFF0F172A);
  static const Color darkSurface = Color(0xFF182235);
  static const Color darkNested = Color(0xFF111A2B);

  // Borders
  static const Color lightBorder = Color(0xFFE2E8F0);
  static const Color darkBorder = Color(0xFF2A374C);

  // Text
  static const Color lightTextPrimary = Color(0xFF1E293B);
  static const Color lightTextSecondary = Color(0xFF475569);
  static const Color darkTextPrimary = Color(0xFFEDF2F7);
  static const Color darkTextSecondary = Color(0xFFA3B3C6);

  // Accents
  static const Color teal = Color(0xFF14B8A6);
  static const Color blue = Color(0xFF3B82F6);

  static bool isDark(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark;

  static Color surface(BuildContext context) =>
      isDark(context) ? darkSurface : lightSurface;

  /// Subtle nested surface (`--bg-subtle`) used inside cards.
  static Color nested(BuildContext context) =>
      isDark(context) ? darkNested : lightNested;

  static Color border(BuildContext context) =>
      isDark(context) ? darkBorder : lightBorder;

  static Color textPrimary(BuildContext context) =>
      isDark(context) ? darkTextPrimary : lightTextPrimary;

  static Color textSecondary(BuildContext context) =>
      isDark(context) ? darkTextSecondary : lightTextSecondary;

  /// Muted captions (`text-slate-400` in the web app).
  static Color muted(BuildContext context) =>
      isDark(context) ? const Color(0xFF8FA2B8) : const Color(0xFF94A3B8);

  // Soft tinted chips/cards: pastel in light mode, translucent accent in dark
  // mode (the web uses `bg-teal-500/10` and friends instead of pastels).
  static Color softTeal(BuildContext c) =>
      isDark(c) ? teal.withValues(alpha: 0.16) : const Color(0xFFCCFBF1);
  static Color softTealBorder(BuildContext c) =>
      isDark(c) ? teal.withValues(alpha: 0.34) : const Color(0xFF99F6E4);
  static Color softAmber(BuildContext c) =>
      isDark(c) ? const Color(0xFFF59E0B).withValues(alpha: 0.18) : const Color(0xFFFEF3C7);
  static Color softAmberBorder(BuildContext c) =>
      isDark(c) ? const Color(0xFFF59E0B).withValues(alpha: 0.4) : const Color(0xFFFCD34D);
  static Color softEmerald(BuildContext c) =>
      isDark(c) ? const Color(0xFF10B981).withValues(alpha: 0.18) : const Color(0xFFDCFCE7);
  static Color softEmeraldBorder(BuildContext c) =>
      isDark(c) ? const Color(0xFF10B981).withValues(alpha: 0.35) : const Color(0xFFBBF7D0);
  static Color softRed(BuildContext c) =>
      isDark(c) ? const Color(0xFFEF4444).withValues(alpha: 0.18) : const Color(0xFFFEE2E2);

  /// `--shadow-card: 0 4px 20px rgba(15,23,42,0.035)`.
  static List<BoxShadow> cardShadow(BuildContext context) => [
        BoxShadow(
          color: Colors.black.withValues(alpha: isDark(context) ? 0.24 : 0.035),
          blurRadius: 20,
          offset: const Offset(0, 4),
        ),
      ];
}
