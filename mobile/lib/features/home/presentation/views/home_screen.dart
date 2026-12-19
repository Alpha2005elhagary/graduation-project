import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/main_shell.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/utils/cairo_date.dart';
import '../../../../core/utils/leveling.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../../coach/presentation/viewmodels/coach_view_model.dart';

/// The dashboard: greeting, daily progress ring, the "why" card, the mindful
/// insight and today's habits.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  bool _guideChecked = false;

  void _showGuideDialog(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (BuildContext ctx) => AlertDialog(
        title: Text(s.t('quick_guide')),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(s.t('quick_guide_sub')),
              const SizedBox(height: 12),
              Text('• ${s.t('home_subtitle')}'),
              const SizedBox(height: 4),
              Text('• ${s.t('daily_habits')}'),
              const SizedBox(height: 4),
              Text('• ${s.t('tasks_title')}'),
              const SizedBox(height: 4),
              Text('• ${s.t('coach_title')}'),
            ],
          ),
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(s.t('show_guide')),
          ),
        ],
      ),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_guideChecked) return;
    _guideChecked = true;
    final AppStateViewModel stateVm = context.read<AppStateViewModel>();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (!stateVm.state.guideSeen) {
        stateVm.markGuideSeen();
        _showGuideDialog(context);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    final CoachViewModel coachVm = context.watch<CoachViewModel>();
    final AppState state = stateVm.state;
    final DateTime now = CairoDate.now();
    final int hour = now.hour;
    final String greeting = hour >= 5 && hour < 12 ? s.t('greeting_morning') : s.t('greeting_evening');
    final LevelInfo level = LevelInfo.fromDays(state.totalStreakDays);
    final int activeCount = state.activeHabits.length;
    final int doneToday = state.activeHabits.where((Habit h) => h.checkedOn(CairoDate.todayKey())).length;

    return TabPage(
      header: Ma3akAppBar(
        chip: '${state.displayName} · ${s.t('level')} ${level.level}',
        onBellTap: () => context.push('/notifications'),
      ),
      child: RefreshIndicator(
        onRefresh: () async {
          await stateVm.load();
          if (context.mounted) await coachVm.refreshInsight(lang: arabic ? 'ar' : 'en');
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
          children: <Widget>[
            if (stateVm.error != null || stateVm.saveError != null) ...<Widget>[
              Ma3akCard(child: Ma3akErrorText(stateVm.error ?? stateVm.saveError!)),
              const SizedBox(height: 14),
            ],
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        arabic ? CairoDate.formatArDay(now) : CairoDate.formatEnDay(now),
                        style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSurfaceVariant),
                      ),
                      const SizedBox(height: 4),
                      Text('$greeting، ${state.displayName}', style: Theme.of(context).textTheme.headlineLarge),
                      const SizedBox(height: 4),
                      Text(
                        s.t('home_subtitle'),
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                _ProgressRing(done: doneToday, total: activeCount),
              ],
            ),
            const SizedBox(height: 20),

            // Why did you start?
            Ma3akCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      const Ma3akIconBadge(Icons.explore_outlined),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(s.t('why_started'), style: Theme.of(context).textTheme.titleMedium),
                            Text(s.t('why_started_sub'), style: Theme.of(context).textTheme.bodySmall),
                          ],
                        ),
                      ),
                      OutlinedButton(
                        onPressed: () => context.push('/onboarding?edit=1'),
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 36)),
                        child: Text(s.t('edit')),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Text(
                    state.userProfileText.trim().isEmpty
                        ? s.t('why_started_empty')
                        : '«${state.userProfileText}»',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Mindful alert (insight).
            Ma3akCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Ma3akIconBadge(
                        Icons.shield_outlined,
                        background: c.errorContainer,
                        color: c.error,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(s.t('mindful_alert'), style: Theme.of(context).textTheme.titleMedium),
                      ),
                      Ma3akPill(
                        '${state.insight.riskPercent}%',
                        background: c.errorContainer,
                        color: c.onErrorContainer,
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Text(
                    state.insight.headline(arabic ? 'ar' : 'en'),
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    state.insight.recommendation(arabic ? 'ar' : 'en'),
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: () => context.push('/mood'),
                          icon: const Icon(Icons.air_rounded, size: 18),
                          label: Text(s.t('start_exercise')),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton(
                          onPressed: coachVm.refreshingInsight
                              ? null
                              : () => coachVm.refreshInsight(lang: arabic ? 'ar' : 'en'),
                          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(54)),
                          child: coachVm.refreshingInsight
                              ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2))
                              : Text(s.t('refresh_analysis')),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 22),

            // Shortcuts to the other screens.
            SizedBox(
              height: 92,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: <Widget>[
                  _Shortcut(icon: Icons.camera_alt_outlined, label: s.pick(ar: 'تحقق بالكاميرا', en: 'Camera verify'), onTap: () => context.push('/proof')),
                  _Shortcut(icon: Icons.auto_awesome_outlined, label: s.t('smart_plan_title'), onTap: () => context.push('/plan')),
                  _Shortcut(icon: Icons.insert_chart_outlined_rounded, label: s.t('analytics_title'), onTap: () => context.push('/analytics')),
                  _Shortcut(icon: Icons.emoji_events_outlined, label: s.t('achievements_title'), onTap: () => context.push('/achievements')),
                  _Shortcut(icon: Icons.nights_stay_outlined, label: s.t('review_title'), onTap: () => context.push('/review')),
                ],
              ),
            ),
            const SizedBox(height: 18),

            Ma3akSectionTitle(
              '${s.t('daily_habits')} ($activeCount)',
              action: s.t('new_habit'),
              onAction: () => context.push('/habits/add'),
            ),
            const SizedBox(height: 6),
            if (stateVm.loading)
              const Ma3akLoading()
            else if (state.activeHabits.isEmpty)
              Ma3akCard(
                child: Column(
                  children: <Widget>[
                    Text(
                      s.t('no_habits'),
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: () => context.push('/habits/suggestions'),
                      child: Text(s.t('habit_suggestions')),
                    ),
                  ],
                ),
              )
            else
              for (final Habit habit in state.activeHabits) ...<Widget>[
                _HabitCard(habit: habit, arabic: arabic),
                const SizedBox(height: 10),
              ],
          ],
        ),
      ),
    );
  }
}

