/// Application-wide constants (SOLID: single source of truth).
class AppConstants {
  AppConstants._();

  static const String storageKey = 'ma3ak_app_state_v1';
  static const String guideSeenKey = 'ma3ak_feature_guide_seen_v1';
  static const String soundOnKey = 'ma3ak_sound_on_v1';

  static const String defaultFirstName = 'عمر';
  static const String defaultEmail = 'omar@ma3ak.app';

  static const int maxNotifications = 30;
  static const int reminderCheckIntervalSeconds = 10;
  static const int snoozeMinutes = 15;
}