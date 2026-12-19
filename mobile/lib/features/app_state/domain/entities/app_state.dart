/// Domain entities for the persisted MA3AK state.
///
/// They mirror the `/api/state` document: habits, tasks, reflections, focus
/// history, notifications and coach messages. No JSON or Flutter imports.
class HabitCheckIn {
  const HabitCheckIn({
    required this.id,
    required this.outcome,
    required this.mood,
    required this.craving,
    this.note,
    required this.timestamp,
    this.dateKey,
    this.loggedHour,
  });

  final String id;

  /// `succeeded`, `overcame` or `relapsed`.
  final String outcome;
  final int mood;
  final int craving;
  final String? note;
  final String timestamp;
  final String? dateKey;
  final int? loggedHour;
}

class Habit {
  const Habit({
    required this.id,
    required this.nameAr,
    required this.nameEn,
    required this.type,
    required this.category,
    required this.streakDays,
    required this.goalDays,
    required this.unitAr,
    required this.unitEn,
    this.motivationWhy,
    this.archived = false,
    this.archivedAt,
    this.checkIns = const <HabitCheckIn>[],
  });

  final String id;
  final String nameAr;
  final String nameEn;

  /// `quit` or `build`.
  final String type;

  /// `health`, `productivity`, `mind` or `social`.
  final String category;
  final int streakDays;
  final int goalDays;
  final String unitAr;
  final String unitEn;
  final String? motivationWhy;
  final bool archived;
  final String? archivedAt;
  final List<HabitCheckIn> checkIns;

  String name(String languageCode) => languageCode == 'en' ? nameEn : nameAr;
  String unit(String languageCode) => languageCode == 'en' ? unitEn : unitAr;

  bool checkedOn(String dateKey) => checkIns.any((HabitCheckIn c) => c.dateKey == dateKey);

  Habit copyWith({
    String? nameAr,
    String? nameEn,
    int? streakDays,
    int? goalDays,
    String? motivationWhy,
    bool? archived,
    List<HabitCheckIn>? checkIns,
  }) {
    return Habit(
      id: id,
      nameAr: nameAr ?? this.nameAr,
      nameEn: nameEn ?? this.nameEn,
      type: type,
      category: category,
      streakDays: streakDays ?? this.streakDays,
      goalDays: goalDays ?? this.goalDays,
      unitAr: unitAr,
      unitEn: unitEn,
      motivationWhy: motivationWhy ?? this.motivationWhy,
      archived: archived ?? this.archived,
      archivedAt: archivedAt,
      checkIns: checkIns ?? this.checkIns,
    );
  }
}

class SubTaskItem {
  const SubTaskItem({required this.id, required this.title, required this.completed});

  final String id;
  final String title;
  final bool completed;

  SubTaskItem copyWith({bool? completed}) =>
      SubTaskItem(id: id, title: title, completed: completed ?? this.completed);
}

class TaskItem {
  const TaskItem({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.durationMinutes,
    this.scheduledTime,
    required this.completed,
    required this.category,
    this.subTasks = const <SubTaskItem>[],
  });

  final String id;
  final String titleAr;
  final String titleEn;
  final int durationMinutes;
  final String? scheduledTime;
  final bool completed;
  final String category;
  final List<SubTaskItem> subTasks;

  String title(String languageCode) => languageCode == 'en' ? titleEn : titleAr;

  TaskItem copyWith({
    bool? completed,
    String? scheduledTime,
    List<SubTaskItem>? subTasks,
  }) {
    return TaskItem(
      id: id,
      titleAr: titleAr,
      titleEn: titleEn,
      durationMinutes: durationMinutes,
      scheduledTime: scheduledTime ?? this.scheduledTime,
      completed: completed ?? this.completed,
      category: category,
      subTasks: subTasks ?? this.subTasks,
    );
  }
}

class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.role,
    required this.content,
    required this.timestamp,
  });

  final String id;

  /// `assistant` or `user`.
  final String role;
  final String content;
  final String timestamp;

  bool get isUser => role == 'user';
}

class AIInsight {
  const AIInsight({
    required this.riskPercent,
    required this.headlineAr,
    required this.headlineEn,
    required this.recommendationAr,
    required this.recommendationEn,
  });

  final int riskPercent;
  final String headlineAr;
  final String headlineEn;
  final String recommendationAr;
  final String recommendationEn;

