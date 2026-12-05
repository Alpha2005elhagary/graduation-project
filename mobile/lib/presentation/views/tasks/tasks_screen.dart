import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_tokens.dart';

import '../../../domain/entities/entities.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';
import '../../../presentation/widgets/focus_timer_widget.dart';
import '../../../presentation/widgets/sidebar_layout.dart';

class TasksScreen extends StatefulWidget {
  const TasksScreen({super.key});

  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  String? _activeTaskId;
  final _newTask = TextEditingController();
  final Map<String, TextEditingController> _subTaskCtrls = {};
  final Set<String> _openSubForms = {};

  @override
  void dispose() {
    _newTask.dispose();
    for (final c in _subTaskCtrls.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final card = Theme.of(context).cardColor;
    final border = isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0);
    TaskItem? activeTask;
    if (vm.tasks.isNotEmpty) {
      if (_activeTaskId == null) {
        activeTask = vm.tasks.first;
      } else {
        for (final t in vm.tasks) {
          if (t.id == _activeTaskId) { activeTask = t; break; }
        }
        activeTask ??= vm.tasks.first;
      }
    }

    final timer = Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(16), border: Border.all(color: border), boxShadow: AppTokens.cardShadow(context)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(isAr ? 'مؤقت العمل العميق' : 'Deep work timer', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
          const SizedBox(height: 8),
          FocusTimerWidget(activeTask: activeTask),
        ],
      ),
    );

    final list = Container(
      padding: EdgeInsets.all(MediaQuery.sizeOf(context).width >= 640 ? 28 : 16),
      decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(16), border: Border.all(color: border), boxShadow: AppTokens.cardShadow(context)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(isAr ? 'قائمة المهام' : 'Task list', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              const Spacer(),
              Text('${vm.tasks.where((t) => !t.completed).length} / ${vm.tasks.length}', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _newTask,
                  decoration: InputDecoration(
                    hintText: isAr ? 'أضف مهمة جديدة...' : 'Add a new task...',
                    isDense: true,
                    filled: true,
                    fillColor: isDark ? const Color(0xFF111A2B) : const Color(0xFFF8FAFC),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: border)),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: border)),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(backgroundColor: isDark ? const Color(0xFF14B8A6) : const Color(0xFF1E293B), minimumSize: const Size(0, 48), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                onPressed: () {
                  if (_newTask.text.trim().isNotEmpty) {
                    vm.addTask(_newTask.text.trim());
                    _newTask.clear();
                  }
                },
                icon: const Icon(Icons.add, size: 16, color: Colors.white),
                label: Text(isAr ? 'إضافة' : 'Add', style: const TextStyle(color: Colors.white, fontSize: 12)),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (vm.tasks.isEmpty)
            Padding(padding: const EdgeInsets.symmetric(vertical: 40), child: Center(child: Text(isAr ? 'لا توجد مهام' : 'No tasks', style: TextStyle(color: AppTokens.textSecondary(context)))))
          else
            ...vm.tasks.map((t) => _TaskRow(
                  task: t,
                  isAr: isAr,
                  vm: vm,
                  isDark: isDark,
                  isFocused: _activeTaskId == t.id,
                  subCtrl: _subTaskCtrls.putIfAbsent(t.id, () => TextEditingController()),
                  showSubForm: _openSubForms.contains(t.id),
                  onToggleSubForm: () => setState(() => _openSubForms.contains(t.id) ? _openSubForms.remove(t.id) : _openSubForms.add(t.id)),
                  onFocus: () => setState(() => _activeTaskId = t.id),
                )),
        ],
      ),
    );

    final contentWidth = MediaQuery.sizeOf(context).width;
    final hPad = ((contentWidth - 1080) / 2).clamp(16.0, 1200.0);

    return SidebarLayout(
      child: ListView(
        padding: EdgeInsets.fromLTRB(hPad, 16, hPad, 16),
        children: [
          Text(isAr ? 'المهام والتركيز' : 'Tasks & Focus', style: TextStyle(fontSize: MediaQuery.sizeOf(context).width >= 640 ? 30 : 24, fontWeight: FontWeight.bold)),
          const SizedBox(height: 16),
          LayoutBuilder(builder: (context, c) {
            if (c.maxWidth >= 900) {
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(flex: 7, child: list),
                  const SizedBox(width: 16),
                  Expanded(flex: 5, child: timer),
                ],
              );
            }
            return Column(children: [list, const SizedBox(height: 16), timer]);
          }),
        ],
      ),
    );
  }
}

class _TaskRow extends StatelessWidget {
  const _TaskRow({
    required this.task,
    required this.isAr,
    required this.vm,
    required this.isDark,
    required this.isFocused,
    required this.subCtrl,
    required this.showSubForm,
    required this.onToggleSubForm,
    required this.onFocus,
  });

  final TaskItem task;
  final bool isAr;
  final AppStateViewModel vm;
  final bool isDark;
  final bool isFocused;
  final TextEditingController subCtrl;
  final bool showSubForm;
  final VoidCallback onToggleSubForm;
  final VoidCallback onFocus;

