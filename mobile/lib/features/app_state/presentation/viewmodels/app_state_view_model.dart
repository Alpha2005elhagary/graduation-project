import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../core/network/api_client.dart';
import '../../../../core/notifications/local_notifications.dart';
import '../../../../core/utils/cairo_date.dart';
import '../../domain/entities/app_state.dart';
import '../../domain/usecases/load_state_usecase.dart';
import '../../domain/usecases/save_state_usecase.dart';

/// MVVM view model that owns the signed-in user's state and every mutation.
/// Widgets read `state` and call intent methods; saving happens in the
/// background and failures are surfaced through `saveError`.
class AppStateViewModel extends ChangeNotifier {
  AppStateViewModel({
    required LoadStateUseCase loadState,
    required SaveStateUseCase saveState,
    bool Function()? isArabic,
    AppState? Function()? readCached,
  })  : _loadState = loadState,
        _saveState = saveState,
        _isArabic = isArabic,
        _readCached = readCached;

  final LoadStateUseCase _loadState;
  final SaveStateUseCase _saveState;
  final bool Function()? _isArabic;
  final AppState? Function()? _readCached;
  Timer? _notificationDebounce;
  Timer? _saveDebounce;

  AppState _state = const AppState();
  bool _loading = false;
  bool _loaded = false;
  String? _error;
  String? _saveError;
  Future<void>? _pendingSave;

  AppState get state => _state;
  bool get loading => _loading;
  bool get loaded => _loaded;
  String? get error => _error;
  String? get saveError => _saveError;

