import '../../features/app_state/domain/entities/app_state.dart';

/// Bedtime schedule helpers, mirroring the web `isBedtimeModeActive` logic.
class BedtimeMode {
  const BedtimeMode._();

  static int? _minutes(String value) {
    final List<String> parts = value.split(':');
    if (parts.length != 2) return null;
    final int? h = int.tryParse(parts[0]);
    final int? m = int.tryParse(parts[1]);
    if (h == null || m == null || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }

  static bool isWithinWindow(String startTime, String endTime, DateTime now) {
    final int? start = _minutes(startTime);
    final int? end = _minutes(endTime);
    if (start == null || end == null || start == end) return false;
    final int current = now.hour * 60 + now.minute;
    if (start > end) return current >= start || current < end;
    return current >= start && current < end;
  }

  static bool isActive(BedtimeSettings settings, DateTime now) {
    if (settings.manualOverride == 'force_on') return true;
    if (settings.manualOverride == 'force_off') return false;
    if (!settings.enabled) return false;
    return isWithinWindow(settings.startTime, settings.endTime, now);
  }
}
