/// Build-time configuration.
///
/// Override the API host with:
/// `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5080`
class AppConfig {
  const AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://127.0.0.1:5080',
  );

  static const String apiPrefix = '/api';

  /// Supabase project that owns the Google provider.
  static const String supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://xsmurdfakyfxaztkohua.supabase.co',
  );

  /// Where Supabase sends the session back after Google sign-in.
  static const String googleRedirectUrl = 'com.ma3ak.ma3ak_mobile://login-callback';
}
