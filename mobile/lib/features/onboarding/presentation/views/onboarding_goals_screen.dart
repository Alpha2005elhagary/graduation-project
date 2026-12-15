import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../widgets/onboarding_step_header.dart';

/// The first onboarding step: pick the main goal, which becomes the "why".
class OnboardingGoalsScreen extends StatefulWidget {
  const OnboardingGoalsScreen({super.key});

  @override
  State<OnboardingGoalsScreen> createState() => _OnboardingGoalsScreenState();
}

class _OnboardingGoalsScreenState extends State<OnboardingGoalsScreen> {
  int _selected = 0;

  static const List<({IconData icon, String key, String subKey, String profileAr, String profileEn})> _goals =
      <({IconData icon, String key, String subKey, String profileAr, String profileEn})>[
    (
      icon: Icons.check_circle_outline_rounded,
      key: 'goal_habits',
      subKey: 'goal_habits_sub',
      profileAr: 'بناء عادات صحية مستمرة',
      profileEn: 'Build lasting healthy habits',
    ),
    (
      icon: Icons.timer_outlined,
      key: 'goal_focus',
      subKey: 'goal_focus_sub',
      profileAr: 'زيادة التركيز وإنجاز المهام',
      profileEn: 'Focus more and finish tasks',
    ),
    (
      icon: Icons.bedtime_outlined,
      key: 'goal_sleep',
      subKey: 'goal_sleep_sub',
      profileAr: 'تهدئة الذهن وتحسين النوم',
      profileEn: 'Calm the mind and sleep better',
    ),
  ];

  /// Continue saves the picked goal as the user's "why" and opens the plan.
  /// When the screen is opened to edit the goal, it just goes back.
  void _continue() {
    final AppStrings s = AppStrings.of(context);
    final goal = _goals[_selected];
    context.read<AppStateViewModel>().updateProfile(
          profileText: s.isArabic ? goal.profileAr : goal.profileEn,
        );
    if (_isEditing(context)) {
      context.pop();
    } else {
      context.go('/plan');
    }
  }

  static bool _isEditing(BuildContext context) =>
      GoRouterState.of(context).uri.queryParameters['edit'] == '1';

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool editing = _isEditing(context);
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            if (editing)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 4),
                child: Row(
                  children: <Widget>[
                    IconButton(
                      onPressed: () => context.pop(),
                      style: IconButton.styleFrom(
                        backgroundColor: c.surfaceLowest,
                        side: BorderSide(color: c.outlineVariant),
                        shape: const CircleBorder(),
                      ),
                      icon: const Icon(Icons.arrow_forward_rounded),
                      tooltip: s.t('back'),
                    ),
                    const SizedBox(width: 8),
                    Text(s.t('edit'), style: Theme.of(context).textTheme.titleMedium),
                  ],
                ),
              )
            else
              OnboardingStepHeader(
                step: 1,
                total: 2,
                onSkip: () => context.go('/home'),
              ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
                children: <Widget>[
                  Text(s.t('onboarding_goal_q'), style: Theme.of(context).textTheme.headlineLarge),
                  const SizedBox(height: 6),
                  Text(s.t('onboarding_goal_sub'), style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant)),
                  const SizedBox(height: 20),
                  for (int i = 0; i < _goals.length; i++) ...<Widget>[
                    InkWell(
                      onTap: () => setState(() => _selected = i),
                      borderRadius: BorderRadius.circular(20),
                      child: Ma3akCard(
                        highlighted: _selected == i,
                        child: Row(
                          children: <Widget>[
                            Icon(_goals[i].icon, color: _selected == i ? c.primary : c.onSurfaceVariant),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text(s.t(_goals[i].key), style: Theme.of(context).textTheme.titleMedium),
                                  const SizedBox(height: 2),
                                  Text(s.t(_goals[i].subKey), style: Theme.of(context).textTheme.bodySmall),
                                ],
                              ),
                            ),
                            Icon(
                              _selected == i ? Icons.radio_button_checked_rounded : Icons.radio_button_unchecked_rounded,
                              color: _selected == i ? c.primary : c.outline,
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  const SizedBox(height: 14),
                  FilledButton(
                    onPressed: _continue,
                    child: Text(editing ? s.t('save') : s.t('next')),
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
