import 'package:equatable/equatable.dart';

enum Language { ar, en }
enum AppThemeMode { light, dark }
enum HabitType { quit, build }
enum HabitCategory { health, productivity, mind, social }
enum CheckInOutcome { succeeded, overcame, relapsed }
enum PeakPeriod { morning, afternoon, evening, night }
enum ProofStatus { pending, verified, rejected }
enum BedtimeOverride { auto, forceOn, forceOff }
enum TrophyId {
  earlyBird,
  streak7,
  streak21,
  urgeConqueror,
  allRounder,
  streak100,
}

class HabitCheckIn extends Equatable {
  final String id;
  final CheckInOutcome outcome;
  final int mood;
  final int craving;
  final String? note;
  final String timestamp;
  final String? dateKey;
  final int? loggedHour;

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

  HabitCheckIn copyWith({
    String? id,
    CheckInOutcome? outcome,
    int? mood,
    int? craving,
    String? note,
    String? timestamp,
    String? dateKey,
    int? loggedHour,
  }) =>
      HabitCheckIn(
        id: id ?? this.id,
        outcome: outcome ?? this.outcome,
        mood: mood ?? this.mood,
        craving: craving ?? this.craving,
        note: note ?? this.note,
        timestamp: timestamp ?? this.timestamp,
        dateKey: dateKey ?? this.dateKey,
        loggedHour: loggedHour ?? this.loggedHour,
      );

  @override
  List<Object?> get props => [id, outcome, mood, craving, note, timestamp, dateKey, loggedHour];
}

class Habit extends Equatable {
  final String id;
  final String nameAr;
  final String nameEn;
  final HabitType type;
  final HabitCategory category;
  final int streakDays;
  final int goalDays;
  final String unitAr;
  final String unitEn;
  final String? motivationWhy;
  final bool archived;
  final String? archivedAt;
  final List<HabitCheckIn> checkIns;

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
    this.checkIns = const [],
  });

  String name(Language lang) => lang == Language.ar ? nameAr : nameEn;

  Habit copyWith({
    String? id,
    String? nameAr,
    String? nameEn,
    HabitType? type,
    HabitCategory? category,
    int? streakDays,
    int? goalDays,
    String? unitAr,
    String? unitEn,
    String? motivationWhy,
    bool? archived,
    String? archivedAt,
    List<HabitCheckIn>? checkIns,
  }) =>
      Habit(
        id: id ?? this.id,
        nameAr: nameAr ?? this.nameAr,
        nameEn: nameEn ?? this.nameEn,
        type: type ?? this.type,
        category: category ?? this.category,
        streakDays: streakDays ?? this.streakDays,
        goalDays: goalDays ?? this.goalDays,
        unitAr: unitAr ?? this.unitAr,
        unitEn: unitEn ?? this.unitEn,
        motivationWhy: motivationWhy ?? this.motivationWhy,
        archived: archived ?? this.archived,
        archivedAt: archivedAt ?? this.archivedAt,
        checkIns: checkIns ?? this.checkIns,
      );

  @override
  List<Object?> get props => [id, nameAr, nameEn, type, category, streakDays, goalDays, unitAr, unitEn, motivationWhy, archived, archivedAt, checkIns];
}

class SubTaskItem extends Equatable {
  final String id;
  final String title;
  final bool completed;

  const SubTaskItem({required this.id, required this.title, this.completed = false});

  SubTaskItem copyWith({String? id, String? title, bool? completed}) =>
      SubTaskItem(id: id ?? this.id, title: title ?? this.title, completed: completed ?? this.completed);

  @override
  List<Object?> get props => [id, title, completed];
}

class TaskItem extends Equatable {
  final String id;
  final String titleAr;
  final String titleEn;
  final int durationMinutes;
  final String? scheduledTime;
  final bool completed;
  final String category;
  final List<SubTaskItem> subTasks;

  const TaskItem({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.durationMinutes,
    this.scheduledTime,
    this.completed = false,
    required this.category,
    this.subTasks = const [],
  });

  String title(Language lang) => lang == Language.ar ? titleAr : titleEn;

