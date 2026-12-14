import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/utils/cairo_date.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class DailyReviewScreen extends StatefulWidget {
  const DailyReviewScreen({super.key});

  @override
  State<DailyReviewScreen> createState() => _DailyReviewScreenState();
}

class _DailyReviewScreenState extends State<DailyReviewScreen> {
  final TextEditingController _best = TextEditingController();
  final TextEditingController _tomorrow = TextEditingController();
  int _mood = 7;

  @override
  void dispose() {
    _best.dispose();
    _tomorrow.dispose();
    super.dispose();
  }

  void _save() {
    final String content = <String>[
      if (_best.text.trim().isNotEmpty) _best.text.trim(),
      if (_tomorrow.text.trim().isNotEmpty) _tomorrow.text.trim(),
    ].join('\n');
    context.read<AppStateViewModel>().addReflection(content: content, bedtimeMood: _mood);
    context.go('/home');
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AppState state = context.watch<AppStateViewModel>().state;
    final int doneHabits = state.activeHabits.where((Habit h) => h.checkedOn(CairoDate.todayKey())).length;
    final int doneTasks = state.tasks.where((TaskItem t) => t.completed).length;
    final int focusMinutes = state.focusHistory
        .where((FocusSessionRecord f) => f.dateKey == CairoDate.todayKey())
        .fold<int>(0, (int sum, FocusSessionRecord f) => sum + f.minutes);

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('review_title')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
                children: <Widget>[
                  Ma3akCard(
                    child: Row(
                      children: <Widget>[
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(s.t('review_summary'), style: Theme.of(context).textTheme.titleMedium),
                              const SizedBox(height: 4),
                              Text(
                                s.pick(
                                  ar: '$doneHabits عادات · $doneTasks مهام · $focusMinutes د تركيز',
                                  en: '$doneHabits habits · $doneTasks tasks · $focusMinutes m focus',
                                ),
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        Text('${(_mood * 10)}%', style: Theme.of(context).textTheme.headlineMedium?.copyWith(color: c.primary)),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  Slider(
                    value: _mood.toDouble(),
                    min: 1,
                    max: 10,
                    divisions: 9,
                    activeColor: c.primary,
                    label: '$_mood',
                    onChanged: (double value) => setState(() => _mood = value.round()),
                  ),
                  const SizedBox(height: 10),
                  Text(s.t('review_best'), style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: 6),
                  TextField(controller: _best, maxLines: 3),
                  const SizedBox(height: 14),
                  Text(s.t('review_tomorrow'), style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: 6),
                  TextField(controller: _tomorrow, maxLines: 2),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: _save,
                    icon: const Icon(Icons.check_rounded),
                    label: Text(s.t('save_review')),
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
