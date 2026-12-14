import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';

/// A quick energy check-in with a short coach nudge.
class MoodCheckinScreen extends StatefulWidget {
  const MoodCheckinScreen({super.key});

  @override
  State<MoodCheckinScreen> createState() => _MoodCheckinScreenState();
}

class _MoodCheckinScreenState extends State<MoodCheckinScreen> {
  int _energy = 1;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('mood_title')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
                children: <Widget>[
                  Text(s.t('mood_q'), style: Theme.of(context).textTheme.titleLarge),
                  const SizedBox(height: 12),
                  Row(
                    children: <Widget>[
                      Expanded(child: _EnergyOption(icon: Icons.battery_2_bar_rounded, label: s.t('mood_low'), selected: _energy == 0, onTap: () => setState(() => _energy = 0))),
                      const SizedBox(width: 8),
                      Expanded(child: _EnergyOption(icon: Icons.battery_5_bar_rounded, label: s.t('mood_mid'), selected: _energy == 1, onTap: () => setState(() => _energy = 1))),
                      const SizedBox(width: 8),
                      Expanded(child: _EnergyOption(icon: Icons.bolt_rounded, label: s.t('mood_high'), selected: _energy == 2, onTap: () => setState(() => _energy = 2))),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Ma3akCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            const Ma3akIconBadge(Icons.auto_awesome_rounded, size: 36),
                            const SizedBox(width: 10),
                            Expanded(child: Text(s.t('coach_msg'), style: Theme.of(context).textTheme.titleMedium)),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(s.t('mood_msg'), style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant)),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: () => context.go('/focus'),
                    icon: const Icon(Icons.play_arrow_rounded),
                    label: Text(s.t('mood_cta')),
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

class _EnergyOption extends StatelessWidget {
  const _EnergyOption({required this.icon, required this.label, required this.selected, required this.onTap});

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 16),
        decoration: BoxDecoration(
          color: selected ? c.secondaryContainer : c.surfaceLowest,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: selected ? c.primary : c.outlineVariant),
        ),
        child: Column(
          children: <Widget>[
            Icon(icon, color: selected ? c.primary : c.onSurfaceVariant),
            const SizedBox(height: 6),
            Text(label, style: Theme.of(context).textTheme.labelMedium),
          ],
        ),
      ),
    );
  }
}