  TaskItem copyWith({
    String? id,
    String? titleAr,
    String? titleEn,
    int? durationMinutes,
    String? scheduledTime,
    bool? completed,
    String? category,
    List<SubTaskItem>? subTasks,
  }) =>
      TaskItem(
        id: id ?? this.id,
        titleAr: titleAr ?? this.titleAr,
        titleEn: titleEn ?? this.titleEn,
        durationMinutes: durationMinutes ?? this.durationMinutes,
        scheduledTime: scheduledTime ?? this.scheduledTime,
        completed: completed ?? this.completed,
        category: category ?? this.category,
        subTasks: subTasks ?? this.subTasks,
      );

  @override
  List<Object?> get props => [id, titleAr, titleEn, durationMinutes, scheduledTime, completed, category, subTasks];
}

class ChatMessage extends Equatable {
  final String id;
  final String role; // 'assistant' | 'user'
  final String content;
  final String timestamp;

  const ChatMessage({required this.id, required this.role, required this.content, required this.timestamp});

  @override
  List<Object?> get props => [id, role, content, timestamp];
}

class AIInsight extends Equatable {
  final int riskPercent;
  final String headlineAr;
  final String headlineEn;
  final String recommendationAr;
  final String recommendationEn;

  const AIInsight({
    required this.riskPercent,
    required this.headlineAr,
    required this.headlineEn,
    required this.recommendationAr,
    required this.recommendationEn,
  });

  @override
  List<Object?> get props => [riskPercent, headlineAr, headlineEn, recommendationAr, recommendationEn];
}

class HabitReminder extends Equatable {
  final String habitId;
  final bool enabled;
  final PeakPeriod peakPeriod;
  final String time;
  final bool smartAdaptive;

  const HabitReminder({
    required this.habitId,
    this.enabled = true,
    required this.peakPeriod,
    required this.time,
    this.smartAdaptive = false,
  });

  @override
  List<Object?> get props => [habitId, enabled, peakPeriod, time, smartAdaptive];
}

class NotificationSettings extends Equatable {
  final bool globalEnabled;
  final bool browserPushEnabled;
  final bool soundEnabled;
  final List<HabitReminder> reminders;

  const NotificationSettings({
    this.globalEnabled = true,
    this.browserPushEnabled = false,
    this.soundEnabled = true,
    this.reminders = const [],
  });

  @override
  List<Object?> get props => [globalEnabled, browserPushEnabled, soundEnabled, reminders];
}

class SmartNotification extends Equatable {
  final String id;
  final String habitId;
  final String habitNameAr;
  final String habitNameEn;
  final HabitType habitType;
  final PeakPeriod peakPeriod;
  final String scheduledTime;
  final String titleAr;
  final String titleEn;
  final String bodyAr;
  final String bodyEn;
  final String triggeredAt;
  final bool read;
  final bool isUrgent;
  final bool mutedInBedtime;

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
    this.read = false,
    this.isUrgent = false,
    this.mutedInBedtime = false,
  });

  @override
  List<Object?> get props => [id, habitId, habitNameAr, habitNameEn, habitType, peakPeriod, scheduledTime, titleAr, titleEn, bodyAr, bodyEn, triggeredAt, read, isUrgent, mutedInBedtime];

  SmartNotification copyWith({bool? read, bool? isUrgent, bool? mutedInBedtime}) => SmartNotification(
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
        isUrgent: isUrgent ?? this.isUrgent,
        mutedInBedtime: mutedInBedtime ?? this.mutedInBedtime,
      );
}

class BedtimeSettings extends Equatable {
  final bool enabled;
  final String startTime;
  final String endTime;
  final bool muteNonEmergency;
  final bool warmTintEnabled;
  final BedtimeOverride manualOverride;

  const BedtimeSettings({
    this.enabled = true,
    this.startTime = '22:30',
    this.endTime = '06:30',
    this.muteNonEmergency = false,
    this.warmTintEnabled = true,
    this.manualOverride = BedtimeOverride.auto,
  });

  @override
  List<Object?> get props => [enabled, startTime, endTime, muteNonEmergency, warmTintEnabled, manualOverride];
}

