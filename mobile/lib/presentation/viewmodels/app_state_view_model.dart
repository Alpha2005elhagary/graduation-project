import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/constants/app_constants.dart';
import '../../core/utils/reflection_sentiment.dart';
import '../../domain/entities/entities.dart';
import '../../core/utils/trophies.dart';
import '../../core/utils/bedtime.dart';
import '../../domain/repositories/app_state_repository.dart';

/// Central app state ViewModel (MVVM). Mirrors web App.tsx state.
import '../../domain/repositories/ai_coach_repository.dart';

class AppStateViewModel extends ChangeNotifier {
  AppStateViewModel(this._repository, {this.aiCoachRepository});

  final IAppStateRepository _repository;
  final IAiCoachRepository? aiCoachRepository;

  // State
  String screen = 'welcome';
  int settingsInitialTab = 0;
  Language lang = Language.ar;
  AppThemeMode theme = AppThemeMode.light;
  String userFirstName = AppConstants.defaultFirstName;
  String userLastName = '';
  String userEmail = AppConstants.defaultEmail;
  String? userAvatar;
  String userProfileText = '';
  List<Habit> habits = [];
  List<TaskItem> tasks = [];
  List<HabitProofRecord> habitProofs = [];
  AIInsight insight = const AIInsight(
    riskPercent: 78,
    headlineAr: 'خطر الانتكاس مرتفع الليلة (78%)',
    headlineEn: 'High relapse risk tonight (78%)',
    recommendationAr: '',
    recommendationEn: '',
  );
  List<ChatMessage> messages = [];
  NotificationSettings notificationSettings = const NotificationSettings();
  BedtimeSettings bedtimeSettings = const BedtimeSettings();
  List<SmartNotification> notifications = [];
  List<String> triggeredKeys = [];
  Map<String, int> snoozedUntil = {};
  List<String> joinedChallengeIds = ['ch-smoke-free'];
  List<DailyReflection> reflections = [];
  List<FocusSessionRecord> focusHistory = [];
  bool guideSeen = false;

  Timer? _notifTimer;

  // Notifications UI state
  SmartNotification? activeToast;
  bool notifCenterOpen = false;
  bool guideOpen = false;
  int trophyConfettiKey = 0;
  String? preselectedHabitId;
  String? newlyUnlockedTrophyId;

  int get unreadNotificationsCount => notifications.where((n) => !n.read).length;

  String get userName {
    final n = [userFirstName.trim(), userLastName.trim()].where((e) => e.isNotEmpty).join(' ');
    return n.isEmpty ? AppConstants.defaultFirstName : n;
  }

  List<Habit> get activeHabits => habits.where((h) => !h.archived).toList();

  bool _loaded = false;
  bool get loaded => _loaded;

  Future<void> init() async {
    final persisted = await _repository.load();
    if (persisted != null) {
      screen = persisted.screen;
      lang = persisted.lang;
      theme = persisted.theme;
      userFirstName = persisted.userFirstName;
      userLastName = persisted.userLastName;
      userEmail = persisted.userEmail;
      userAvatar = persisted.userAvatar;
      userProfileText = persisted.userProfileText;
      habits = persisted.habits;
      tasks = persisted.tasks;
      habitProofs = persisted.habitProofs;
      insight = persisted.insight;
      messages = persisted.messages;
      notificationSettings = persisted.notificationSettings;
      bedtimeSettings = persisted.bedtimeSettings;
      notifications = persisted.notifications;
      triggeredKeys = persisted.triggeredKeys;
      snoozedUntil = persisted.snoozedUntil;
      joinedChallengeIds = persisted.joinedChallengeIds;
      reflections = persisted.reflections;
      focusHistory = persisted.focusHistory;
      guideSeen = persisted.guideSeen;
    } else {
      _seedInitial();
    }
    // Ensure reminders exist for all habits (web parity)
    notificationSettings = NotificationSettings(
      globalEnabled: notificationSettings.globalEnabled,
      browserPushEnabled: notificationSettings.browserPushEnabled,
      soundEnabled: notificationSettings.soundEnabled,
      reminders: _ensureReminders(habits, notificationSettings.reminders),
    );
    _loaded = true;
    notifyListeners();
  }