  @override
  Widget build(BuildContext context) {
    final border = isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0);
    final sub = task.subTasks;
    final doneSub = sub.where((s) => s.completed).length;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isFocused ? const Color(0xFF14B8A6).withValues(alpha: 0.08) : Colors.transparent,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: isFocused ? const Color(0xFF14B8A6).withValues(alpha: 0.45) : border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              GestureDetector(
                onTap: () => vm.toggleTask(task.id),
                child: Container(
                  width: 24, height: 24,
                  decoration: BoxDecoration(color: task.completed ? const Color(0xFF14B8A6) : Colors.transparent, borderRadius: BorderRadius.circular(8), border: Border.all(color: task.completed ? const Color(0xFF14B8A6) : const Color(0xFFCBD5E1))),
                  child: task.completed ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      task.title(isAr ? Language.ar : Language.en),
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        decoration: task.completed ? TextDecoration.lineThrough : null,
                        color: task.completed ? const Color(0xFF94A3B8) : (isDark ? Colors.white : const Color(0xFF1E293B)),
                      ),
                    ),
                    const SizedBox(height: 2),
                    Wrap(
                      spacing: 6,
                      children: [
                        Text('${task.durationMinutes} ${isAr ? 'دقيقة' : 'min'}', style: TextStyle(fontSize: 11, color: AppTokens.textSecondary(context))),
                        if (task.scheduledTime != null) Text('· ${task.scheduledTime}', style: const TextStyle(fontSize: 11, color: Color(0xFF0F766E), fontWeight: FontWeight.w600)),
                        if (sub.isNotEmpty) Text('· ${isAr ? 'فرعية' : 'sub'}: $doneSub/${sub.length}', style: const TextStyle(fontSize: 11, color: Color(0xFF0F766E), fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ],
                ),
              ),
              Container(
                decoration: BoxDecoration(color: isDark ? const Color(0xFF111A2B) : const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(12), border: Border.all(color: border)),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      tooltip: isAr ? 'مهمة فرعية' : 'Subtask',
                      icon: Icon(Icons.playlist_add, size: 18, color: showSubForm ? const Color(0xFF3B82F6) : const Color(0xFF64748B)),
                      onPressed: onToggleSubForm,
                    ),
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      tooltip: isAr ? 'بدء التركيز' : 'Start focus',
                      icon: Icon(Icons.timer_outlined, size: 18, color: isFocused ? const Color(0xFF14B8A6) : const Color(0xFF64748B)),
                      onPressed: onFocus,
                    ),
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      tooltip: isAr ? 'حذف' : 'Delete',
                      icon: Icon(Icons.delete_outline, size: 18, color: AppTokens.muted(context)),
                      onPressed: () => vm.deleteTask(task.id),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (sub.isNotEmpty) ...[
            const SizedBox(height: 8),
            ...sub.map((s) => Padding(
                  padding: const EdgeInsetsDirectional.only(start: 24, bottom: 4),
                  child: Row(
                    children: [
                      GestureDetector(
                        onTap: () => vm.toggleSubTask(task.id, s.id),
                        child: Container(width: 16, height: 16, decoration: BoxDecoration(color: s.completed ? const Color(0xFF14B8A6) : Colors.transparent, borderRadius: BorderRadius.circular(4), border: Border.all(color: s.completed ? const Color(0xFF14B8A6) : const Color(0xFFCBD5E1))), child: s.completed ? const Icon(Icons.check, size: 11, color: Colors.white) : null),
                      ),
                      const SizedBox(width: 8),
                      Expanded(child: Text(s.title, style: TextStyle(fontSize: 12, decoration: s.completed ? TextDecoration.lineThrough : null, color: s.completed ? const Color(0xFF94A3B8) : (isDark ? Colors.white70 : const Color(0xFF1E293B))))),
                      IconButton(visualDensity: VisualDensity.compact, icon: Icon(Icons.close, size: 14, color: AppTokens.muted(context)), onPressed: () => vm.deleteSubTask(task.id, s.id)),
                    ],
                  ),
                )),
          ],
          if (showSubForm) ...[
            const SizedBox(height: 8),
            Padding(
              padding: const EdgeInsetsDirectional.only(start: 24),
              child: Row(
                children: [
                  Expanded(child: TextField(controller: subCtrl, decoration: InputDecoration(hintText: isAr ? 'مهمة فرعية...' : 'Subtask...', isDense: true, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12))), onSubmitted: (_) => _addSub(vm))),
                  const SizedBox(width: 8),
                  ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF3B82F6)), onPressed: () => _addSub(vm), child: Text(isAr ? 'إضافة' : 'Add', style: const TextStyle(color: Colors.white, fontSize: 11))),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  void _addSub(AppStateViewModel vm) {
    final text = subCtrl.text.trim();
    if (text.isEmpty) return;
    vm.addSubTask(task.id, text);
    subCtrl.clear();
  }
}
