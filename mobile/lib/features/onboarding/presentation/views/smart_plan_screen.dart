import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../widgets/onboarding_step_header.dart';

/// A simple, deterministic day plan built from the user's own tasks and habits.
class SmartPlanScreen extends StatelessWidget {
  const SmartPlanScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppState state = context.watch<AppStateViewModel>().state;
    final List<TaskItem> tasks = state.pendingTasks;
    final List<Habit> habits = state.activeHabits;

    final TaskItem? morningTask = tasks.isEmpty ? null : tasks.first;
    final Habit? afternoonHabit = habits.isEmpty ? null : habits.first;
    final Habit? eveningHabit = habits.length > 1 ? habits[1] : null;

    // Adopting the plan gives a brand new user the two habits it suggests.
    void adoptPlan() {
      final AppStateViewModel stateVm = context.read<AppStateViewModel>();
      if (state.activeHabits.isEmpty) {
        stateVm.addHabit(
          nameAr: 'مشي 30 دقيقة',
          nameEn: 'Walk for 30 minutes',
          category: 'health',
          peakPeriod: 'afternoon',
          reminderTime: '16:30',
        );
        stateVm.addHabit(
          nameAr: 'تأمل مسائي',
          nameEn: 'Evening reflection',
          category: 'mind',
          peakPeriod: 'evening',
          reminderTime: '21:30',
        );
      }
      context.go('/home');
    }

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            OnboardingStepHeader(
              step: 2,
              total: 2,
              onBack: () => context.go('/onboarding'),
              onSkip: () => context.go('/home'),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Ma3akCard(
                    highlighted: true,
                    child: Column(
                      children: <Widget>[
                        const Ma3akIconBadge(Icons.auto_awesome_rounded, background: Colors.white24),
                        const SizedBox(height: 10),
                        Text(s.t('smart_plan_sub'), style: Theme.of(context).textTheme.titleLarge),
                        const SizedBox(height: 4),
                        Text(
                          s.t('smart_plan_desc'),
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSecondaryContainer),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  _Slot(
                    label: s.pick(ar: 'الصباح · ذروة التركيز', en: 'Morning · peak focus'),
                    time: '09:00',
                    title: morningTask != null
                        ? morningTask.title(arabic ? 'ar' : 'en')
                        : s.pick(ar: 'مراجعة أهداف اليوم', en: 'Review today\'s goals'),
                    subtitle: s.pick(ar: 'جلسة تركيز 25 دقيقة', en: '25-minute focus session'),
                    icon: Icons.timer_outlined,
                  ),
                  const SizedBox(height: 10),
                  _Slot(
                    label: s.pick(ar: 'العصر · نشاط وحركة', en: 'Afternoon · movement'),
                    time: '16:30',
                    title: afternoonHabit != null
                        ? afternoonHabit.name(arabic ? 'ar' : 'en')
                        : s.pick(ar: 'مشي 30 دقيقة', en: 'Walk for 30 minutes'),
                    subtitle: s.pick(ar: 'عادة يومية · استراحة ذهنية', en: 'Daily habit · mental break'),
                    icon: Icons.directions_walk_rounded,
                  ),
                  const SizedBox(height: 10),
                  _Slot(
                    label: s.pick(ar: 'المساء · هدوء وختام', en: 'Evening · calm close'),
                    time: '21:30',
                    title: eveningHabit != null
                        ? eveningHabit.name(arabic ? 'ar' : 'en')
                        : s.pick(ar: 'تأمل مسائي 10 دقائق', en: '10-minute evening reflection'),
                    subtitle: s.pick(ar: 'تهيئة لنوم مريح', en: 'Get ready for better sleep'),
                    icon: Icons.self_improvement_rounded,
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: adoptPlan,
                    icon: const Icon(Icons.check_rounded),
                    label: Text(s.t('adopt_plan')),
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

class _Slot extends StatelessWidget {
  const _Slot({
    required this.label,
    required this.time,
    required this.title,
    required this.subtitle,
    required this.icon,
  });

  final String label;
  final String time;
  final String title;
  final String subtitle;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Ma3akCard(
      child: Row(
        children: <Widget>[
          Ma3akIconBadge(icon),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Expanded(
                      child: Text(label, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.primary)),
                    ),
                    Text(time, style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSurfaceVariant)),
                  ],
                ),
                const SizedBox(height: 4),
                Text(title, style: Theme.of(context).textTheme.titleMedium),
                Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