  String headline(String languageCode) => languageCode == 'en' ? headlineEn : headlineAr;
  String recommendation(String languageCode) => languageCode == 'en' ? recommendationEn : recommendationAr;
}

class HabitReminder {
  const HabitReminder({
    required this.habitId,
    required this.enabled,
    required this.peakPeriod,
    required this.time,
    required this.smartAdaptive,
  });

  final String habitId;
  final bool enabled;
  final String peakPeriod;
  final String time;
  final bool smartAdaptive;
}

class NotificationSettings {
  const NotificationSettings({
    required this.globalEnabled,
    required this.browserPushEnabled,
    required this.soundEnabled,
    required this.reminders,
  });

  final bool globalEnabled;
  final bool browserPushEnabled;
  final bool soundEnabled;
  final List<HabitReminder> reminders;
}

class SmartNotification {
  const SmartNotification({
    required this.id,
    required this.habitId,
    required this.habitNameAr,
    required this.habitNameEn,
    required this.habitType,
    required this.peakPeriod,
    required this.scheduledTime,
    required this.titleAr,
    required this.titleEn,
    required this.bodyAr,
    required this.bodyEn,
    required this.triggeredAt,
    required this.read,
    this.isUrgent,
    this.mutedInBedtime,
  });

  final String id;
  final String habitId;
  final String habitNameAr;
  final String habitNameEn;
  final String habitType;
  final String peakPeriod;
  final String scheduledTime;
  final String titleAr;
  final String titleEn;
  final String bodyAr;
  final String bodyEn;
  final String triggeredAt;
  final bool read;
  final bool? isUrgent;
  final bool? mutedInBedtime;

  String title(String languageCode) => languageCode == 'en' ? titleEn : titleAr;
  String body(String languageCode) => languageCode == 'en' ? bodyEn : bodyAr;

  SmartNotification copyWith({bool? read}) => SmartNotification(
        id: id,
        habitId: habitId,
        habitNameAr: habitNameAr,
        habitNameEn: habitNameEn,
        habitType: habitType,
        peakPeriod: peakPeriod,
        scheduledTime: scheduledTime,
        titleAr: titleAr,
        titleEn: titleEn,
        bodyAr: bodyAr,
        bodyEn: bodyEn,
        triggeredAt: triggeredAt,
        read: read ?? this.read,
        isUrgent: isUrgent,
        mutedInBedtime: mutedInBedtime,
      );
}

class DailyReflection {
  const DailyReflection({
    required this.id,
    required this.dateKey,
    required this.timestamp,
    required this.content,
    required this.bedtimeMood,
    this.sentimentScore,
  });

  final String id;
  final String dateKey;
  final String timestamp;
  final String content;
  final int bedtimeMood;
  final int? sentimentScore;
}

class FocusSessionRecord {
  const FocusSessionRecord({
    required this.dateKey,
    required this.minutes,
    required this.sessions,
  });

  final String dateKey;
  final int minutes;
  final int sessions;
}

class BedtimeSettings {
  const BedtimeSettings({
    required this.enabled,
    required this.startTime,
    required this.endTime,
    required this.muteNonEmergency,
    required this.warmTintEnabled,
    required this.manualOverride,
  });

  final bool enabled;
  final String startTime;
  final String endTime;
  final bool muteNonEmergency;
  final bool warmTintEnabled;
  final String manualOverride;
}

/// The whole persisted document for one account.
class AppState {
  const AppState({
    this.screen = 'dashboard',
    this.lang = 'ar',
    this.theme = 'light',
    this.userFirstName = '',
    this.userLastName = '',
    this.userName = '',
    this.userEmail = '',
    this.userGender = 'auto',
    this.userAvatar,
    this.userProfileText = '',
    this.habits = const <Habit>[],
    this.tasks = const <TaskItem>[],
    this.habitProofs = const <Map<String, dynamic>>[],
    this.insight = const AIInsight(
      riskPercent: 55,
      headlineAr: 'احتمال التراجع مرتفع نسبياً',
      headlineEn: 'Relapse risk is elevated',
      recommendationAr: 'ثبّت وقتاً ثابتاً للعادة يومياً.',
      recommendationEn: 'Anchor your habit to a fixed daily time.',
    ),
    this.messages = const <ChatMessage>[],
    this.notificationSettings = const NotificationSettings(
      globalEnabled: true,
      browserPushEnabled: false,
      soundEnabled: true,
      reminders: <HabitReminder>[],
    ),
    this.bedtimeSettings = const BedtimeSettings(
      enabled: false,
      startTime: '22:30',
      endTime: '06:30',
      muteNonEmergency: true,
      warmTintEnabled: true,
      manualOverride: 'auto',
    ),
    this.notifications = const <SmartNotification>[],
    this.triggeredKeys = const <String>[],
    this.snoozedUntil = const <String, int>{},
    this.joinedChallengeIds = const <String>[],
    this.reflections = const <DailyReflection>[],
    this.focusHistory = const <FocusSessionRecord>[],
    this.accountCreatedAt,
    this.coachProfileJson,
    this.learnedFacts = const <String>[],
    this.guideSeen = false,
  });

