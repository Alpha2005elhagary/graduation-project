import 'package:flutter/material.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';

/// Top bar shared by the onboarding steps: an optional back button, the step
/// counter, a skip link and a progress line.
class OnboardingStepHeader extends StatelessWidget {
  const OnboardingStepHeader({
    super.key,
    required this.step,
    required this.total,
    required this.onSkip,
    this.onBack,
  });

  final int step;
  final int total;
  final VoidCallback onSkip;
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final String label = s.pick(ar: 'الخطوة $step من $total', en: 'Step $step of $total');

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 10, 20, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              if (onBack != null) ...<Widget>[
                IconButton(
                  onPressed: onBack,
                  style: IconButton.styleFrom(
                    backgroundColor: c.surfaceLowest,
                    side: BorderSide(color: c.outlineVariant),
                    shape: const CircleBorder(),
                  ),
                  icon: const Icon(Icons.arrow_forward_rounded),
                  tooltip: s.t('back'),
                ),
                const SizedBox(width: 8),
              ],
              Text(
                label,
                style: Theme.of(context).textTheme.labelLarge?.copyWith(color: c.onSurfaceVariant),
              ),
              const Spacer(),
              TextButton(onPressed: onSkip, child: Text(s.t('skip'))),
            ],
          ),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(99),
            child: LinearProgressIndicator(
              value: step / total,
              minHeight: 6,
              backgroundColor: c.secondaryContainer,
              color: c.primary,
            ),
          ),
        ],
      ),
    );
  }
}