  void _seedInitial() {
    habits = [
      const Habit(id: 'smoking', nameAr: 'التدخين', nameEn: 'Smoking', type: HabitType.quit, category: HabitCategory.health, streakDays: 5, goalDays: 30, unitAr: 'أيام', unitEn: 'days', motivationWhy: 'لأتنفس بحرية وأستعيد صحتي وطاقتي لعائلتي', checkIns: []),
      const Habit(id: 'exercise', nameAr: 'الرياضة', nameEn: 'Exercise', type: HabitType.build, category: HabitCategory.health, streakDays: 12, goalDays: 21, unitAr: 'يوم', unitEn: 'days', motivationWhy: 'لأشعر بالنشاط وصفاء الذهن كل صباح', checkIns: []),
      const Habit(id: 'reading', nameAr: 'القراءة قبل النوم', nameEn: 'Evening Reading', type: HabitType.build, category: HabitCategory.mind, streakDays: 7, goalDays: 30, unitAr: 'أيام', unitEn: 'days', checkIns: []),
      const Habit(id: 'sugar', nameAr: 'تجنب السكر المضاف', nameEn: 'No Added Sugar', type: HabitType.quit, category: HabitCategory.health, streakDays: 4, goalDays: 14, unitAr: 'أيام', unitEn: 'days', checkIns: []),
    ];
    tasks = const [
      TaskItem(id: 't-1', titleAr: 'إنهاء عرض التقرير الأسبوعي', titleEn: 'Finish weekly progress report', durationMinutes: 25, completed: false, category: 'work', subTasks: [SubTaskItem(id: 'st-1', title: 'مراجعة أرقام الالتزام الأسبوعي', completed: true), SubTaskItem(id: 'st-2', title: 'تنسيق شريحة النتائج الرئيسية', completed: false)]),
      TaskItem(id: 't-2', titleAr: 'مشي سريع 20 دقيقة بعد العمل', titleEn: '20-minute brisk walk after work', durationMinutes: 20, completed: false, category: 'health'),
      TaskItem(id: 't-3', titleAr: 'تجهيز كوب شاي أعشاب بدل القهوة المسائية', titleEn: 'Prepare herbal tea instead of evening coffee', durationMinutes: 10, completed: true, category: 'mind'),
      TaskItem(id: 't-4', titleAr: 'مراجعة أهداف الأسبوع القادم', titleEn: 'Review next week\'s habit goals', durationMinutes: 15, completed: false, category: 'work'),
    ];
    habitProofs = habits.map((h) => HabitProofRecord(habitId: h.id)).toList();
    notificationSettings = NotificationSettings(
      globalEnabled: true,
      browserPushEnabled: false,
      soundEnabled: true,
      reminders: _defaultReminders(habits),
    );
    messages = [
      ChatMessage(id: 'm-1', role: 'assistant', content: lang == Language.ar ? 'izziness أقدر أساعدك النهاردة؟' : 'How can I help you today?', timestamp: lang == Language.ar ? '09:12 م' : '09:12 PM'),
    ];
  }

  // Persistence
  Future<void> persist() async {
    await _repository.save(PersistedState(
      screen: screen,
      lang: lang,
      theme: theme,
      userFirstName: userFirstName,
      userLastName: userLastName,
      userName: userName,
      userEmail: userEmail,
      userAvatar: userAvatar,
      userProfileText: userProfileText,
      habits: habits,
      tasks: tasks,
      habitProofs: habitProofs,
      insight: insight,
      messages: messages,
      notificationSettings: notificationSettings,
      bedtimeSettings: bedtimeSettings,
      notifications: notifications,
      triggeredKeys: triggeredKeys,
      snoozedUntil: snoozedUntil,
      joinedChallengeIds: joinedChallengeIds,
      reflections: reflections,
      focusHistory: focusHistory,
      guideSeen: guideSeen,
    ));
  }

