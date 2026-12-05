import '../../domain/entities/entities.dart';

/// Shared date/habit-log helpers used by the dashboard and habits screens.
///
/// Kept in core/utils so the "logged today" rule lives in exactly one place.
String todayDateKey([DateTime? now]) {
  final n = now ?? DateTime.now();
  return '${n.year}-${n.month.toString().padLeft(2, '0')}-${n.day.toString().padLeft(2, '0')}';
}

/// A habit counts as logged today when it has a non-relapse check-in whose
/// date key matches today, or a legacy check-in whose timestamp starts with
/// "today"/"اليوم".
bool isHabitLoggedToday(Habit habit, String todayKey) {
  return habit.checkIns.any(
    (ci) =>
        ci.outcome != CheckInOutcome.relapsed &&
        (ci.dateKey == todayKey ||
            (ci.dateKey == null &&
                (ci.timestamp.toLowerCase().startsWith('today') ||
                    ci.timestamp.startsWith('اليوم')))),
  );
}

/// Mirrors web `formatStreakDays` (src/i18n.ts): Arabic plural forms for
/// 1 / 2 / 3-10 / 11+ days; English singular/plural.
String formatStreakDays(int count, bool isAr) {
  if (isAr) {
    if (count == 1) return '1 يوم';
    if (count == 2) return 'يومان';
    if (count >= 3 && count <= 10) return '$count أيام';
    return '$count يوم';
  }
  return '$count ${count == 1 ? 'day' : 'days'}';
}
