import 'package:flutter/material.dart';

import 'app_colors.dart';

/// Builds the Material theme for a MA3AK palette.
class AppTheme {
  const AppTheme._();

  static const List<String> _fontFallback = <String>['Cairo', 'sans-serif'];

  static ThemeData of(AppThemeMode mode) {
    final Ma3akPalette p = Ma3akPalette.of(mode);
    final Brightness brightness =
        mode == AppThemeMode.dark ? Brightness.dark : Brightness.light;

    final ColorScheme scheme = ColorScheme(
      brightness: brightness,
      primary: p.primary,
      onPrimary: p.onPrimary,
      secondary: p.onSecondaryContainer,
      onSecondary: p.secondaryContainer,
      tertiary: p.tertiary,
      onTertiary: p.onPrimary,
      error: p.error,
      onError: p.onPrimary,
      surface: p.surfaceLowest,
      onSurface: p.onSurface,
      surfaceContainerHighest: p.surfaceContainer,
      onSurfaceVariant: p.onSurfaceVariant,
      outline: p.outline,
      outlineVariant: p.outlineVariant,
    );

    final TextStyle base = TextStyle(fontFamily: 'Cairo', fontFamilyFallback: _fontFallback, color: p.onSurface);

    final TextTheme text = TextTheme(
      displaySmall: base.copyWith(fontSize: 28, height: 1.28, fontWeight: FontWeight.w700),
      headlineLarge: base.copyWith(fontSize: 26, height: 1.3, fontWeight: FontWeight.w700),
      headlineMedium: base.copyWith(fontSize: 22, height: 1.3, fontWeight: FontWeight.w700),
      headlineSmall: base.copyWith(fontSize: 20, height: 1.35, fontWeight: FontWeight.w700),
      titleLarge: base.copyWith(fontSize: 18, height: 1.4, fontWeight: FontWeight.w700),
      titleMedium: base.copyWith(fontSize: 16, height: 1.45, fontWeight: FontWeight.w600),
      bodyLarge: base.copyWith(fontSize: 16, height: 1.55),
      bodyMedium: base.copyWith(fontSize: 14, height: 1.6),
      bodySmall: base.copyWith(fontSize: 12, height: 1.5, color: p.onSurfaceVariant),
      labelLarge: base.copyWith(fontSize: 14, height: 1.4, fontWeight: FontWeight.w600),
      labelMedium: base.copyWith(fontSize: 12, height: 1.4, fontWeight: FontWeight.w600),
      labelSmall: base.copyWith(fontSize: 11, height: 1.4, fontWeight: FontWeight.w600),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: p.background,
      fontFamily: 'Cairo',
      textTheme: text,
      extensions: <ThemeExtension<dynamic>>[p],
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: <TargetPlatform, PageTransitionsBuilder>{
          TargetPlatform.android: Ma3akPageTransitionsBuilder(),
          TargetPlatform.iOS: Ma3akPageTransitionsBuilder(),
          TargetPlatform.linux: Ma3akPageTransitionsBuilder(),
          TargetPlatform.macOS: Ma3akPageTransitionsBuilder(),
          TargetPlatform.windows: Ma3akPageTransitionsBuilder(),
        },
      ),
      splashFactory: InkRipple.splashFactory,
      appBarTheme: AppBarTheme(
        backgroundColor: p.background,
        foregroundColor: p.onSurface,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: text.titleLarge,
      ),
      cardTheme: CardThemeData(
        color: p.surfaceLowest,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: p.outlineVariant),
        ),
      ),
      dividerTheme: DividerThemeData(color: p.outlineVariant, thickness: 1, space: 1),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: p.surfaceLowest,
        hintStyle: text.bodyMedium?.copyWith(color: p.onSurfaceVariant.withValues(alpha: 0.7)),
        labelStyle: text.labelLarge?.copyWith(color: p.onSurfaceVariant),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: p.outlineVariant),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: p.outlineVariant),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: p.primary, width: 1.6),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: p.error),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: p.primary,
          foregroundColor: p.onPrimary,
          minimumSize: const Size.fromHeight(54),
          textStyle: text.labelLarge?.copyWith(fontSize: 16, fontWeight: FontWeight.w700),
          shape: const StadiumBorder(),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: p.onSurface,
          backgroundColor: p.surfaceLowest,
          minimumSize: const Size(0, 44),
          side: BorderSide(color: p.outlineVariant),
          textStyle: text.labelLarge,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: p.primary,
          textStyle: text.labelLarge,
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: p.surfaceContainer,
        selectedColor: p.secondaryContainer,
        labelStyle: text.labelMedium,
        side: BorderSide(color: p.outlineVariant),
        shape: const StadiumBorder(),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: p.surfaceLowest,
        selectedItemColor: p.primary,
        unselectedItemColor: p.onSurfaceVariant,
        type: BottomNavigationBarType.fixed,
        elevation: 0,
        selectedLabelStyle: text.labelSmall,
        unselectedLabelStyle: text.labelSmall,
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: p.onSurface,
        contentTextStyle: text.bodyMedium?.copyWith(color: p.surfaceLowest),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    );
  }
}

/// Soft page change used by every pushed route: the new page fades in while it
/// slides up a few pixels.
class Ma3akPageTransitionsBuilder extends PageTransitionsBuilder {
  const Ma3akPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    final CurvedAnimation curved = CurvedAnimation(
      parent: animation,
      curve: Curves.easeOutCubic,
      reverseCurve: Curves.easeInCubic,
    );
    return FadeTransition(
      opacity: curved,
      child: SlideTransition(
        position: Tween<Offset>(begin: const Offset(0, 0.04), end: Offset.zero).animate(curved),
        child: child,
      ),
    );
  }
}

/// Reusable text styles on top of the Material text theme.
extension Ma3akTypography on BuildContext {
  TextStyle get mono => Theme.of(this).textTheme.titleLarge!.copyWith(fontFamily: 'IBM Plex Mono', fontWeight: FontWeight.w600);
}
