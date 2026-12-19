import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import '../../features/app_state/domain/entities/app_state.dart';

/// System notifications: daily habit reminders and unread smart alerts.
///
/// Reminders are scheduled with Android AlarmManager (exact when permitted),
/// so they fire at the chosen time even when the app is closed or killed.
class LocalNotifications {
  LocalNotifications._();

  static final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  static bool _initialized = false;
  static bool _permissionGranted = false;
  static bool _exactAllowed = false;
  static final Set<String> _shownSmartIds = <String>{};

  static const String _channelId = 'ma3ak_reminders';
  static const String _channelName = 'MA3AK Reminders';

  static AndroidNotificationDetails _details({bool playSound = true}) => AndroidNotificationDetails(
        _channelId,
        _channelName,
        channelDescription: 'Daily habit reminders and smart alerts',
        importance: Importance.max,
        priority: Priority.high,
        playSound: playSound,
        enableVibration: true,
        ticker: 'MA3AK',
        category: AndroidNotificationCategory.reminder,
        visibility: NotificationVisibility.public,
      );

  static Future<void> init() async {
    if (_initialized) return;
    _initialized = true;
    try {
      tzdata.initializeTimeZones();
      final TimezoneInfo info = await FlutterTimezone.getLocalTimezone();
      tz.setLocalLocation(tz.getLocation(info.identifier));
    } catch (_) {
      // Keep the default location when detection fails.
    }
    const AndroidInitializationSettings android =
        AndroidInitializationSettings('@mipmap/ic_launcher');
    const InitializationSettings settings =
        InitializationSettings(android: android);
    try {
      await _plugin.initialize(settings: settings);
      final AndroidFlutterLocalNotificationsPlugin? androidPlugin =
          _plugin.resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>();
      await androidPlugin?.createNotificationChannel(
        const AndroidNotificationChannel(
          _channelId,
          _channelName,
          description: 'Daily habit reminders and smart alerts',
          importance: Importance.max,
          playSound: true,
          enableVibration: true,
        ),
      );
    } catch (_) {
      // Plugin not available on this platform.
    }
  }

  /// Asks for notification permission (Android 13+ shows the system prompt)
  /// and exact alarm access when the device requires it.
  static Future<bool> ensurePermission() async {
    await init();
    try {
      final AndroidFlutterLocalNotificationsPlugin? androidPlugin =
          _plugin.resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>();
      if (androidPlugin == null) {
        _permissionGranted = true;
        return true;
      }
      if (!_permissionGranted) {
        final bool? granted = await androidPlugin.requestNotificationsPermission();
        _permissionGranted = granted ?? true;
      }
      try {
        final bool? canExact = await androidPlugin.canScheduleExactNotifications();
        if (canExact == true) {
          _exactAllowed = true;
        } else {
          final bool? exact = await androidPlugin.requestExactAlarmsPermission();
          _exactAllowed = exact ?? false;
        }
      } catch (_) {
        _exactAllowed = true;
      }
      return _permissionGranted;
    } catch (_) {
      return false;
    }
  }

  static int _parseMinutes(String time, int fallback) {
    final List<String> parts = time.split(':');
    if (parts.length != 2) return fallback;
    final int? hour = int.tryParse(parts[0]);
    final int? minute = int.tryParse(parts[1]);
    if (hour == null ||
        minute == null ||
        hour < 0 ||
        hour > 23 ||
        minute < 0 ||
        minute > 59) {
      return fallback;
    }
    return hour * 60 + minute;
  }

  static Future<void> _scheduleDaily({
    required int id,
    required String title,
    required String body,
    required String time,
    required bool playSound,
  }) async {
    final int minutes = _parseMinutes(time, 9 * 60);
    final int hour = minutes ~/ 60;
    final int minute = minutes % 60;
    final tz.TZDateTime now = tz.TZDateTime.now(tz.local);
    tz.TZDateTime next =
        tz.TZDateTime(tz.local, now.year, now.month, now.day, hour, minute);
    if (!next.isAfter(now)) {
      next = next.add(const Duration(days: 1));
    }
    final NotificationDetails details =
        NotificationDetails(android: _details(playSound: playSound));
    try {
      await _plugin.zonedSchedule(
        id: id,
        title: title,
        body: body,
        scheduledDate: next,
        notificationDetails: details,
        androidScheduleMode: _exactAllowed
            ? AndroidScheduleMode.exactAllowWhileIdle
            : AndroidScheduleMode.inexactAllowWhileIdle,
        matchDateTimeComponents: DateTimeComponents.time,
      );
    } catch (_) {
      // Exact alarm denied at OS level: retry with inexact mode so it still fires.
      try {
        await _plugin.zonedSchedule(
          id: id,
          title: title,
          body: body,
          scheduledDate: next,
          notificationDetails: details,
          androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
          matchDateTimeComponents: DateTimeComponents.time,
        );
      } catch (_) {
        // Skip this reminder if scheduling still fails.
      }
    }
  }

