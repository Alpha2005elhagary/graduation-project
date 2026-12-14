import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

class TaskDetailsScreen extends StatelessWidget {
  const TaskDetailsScreen({super.key, required this.taskId});

  final String taskId;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    TaskItem? found;
    for (final TaskItem t in stateVm.state.tasks) {
      if (t.id == taskId) found = t;
    }

    if (found == null) {
      return Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Ma3akPageHeader(title: s.t('task_details')),
              Expanded(child: Center(child: Text(s.t('no_tasks')))),
            ],
          ),
        ),
      );
    }

    final TaskItem task = found;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Ma3akPageHeader(
              title: s.t('task_details'),
              trailing: IconButton(
                onPressed: () {
                  stateVm.deleteTask(task.id);
                  Navigator.of(context).maybePop();
                },
                icon: Icon(Icons.delete_outline_rounded, color: c.error),
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Ma3akPill(s.t('urgent'), background: c.errorContainer, color: c.onErrorContainer),
                      const SizedBox(width: 8),
                      Ma3akPill('${task.scheduledTime ?? s.t('today')} · ${task.durationMinutes} ${s.t('minutes_short')}',
                          background: c.surfaceLow, color: c.onSurfaceVariant),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    task.title(arabic ? 'ar' : 'en'),
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                          decoration: task.completed ? TextDecoration.lineThrough : null,
                        ),
                  ),
                  const SizedBox(height: 14),
                  Ma3akCard(
                    child: Row(
                      children: <Widget>[
                        InkWell(
                          onTap: () => stateVm.toggleTask(task.id),
                          child: Icon(
                            task.completed ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
                            color: task.completed ? c.primary : c.outline,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(child: Text(task.completed ? s.t('done') : s.t('log_outcome'), style: Theme.of(context).textTheme.bodyMedium)),
                      ],
                    ),
                  ),
                  if (task.subTasks.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 16),
                    Ma3akSectionTitle(s.t('subtasks')),
                    const SizedBox(height: 6),
                    for (final SubTaskItem st in task.subTasks)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Ma3akCard(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                          child: CheckboxListTile(
                            contentPadding: EdgeInsets.zero,
                            value: st.completed,
                            activeColor: c.primary,
                            onChanged: (_) => stateVm.toggleSubTask(task.id, st.id),
                            title: Text(
                              st.title,
                              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                                    decoration: st.completed ? TextDecoration.lineThrough : null,
                                  ),
                            ),
                          ),
                        ),
                      ),
                  ],
                  const SizedBox(height: 16),
                  OutlinedButton.icon(
                    onPressed: () => context.go('/focus'),
                    icon: const Icon(Icons.timer_outlined),
                    label: Text(s.t('start_focus_for_task')),
                    style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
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
