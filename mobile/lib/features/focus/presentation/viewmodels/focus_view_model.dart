import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../app_state/presentation/viewmodels/app_state_view_model.dart';

/// MVVM view model for the deep-work timer. It owns the countdown, the
/// pomodoro / stopwatch modes and reports a finished session.
class FocusViewModel extends ChangeNotifier {
  FocusViewModel(this._state);

  final AppStateViewModel _state;

  static const int focusMinutes = 25;
  static const int breakMinutes = 5;

  Timer? _ticker;
  String _mode = 'pomodoro';
  bool _isBreak = false;
  bool _running = false;
  int _remainingSeconds = focusMinutes * 60;
  int _elapsedSeconds = 0;
  int? _completedMinutes;

  String get mode => _mode;
  bool get isBreak => _isBreak;
  bool get running => _running;
  int get remainingSeconds => _remainingSeconds;
  int get elapsedSeconds => _elapsedSeconds;
  int? get completedMinutes => _completedMinutes;

  int get totalSeconds => _isBreak ? breakMinutes * 60 : focusMinutes * 60;

  String get clockLabel {
    final int seconds = _mode == 'stopwatch' ? _elapsedSeconds : _remainingSeconds;
    final int m = seconds ~/ 60;
    final int s = seconds % 60;
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  double get progress {
    if (_mode == 'stopwatch') {
      // A full ring every 25 minutes.
      return ((_elapsedSeconds % (focusMinutes * 60)) / (focusMinutes * 60)).clamp(0.0, 1.0);
    }
    if (totalSeconds == 0) return 0;
    return 1 - (_remainingSeconds / totalSeconds).clamp(0.0, 1.0);
  }

  int get todayMinutes {
    final String today = _todayKey();
    return _state.state.focusHistory
        .where((dynamic f) => f.dateKey == today)
        .fold<int>(0, (int sum, dynamic f) => sum + (f.minutes as int));
  }

  int get todaySessions {
    final String today = _todayKey();
    return _state.state.focusHistory
        .where((dynamic f) => f.dateKey == today)
        .fold<int>(0, (int sum, dynamic f) => sum + (f.sessions as int));
  }

  void setMode(String mode) {
    if (_running || mode == _mode) return;
    _mode = mode;
    _resetTimer();
    notifyListeners();
  }

  void setBreak(bool value) {
    if (_running || value == _isBreak) return;
    _isBreak = value;
    _resetTimer();
    notifyListeners();
  }

  void toggle() => _running ? pause() : start();

  void start() {
    if (_running) return;
    _running = true;
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
    notifyListeners();
  }

  void pause() {
    _running = false;
    _ticker?.cancel();
    notifyListeners();
  }

  void reset() {
    _running = false;
    _ticker?.cancel();
    _resetTimer();
    notifyListeners();
  }

  void acknowledgeCompletion() {
    _completedMinutes = null;
    _resetTimer();
    notifyListeners();
  }

  void _tick() {
    if (_mode == 'stopwatch') {
      _elapsedSeconds += 1;
      notifyListeners();
      return;
    }
    if (_remainingSeconds > 1) {
      _remainingSeconds -= 1;
      notifyListeners();
      return;
    }
    // Timer reached zero.
    _running = false;
    _ticker?.cancel();
    _remainingSeconds = 0;
    if (!_isBreak) {
      final int minutes = focusMinutes;
      _state.recordFocusSession(minutes);
      _completedMinutes = minutes;
    }
    notifyListeners();
  }

  void _resetTimer() {
    _remainingSeconds = _isBreak ? breakMinutes * 60 : focusMinutes * 60;
    _elapsedSeconds = 0;
  }

  String _todayKey() {
    final DateTime now = DateTime.now();
    return '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }
}
