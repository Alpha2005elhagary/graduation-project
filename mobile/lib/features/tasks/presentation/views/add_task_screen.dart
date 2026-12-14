import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class AddTaskScreen extends StatefulWidget {
  const AddTaskScreen({super.key});

  @override
  State<AddTaskScreen> createState() => _AddTaskScreenState();
}

class _AddTaskScreenState extends State<AddTaskScreen> {
  final TextEditingController _title = TextEditingController();
  String _priority = 'medium';
  String _when = 'today';
  bool _linkFocus = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  void _save() {
    final AppStrings s = AppStrings.of(context);
    if (_title.text.trim().isEmpty) {
      setState(() => _error = s.t('error_required'));
      return;
    }
    context.read<AppStateViewModel>().addTask(
          title: _title.text,
          priority: _priority,
          category: _priority == 'urgent' ? 'work' : 'mind',
          durationMinutes: _linkFocus ? 25 : 25,
          scheduledTime: _when,
          linkFocus: _linkFocus,
        );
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
            Ma3akPageHeader(title: s.t('new_task')),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Ma3akCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        if (_error != null) Ma3akErrorText(_error!),
                        Text(s.t('task_title'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _title,
                          autofocus: true,
                          decoration: InputDecoration(hintText: s.t('task_title')),
                        ),
                        const SizedBox(height: 16),
                        Text(s.t('priority'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          children: <Widget>[
                            _ChoiceChip(label: s.t('urgent'), selected: _priority == 'urgent', onTap: () => setState(() => _priority = 'urgent')),
                            _ChoiceChip(label: s.t('medium'), selected: _priority == 'medium', onTap: () => setState(() => _priority = 'medium')),
                            _ChoiceChip(label: s.t('normal'), selected: _priority == 'normal', onTap: () => setState(() => _priority = 'normal')),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Text(s.t('when'), style: Theme.of(context).textTheme.labelLarge),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          children: <Widget>[
                            _ChoiceChip(label: s.t('today'), selected: _when == 'today', onTap: () => setState(() => _when = 'today')),
                            _ChoiceChip(label: s.t('tomorrow'), selected: _when == 'tomorrow', onTap: () => setState(() => _when = 'tomorrow')),
                            _ChoiceChip(label: s.t('this_week'), selected: _when == 'this_week', onTap: () => setState(() => _when = 'this_week')),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Ma3akCard(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          child: SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            activeThumbColor: c.primary,
                            value: _linkFocus,
                            onChanged: (bool value) => setState(() => _linkFocus = value),
                            title: Text(s.t('link_focus'), style: Theme.of(context).textTheme.titleMedium),
                            subtitle: Text(s.t('link_focus_sub'), style: Theme.of(context).textTheme.bodySmall),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: _save,
                    icon: const Icon(Icons.check_rounded),
                    label: Text(s.t('save_task')),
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

class _ChoiceChip extends StatelessWidget {
  const _ChoiceChip({required this.label, required this.selected, required this.onTap});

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
