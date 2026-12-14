import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../viewmodels/focus_view_model.dart';

class FocusCompleteScreen extends StatelessWidget {
  const FocusCompleteScreen({super.key, required this.minutes});

  final int minutes;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final FocusViewModel vm = context.watch<FocusViewModel>();
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: <Widget>[
              const Spacer(),
              Container(
                width: 92,
                height: 92,
                decoration: BoxDecoration(shape: BoxShape.circle, color: c.secondaryContainer),
                child: Icon(Icons.check_circle_rounded, size: 52, color: c.primary),
              ),
              const SizedBox(height: 22),
              Text(
                s.t('focus_done_title'),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              const SizedBox(height: 8),
              Text(
                s.t('focus_done_sub').replaceAll('{m}', '$minutes'),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
              ),
              const SizedBox(height: 24),
              Row(
                children: <Widget>[
                  Expanded(
                    child: Ma3akCard(
                      child: Column(
                        children: <Widget>[
                          Text(s.t('session_duration'), style: Theme.of(context).textTheme.bodySmall),
                          const SizedBox(height: 6),
                          Text('$minutes ${s.t('minutes_short')}', style: Theme.of(context).textTheme.headlineSmall),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Ma3akCard(
                      child: Column(
                        children: <Widget>[
                          Text(s.t('today_total'), style: Theme.of(context).textTheme.bodySmall),
                          const SizedBox(height: 6),
                          Text('${vm.todayMinutes} ${s.t('minutes_short')}', style: Theme.of(context).textTheme.headlineSmall),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              const Spacer(),
              OutlinedButton.icon(
                onPressed: () {
                  vm.setBreak(true);
                  context.go('/focus');
                },
                icon: const Icon(Icons.coffee_outlined),
                label: Text(s.t('start_break')),
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
              ),
              const SizedBox(height: 10),
              FilledButton(onPressed: () => context.go('/home'), child: Text(s.t('back_home'))),
            ],
          ),
        ),
      ),
    );
  }
}