class _ProgressRing extends StatelessWidget {
  const _ProgressRing({required this.done, required this.total});

  final int done;
  final int total;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final double value = total == 0 ? 0 : (done / total).clamp(0.0, 1.0);
    return SizedBox(
      width: 62,
      height: 62,
      child: Stack(
        alignment: Alignment.center,
        children: <Widget>[
          TweenAnimationBuilder<double>(
            tween: Tween<double>(begin: 0, end: value),
            duration: const Duration(milliseconds: 700),
            curve: Curves.easeOutCubic,
            builder: (BuildContext context, double animated, _) => CircularProgressIndicator(
              value: animated,
              strokeWidth: 4.5,
              backgroundColor: c.secondaryContainer,
              color: c.primary,
            ),
          ),
          Text(
            '$done/$total',
            style: context.mono.copyWith(fontSize: 13, color: c.primary),
          ),
        ],
      ),
    );
  }
}

class _Shortcut extends StatelessWidget {
  const _Shortcut({required this.icon, required this.label, required this.onTap});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          width: 132,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: c.surfaceLowest,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: c.outlineVariant),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: <Widget>[
              Icon(icon, color: c.primary, size: 22),
              Text(
                label,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(color: c.onSurface),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HabitCard extends StatelessWidget {
  const _HabitCard({required this.habit, required this.arabic});

  final Habit habit;
  final bool arabic;

  static const Map<String, IconData> _icons = <String, IconData>{
    'health': Icons.water_drop_outlined,
    'productivity': Icons.fitness_center_rounded,
    'mind': Icons.self_improvement_rounded,
    'social': Icons.people_outline_rounded,
  };

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool done = habit.checkedOn(CairoDate.todayKey());
    final bool relapsed = habit.checkIns.any(
      (HabitCheckIn ch) => ch.dateKey == CairoDate.todayKey() && ch.outcome == 'relapsed',
    );
    return InkWell(
      onTap: () => context.push('/habits/${habit.id}'),
      borderRadius: BorderRadius.circular(20),
      child: Ma3akCard(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
        child: Row(
          children: <Widget>[
            Ma3akIconBadge(_icons[habit.category] ?? Icons.auto_awesome_rounded),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(habit.name(arabic ? 'ar' : 'en'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 4),
                  Row(
                    children: <Widget>[
                      Text(
                        '${habit.streakDays} ${s.t('days')}',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.tertiary, fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(width: 8),
                      if (done)
                        Ma3akPill(s.t('already_done_habits'))
                      else if (relapsed)
                        Ma3akPill(
                          s.t('relapse'),
                          background: c.errorContainer,
                          color: c.onErrorContainer,
                        ),
                    ],
                  ),
                ],
              ),
            ),
            Column(
              children: <Widget>[
                _OutcomeButton(
                  label: done ? s.t('done') : s.t('done_today'),
                  filled: done,
                  onTap: () => context.read<AppStateViewModel>().checkIn(habit.id, 'succeeded'),
                ),
                const SizedBox(height: 6),
                _OutcomeButton(
                  label: s.t('relapse'),
                  filled: relapsed,
                  danger: true,
                  onTap: () => context.read<AppStateViewModel>().checkIn(habit.id, 'relapsed'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _OutcomeButton extends StatelessWidget {
  const _OutcomeButton({required this.label, required this.filled, required this.onTap, this.danger = false});

  final String label;
  final bool filled;
  final bool danger;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    final Color active = danger ? c.error : c.primary;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: filled ? active : c.surfaceLow,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: filled ? active : c.outlineVariant),
        ),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: filled ? c.onPrimary : c.onSurfaceVariant,
              ),
        ),
      ),
    );
  }
}
