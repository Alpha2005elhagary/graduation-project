import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/main_shell.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../viewmodels/focus_view_model.dart';

/// The deep-work timer: pomodoro / stopwatch modes and focus / break phases.
class FocusScreen extends StatelessWidget {
  const FocusScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final FocusViewModel vm = context.watch<FocusViewModel>();

    final int? completed = vm.completedMinutes;
    if (completed != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!context.mounted) return;
        vm.acknowledgeCompletion();
        context.push('/focus/complete/$completed');
      });
    }

    return TabPage(
      header: Ma3akAppBar(
        onBellTap: () => context.push('/notifications'),
      ),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
        children: <Widget>[
          Center(
            child: Text(s.t('focus_title'), style: Theme.of(context).textTheme.headlineLarge),
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: c.surfaceContainer,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Row(
              children: <Widget>[
                Expanded(
                  child: _Segment(
                    label: s.t('pomodoro'),
                    selected: vm.mode == 'pomodoro',
                    onTap: () => vm.setMode('pomodoro'),
                  ),
                ),
                Expanded(
                  child: _Segment(
                    label: s.t('stopwatch'),
                    selected: vm.mode == 'stopwatch',
                    onTap: () => vm.setMode('stopwatch'),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              _PhaseChip(
                label: s.t('focus_25'),
                selected: !vm.isBreak,
                onTap: () => vm.setBreak(false),
              ),
              const SizedBox(width: 8),
              _PhaseChip(
                label: s.t('break_5'),
                selected: vm.isBreak,
                onTap: () => vm.setBreak(true),
              ),
            ],
          ),
          const SizedBox(height: 26),
          Center(
            child: SizedBox(
              width: 268,
              height: 268,
              child: Stack(
                alignment: Alignment.center,
                children: <Widget>[
                  SizedBox(
                    width: 268,
                    height: 268,
                    child: CircularProgressIndicator(
                      value: vm.progress,
                      strokeWidth: 12,
                      backgroundColor: c.secondaryContainer,
                      color: c.primary,
                      strokeCap: StrokeCap.round,
                    ),
                  ),
                  Container(
                    width: 232,
                    height: 232,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: c.secondaryContainer.withValues(alpha: 0.45),
                    ),
                  ),
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(vm.clockLabel, style: context.mono.copyWith(fontSize: 48, color: c.onSurface)),
                      const SizedBox(height: 4),
                      Text(
                        vm.isBreak ? s.t('break_label') : '${s.t('focus')} · 25${s.t('minutes_short')}',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 26),
          Row(
            children: <Widget>[
              InkWell(
                onTap: vm.reset,
                borderRadius: BorderRadius.circular(999),
                child: Container(
                  width: 54,
                  height: 54,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: c.secondaryContainer,
                  ),
                  child: Icon(Icons.refresh_rounded, color: c.primary),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: FilledButton.icon(
                  onPressed: vm.toggle,
                  icon: Icon(vm.running ? Icons.pause_rounded : Icons.play_arrow_rounded),
                  label: Text(
                    vm.running ? s.t('pause') : (vm.remainingSeconds < vm.totalSeconds || vm.elapsedSeconds > 0 ? s.t('resume') : s.t('start')),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          InkWell(
            onTap: () => context.push('/focus/history'),
            borderRadius: BorderRadius.circular(20),
            child: Ma3akCard(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Text(s.t('completed_sessions'), style: Theme.of(context).textTheme.titleMedium),
                  ),
                  Text('${vm.todaySessions}', style: context.mono.copyWith(fontSize: 20, color: c.primary)),
                  const SizedBox(width: 8),
                  Icon(Icons.chevron_left_rounded, color: c.onSurfaceVariant),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Segment extends StatelessWidget {
  const _Segment({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: selected ? c.surfaceLowest : Colors.transparent,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.labelLarge?.copyWith(
                color: selected ? c.primary : c.onSurfaceVariant,
              ),
        ),
      ),
    );
  }
}

class _PhaseChip extends StatelessWidget {
  const _PhaseChip({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 9),
        decoration: BoxDecoration(
          color: selected ? c.primary : c.surfaceLowest,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: selected ? c.primary : c.outlineVariant),
        ),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: selected ? c.onPrimary : c.onSurfaceVariant,
              ),
        ),
      ),
    );
  }
}