  // Setters
  void setScreen(String s) { screen = s; notifyListeners(); persist(); }
  void requestSettingsTab(int tab) { settingsInitialTab = tab; notifyListeners(); }
  void setLang(Language l) { lang = l; notifyListeners(); persist(); }
  void toggleLang() => setLang(lang == Language.ar ? Language.en : Language.ar);
  void setTheme(AppThemeMode t) { theme = t; notifyListeners(); persist(); }
  void updateBedtimeSettings(BedtimeSettings s) { bedtimeSettings = s; notifyListeners(); persist(); }
  void setNotificationSettings(NotificationSettings s) { notificationSettings = s; notifyListeners(); persist(); }
  void toggleBedtimeQuick() {
    final currentlyActive = isBedtimeModeActive(bedtimeSettings, DateTime.now());
    final next = currentlyActive
        ? BedtimeSettings(
            enabled: bedtimeSettings.enabled,
            startTime: bedtimeSettings.startTime,
            endTime: bedtimeSettings.endTime,
            muteNonEmergency: bedtimeSettings.muteNonEmergency,
            warmTintEnabled: bedtimeSettings.warmTintEnabled,
            manualOverride: bedtimeSettings.manualOverride == BedtimeOverride.forceOn ? BedtimeOverride.auto : BedtimeOverride.forceOff,
          )
        : BedtimeSettings(
            enabled: bedtimeSettings.enabled,
            startTime: bedtimeSettings.startTime,
            endTime: bedtimeSettings.endTime,
            muteNonEmergency: bedtimeSettings.muteNonEmergency,
            warmTintEnabled: bedtimeSettings.warmTintEnabled,
            manualOverride: BedtimeOverride.forceOn,
          );
    updateBedtimeSettings(next);
  }
  void toggleTheme() => setTheme(theme == AppThemeMode.light ? AppThemeMode.dark : AppThemeMode.light);

  void setUser(String first, String last, String email, String? avatar) {
    userFirstName = first;
    userLastName = last;
    userEmail = email;
    if (avatar != null) userAvatar = avatar;
    notifyListeners();
    persist();
  }

  void setUserProfileText(String t) { userProfileText = t; notifyListeners(); persist(); }

  // Habits
  void logHabit(String habitId, CheckInOutcome outcome, int mood, int craving, String note) {
    final beforeUnlocked = evaluateTrophies(habits).where((t) => t.unlocked).map((t) => t.id).toSet();
    habits = habits.map((h) {
      if (h.id != habitId) return h;
      final nextStreak = outcome == CheckInOutcome.relapsed ? 0 : h.streakDays + 1;
      final now = DateTime.now();
      final dateKey = '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
      final ci = HabitCheckIn(
        id: 'ci-${now.millisecondsSinceEpoch}',
        outcome: outcome,
        mood: mood,
        craving: craving,
        note: note.isEmpty ? null : note,
        dateKey: dateKey,
        loggedHour: now.hour,
        timestamp: '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}',
      );
      return h.copyWith(streakDays: nextStreak, checkIns: [ci, ...h.checkIns]);
    }).toList();
    if (habitId == 'smoking') {
      Habit? h;
      for (final e in habits) { if (e.id == 'smoking') { h = e; break; } }
      if (h == null) {
        // fallback: skip insight recompute
      } else {
      final latest = h.checkIns.isNotEmpty ? h.checkIns.first : null;
      final computed = latest == null ? insight.riskPercent : (craving * 8 + (10 - mood) * 2).clamp(22, 92).toInt();
      insight = AIInsight(
        riskPercent: computed,
        headlineAr: computed >= 60 ? 'خطر الانتكاس مرتفع الليلة ($computed%)' : 'وضعك مستقر الليلة — نسبة الخطر ($computed%)',
        headlineEn: computed >= 60 ? 'High relapse risk tonight ($computed%)' : 'Steady tonight — relapse risk ($computed%)',
        recommendationAr: outcome == CheckInOutcome.relapsed ? 'لا بأس بالتعثر — المهم العودة فوراً.' : (craving >= 6 ? 'جرّب تمرين التنفس 4-7-8 الآن.' : 'أداء رائع! استمر.'),
        recommendationEn: outcome == CheckInOutcome.relapsed ? 'A slip doesn\'t erase progress.' : (craving >= 6 ? 'Try 4-7-8 breathing.' : 'Great consistency!'),
      );
      }
    }
    final afterUnlocked = evaluateTrophies(habits).where((t) => t.unlocked).map((t) => t.id).toSet();
    final newly = afterUnlocked.difference(beforeUnlocked);
    if (newly.isNotEmpty) {
      trophyConfettiKey++;
      newlyUnlockedTrophyId = newly.last.name;
    }
    notifyListeners();
    persist();
  }

