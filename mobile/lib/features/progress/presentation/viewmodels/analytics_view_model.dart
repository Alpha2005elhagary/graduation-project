import 'package:flutter/foundation.dart';

import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

/// One bar of the weekly commitment chart.
class DayBar {
  const DayBar({required this.label, required this.value, required this.isToday});

  final String label;

  /// 0..1
  final double value;
  final bool isToday;
}

/// MVVM view model that derives the weekly analytics from the app state.
class AnalyticsViewModel extends ChangeNotifier {
  AnalyticsViewModel(this._state) {
    _state.addListener(notifyListeners);
  }

  final AppStateViewModel _state;

  AppState get _s => _state.state;

  List<DayBar> get weekBars {
    const List<String> arLabels = <String>['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
    final List<Habit> habits = _s.activeHabits;
    final DateTime today = DateTime.now();
    final List<DayBar> bars = <DayBar>[];
    for (int i = 6; i >= 0; i--) {
      final DateTime day = today.subtract(Duration(days: i));
      final String key =
          '${day.year}-${day.month.toString().padLeft(2, '0')}-${day.day.toString().padLeft(2, '0')}';
      int done = 0;
      for (final Habit h in habits) {
        if (h.checkIns.any((HabitCheckIn c) => c.dateKey == key && c.outcome != 'relapsed')) {
          done += 1;
        }
      }
      bars.add(DayBar(
        label: arLabels[day.weekday % 7],
        value: habits.isEmpty ? 0 : (done / habits.length).clamp(0.0, 1.0),
        isToday: i == 0,
      ));
    }
    return bars;
  }

  int get commitmentPercent {
    final List<DayBar> bars = weekBars;
    if (bars.isEmpty) return 0;
    final double avg = bars.map((DayBar b) => b.value).reduce((double a, double b) => a + b) / bars.length;
    return (avg * 100).round();
  }

  int get focusMinutesThisWeek {
    final DateTime today = DateTime.now();
    final DateTime start = DateTime(today.year, today.month, today.day).subtract(const Duration(days: 6));
    int total = 0;
    for (final FocusSessionRecord f in _s.focusHistory) {
      final DateTime day = _parseDate(f.dateKey);
      if (!day.isBefore(start)) total += f.minutes;
    }
    return total;
  }

  int get focusSessionsThisWeek {
    final DateTime today = DateTime.now();
    final DateTime start = DateTime(today.year, today.month, today.day).subtract(const Duration(days: 6));
    int total = 0;
    for (final FocusSessionRecord f in _s.focusHistory) {
      final DateTime day = _parseDate(f.dateKey);
      if (!day.isBefore(start)) total += f.sessions;
    }
    return total;
  }

  int get totalCheckIns =>
      _s.activeHabits.fold<int>(0, (int sum, Habit h) => sum + h.checkIns.length);

  /// A short, derived summary shown in the "coach summary" card.
  String summary({required bool arabic}) {
    if (_s.activeHabits.isEmpty) {
      return arabic
          ? 'ابدأ بعادة صغيرة واحدة هذا الأسبوع، وسيساعدك المدرب الذكي على تثبيتها.'
          : 'Start with one small habit this week and the coach will help you anchor it.';
    }
    final Habit best = _s.activeHabits.reduce(
      (Habit a, Habit b) => a.streakDays >= b.streakDays ? a : b,
    );
    final int percent = commitmentPercent;
    if (arabic) {
      return 'أقوى سلسلة عندك الآن «${best.nameAr}» (${best.streakDays} يوم). '
          'معدل التزامك هذا الأسبوع $percent٪. '
          'ركّز على تثبيت نفس الوقت كل يوم للحفاظ على هذا الزخم.';
    }
    return 'Your strongest streak is "${best.nameEn}" (${best.streakDays} days). '
        'Your commitment this week is $percent%. Keep the same time each day to protect this momentum.';
  }

  DateTime _parseDate(String key) {
    final List<String> parts = key.split('-');
    if (parts.length != 3) return DateTime(2000);
    return DateTime(
      int.tryParse(parts[0]) ?? 2000,
      int.tryParse(parts[1]) ?? 1,
      int.tryParse(parts[2]) ?? 1,
    );
  }

  @override
  void dispose() {
    _state.removeListener(notifyListeners);
    super.dispose();
  }
}
