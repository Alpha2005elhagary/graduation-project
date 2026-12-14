import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app_colors.dart';

/// MVVM view model for the app-wide look: palette (light / dark / sleep) and
/// language. It owns no widgets, so it can be tested on its own.
class ThemeViewModel extends ChangeNotifier {
  ThemeViewModel(this._prefs) {
    _themeMode = _readTheme(_prefs.getString(_themeKey));
    _locale = Locale(_prefs.getString(_localeKey) ?? 'ar');
  }

  static const String _themeKey = 'ma3ak_theme_mode';
  static const String _localeKey = 'ma3ak_locale';

  final SharedPreferences _prefs;
  late AppThemeMode _themeMode;
  late Locale _locale;

  AppThemeMode get themeMode => _themeMode;
  Locale get locale => _locale;
  bool get isArabic => _locale.languageCode == 'ar';
  bool get isSleepMode => _themeMode == AppThemeMode.sleep;

  ThemeMode get materialThemeMode =>
      _themeMode == AppThemeMode.dark ? ThemeMode.dark : ThemeMode.light;

  Future<void> setTheme(AppThemeMode mode) async {
    if (mode == _themeMode) return;
    _themeMode = mode;
    notifyListeners();
    await _prefs.setString(_themeKey, mode.name);
  }

  Future<void> setLocale(Locale locale) async {
    if (locale.languageCode == _locale.languageCode) return;
    _locale = locale;
    notifyListeners();
    await _prefs.setString(_localeKey, locale.languageCode);
  }

  Future<void> toggleLanguage() =>
      setLocale(Locale(isArabic ? 'en' : 'ar'));

  static AppThemeMode _readTheme(String? value) {
    return AppThemeMode.values.firstWhere(
      (AppThemeMode mode) => mode.name == value,
      orElse: () => AppThemeMode.light,
    );
  }
}