  void undoHabitToday(String habitId) {
    habits = habits.map((h) {
      if (h.id != habitId) return h;
      if (h.checkIns.isEmpty) return h;
      return h.copyWith(checkIns: h.checkIns.skip(1).toList(), streakDays: (h.streakDays > 0 ? h.streakDays - 1 : 0));
    }).toList();
    notifyListeners();
    persist();
  }

  void addHabit(String name, HabitType type, int goalDays, HabitCategory category) {
    final newHabit = Habit(
      id: 'h-${DateTime.now().millisecondsSinceEpoch}',
      nameAr: name,
      nameEn: name,
      type: type,
      category: category,
      streakDays: 0,
      goalDays: goalDays,
      unitAr: 'أيام',
      unitEn: 'days',
      checkIns: const [],
    );
    habits = [...habits, newHabit];
    habitProofs = [...habitProofs, HabitProofRecord(habitId: newHabit.id)];
    notifyListeners();
    persist();
  }

  void archiveHabit(String id) {
    habits = habits.map((h) => h.id == id ? h.copyWith(archived: true, archivedAt: DateTime.now().toIso8601String()) : h).toList();
    notifyListeners();
    persist();
  }

  void restoreHabit(String id) {
    habits = habits.map((h) => h.id == id ? h.copyWith(archived: false, archivedAt: null) : h).toList();
    notifyListeners();
    persist();
  }

  void deleteHabit(String id) {
    habits = habits.where((h) => h.id != id).toList();
    habitProofs = habitProofs.where((p) => p.habitId != id).toList();
    notifyListeners();
    persist();
  }

  void updateHabitMotivation(String id, String why) {
    habits = habits.map((h) => h.id == id ? h.copyWith(motivationWhy: why.isEmpty ? null : why) : h).toList();
    notifyListeners();
    persist();
  }

  // Habit proofs
  void _ensureHabitProof(String habitId) {
    if (habitProofs.any((p) => p.habitId == habitId)) return;
    habitProofs = [...habitProofs, HabitProofRecord(habitId: habitId)];
  }

  void toggleHabitProofSelected(String habitId) {
    _ensureHabitProof(habitId);
    habitProofs = habitProofs.map((p) => p.habitId == habitId ? p.copyWith(selected: !p.selected) : p).toList();
    notifyListeners();
    persist();
  }

  void selectAllHabitProofs() {
    final activeIds = activeHabits.map((h) => h.id).toSet();
    for (final id in activeIds) {
      _ensureHabitProof(id);
    }
    habitProofs = habitProofs.map((p) => activeIds.contains(p.habitId) ? p.copyWith(selected: true) : p).toList();
    notifyListeners();
    persist();
  }

  void clearHabitProofSelection() {
    habitProofs = habitProofs.map((p) => p.copyWith(selected: false)).toList();
    notifyListeners();
    persist();
  }

  void updateHabitProof(String habitId, {ProofStatus? status, double? aiConfidence, String? aiFeedback, List<String>? detectedItems, String? imageDataUrl}) {
    _ensureHabitProof(habitId);
    habitProofs = habitProofs.map((p) {
      if (p.habitId != habitId) return p;
      return HabitProofRecord(
        habitId: p.habitId,
        selected: p.selected,
        status: status ?? p.status,
        imageDataUrl: imageDataUrl ?? p.imageDataUrl,
        aiConfidence: aiConfidence ?? p.aiConfidence,
        aiFeedback: aiFeedback ?? p.aiFeedback,
        detectedItems: detectedItems ?? p.detectedItems,
        verifiedAt: status == ProofStatus.verified ? DateTime.now().toIso8601String() : p.verifiedAt,
      );
    }).toList();
    notifyListeners();
    persist();
  }

  // Tasks
  void toggleTask(String id) {
    tasks = tasks.map((t) => t.id == id ? t.copyWith(completed: !t.completed) : t).toList();
    notifyListeners();
    persist();
  }

