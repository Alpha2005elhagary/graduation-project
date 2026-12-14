import 'package:flutter/material.dart';

/// The three palettes of the Stitch design system: light, dark and sleep.
enum AppThemeMode { light, dark, sleep }

/// Design tokens for one palette. Names follow the MA3AK Design System.
@immutable
class Ma3akPalette extends ThemeExtension<Ma3akPalette> {
  const Ma3akPalette({
    required this.background,
    required this.surfaceLowest,
    required this.surfaceLow,
    required this.surfaceContainer,
    required this.surfaceHigh,
    required this.primary,
    required this.onPrimary,
    required this.secondaryContainer,
    required this.onSecondaryContainer,
    required this.onSurface,
    required this.onSurfaceVariant,
    required this.outline,
    required this.outlineVariant,
    required this.tertiary,
    required this.tertiaryContainer,
    required this.error,
    required this.errorContainer,
    required this.onErrorContainer,
  });

  final Color background;
  final Color surfaceLowest;
  final Color surfaceLow;
  final Color surfaceContainer;
  final Color surfaceHigh;
  final Color primary;
  final Color onPrimary;
  final Color secondaryContainer;
  final Color onSecondaryContainer;
  final Color onSurface;
  final Color onSurfaceVariant;
  final Color outline;
  final Color outlineVariant;
  final Color tertiary;
  final Color tertiaryContainer;
  final Color error;
  final Color errorContainer;
  final Color onErrorContainer;

  static const Ma3akPalette light = Ma3akPalette(
    background: Color(0xFFF6F8FB),
    surfaceLowest: Color(0xFFFFFFFF),
    surfaceLow: Color(0xFFF8FAFC),
    surfaceContainer: Color(0xFFF1F5F9),
    surfaceHigh: Color(0xFFE2E8F0),
    primary: Color(0xFF0F766E),
    onPrimary: Color(0xFFFFFFFF),
    secondaryContainer: Color(0xFFCCFBF1),
    onSecondaryContainer: Color(0xFF115E59),
    onSurface: Color(0xFF0F172A),
    onSurfaceVariant: Color(0xFF475569),
    outline: Color(0xFF64748B),
    outlineVariant: Color(0xFFE2E8F0),
    tertiary: Color(0xFF9B4426),
    tertiaryContainer: Color(0xFFF38764),
    error: Color(0xFFBA1A1A),
    errorContainer: Color(0xFFFFDAD6),
    onErrorContainer: Color(0xFF93000A),
  );

  static const Ma3akPalette dark = Ma3akPalette(
    background: Color(0xFF0E1513),
    surfaceLowest: Color(0xFF090F0E),
    surfaceLow: Color(0xFF161D1B),
    surfaceContainer: Color(0xFF1A211F),
    surfaceHigh: Color(0xFF252B2A),
    primary: Color(0xFF4FDBC8),
    onPrimary: Color(0xFF003731),
    secondaryContainer: Color(0xFF21514A),
    onSecondaryContainer: Color(0xFF92C2B8),
    onSurface: Color(0xFFDDE4E1),
    onSurfaceVariant: Color(0xFFBBCAC6),
    outline: Color(0xFF859490),
    outlineVariant: Color(0xFF3C4947),
    tertiary: Color(0xFFFFB59E),
    tertiaryContainer: Color(0xFFF38764),
    error: Color(0xFFFFB4AB),
    errorContainer: Color(0xFF93000A),
    onErrorContainer: Color(0xFFFFDAD6),
  );

  static const Ma3akPalette sleep = Ma3akPalette(
    background: Color(0xFFFAF2D6),
    surfaceLowest: Color(0xFFFFFDF5),
    surfaceLow: Color(0xFFF5EBC6),
    surfaceContainer: Color(0xFFEFE3B8),
    surfaceHigh: Color(0xFFE5D9B6),
    primary: Color(0xFF0F766E),
    onPrimary: Color(0xFFFFFFFF),
    secondaryContainer: Color(0xFFE2EFE2),
    onSecondaryContainer: Color(0xFF0F524C),
    onSurface: Color(0xFF292218),
    onSurfaceVariant: Color(0xFF5E5343),
    outline: Color(0xFF7A6E5D),
    outlineVariant: Color(0xFFE5D9B6),
    tertiary: Color(0xFF9B4426),
    tertiaryContainer: Color(0xFFF38764),
    error: Color(0xFFBA1A1A),
    errorContainer: Color(0xFFFDE2DF),
    onErrorContainer: Color(0xFF8C1D18),
  );

