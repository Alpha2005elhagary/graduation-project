import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class AddHabitScreen extends StatefulWidget {
  const AddHabitScreen({super.key});

  @override
  State<AddHabitScreen> createState() => _AddHabitScreenState();
}

class _AddHabitScreenState extends State<AddHabitScreen> {
  final TextEditingController _name = TextEditingController();
  String _category = 'health';
  String _period = 'morning';
  bool _smartReminder = true;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  void _save() {
    final AppStrings s = AppStrings.of(context);
    if (_name.text.trim().isEmpty) {
      setState(() => _error = s.t('error_required'));
      return;
    }
    final bool ok = context.read<AppStateViewModel>().addHabit(
          nameAr: _name.text,
          category: _category,
          peakPeriod: _period,
          reminderTime: _period == 'morning'
              ? '09:00'
              : _period == 'afternoon'
                  ? '14:00'
                  : '20:00',
        );
    if (!ok) {
      setState(() => _error = s.t('error_habit_exists'));
      return;
    }
    Navigator.of(context).maybePop();
  }

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(title: s.t('add_habit_title')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Ma3akCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        if (_error != null) Ma3akErrorText(_error!),
                        Text(s.t('habit_name'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _name,
                          autofocus: true,
                          decoration: InputDecoration(hintText: s.t('habit_name')),
                        ),
                        const SizedBox(height: 16),
                        Text(s.t('category'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: <Widget>[
                            _Option(icon: Icons.favorite_border_rounded, label: s.t('cat_health'), selected: _category == 'health', onTap: () => setState(() => _category = 'health')),
                            _Option(icon: Icons.menu_book_outlined, label: s.t('cat_learn'), selected: _category == 'productivity', onTap: () => setState(() => _category = 'productivity')),
                            _Option(icon: Icons.self_improvement_rounded, label: s.t('cat_calm'), selected: _category == 'mind', onTap: () => setState(() => _category = 'mind')),
                            _Option(icon: Icons.directions_walk_rounded, label: s.t('cat_move'), selected: _category == 'social', onTap: () => setState(() => _category = 'social')),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Text(s.t('preferred_time'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          children: <Widget>[
                            _Chip(label: s.t('morning'), selected: _period == 'morning', onTap: () => setState(() => _period = 'morning')),
                            _Chip(label: s.t('afternoon'), selected: _period == 'afternoon', onTap: () => setState(() => _period = 'afternoon')),
                            _Chip(label: s.t('evening'), selected: _period == 'evening', onTap: () => setState(() => _period = 'evening')),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Ma3akCard(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                          child: SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            activeThumbColor: c.primary,
                            value: _smartReminder,
                            onChanged: (bool value) => setState(() => _smartReminder = value),
                            title: Text(s.t('smart_reminder'), style: Theme.of(context).textTheme.titleMedium),
                            subtitle: Text(s.t('smart_reminder_sub'), style: Theme.of(context).textTheme.bodySmall),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton(onPressed: _save, child: Text(s.t('save_habit'))),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Option extends StatelessWidget {
  const _Option({required this.icon, required this.label, required this.selected, required this.onTap});

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Ma3akPalette c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: selected ? c.secondaryContainer : c.surfaceLow,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: selected ? c.primary : c.outlineVariant),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Icon(icon, size: 18, color: selected ? c.primary : c.onSurfaceVariant),
            const SizedBox(width: 6),
            Text(
              label,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                    color: selected ? c.onSecondaryContainer : c.onSurfaceVariant,
                  ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.label, required this.selected, required this.onTap});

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
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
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