  void addTask(String title) {
    tasks = [
      TaskItem(id: 't-${DateTime.now().millisecondsSinceEpoch}', titleAr: title, titleEn: title, durationMinutes: 25, completed: false, category: 'work'),
      ...tasks,
    ];
    notifyListeners();
    persist();
  }

  void deleteTask(String id) {
    tasks = tasks.where((t) => t.id != id).toList();
    notifyListeners();
    persist();
  }

  void updateTaskTime(String taskId, int minutes, String? scheduledTime) {
    final clamped = minutes.clamp(1, 240);
    tasks = tasks.map((t) => t.id == taskId ? t.copyWith(durationMinutes: clamped, scheduledTime: scheduledTime?.trim().isEmpty == true ? null : scheduledTime?.trim()) : t).toList();
    notifyListeners();
    persist();
  }

  void addSubTask(String taskId, String title) {
    tasks = tasks.map((t) {
      if (t.id != taskId) return t;
      final newSub = SubTaskItem(id: 'st-${DateTime.now().millisecondsSinceEpoch}', title: title);
      return t.copyWith(subTasks: [...t.subTasks, newSub]);
    }).toList();
    notifyListeners();
    persist();
  }

  void toggleSubTask(String taskId, String subId) {
    tasks = tasks.map((t) {
      if (t.id != taskId) return t;
      return t.copyWith(subTasks: t.subTasks.map((s) => s.id == subId ? s.copyWith(completed: !s.completed) : s).toList());
    }).toList();
    notifyListeners();
    persist();
  }

  void deleteSubTask(String taskId, String subId) {
    tasks = tasks.map((t) {
      if (t.id != taskId) return t;
      return t.copyWith(subTasks: t.subTasks.where((s) => s.id != subId).toList());
    }).toList();
    notifyListeners();
    persist();
  }

  void recordFocusMinutes(int minutes) {
    final now = DateTime.now();
    final key = '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
    final idx = focusHistory.indexWhere((r) => r.dateKey == key);
    if (idx >= 0) {
      final r = focusHistory[idx];
      focusHistory = [...focusHistory]..[idx] = FocusSessionRecord(dateKey: key, minutes: r.minutes + minutes, sessions: r.sessions + 1);
    } else {
      focusHistory = [...focusHistory, FocusSessionRecord(dateKey: key, minutes: minutes, sessions: 1)];
    }
    notifyListeners();
    persist();
  }

  // AI insight refresh (local mock)
  void refreshInsight() {
    final habits = activeHabits;
    int cravingSum = 0;
    for (final h in habits) {
      cravingSum += h.checkIns.isNotEmpty ? h.checkIns.first.craving : 0;
    }
    final avgCraving = habits.isEmpty ? 0 : cravingSum ~/ habits.length;
    final computed = (avgCraving * 8 + 20).clamp(22, 92);
    insight = AIInsight(
      riskPercent: computed,
      headlineAr: computed >= 60 ? 'خطر الانتكاس مرتفع الليلة ($computed%)' : 'وضعك مستقر الليلة — نسبة الخطر ($computed%)',
      headlineEn: computed >= 60 ? 'High relapse risk tonight ($computed%)' : 'Steady tonight — relapse risk ($computed%)',
      recommendationAr: avgCraving >= 6 ? 'جرّب تمرين التنفس 4-7-8 الآن.' : 'أداء رائع! استمر.',
      recommendationEn: avgCraving >= 6 ? 'Try 4-7-8 breathing.' : 'Great consistency!',
    );
    notifyListeners();
    persist();
  }

  Future<String> fetchCoachReply(String userText) async {
    final repo = aiCoachRepository;
    if (repo == null) {
      return lang == Language.ar
          ? 'أنا مدربك الذكي. استمر في التزامك!'
          : 'I am your AI coach. Keep going!';
    }
    final history = messages.map((m) => {'role': m.role, 'content': m.content}).toList();
    history.add({'role': 'user', 'content': userText});
    return repo.chat(
      messages: history,
      userProfileText: userProfileText,
      habits: activeHabits.map((h) => {'name': h.name(lang), 'type': h.type.name, 'streakDays': h.streakDays, 'lastMood': h.checkIns.isNotEmpty ? h.checkIns.first.mood : null, 'lastCraving': h.checkIns.isNotEmpty ? h.checkIns.first.craving : null}).toList(),
      userName: userName,
      lang: lang == Language.ar ? 'ar' : 'en',
    );
  }