  Future<void> load() async {
    // Show the last saved state at once, then refresh it from the server.
    if (!_loaded && _readCached != null) {
      final AppState? cached = _readCached();
      if (cached != null) {
        _state = cached;
        _loaded = true;
        notifyListeners();
      }
    }
    _loading = true;
    _error = null;
    notifyListeners();
    try {
      _state = await _loadState() ?? const AppState();
      _loaded = true;
      // Re-schedule reminders every time the app starts so they keep firing
      // while the app is closed, even after an update or reboot.
      _syncSystemNotifications();
      unawaited(LocalNotifications.syncReminders(
        settings: _state.notificationSettings,
        habits: _state.habits,
        arabic: _isArabic?.call() ?? true,
      ));
    } on ApiException catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Could not load your data.';
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  /// Seeds the screen name from the signed-in account when the account is new.
  void greet(AuthIdentity identity) {
    _update(_state.copyWith(
      userFirstName: _state.userFirstName.isEmpty ? identity.firstName : _state.userFirstName,
      userLastName: _state.userLastName.isEmpty ? identity.lastName : _state.userLastName,
      userEmail: _state.userEmail.isEmpty ? identity.email : _state.userEmail,
      userName: _state.userName.isEmpty ? identity.displayName : _state.userName,
    ));
  }

  // ---------------------------------------------------------------- profile
  /// Sets the profile photo (a JPEG data URL) or removes it when null.
  void updateAvatar(String? avatar) {
    _update(_state.copyWith(userAvatar: avatar, clearAvatar: avatar == null));
  }

  void updateProfile({String? firstName, String? lastName, String? profileText, String? userGender}) {
    _update(_state.copyWith(
      userFirstName: firstName,
      userLastName: lastName,
      userName: firstName != null || lastName != null ? '${firstName ?? _state.userFirstName} ${lastName ?? _state.userLastName}'.trim() : null,
      userProfileText: profileText,
      userGender: userGender,
    ));
  }

  // ----------------------------------------------------------------- habits
  /// Returns false when the name is already used by another active habit.
  bool addHabit({
    required String nameAr,
    String? nameEn,
    required String category,
    String type = 'build',
    String peakPeriod = 'morning',
    String reminderTime = '09:00',
  }) {
    final String normalized = nameAr.trim();
    final bool exists = _state.habits.any(
      (Habit h) => !h.archived && h.nameAr.trim() == normalized,
    );
    if (exists) return false;

    final String id = _newId('habit');
    final Habit habit = Habit(
      id: id,
      nameAr: normalized,
      nameEn: (nameEn == null || nameEn.trim().isEmpty) ? normalized : nameEn.trim(),
      type: type,
      category: category,
      streakDays: 0,
      goalDays: 21,
      unitAr: _unitAr(category),
      unitEn: _unitEn(category),
    );
    final HabitReminder reminder = HabitReminder(
      habitId: id,
      enabled: true,
      peakPeriod: peakPeriod,
      time: reminderTime,
      smartAdaptive: true,
    );
    _update(_state.copyWith(
      habits: <Habit>[..._state.habits, habit],
      notificationSettings: NotificationSettings(
        globalEnabled: _state.notificationSettings.globalEnabled,
        browserPushEnabled: _state.notificationSettings.browserPushEnabled,
        soundEnabled: _state.notificationSettings.soundEnabled,
        reminders: <HabitReminder>[..._state.notificationSettings.reminders, reminder],
      ),
    ));
    return true;
  }

  void deleteHabit(String habitId) {
    _update(_state.copyWith(
      habits: _state.habits.where((Habit h) => h.id != habitId).toList(growable: false),
    ));
  }

  void renameHabit(String habitId, {required String nameAr, String? nameEn}) {
    _update(_state.copyWith(
      habits: _state.habits
          .map((Habit h) => h.id == habitId
              ? h.copyWith(
                  nameAr: nameAr.trim().isEmpty ? h.nameAr : nameAr.trim(),
                  nameEn: (nameEn == null || nameEn.trim().isEmpty) ? h.nameEn : nameEn.trim(),
                )
              : h)
          .toList(growable: false),
    ));
  }

  /// Stores or replaces a camera proof record for a habit.
  void saveHabitProof(Map<String, dynamic> proof) {
    final String habitId = (proof['habitId'] ?? '').toString();
    if (habitId.isEmpty) return;
    final List<Map<String, dynamic>> next = _state.habitProofs
        .where((Map<String, dynamic> p) => (p['habitId'] ?? '').toString() != habitId)
        .map((Map<String, dynamic> p) => Map<String, dynamic>.from(p))
        .toList();
    next.add(Map<String, dynamic>.from(proof));
    _update(_state.copyWith(habitProofs: next));
  }

  /// Logs today's outcome for a habit. Calling it again with the same outcome
  /// removes today's entry (undo). Returns the recorded outcome or null.
  String? checkIn(String habitId, String outcome) {
    final String today = CairoDate.todayKey();
    final int index = _state.habits.indexWhere((Habit h) => h.id == habitId);
    if (index < 0) return null;
    final Habit habit = _state.habits[index];
    final List<HabitCheckIn> checkIns = List<HabitCheckIn>.from(habit.checkIns);
    final int existing = checkIns.indexWhere((HabitCheckIn c) => c.dateKey == today);
    final DateTime now = CairoDate.now();

    if (existing >= 0 && checkIns[existing].outcome == outcome) {
      checkIns.removeAt(existing);
    } else {
      if (existing >= 0) checkIns.removeAt(existing);
      checkIns.add(HabitCheckIn(
        id: _newId('chk'),
        outcome: outcome,
        mood: outcome == 'relapsed' ? 3 : 8,
        craving: outcome == 'relapsed' ? 8 : 2,
        timestamp: now.toIso8601String(),
        dateKey: today,
        loggedHour: now.hour,
      ));
    }

    final bool doneToday = checkIns.any((HabitCheckIn c) => c.dateKey == today && c.outcome != 'relapsed');
    int streak = habit.streakDays;
    if (doneToday && existing < 0) {
      streak += 1;
    } else if (outcome == 'relapsed' && existing < 0) {
      streak = 0;
    } else if (existing >= 0 && !doneToday) {
      streak = streak > 0 ? streak - 1 : 0;
    }

    final List<Habit> habits = List<Habit>.from(_state.habits);
    habits[index] = habit.copyWith(checkIns: checkIns, streakDays: streak);
    _update(_state.copyWith(habits: habits));
    return outcome;
  }

  // ------------------------------------------------------------------ tasks
  void addTask({
    required String title,
    String priority = 'medium',
    String category = 'work',
    int durationMinutes = 25,
    String? scheduledTime,
    bool linkFocus = false,
  }) {
    final TaskItem task = TaskItem(
      id: _newId('task'),
      titleAr: title.trim(),
      titleEn: title.trim(),
      durationMinutes: linkFocus ? 25 : durationMinutes,
      scheduledTime: scheduledTime,
      completed: false,
      category: category,
    );
    _update(_state.copyWith(tasks: <TaskItem>[..._state.tasks, task]));
  }

  void toggleTask(String taskId) {
    _update(_state.copyWith(
      tasks: _state.tasks
          .map((TaskItem t) => t.id == taskId ? t.copyWith(completed: !t.completed) : t)
          .toList(growable: false),
    ));
  }

  void updateTask(
    String taskId, {
    String? scheduledTime,
    bool clearScheduledTime = false,
    int? durationMinutes,
  }) {
    _update(_state.copyWith(
      tasks: _state.tasks.map((TaskItem t) {
        if (t.id != taskId) return t;
        return TaskItem(
          id: t.id,
          titleAr: t.titleAr,
          titleEn: t.titleEn,
          durationMinutes: durationMinutes ?? t.durationMinutes,
          scheduledTime: clearScheduledTime ? null : (scheduledTime ?? t.scheduledTime),
          completed: t.completed,
          category: t.category,
          subTasks: t.subTasks,
        );
      }).toList(growable: false),
    ));
  }

  void toggleSubTask(String taskId, String subTaskId) {
    _update(_state.copyWith(
      tasks: _state.tasks.map((TaskItem t) {
        if (t.id != taskId) return t;
        return t.copyWith(
          subTasks: t.subTasks
              .map((SubTaskItem s) => s.id == subTaskId ? s.copyWith(completed: !s.completed) : s)
              .toList(growable: false),
        );
      }).toList(growable: false),
    ));
  }

  void deleteTask(String taskId) {
    _update(_state.copyWith(
      tasks: _state.tasks.where((TaskItem t) => t.id != taskId).toList(growable: false),
    ));
  }

  // ------------------------------------------------------------------ focus
  void recordFocusSession(int minutes) {
    final String today = CairoDate.todayKey();
    final List<FocusSessionRecord> history = List<FocusSessionRecord>.from(_state.focusHistory);
    final int index = history.indexWhere((FocusSessionRecord f) => f.dateKey == today);
    if (index >= 0) {
      history[index] = FocusSessionRecord(
        dateKey: today,
        minutes: history[index].minutes + minutes,
        sessions: history[index].sessions + 1,
      );
    } else {
      history.add(FocusSessionRecord(dateKey: today, minutes: minutes, sessions: 1));
    }
    _update(_state.copyWith(focusHistory: history));
  }

  // ------------------------------------------------------------ reflections
  void addReflection({required String content, required int bedtimeMood}) {
    final DateTime now = CairoDate.now();
    final DailyReflection reflection = DailyReflection(
      id: _newId('refl'),
      dateKey: CairoDate.keyOf(now),
      timestamp: now.toIso8601String(),
      content: content.trim(),
      bedtimeMood: bedtimeMood,
    );
    _update(_state.copyWith(reflections: <DailyReflection>[..._state.reflections, reflection]));
  }

  // ------------------------------------------------------------------ coach
  void addMessage(ChatMessage message) {
    _update(_state.copyWith(messages: <ChatMessage>[..._state.messages, message]));
  }

  void clearMessages() => _update(_state.copyWith(messages: const <ChatMessage>[]));

  void setInsight(AIInsight insight) => _update(_state.copyWith(insight: insight));

  void markGuideSeen() {
    if (_state.guideSeen) return;
    _update(_state.copyWith(guideSeen: true));
  }

  // ---------------------------------------------------------- notifications
  void markAllNotificationsRead() {
    _update(_state.copyWith(
      notifications: _state.notifications
          .map((SmartNotification n) => n.read ? n : n.copyWith(read: true))
          .toList(growable: false),
    ));
  }

  /// Adds or updates the daily reminder time for a habit.
  void setReminderTime(String habitId, String time) {
    final NotificationSettings current = _state.notificationSettings;
    final List<HabitReminder> next = List<HabitReminder>.from(current.reminders);
    final int index = next.indexWhere((HabitReminder r) => r.habitId == habitId);
    if (index >= 0) {
      final HabitReminder old = next[index];
      next[index] = HabitReminder(
        habitId: old.habitId,
        enabled: true,
        peakPeriod: old.peakPeriod,
        time: time,
        smartAdaptive: old.smartAdaptive,
      );
    } else {
      next.add(HabitReminder(
        habitId: habitId,
        enabled: true,
        peakPeriod: 'evening',
        time: time,
        smartAdaptive: true,
      ));
    }
    _update(_state.copyWith(
      notificationSettings: NotificationSettings(
        globalEnabled: current.globalEnabled,
        browserPushEnabled: current.browserPushEnabled,
        soundEnabled: current.soundEnabled,
        reminders: next,
      ),
    ));
  }

  Future<bool> sendTestNotification() =>
      LocalNotifications.showTestNotification(arabic: _isArabic?.call() ?? true);

  void setNotificationPref({bool? globalEnabled, bool? soundEnabled}) {
    final NotificationSettings current = _state.notificationSettings;
    _update(_state.copyWith(
      notificationSettings: NotificationSettings(
        globalEnabled: globalEnabled ?? current.globalEnabled,
        browserPushEnabled: current.browserPushEnabled,
        soundEnabled: soundEnabled ?? current.soundEnabled,
        reminders: current.reminders,
      ),
    ));
  }

  void setBedtimeEnabled(bool enabled) {
    final BedtimeSettings current = _state.bedtimeSettings;
    setBedtimeSettings(
      enabled: enabled,
      manualOverride: current.manualOverride,
    );
  }

  void setBedtimeSettings({
    bool? enabled,
    String? startTime,
    String? endTime,
    bool? muteNonEmergency,
    bool? warmTintEnabled,
    String? manualOverride,
  }) {
    final BedtimeSettings current = _state.bedtimeSettings;
    _update(_state.copyWith(
      bedtimeSettings: BedtimeSettings(
        enabled: enabled ?? current.enabled,
        startTime: startTime ?? current.startTime,
        endTime: endTime ?? current.endTime,
        muteNonEmergency: muteNonEmergency ?? current.muteNonEmergency,
        warmTintEnabled: warmTintEnabled ?? current.warmTintEnabled,
        manualOverride: manualOverride ?? current.manualOverride,
      ),
    ));
  }

  void resetData() {
    _update(const AppState());
  }

  /// Drops the in-memory state when the user signs out, without saving it.
  void clear() {
    _state = const AppState();
    _loaded = false;
    _loading = false;
    _error = null;
    _saveError = null;
    _dirty = false;
    _notificationDebounce?.cancel();
    _saveDebounce?.cancel();
    unawaited(LocalNotifications.cancelAll());
    notifyListeners();
  }

  @override
  void dispose() {
    _notificationDebounce?.cancel();
    _saveDebounce?.cancel();
    super.dispose();
  }

  // ---------------------------------------------------------------- helpers
  void _update(AppState next) {
    _state = next;
    notifyListeners();
    _persist();
    _syncSystemNotifications();
  }

  void _syncSystemNotifications() {
    _notificationDebounce?.cancel();
    _notificationDebounce = Timer(const Duration(milliseconds: 500), () {
      final bool arabic = _isArabic?.call() ?? true;
      unawaited(LocalNotifications.syncReminders(
        settings: _state.notificationSettings,
        habits: _state.habits,
        arabic: arabic,
      ));
      unawaited(LocalNotifications.showSmartNotifications(
        _state.notifications,
        arabic: arabic,
      ));
    });
  }

  bool _saving = false;
  bool _dirty = false;

  /// Waits a short moment before saving so a burst of taps costs one PUT.
  void _persist() {
    _dirty = true;
    if (_saving) return;
    _saveDebounce?.cancel();
    _saveDebounce = Timer(const Duration(milliseconds: 350), () {
      _saveDebounce = null;
      if (_saving || !_dirty) return;
      _pendingSave = _drainSaves();
    });
  }

  /// Sends one save at a time and always the latest state, so two saves never
  /// race on the server and an older snapshot never overwrites a newer one.
  Future<void> _drainSaves() async {
    _saving = true;
    try {
      while (_dirty) {
        _dirty = false;
        final AppState snapshot = _state;
        try {
          await _saveState(snapshot);
          if (_saveError != null) {
            _saveError = null;
            notifyListeners();
          }
        } catch (error) {
          _saveError = error is ApiException ? error.message : 'Could not save your changes.';
          notifyListeners();
        }
      }
    } finally {
      _saving = false;
    }
  }

  /// Waits for the latest in-flight save (used before sign-out and in tests).
  Future<void> flush() async {
    _saveDebounce?.cancel();
    _saveDebounce = null;
    while (_saving || _dirty) {
      if (_dirty && !_saving) {
        _pendingSave = _drainSaves();
      }
      if (_pendingSave != null) {
        await _pendingSave;
      } else {
        await Future<void>.delayed(const Duration(milliseconds: 10));
      }
    }
    if (_pendingSave != null) await _pendingSave;
  }

  static int _counter = 0;

  static String _newId(String prefix) {
    _counter += 1;
    return '${prefix}_${DateTime.now().microsecondsSinceEpoch}_$_counter';
  }

  static String _unitAr(String category) => switch (category) {
        'health' => 'مرة',
        'mind' => 'دقيقة',
        _ => 'يوم',
      };

  static String _unitEn(String category) => switch (category) {
        'health' => 'time',
        'mind' => 'min',
        _ => 'day',
      };
}

/// A tiny value object so the state view model does not depend on the auth
/// feature. The auth layer maps its user to this shape.
class AuthIdentity {
  const AuthIdentity({required this.email, this.firstName = '', this.lastName = ''});

  final String email;
  final String firstName;
  final String lastName;

  String get displayName {
    final String full = '$firstName $lastName'.trim();
    return full.isEmpty ? email.split('@').first : full;
  }
}