  /// Replaces all scheduled daily reminders from the current settings.
  /// Keeps working offline, while the app is open, backgrounded or closed.
  static Future<void> syncReminders({
    required NotificationSettings settings,
    required List<Habit> habits,
    required bool arabic,
  }) async {
    await init();
    try {
      await _plugin.cancelAll();
    } catch (_) {
      // Nothing scheduled.
    }
    if (!settings.globalEnabled) return;
    final bool granted = await ensurePermission();
    if (!granted) return;

    final String title = arabic ? 'معاك' : 'MA3AK';
    int index = 0;
    bool anyEnabled = false;

    for (final HabitReminder reminder in settings.reminders) {
      if (!reminder.enabled) continue;
      anyEnabled = true;

      String nameAr = '';
      String nameEn = '';
      for (final Habit habit in habits) {
        if (habit.id == reminder.habitId) {
          nameAr = habit.nameAr;
          nameEn = habit.nameEn;
          break;
        }
      }

      final String habitName = arabic
          ? (nameAr.isNotEmpty ? nameAr : nameEn)
          : (nameEn.isNotEmpty ? nameEn : nameAr);
      final String body = arabic
          ? (habitName.isEmpty
              ? 'حان وقت عادتك اليومية'
              : 'حان وقت عادتك: $habitName')
          : (habitName.isEmpty
              ? 'Time for your daily habit'
              : 'Time for your habit: $habitName');

      await _scheduleDaily(
        id: 1000 + index,
        title: title,
        body: body,
        time: reminder.time,
        playSound: settings.soundEnabled,
      );
      index++;
    }

    // No configured reminders yet: keep two default daily check-ins so the app
    // still notifies like any regular app.
    if (settings.reminders.isEmpty || !anyEnabled) {
      final List<String> defaults = settings.reminders.isEmpty
          ? const <String>['09:00', '20:00']
          : const <String>[];
      for (final String time in defaults) {
        await _scheduleDaily(
          id: 1000 + index,
          title: title,
          body: arabic
              ? 'وقت متابعة عاداتك اليومية في معاك'
              : 'Time to check in with your daily habits in MA3AK',
          time: time,
          playSound: settings.soundEnabled,
        );
        index++;
      }
    }
  }

  /// Shows an immediate test notification and returns whether it was shown.
  static Future<bool> showTestNotification({required bool arabic}) async {
    await init();
    final bool granted = await ensurePermission();
    if (!granted) return false;
    try {
      await _plugin.show(
        id: 9999,
        title: arabic ? 'معاك' : 'MA3AK',
        body: arabic
            ? 'الإشعارات شغالة! هيوصلك تذكير في مواعيدك حتى لو التطبيق مقفول.'
            : 'Notifications work! You will get reminders at your times even when the app is closed.',
        notificationDetails: NotificationDetails(android: _details()),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Shows a system notification for each unread smart alert once per session.
  static Future<void> showSmartNotifications(
    List<SmartNotification> items, {
    required bool arabic,
  }) async {
    if (items.isEmpty) return;
    await init();
    final bool granted = await ensurePermission();
    if (!granted) return;

    int count = 0;
    for (final SmartNotification item in items) {
      if (item.read || _shownSmartIds.contains(item.id)) continue;
      _shownSmartIds.add(item.id);
      final String title = arabic ? item.titleAr : item.titleEn;
      final String body = arabic ? item.bodyAr : item.bodyEn;
      try {
        await _plugin.show(
          id: 2000 + count,
          title: title.trim().isEmpty ? (arabic ? 'معاك' : 'MA3AK') : title,
          body: body,
          notificationDetails: NotificationDetails(android: _details()),
        );
      } catch (_) {
        // Ignore display errors.
      }
      count++;
      if (count >= 5) break;
    }
  }

  static Future<void> cancelAll() async {
    await init();
    try {
      await _plugin.cancelAll();
    } catch (_) {
      // Nothing to cancel.
    }
  }
}
