import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../viewmodels/analytics_view_model.dart';

class AnalyticsScreen extends StatelessWidget {
  const AnalyticsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AnalyticsViewModel vm = context.watch<AnalyticsViewModel>();
    final List<DayBar> bars = vm.weekBars;
    final int focusMinutes = vm.focusMinutesThisWeek;
    final String focusLabel = focusMinutes >= 60
        ? '${(focusMinutes / 60).toStringAsFixed(1)} ${s.t('hours_short')}'
        : '$focusMinutes ${s.t('minutes_short')}';

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('analytics_title')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: Ma3akCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(s.t('commit_rate'), style: Theme.of(context).textTheme.bodySmall),
                              const SizedBox(height: 4),
                              Text('${vm.commitmentPercent}%', style: Theme.of(context).textTheme.headlineMedium?.copyWith(color: c.primary)),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Ma3akCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(s.t('focus_hours'), style: Theme.of(context).textTheme.bodySmall),
                              const SizedBox(height: 4),
                              Text(focusLabel, style: Theme.of(context).textTheme.headlineMedium),
                              Text(
                                '${vm.focusSessionsThisWeek} ${s.pick(ar: 'جلسة مكتملة', en: 'sessions')}',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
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
                        Text(s.t('week_perf'), style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 18),
                        SizedBox(
                          height: 150,
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: <Widget>[
                              for (final DayBar bar in bars)
                                Expanded(
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 6),
                                    child: Column(
                                      mainAxisAlignment: MainAxisAlignment.end,
                                      children: <Widget>[
                                        Flexible(
                                          child: Container(
                                            height: 100 * (bar.value == 0 ? 0.06 : bar.value),
                                            decoration: BoxDecoration(
                                              color: bar.isToday ? c.primary : c.secondaryContainer,
                                              borderRadius: BorderRadius.circular(8),
                                            ),
                                          ),
                                        ),
                                        const SizedBox(height: 8),
                                        Text(
                                          bar.label,
                                          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                                                color: bar.isToday ? c.primary : c.onSurfaceVariant,
                                              ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Ma3akCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            const Ma3akIconBadge(Icons.auto_awesome_rounded, size: 34),
                            const SizedBox(width: 10),
                            Expanded(child: Text(s.t('coach_summary'), style: Theme.of(context).textTheme.titleMedium)),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(
                          vm.summary(arabic: arabic),
                          style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                        ),
                      ],
                    ),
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