  // Chat
  void addMessage(ChatMessage m) { messages = [...messages, m]; notifyListeners(); persist(); }
  void clearChat() { messages = []; notifyListeners(); persist(); }
  void deleteMessage(String id) { messages = messages.where((m) => m.id != id).toList(); notifyListeners(); persist(); }
  void editMessage(String id, String content) {
    messages = messages.map((m) => (m.id == id && m.role == 'user') ? ChatMessage(id: m.id, role: m.role, content: content, timestamp: m.timestamp) : m).toList();
    notifyListeners();
    persist();
  }

  // Reflections
  void saveReflection(String content, int mood) {
    final now = DateTime.now();
    final key = '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
    final score = scoreReflectionLocally(content, mood);
    final entry = DailyReflection(id: 'ref-${now.millisecondsSinceEpoch}', dateKey: key, timestamp: '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}', content: content, bedtimeMood: mood, sentimentScore: score);
    reflections = [entry, ...reflections.where((r) => r.dateKey != key)];
    notifyListeners();
    persist();
  }

  void deleteReflection(String id) {
    reflections = reflections.where((r) => r.id != id).toList();
    notifyListeners();
    persist();
  }

  // Notifications
  void openNotifications() { notifCenterOpen = true; notifyListeners(); }
  void closeNotifications() { notifCenterOpen = false; notifyListeners(); }
  void dismissToast() { activeToast = null; notifyListeners(); }
  void markAllNotificationsRead() {
    notifications = notifications.map((n) => n.copyWith(read: true)).toList();
    notifyListeners();
    persist();
  }
  void clearAllNotifications() {
    notifications = [];
    notifyListeners();
    persist();
  }
  void triggerTestReminder(String habitId) {
    if (habits.isEmpty) return;
    Habit? h;
    for (final e in habits) { if (e.id == habitId) { h = e; break; } }
    h ??= habits.isNotEmpty ? habits.first : null;
    if (h == null) return;
    final notif = SmartNotification(
      id: 'n-${DateTime.now().millisecondsSinceEpoch}',
      habitId: habitId,
      habitNameAr: h.nameAr,
      habitNameEn: h.nameEn,
      habitType: h.type,
      peakPeriod: PeakPeriod.morning,
      scheduledTime: '08:00',
      titleAr: 'تذكير: ${h.nameAr}',
      titleEn: 'Reminder: ${h.nameEn}',
      bodyAr: 'حان وقت عادتك',
      bodyEn: 'Time for your habit',
      triggeredAt: DateTime.now().toIso8601String(),
      isUrgent: false,
      read: false,
    );
    notifications = [notif, ...notifications].take(30).toList();
    activeToast = notif;
    notifyListeners();
    persist();
  }
  void logNotificationNow(String habitId, String notificationId) {
    markNotificationRead(notificationId);
    activeToast = null;
    notifCenterOpen = false;
    preselectedHabitId = habitId;
    screen = 'habits';
    notifyListeners();
    persist();
  }
  void snoozeNotification(String habitId, String notificationId) {
    markNotificationRead(notificationId);
    activeToast = null;
    snoozedUntil = {...snoozedUntil, habitId: DateTime.now().millisecondsSinceEpoch + 15 * 60 * 1000};
    notifyListeners();
    persist();
  }
  void askCoachNotification(String notificationId) {
    markNotificationRead(notificationId);
    activeToast = null;
    notifCenterOpen = false;
    screen = 'coach';
    notifyListeners();
    persist();
  }
  void dismissNotification(String notificationId) {
    markNotificationRead(notificationId);
    activeToast = null;
    notifyListeners();
  }
  void markNotificationRead(String id) {
    notifications = notifications.map((n) => n.id == id ? n.copyWith(read: true) : n).toList();
  }

  // --- Notification scheduler (mirrors web App.tsx) ---
  void startNotificationScheduler() {
    _notifTimer?.cancel();
    _notifTimer = Timer.periodic(const Duration(seconds: 10), (_) => _checkSchedule());
    _checkSchedule();
  }

