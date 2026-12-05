import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_tokens.dart';

import '../../domain/entities/entities.dart';
import '../../presentation/viewmodels/app_state_view_model.dart';
import '../../presentation/viewmodels/focus_timer_view_model.dart';

class FocusTimerWidget extends StatefulWidget {
  const FocusTimerWidget({super.key, required this.activeTask});

  final TaskItem? activeTask;

  @override
  State<FocusTimerWidget> createState() => _FocusTimerWidgetState();
}

class _FocusTimerWidgetState extends State<FocusTimerWidget> {
  late final FocusTimerViewModel _vm;

  @override
  void initState() {
    super.initState();
    final appVm = context.read<AppStateViewModel>();
    _vm = FocusTimerViewModel(onSessionComplete: (m) => appVm.recordFocusMinutes(m));
  }

  @override
  void dispose() {
    _vm.disposeTimer();
    _vm.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final appVm = context.watch<AppStateViewModel>();
    final isAr = appVm.lang == Language.ar;
    return ChangeNotifierProvider.value(
      value: _vm,
      child: Consumer<FocusTimerViewModel>(
        builder: (context, vm, _) {
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  Wrap(
                    alignment: WrapAlignment.center,
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      ChoiceChip(label: Text(isAr ? 'بومودورو' : 'Pomodoro'), selected: vm.pomodoroMode, onSelected: (_) => vm.selectMode(true)),
                      ChoiceChip(label: Text(isAr ? 'ساعة إيقاف' : 'Stopwatch'), selected: !vm.pomodoroMode, onSelected: (_) => vm.selectMode(false)),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (vm.pomodoroMode)
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ChoiceChip(label: Text(isAr ? 'تركيز' : 'Focus'), selected: vm.pomodoroPhaseFocus, onSelected: (_) => vm.switchPhase(true)),
                        ChoiceChip(label: Text(isAr ? 'استراحة' : 'Break'), selected: !vm.pomodoroPhaseFocus, onSelected: (_) => vm.switchPhase(false)),
                      ],
                    ),
                  const SizedBox(height: 12),
                  Text(vm.formatTime(vm.displaySeconds), style: const TextStyle(fontSize: 52, fontWeight: FontWeight.w800, fontFamily: 'monospace', color: Color(0xFF0F766E))),
                  if (vm.isRunning && widget.activeTask != null) ...[
                    const SizedBox(height: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(color: Colors.teal.shade50, borderRadius: BorderRadius.circular(12), border: Border.all(color: Colors.teal.shade200)),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.track_changes, size: 16, color: Colors.teal),
                          const SizedBox(width: 6),
                          Text(isAr ? widget.activeTask!.titleAr : widget.activeTask!.titleEn, style: const TextStyle(color: Colors.teal, fontWeight: FontWeight.w600)),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      ElevatedButton.icon(
                        onPressed: vm.toggleRun,
                        icon: Icon(vm.isRunning ? Icons.pause : Icons.play_arrow, size: 18),
                        label: Text(vm.isRunning ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'بدء' : 'Start')),
                        style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF14B8A6), foregroundColor: Colors.white, minimumSize: const Size(0, 44), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton.icon(
                        onPressed: vm.reset,
                        icon: const Icon(Icons.refresh),
                        label: Text(isAr ? 'إعادة' : 'Reset'),
                      ),
                      if (!vm.pomodoroMode && vm.stopwatchElapsed >= 60) ...[
                        const SizedBox(width: 8),
                        ElevatedButton.icon(
                          onPressed: vm.saveStopwatchSession,
                          icon: const Icon(Icons.save),
                          label: Text(isAr ? 'حفظ' : 'Save'),
                        ),
                      ],
                    ],
                  ),
                  if (vm.timerSavedToast) ...[
                    const SizedBox(height: 8),
                    Text(isAr ? 'تم حفظ الجلسة' : 'Session saved', style: const TextStyle(color: Colors.teal)),
                  ],
                  const SizedBox(height: 8),
                  Text('${isAr ? 'جلسات اليوم' : 'Sessions today'}: ${vm.completedSessions}', style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context))),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}