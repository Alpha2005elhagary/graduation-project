import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/utils/cairo_date.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class HabitDetailsScreen extends StatelessWidget {
  const HabitDetailsScreen({super.key, required this.habitId});

  final String habitId;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();

    Habit? habit;
    for (final Habit h in stateVm.state.habits) {
      if (h.id == habitId) habit = h;
    }

    if (habit == null) {
      return Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Ma3akPageHeader(title: s.t('habit_details')),
              Expanded(child: Center(child: Text(s.t('no_habits')))),
            ],
          ),
        ),
      );
    }

    final Habit h = habit;
    final String today = CairoDate.todayKey();
    final bool done = h.checkedOn(today);
    // Commitment over the last 7 days.
    int hits = 0;
    for (int i = 0; i < 7; i++) {
      final String key = CairoDate.keyOf(CairoDate.now().subtract(Duration(days: i)));
      if (h.checkIns.any((HabitCheckIn ch) => ch.dateKey == key && ch.outcome != 'relapsed')) hits += 1;
    }
    final int commitment = ((hits / 7) * 100).round();
    const List<String> dayLabels = <String>['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(
              title: s.t('habit_details'),
              trailing: IconButton(
                onPressed: () {
                  stateVm.deleteHabit(h.id);
                  Navigator.of(context).maybePop();
                },
                icon: Icon(Icons.delete_outline_rounded, color: c.error),
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      const Ma3akIconBadge(Icons.water_drop_outlined, size: 52),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(h.name(arabic ? 'ar' : 'en'), style: Theme.of(context).textTheme.headlineSmall),
                            Text(
                              s.pick(ar: 'تذكير يومي · 9:00 ص', en: 'Daily reminder · 9:00 AM'),
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: Ma3akCard(
                          child: Column(
                            children: <Widget>[
                              Text(s.t('current_streak'), style: Theme.of(context).textTheme.bodySmall),
                              const SizedBox(height: 4),
                              Text('${h.streakDays} ${s.t('days')}', style: Theme.of(context).textTheme.headlineSmall),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Ma3akCard(
                          child: Column(
                            children: <Widget>[
                              Text(s.t('commit_rate_short'), style: Theme.of(context).textTheme.bodySmall),
                              const SizedBox(height: 4),
                              Text('$commitment%', style: Theme.of(context).textTheme.headlineSmall),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Ma3akCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(s.t('week_log'), style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 12),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: <Widget>[
                            for (int i = 6; i >= 0; i--)
                              Builder(
                                builder: (BuildContext context) {
                                  final DateTime day = CairoDate.now().subtract(Duration(days: i));
                                  final String key = CairoDate.keyOf(day);
                                  final bool checked = h.checkIns.any(
                                    (HabitCheckIn ch) => ch.dateKey == key && ch.outcome != 'relapsed',
                                  );
                                  return Column(
                                    children: <Widget>[
                                      Text(dayLabels[day.weekday % 7], style: Theme.of(context).textTheme.labelSmall),
                                      const SizedBox(height: 6),
                                      Container(
                                        width: 32,
                                        height: 32,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: checked ? c.secondaryContainer : c.surfaceLow,
                                          border: Border.all(color: checked ? c.primary : c.outlineVariant),
                                        ),
                                        child: checked ? Icon(Icons.check_rounded, size: 18, color: c.primary) : null,
                                      ),
                                    ],
                                  );
                                },
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: FilledButton(
                          onPressed: () => stateVm.checkIn(h.id, 'succeeded'),
                          child: Text(done ? s.t('done') : s.t('done_today')),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => stateVm.checkIn(h.id, 'relapsed'),
                          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(54)),
                          child: Text(s.t('relapse')),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