class HabitProofRecord extends Equatable {
  final String habitId;
  final bool selected;
  final ProofStatus status;
  final String? imageDataUrl;
  final double? aiConfidence;
  final String? aiFeedback;
  final List<String>? detectedItems;
  final String? verifiedAt;

  const HabitProofRecord({
    required this.habitId,
    this.selected = false,
    this.status = ProofStatus.pending,
    this.imageDataUrl,
    this.aiConfidence,
    this.aiFeedback,
    this.detectedItems,
    this.verifiedAt,
  });

  HabitProofRecord copyWith({
    String? habitId,
    bool? selected,
    ProofStatus? status,
    String? imageDataUrl,
    double? aiConfidence,
    String? aiFeedback,
    List<String>? detectedItems,
    String? verifiedAt,
  }) =>
      HabitProofRecord(
        habitId: habitId ?? this.habitId,
        selected: selected ?? this.selected,
        status: status ?? this.status,
        imageDataUrl: imageDataUrl ?? this.imageDataUrl,
        aiConfidence: aiConfidence ?? this.aiConfidence,
        aiFeedback: aiFeedback ?? this.aiFeedback,
        detectedItems: detectedItems ?? this.detectedItems,
        verifiedAt: verifiedAt ?? this.verifiedAt,
      );

  @override
  List<Object?> get props => [habitId, selected, status, imageDataUrl, aiConfidence, aiFeedback, detectedItems, verifiedAt];
}

class DailyReflection extends Equatable {
  final String id;
  final String dateKey;
  final String timestamp;
  final String content;
  final int bedtimeMood;
  final int? sentimentScore;

  const DailyReflection({
    required this.id,
    required this.dateKey,
    required this.timestamp,
    required this.content,
    required this.bedtimeMood,
    this.sentimentScore,
  });

  @override
  List<Object?> get props => [id, dateKey, timestamp, content, bedtimeMood, sentimentScore];
}

class FocusSessionRecord extends Equatable {
  final String dateKey;
  final int minutes;
  final int sessions;

  const FocusSessionRecord({required this.dateKey, required this.minutes, required this.sessions});

  @override
  List<Object?> get props => [dateKey, minutes, sessions];
}

class TrophyStatus extends Equatable {
  final TrophyId id;
  final String accent;
  final bool unlocked;
  final int currentValue;
  final int targetValue;
  final double progressPercent;
  final String unitType;
  final String titleAr;
  final String titleEn;
  final String descriptionAr;
  final String descriptionEn;
  final String? unlockContextAr;
  final String? unlockContextEn;

  const TrophyStatus({
    required this.id,
    required this.accent,
    required this.unlocked,
    required this.currentValue,
    required this.targetValue,
    required this.progressPercent,
    required this.unitType,
    required this.titleAr,
    required this.titleEn,
    required this.descriptionAr,
    required this.descriptionEn,
    this.unlockContextAr,
    this.unlockContextEn,
  });

  @override
  List<Object?> get props => [id, accent, unlocked, currentValue, targetValue, progressPercent, unitType, titleAr, titleEn, descriptionAr, descriptionEn, unlockContextAr, unlockContextEn];
}

// Persisted app state aggregate
class PersistedState {
  final String screen;
  final Language lang;
  final AppThemeMode theme;
  final String userFirstName;
  final String userLastName;
  final String userName;
  final String userEmail;
  final String? userAvatar;
  final String userProfileText;
  final List<Habit> habits;
  final List<TaskItem> tasks;
  final List<HabitProofRecord> habitProofs;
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
  final bool guideSeen;

  const PersistedState({
    required this.screen,
    required this.lang,
    required this.theme,
    required this.userFirstName,
    required this.userLastName,
    required this.userName,
    required this.userEmail,
    this.userAvatar,
    required this.userProfileText,
    required this.habits,
    required this.tasks,
    required this.habitProofs,
    required this.insight,
    required this.messages,
    required this.notificationSettings,
    required this.bedtimeSettings,
    required this.notifications,
    required this.triggeredKeys,
    required this.snoozedUntil,
    required this.joinedChallengeIds,
    required this.reflections,
    required this.focusHistory,
    this.guideSeen = false,
  });
}