  void _checkSchedule() {
    if (!notificationSettings.globalEnabled) return;
    final onboarding = screen == 'welcome' || screen == 'auth' || screen == 'profiling';
    if (onboarding) return;

    final now = DateTime.now();
    final dateStr = '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
    final currentHHMM = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    final nowMs = now.millisecondsSinceEpoch;

    for (final reminder in notificationSettings.reminders) {
      if (!reminder.enabled) continue;
      Habit? habit;
      for (final h in habits) { if (h.id == reminder.habitId) { habit = h; break; } }
      if (habit == null || habit.archived) continue;

      // snooze handling
      final snoozeTime = snoozedUntil[reminder.habitId];
      if (snoozeTime != null && nowMs >= snoozeTime) {
        snoozedUntil = {...snoozedUntil}..remove(reminder.habitId);
        fireReminderForHabit(reminder.habitId);
        return;
      }

      final key = '${reminder.habitId}_${dateStr}_${reminder.time}';
      if (reminder.time == currentHHMM && !triggeredKeys.contains(key)) {
        triggeredKeys = [...triggeredKeys, key];
        if (triggeredKeys.length > 50) triggeredKeys = triggeredKeys.sublist(triggeredKeys.length - 50);
        fireReminderForHabit(reminder.habitId);
        return;
      }
    }
  }

  void fireReminderForHabit(String habitId) {
    if (habits.isEmpty) return;
    Habit? habit;
    for (final h in habits) { if (h.id == habitId) { habit = h; break; } }
    habit ??= habits.isNotEmpty ? habits.first : null;
    if (habit == null) return;
    final isQuit = habit.type == HabitType.quit;
    final reminder = notificationSettings.reminders.firstWhere((r) => r.habitId == habitId, orElse: () => HabitReminder(habitId: habitId, enabled: true, peakPeriod: isQuit ? PeakPeriod.evening : PeakPeriod.morning, time: isQuit ? '20:00' : '08:30', smartAdaptive: true));
    final notif = _buildSmartNotification(habit, reminder, insight, lang);
    final bedtimeActive = isBedtimeModeActive(bedtimeSettings, DateTime.now());
    final mutedByBedtime = bedtimeActive && bedtimeSettings.muteNonEmergency && !notif.isUrgent;

    if (mutedByBedtime) {
      notifications = [notif.copyWith(mutedInBedtime: true, read: true), ...notifications].take(30).toList();
    } else {
      notifications = [notif, ...notifications].take(30).toList();
      activeToast = notif;
    }
    notifyListeners();
    persist();
  }

  static List<HabitReminder> _defaultReminders(List<Habit> habits) {
    const defaults = {
      'smoking': (PeakPeriod.evening, '20:00'),
      'exercise': (PeakPeriod.morning, '07:30'),
      'reading': (PeakPeriod.night, '21:30'),
      'sugar': (PeakPeriod.afternoon, '15:30'),
    };
    return habits.map((h) {
      final d = defaults[h.id];
      final isQuit = h.type == HabitType.quit;
      return HabitReminder(
        habitId: h.id,
        enabled: true,
        peakPeriod: d?.$1 ?? (isQuit ? PeakPeriod.evening : PeakPeriod.morning),
        time: d?.$2 ?? (isQuit ? '20:00' : '08:30'),
        smartAdaptive: true,
      );
    }).toList();
  }

  static List<HabitReminder> _ensureReminders(List<Habit> habits, List<HabitReminder> reminders) {
    final map = {for (final r in reminders) r.habitId: r};
    return habits.map((h) => map[h.id] ?? _defaultReminders([h]).first).toList();
  }

  static SmartNotification _buildSmartNotification(Habit habit, HabitReminder reminder, AIInsight insight, Language lang) {
    final now = DateTime.now();
    final triggeredAt = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}';
    final lastCheckIn = habit.checkIns.isNotEmpty ? habit.checkIns.first : null;
    final highRisk = reminder.smartAdaptive && ((habit.id == 'smoking' && insight.riskPercent >= 60) || (lastCheckIn != null && lastCheckIn.craving >= 6));
    final streakAr = '${habit.streakDays}';
    final streakEn = '${habit.streakDays}';

