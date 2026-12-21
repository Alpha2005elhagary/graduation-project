/// Build-time configuration.
///
/// Override the API host with:
/// `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5189`
class AppConfig {
  const AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://ma3ak.tryasp.net',
  );

  static const String apiBackupBaseUrl = String.fromEnvironment(
    'API_BACKUP_BASE_URL',
    defaultValue: 'https://ma3akup.somee.com',
  );

  static const String apiPrefix = '/api';

  /// Supabase project that owns the Google provider.
  static const String supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://xsmurdfakyfxaztkohua.supabase.co',
  );

  /// Publishable client key of the Supabase project (safe to ship in an app).
  static const String supabasePublishableKey = String.fromEnvironment(
    'SUPABASE_PUBLISHABLE_KEY',
    defaultValue: 'sb_publishable_XSozyv8IKNh3m34YKc0NuQ_tsYZdkWH',
  );

  /// Web OAuth client ID of the Google Cloud project behind Supabase.
  /// Google Sign-In on the phone uses it to issue the ID token.
  static const String googleWebClientId = String.fromEnvironment(
    'GOOGLE_WEB_CLIENT_ID',
    defaultValue: '929181099461-he2lqgee0osbk6a3bm32ul9lp3dkmdv4.apps.googleusercontent.com',
  );
}
