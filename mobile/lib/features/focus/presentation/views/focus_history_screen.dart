import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/utils/cairo_date.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../viewmodels/focus_view_model.dart';

class FocusHistoryScreen extends StatelessWidget {
  const FocusHistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final FocusViewModel vm = context.watch<FocusViewModel>();
    final List<FocusSessionRecord> history =
        context.watch<AppStateViewModel>().state.focusHistory.reversed.toList(growable: false);

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('focus_history')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: Ma3akCard(
                          child: Column(
                            children: <Widget>[
                              Text(s.t('today'), style: Theme.of(context).textTheme.bodySmall),
                              const SizedBox(height: 4),
                              Text('${vm.todayMinutes} ${s.t('minutes_short')}',
                                  style: Theme.of(context).textTheme.headlineSmall),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Ma3akCard(
                          child: Column(
                            children: <Widget>[
                              Text(s.t('this_week'), style: Theme.of(context).textTheme.bodySmall),
                              const SizedBox(height: 4),
                              Text(
                                '${(vm.todayMinutes / 60).toStringAsFixed(1)} ${s.t('hours_short')}',
                                style: Theme.of(context).textTheme.headlineSmall,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Ma3akSectionTitle(s.t('completed_sessions')),
                  const SizedBox(height: 6),
                  if (history.isEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 24),
                      child: Text(
                        s.pick(ar: 'لا توجد جلسات تركيز بعد. ابدأ أول جلسة الآن.', en: 'No focus sessions yet. Start your first one.'),
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                      ),
                    )
                  else
                    for (final FocusSessionRecord record in history) ...<Widget>[
                      Ma3akCard(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                        child: Row(
                          children: <Widget>[
                            const Ma3akIconBadge(Icons.timer_outlined),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text(
                                    arabic ? 'جلسة تركيز عميق' : 'Deep focus session',
                                    style: Theme.of(context).textTheme.titleMedium,
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${arabic ? CairoDate.formatArDay(CairoDate.parseKey(record.dateKey)) : CairoDate.formatEnDay(CairoDate.parseKey(record.dateKey))} · ${record.sessions}x',
                                    style: Theme.of(context).textTheme.bodySmall,
                                  ),
                                ],
                              ),
                            ),
                            Ma3akPill('${record.minutes} ${s.t('minutes_short')}'),
                          ],
                        ),
                      ),
                      const SizedBox(height: 10),
                    ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
