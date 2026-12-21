import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';
import '../../../auth/presentation/viewmodels/auth_view_model.dart';
import '../widgets/onboarding_step_header.dart';

/// The first onboarding step: name, main desire/goal, and the real reason.
/// It becomes the user's profile before the guide and the daily plan.
class OnboardingGoalsScreen extends StatefulWidget {
  const OnboardingGoalsScreen({super.key});

  @override
  State<OnboardingGoalsScreen> createState() => _OnboardingGoalsScreenState();
}

class _OnboardingGoalsScreenState extends State<OnboardingGoalsScreen> {
  int _selected = 0;
  bool _ready = false;
  final TextEditingController _first = TextEditingController();
  final TextEditingController _last = TextEditingController();
  final TextEditingController _reason = TextEditingController();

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

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _bootstrap());
  }

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _reason.dispose();
    super.dispose();
  }

  /// Loads the account data, seeds identity from the signed-in user, and
  /// prefills the profiler. Returning users go straight to home.
  Future<void> _bootstrap() async {
    final AppStateViewModel stateVm = context.read<AppStateViewModel>();
    final AuthViewModel auth = context.read<AuthViewModel>();
    final bool editing = _isEditing(context);

    if (!editing) {
      await stateVm.load();
      if (!mounted) return;

      final user = auth.user;
      if (user != null && stateVm.state.userEmail.trim().isEmpty) {
        stateVm.greet(AuthIdentity(
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
        ));
      }
      if (stateVm.state.guideSeen) {
        context.go('/home');
        return;
      }
    }

    final AppStrings s = AppStrings.of(context);
    String first = stateVm.state.userFirstName.trim();
    String last = stateVm.state.userLastName.trim();
    final user = auth.user;
    if (first.isEmpty && user != null) first = user.firstName.trim();
    if (last.isEmpty && user != null) last = user.lastName.trim();
    _first.text = first;
    _last.text = last;

    final String existing = stateVm.state.userProfileText.trim();
    if (existing.isNotEmpty) {
      final List<String> goalTexts = _goals
          .map((g) => s.isArabic ? g.profileAr : g.profileEn)
          .toList(growable: false);
      final int index = goalTexts.indexWhere(
        (g) => existing == g || existing.startsWith('$g\n'),
      );
      if (index >= 0) {
        _selected = index;
        _reason.text = existing.substring(goalTexts[index].length).trim();
      } else {
        _reason.text = existing;
      }
    }

    if (mounted) setState(() => _ready = true);
  }

  /// Continue saves the profile (name, desire and reason). New users move to
  /// the plan step; editing returns to the previous screen.
  void _continue() {
    final AppStrings s = AppStrings.of(context);
    final goal = _goals[_selected];
    final String goalText = s.isArabic ? goal.profileAr : goal.profileEn;
    final String reason = _reason.text.trim();
    final String profileText = reason.isEmpty ? goalText : '$goalText\n$reason';
    final String first = _first.text.trim();
    final String last = _last.text.trim();
    context.read<AppStateViewModel>().updateProfile(
          firstName: first.isEmpty ? null : first,
          lastName: last.isEmpty ? null : last,
          profileText: profileText,
        );
    if (_isEditing(context)) {
      context.pop();
    } else {
      context.go('/plan');
    }
  }

  void _skip() {
    if (_isEditing(context)) {
      context.pop();
    } else {
      context.go('/home');
    }
  }

  static bool _isEditing(BuildContext context) =>
      GoRouterState.of(context).uri.queryParameters['edit'] == '1';

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool editing = _isEditing(context);
    if (!_ready) {
      return Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: c.primary),
        ),
      );
    }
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
                onSkip: _skip,
              ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
                children: <Widget>[
                  Text(s.t('onboarding_profile_title'), style: Theme.of(context).textTheme.headlineLarge),
                  const SizedBox(height: 6),
                  Text(s.t('onboarding_profile_sub'), style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant)),
                  const SizedBox(height: 20),
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: TextField(
                          controller: _first,
                          textInputAction: TextInputAction.next,
                          decoration: InputDecoration(labelText: s.t('first_name')),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: TextField(
                          controller: _last,
                          textInputAction: TextInputAction.next,
                          decoration: InputDecoration(labelText: s.t('last_name')),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 20),
                  Text(s.t('onboarding_desire_q'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 6),
                  Text(s.t('onboarding_goal_sub'), style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.onSurfaceVariant)),
                  const SizedBox(height: 12),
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
                  const SizedBox(height: 10),
                  Text(s.t('onboarding_reason_label'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _reason,
                    maxLines: 4,
                    minLines: 3,
                    decoration: InputDecoration(hintText: s.t('onboarding_reason_hint')),
                  ),
                  const SizedBox(height: 18),
                  FilledButton(
                    onPressed: _continue,
                    child: Text(editing ? s.t('save') : s.t('save_continue')),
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