  static Ma3akPalette of(AppThemeMode mode) => switch (mode) {
        AppThemeMode.light => light,
        AppThemeMode.dark => dark,
        AppThemeMode.sleep => sleep,
      };

  @override
  Ma3akPalette copyWith({
    Color? background,
    Color? surfaceLowest,
    Color? surfaceLow,
    Color? surfaceContainer,
    Color? surfaceHigh,
    Color? primary,
    Color? onPrimary,
    Color? secondaryContainer,
    Color? onSecondaryContainer,
    Color? onSurface,
    Color? onSurfaceVariant,
    Color? outline,
    Color? outlineVariant,
    Color? tertiary,
    Color? tertiaryContainer,
    Color? error,
    Color? errorContainer,
    Color? onErrorContainer,
  }) {
    return Ma3akPalette(
      background: background ?? this.background,
      surfaceLowest: surfaceLowest ?? this.surfaceLowest,
      surfaceLow: surfaceLow ?? this.surfaceLow,
      surfaceContainer: surfaceContainer ?? this.surfaceContainer,
      surfaceHigh: surfaceHigh ?? this.surfaceHigh,
      primary: primary ?? this.primary,
      onPrimary: onPrimary ?? this.onPrimary,
      secondaryContainer: secondaryContainer ?? this.secondaryContainer,
      onSecondaryContainer: onSecondaryContainer ?? this.onSecondaryContainer,
      onSurface: onSurface ?? this.onSurface,
      onSurfaceVariant: onSurfaceVariant ?? this.onSurfaceVariant,
      outline: outline ?? this.outline,
      outlineVariant: outlineVariant ?? this.outlineVariant,
      tertiary: tertiary ?? this.tertiary,
      tertiaryContainer: tertiaryContainer ?? this.tertiaryContainer,
      error: error ?? this.error,
      errorContainer: errorContainer ?? this.errorContainer,
      onErrorContainer: onErrorContainer ?? this.onErrorContainer,
    );
  }

  @override
  Ma3akPalette lerp(ThemeExtension<Ma3akPalette>? other, double t) {
    if (other is! Ma3akPalette) return this;
    return Ma3akPalette(
      background: Color.lerp(background, other.background, t)!,
      surfaceLowest: Color.lerp(surfaceLowest, other.surfaceLowest, t)!,
      surfaceLow: Color.lerp(surfaceLow, other.surfaceLow, t)!,
      surfaceContainer: Color.lerp(surfaceContainer, other.surfaceContainer, t)!,
      surfaceHigh: Color.lerp(surfaceHigh, other.surfaceHigh, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      onPrimary: Color.lerp(onPrimary, other.onPrimary, t)!,
      secondaryContainer: Color.lerp(secondaryContainer, other.secondaryContainer, t)!,
      onSecondaryContainer: Color.lerp(onSecondaryContainer, other.onSecondaryContainer, t)!,
      onSurface: Color.lerp(onSurface, other.onSurface, t)!,
      onSurfaceVariant: Color.lerp(onSurfaceVariant, other.onSurfaceVariant, t)!,
      outline: Color.lerp(outline, other.outline, t)!,
      outlineVariant: Color.lerp(outlineVariant, other.outlineVariant, t)!,
      tertiary: Color.lerp(tertiary, other.tertiary, t)!,
      tertiaryContainer: Color.lerp(tertiaryContainer, other.tertiaryContainer, t)!,
      error: Color.lerp(error, other.error, t)!,
      errorContainer: Color.lerp(errorContainer, other.errorContainer, t)!,
      onErrorContainer: Color.lerp(onErrorContainer, other.onErrorContainer, t)!,
    );
  }
}

extension Ma3akContext on BuildContext {
  Ma3akPalette get colors => Theme.of(this).extension<Ma3akPalette>()!;
}
