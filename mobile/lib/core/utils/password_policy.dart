import '../localization/app_strings.dart';

/// Mirrors the server password policy (at least 8 characters with a lowercase
/// letter, an uppercase letter, a digit and a symbol) so the user gets the
/// same message before the request goes out.
String? validatePassword(AppStrings s, String password) {
  if (password.isEmpty) return s.t('error_required');
  if (password.length < 8) return s.t('password_too_short');
  if (!RegExp('[a-z]').hasMatch(password)) return s.t('password_need_lower');
  if (!RegExp('[A-Z]').hasMatch(password)) return s.t('password_need_upper');
  if (!RegExp('[0-9]').hasMatch(password)) return s.t('password_need_digit');
  if (!RegExp(r'[^A-Za-z0-9\s]').hasMatch(password)) return s.t('password_need_symbol');
  return null;
}