  final String screen;
  final String lang;
  final String theme;
  final String userFirstName;
  final String userLastName;
  final String userName;
  final String userEmail;
  final String userGender;
  final String? userAvatar;
  final String userProfileText;
  final List<Habit> habits;
  final List<TaskItem> tasks;
  final List<Map<String, dynamic>> habitProofs;
  final AIInsight insight;
  final List<ChatMessage> messages;
  final NotificationSettings notificationSettings;
  final BedtimeSettings bedtimeSettings;
  final List<SmartNotification> notifications;
  final List<String> triggeredKeys;
  final Map<String, int> snoozedUntil;
  final List<String> joinedChallengeIds;
  final List<DailyReflection> reflections;
  final List<FocusSessionRecord> focusHistory;
  final String? accountCreatedAt;
  final String? coachProfileJson;
  final List<String> learnedFacts;
  final bool guideSeen;

  List<Habit> get activeHabits =>
      habits.where((Habit h) => !h.archived).toList(growable: false);

  List<TaskItem> get pendingTasks =>
      tasks.where((TaskItem t) => !t.completed).toList(growable: false);

  int get totalStreakDays {
    int total = 0;
    for (final Habit h in activeHabits) {
      total += h.streakDays;
    }
    return total;
  }

  String get displayName {
    final String full = '$userFirstName $userLastName'.trim();
    if (full.isNotEmpty) return full;
    if (userName.trim().isNotEmpty) return userName.trim();
    if (userEmail.contains('@')) return userEmail.split('@').first;
    return '';
  }

  AppState copyWith({
    String? lang,
    String? theme,
    String? userFirstName,
    String? userLastName,
    String? userName,
    String? userEmail,
    String? userGender,
    String? userAvatar,
    bool clearAvatar = false,
    String? userProfileText,
    List<Habit>? habits,
    List<TaskItem>? tasks,
    List<Map<String, dynamic>>? habitProofs,
    AIInsight? insight,
    List<ChatMessage>? messages,
    List<SmartNotification>? notifications,
    List<DailyReflection>? reflections,
    List<FocusSessionRecord>? focusHistory,
    NotificationSettings? notificationSettings,
    BedtimeSettings? bedtimeSettings,
    String? coachProfileJson,
    List<String>? learnedFacts,
    bool? guideSeen,
  }) {
    return AppState(
      screen: screen,
      lang: lang ?? this.lang,
      theme: theme ?? this.theme,
      userFirstName: userFirstName ?? this.userFirstName,
      userLastName: userLastName ?? this.userLastName,
      userName: userName ?? this.userName,
      userEmail: userEmail ?? this.userEmail,
      userGender: userGender ?? this.userGender,
      userAvatar: clearAvatar ? null : (userAvatar ?? this.userAvatar),
      userProfileText: userProfileText ?? this.userProfileText,
      habits: habits ?? this.habits,
      tasks: tasks ?? this.tasks,
      habitProofs: habitProofs ?? this.habitProofs,
      insight: insight ?? this.insight,
      messages: messages ?? this.messages,
      notificationSettings: notificationSettings ?? this.notificationSettings,
      bedtimeSettings: bedtimeSettings ?? this.bedtimeSettings,
      notifications: notifications ?? this.notifications,
      triggeredKeys: triggeredKeys,
      snoozedUntil: snoozedUntil,
      joinedChallengeIds: joinedChallengeIds,
      reflections: reflections ?? this.reflections,
      focusHistory: focusHistory ?? this.focusHistory,
      accountCreatedAt: accountCreatedAt,
      coachProfileJson: coachProfileJson ?? this.coachProfileJson,
      learnedFacts: learnedFacts ?? this.learnedFacts,
      guideSeen: guideSeen ?? this.guideSeen,
    );
  }
}
