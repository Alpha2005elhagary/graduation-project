import 'dart:async';
import 'package:flutter/foundation.dart';

/// Pomodoro / stopwatch timer ViewModel (MVVM).
class FocusTimerViewModel extends ChangeNotifier {
  FocusTimerViewModel({this.onSessionComplete});

  final void Function(int minutes)? onSessionComplete;

  // Mode
  bool pomodoroMode = true;
  bool pomodoroPhaseFocus = true; // true focus, false break
  int focusMinutes = 25;
  int continuousFocusMinutes = 0;

  int secondsLeft = 25 * 60;
  int stopwatchElapsed = 0;
  bool isRunning = false;
  bool chimeEnabled = true;

  int completedSessions = 0;
  String? justFinishedPhase; // 'focus' | 'break'
  bool timerSavedToast = false;

  Timer? _ticker;

  int get scaledBreakMinutes => (focusMinutes / 25 * 5).round().clamp(1, 60);
  int get activeDurationSeconds =>
      pomodoroPhaseFocus ? focusMinutes * 60 : scaledBreakMinutes * 60;
  int get displaySeconds => pomodoroMode ? secondsLeft : stopwatchElapsed;

  double get progress {
    if (pomodoroMode) {
      return (activeDurationSeconds - secondsLeft) / (activeDurationSeconds < 1 ? 1 : activeDurationSeconds);
    }
    return (stopwatchElapsed % 60) / 60.0;
  }

  void selectMode(bool pomodoro) {
    if (pomodoro == pomodoroMode) return;
    _stop();
    pomodoroMode = pomodoro;
    justFinishedPhase = null;
    timerSavedToast = false;
    if (pomodoro) {
      secondsLeft = activeDurationSeconds;
    } else {
      stopwatchElapsed = 0;
    }
    notifyListeners();
  }

  void switchPhase(bool focus) {
    pomodoroPhaseFocus = focus;
    final mins = focus ? focusMinutes : scaledBreakMinutes;
    secondsLeft = mins * 60;
    justFinishedPhase = null;
    _stop();
    notifyListeners();
  }

  void updateFocusMinutes(int m) {
    final clamped = m.clamp(5, 180);
    focusMinutes = clamped;
    if (pomodoroMode && pomodoroPhaseFocus && !isRunning) {
      secondsLeft = clamped * 60;
      justFinishedPhase = null;
    }
    notifyListeners();
  }

  void toggleRun() {
    if (isRunning) {
      _stop();
    } else {
      if (pomodoroMode && secondsLeft == 0) {
        secondsLeft = activeDurationSeconds;
      }
      justFinishedPhase = null;
      isRunning = true;
      _startTicker();
    }
    notifyListeners();
  }

  void _startTicker() {
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (pomodoroMode) {
        if (secondsLeft <= 1) {
          _stop();
          secondsLeft = 0;
          _onPhaseComplete();
        } else {
          secondsLeft--;
        }
      } else {
        stopwatchElapsed++;
      }
      notifyListeners();
    });
  }

  void _stop() {
    _ticker?.cancel();
    _ticker = null;
    isRunning = false;
  }

  void _onPhaseComplete() {
    justFinishedPhase = pomodoroPhaseFocus ? 'focus' : 'break';
    if (pomodoroPhaseFocus) {
      completedSessions++;
      continuousFocusMinutes += focusMinutes;
      onSessionComplete?.call(focusMinutes);
    } else {
      continuousFocusMinutes = 0;
    }
    notifyListeners();
  }

  void reset() {
    _stop();
    justFinishedPhase = null;
    timerSavedToast = false;
    if (pomodoroMode) {
      secondsLeft = activeDurationSeconds;
    } else {
      stopwatchElapsed = 0;
    }
    notifyListeners();
  }

  void saveStopwatchSession() {
    final mins = (stopwatchElapsed / 60).round().clamp(1, 999);
    _stop();
    stopwatchElapsed = 0;
    onSessionComplete?.call(mins);
    timerSavedToast = true;
    notifyListeners();
    Future.delayed(const Duration(seconds: 3), () {
      timerSavedToast = false;
      notifyListeners();
    });
  }

  void disposeTimer() => _ticker?.cancel();

  String formatTime(int totalSeconds) {
    final m = (totalSeconds ~/ 60).toString().padLeft(2, '0');
    final s = (totalSeconds % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }
}