    String periodLabel(PeakPeriod p, bool ar) {
      if (ar) {
        switch (p) {
          case PeakPeriod.morning: return 'ذروة الصباح';
          case PeakPeriod.afternoon: return 'ذروة الظهيرة';
          case PeakPeriod.evening: return 'ذروة المساء';
          case PeakPeriod.night: return 'ذروة الليل';
        }
      }
      switch (p) {
        case PeakPeriod.morning: return 'Morning Peak';
        case PeakPeriod.afternoon: return 'Afternoon Peak';
        case PeakPeriod.evening: return 'Evening Peak';
        case PeakPeriod.night: return 'Night Peak';
      }
    }

    final titleAr = '${periodLabel(reminder.peakPeriod, true)} · ${habit.nameAr}';
    final titleEn = '${periodLabel(reminder.peakPeriod, false)} · ${habit.nameEn}';

    String bodyAr;
    String bodyEn;
    if (habit.type == HabitType.quit) {
      if (highRisk) {
        bodyAr = 'هذا وقت الذروة المعتاد للرغبة في ${habit.nameAr}. لديك سلسلة $streakAr — خذ نفساً عميقاً وسجّل حالتك الآن.';
        bodyEn = 'You are entering a high-craving window for ${habit.nameEn}. Protect your $streakEn streak — pause and log your status.';
      } else {
        bodyAr = 'حان موعد المتابعة الذكية لـ${habit.nameAr}. حافظ على سلسلتك ($streakAr) وسجّل كيف تعاملت مع يومك.';
        bodyEn = 'Time for your ${habit.nameEn} peak check-in. You are at $streakEn — log how you handled today.';
      }
    } else {
      bodyAr = 'تذكير ذروة الإنجاز لـ${habit.nameAr} ($streakAr من أصل ${habit.goalDays}). خطوة صغيرة الآن تحافظ على الزخم.';
      bodyEn = 'Peak-time nudge for ${habit.nameEn} ($streakEn of ${habit.goalDays}). A quick check-in keeps your momentum alive.';
    }

    return SmartNotification(
      id: 'notif-${habit.id}-${DateTime.now().millisecondsSinceEpoch}',
      habitId: habit.id,
      habitNameAr: habit.nameAr,
      habitNameEn: habit.nameEn,
      habitType: habit.type,
      peakPeriod: reminder.peakPeriod,
      scheduledTime: reminder.time,
      titleAr: titleAr,
      titleEn: titleEn,
      bodyAr: bodyAr,
      bodyEn: bodyEn,
      triggeredAt: triggeredAt,
      read: false,
      isUrgent: highRisk,
    );
  }

  @override
  void dispose() {
    _notifTimer?.cancel();
    super.dispose();
  }

  // Guide
  void completeGuide() { guideOpen = false; guideSeen = true; notifyListeners(); persist(); }
  void replayGuide() { guideOpen = true; notifyListeners(); }
  void maybeShowGuide() { if (!guideSeen) { guideOpen = true; notifyListeners(); } }

  // Reset
  Future<void> resetData() async {
    await _repository.clear();
    screen = 'welcome';
    lang = Language.ar;
    theme = AppThemeMode.light;
    userFirstName = AppConstants.defaultFirstName;
    userLastName = '';
    userEmail = AppConstants.defaultEmail;
    userAvatar = null;
    userProfileText = '';
    _seedInitial();
    habitProofs = habits.map((h) => HabitProofRecord(habitId: h.id)).toList();
    insight = const AIInsight(riskPercent: 78, headlineAr: 'خطر الانتكاس مرتفع الليلة (78%)', headlineEn: 'High relapse risk tonight (78%)', recommendationAr: '', recommendationEn: '');
    messages = [ChatMessage(id: 'm-1', role: 'assistant', content: lang == Language.ar ? 'izziness أقدر أساعدك النهاردة؟' : 'How can I help you today?', timestamp: lang == Language.ar ? '09:12 م' : '09:12 PM')];
    notificationSettings = const NotificationSettings();
    bedtimeSettings = const BedtimeSettings();
    notifications = [];
    triggeredKeys = [];
    snoozedUntil = {};
    joinedChallengeIds = ['ch-smoke-free'];
    reflections = [];
    focusHistory = [];
    notifyListeners();
    persist();
  }
}