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
}
