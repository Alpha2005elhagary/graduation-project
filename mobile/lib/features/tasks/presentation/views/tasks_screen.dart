import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../../app/main_shell.dart';
import '../../../../core/localization/app_strings.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/theme_view_model.dart';
import '../../../../core/widgets/app_widgets.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

/// The task list with a progress counter and quick actions.
class TasksScreen extends StatelessWidget {
  const TasksScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final bool arabic = context.watch<ThemeViewModel>().isArabic;
    final AppStateViewModel stateVm = context.watch<AppStateViewModel>();
    final List<TaskItem> tasks = stateVm.state.tasks;
    final int done = tasks.where((TaskItem t) => t.completed).length;

    return TabPage(
      header: Ma3akAppBar(
        onBellTap: () => context.push('/notifications'),
      ),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(s.t('tasks_title'), style: Theme.of(context).textTheme.headlineLarge),
              ),
              Ma3akPill('$done / ${tasks.length}', background: c.surfaceLowest, color: c.onSurfaceVariant),
              const SizedBox(width: 8),
              TextButton(
                onPressed: () => context.push('/tasks/add'),
                style: TextButton.styleFrom(
                  backgroundColor: c.secondaryContainer,
                  foregroundColor: c.onSecondaryContainer,
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  shape: const StadiumBorder(),
                ),
                child: Text(s.t('add_task'), style: Theme.of(context).textTheme.labelMedium),
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (tasks.isEmpty)
            Ma3akCard(
              child: Column(
                children: <Widget>[
                  Icon(Icons.task_alt_rounded, size: 40, color: c.primary),
                  const SizedBox(height: 10),
                  Text(
                    s.t('no_tasks'),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: c.onSurfaceVariant),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(onPressed: () => context.push('/tasks/add'), child: Text(s.t('add_task'))),
                ],
              ),
            )
          else
            for (final TaskItem task in tasks) ...<Widget>[
              _TaskCard(task: task, arabic: arabic),
              const SizedBox(height: 10),
            ],
        ],
      ),
    );
  }
}

class _TaskCard extends StatelessWidget {
  const _TaskCard({required this.task, required this.arabic});

  final TaskItem task;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final AppStrings s = AppStrings.of(context);
    final Ma3akPalette c = context.colors;
    final AppStateViewModel stateVm = context.read<AppStateViewModel>();
    final int subDone = task.subTasks.where((SubTaskItem st) => st.completed).length;

    return InkWell(
      onTap: () => context.push('/tasks/${task.id}'),
      borderRadius: BorderRadius.circular(20),
      child: Ma3akCard(
        padding: const EdgeInsets.all(14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            InkWell(
              onTap: () => stateVm.toggleTask(task.id),
              borderRadius: BorderRadius.circular(999),
              child: Icon(
                task.completed ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
                color: task.completed ? c.primary : c.outline,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    task.title(arabic ? 'ar' : 'en'),
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          decoration: task.completed ? TextDecoration.lineThrough : null,
                          color: task.completed ? c.onSurfaceVariant : c.onSurface,
                        ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    task.subTasks.isEmpty
                        ? '${task.durationMinutes} ${s.t('minutes_short')}'
                        : '${task.durationMinutes} ${s.t('minutes_short')} · ${s.t('subtasks')}: $subDone/${task.subTasks.length}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  if (task.subTasks.isNotEmpty) ...<Widget>[
                    const SizedBox(height: 8),
                    for (final SubTaskItem st in task.subTasks)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Row(
                          children: <Widget>[
                            Icon(
                              st.completed ? Icons.check_box_rounded : Icons.check_box_outline_blank_rounded,
                              size: 16,
                              color: c.onSurfaceVariant,
                            ),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                st.title,
                                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                                      decoration: st.completed ? TextDecoration.lineThrough : null,
                                    ),
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 8),
            Ma3akIconBadge(
              Icons.timer_outlined,
              size: 36,
              background: c.secondaryContainer,
              color: c.primary,
            ),
          ],
        ),
      ),
    );
  }
}
