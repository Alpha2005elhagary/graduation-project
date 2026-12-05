import 'dart:convert';
import 'package:flutter/foundation.dart';

import '../../domain/entities/entities.dart';
import '../../core/constants/app_constants.dart';

/// Data-layer models with JSON (de)serialization (SOLID: data concerns isolated).
class HabitCheckInModel extends HabitCheckIn {
  const HabitCheckInModel({
    required super.id,
    required super.outcome,
    required super.mood,
    required super.craving,
    super.note,
    required super.timestamp,
    super.dateKey,
    super.loggedHour,
  });

  factory HabitCheckInModel.fromJson(Map<String, dynamic> json) => HabitCheckInModel(
        id: json['id'] as String,
        outcome: _outcomeFrom(_str(json['outcome'])),
        mood: (json['mood'] as num?)?.toInt() ?? 0,
        craving: (json['craving'] as num?)?.toInt() ?? 0,
        note: _str(json['note']),
        timestamp: _str(json['timestamp']) ?? '',
        dateKey: _str(json['dateKey']),
        loggedHour: (json['loggedHour'] as num?)?.toInt(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'outcome': outcome.name,
        'mood': mood,
        'craving': craving,
        'note': note,
        'timestamp': timestamp,
        'dateKey': dateKey,
        'loggedHour': loggedHour,
      };

  static CheckInOutcome _outcomeFrom(String? v) {
    switch (v) {
      case 'overcame':
        return CheckInOutcome.overcame;
      case 'relapsed':
        return CheckInOutcome.relapsed;
      default:
        return CheckInOutcome.succeeded;
    }
  }
}

class HabitModel extends Habit {
  const HabitModel({
    required super.id,
    required super.nameAr,
    required super.nameEn,
    required super.type,
    required super.category,
    required super.streakDays,
    required super.goalDays,
    required super.unitAr,
    required super.unitEn,
    super.motivationWhy,
    super.archived = false,
    super.archivedAt,
    super.checkIns = const [],
  });

  factory HabitModel.fromJson(Map<String, dynamic> json) => HabitModel(
        id: json['id'] as String,
        nameAr: _str(json['nameAr']) ?? '',
        nameEn: _str(json['nameEn']) ?? '',
        type: (_str(json['type'])) == 'quit' ? HabitType.quit : HabitType.build,
        category: _catFrom(_str(json['category'])),
        streakDays: (json['streakDays'] as num?)?.toInt() ?? 0,
        goalDays: (json['goalDays'] as num?)?.toInt() ?? 0,
        unitAr: _str(json['unitAr']) ?? 'أيام',
        unitEn: _str(json['unitEn']) ?? 'days',
        motivationWhy: _str(json['motivationWhy']),
        archived: json['archived'] == true,
        archivedAt: _str(json['archivedAt']),
        checkIns: (json['checkIns'] as List?)
                ?.map((e) => HabitCheckInModel.fromJson(e as Map<String, dynamic>))
                .toList() ??
            const [],
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'nameAr': nameAr,
        'nameEn': nameEn,
        'type': type == HabitType.quit ? 'quit' : 'build',
        'category': category.name,
        'streakDays': streakDays,
        'goalDays': goalDays,
        'unitAr': unitAr,
        'unitEn': unitEn,
        'motivationWhy': motivationWhy,
        'archived': archived,
        'archivedAt': archivedAt,
        'checkIns': checkIns.map((c) => HabitCheckInModel(
              id: c.id,
              outcome: c.outcome,
              mood: c.mood,
              craving: c.craving,
              note: c.note,
              timestamp: c.timestamp,
              dateKey: c.dateKey,
              loggedHour: c.loggedHour,
            ).toJson()).toList(),
      };

  static HabitCategory _catFrom(String? v) {
    switch (v) {
      case 'productivity':
        return HabitCategory.productivity;
      case 'mind':
        return HabitCategory.mind;
      case 'social':
        return HabitCategory.social;
      default:
        return HabitCategory.health;
    }
  }
}

class SubTaskModel extends SubTaskItem {
  const SubTaskModel({required super.id, required super.title, super.completed = false});

  factory SubTaskModel.fromJson(Map<String, dynamic> json) => SubTaskModel(
        id: json['id'] as String,
        title: _str(json['title']) ?? '',
        completed: json['completed'] == true,
      );

  Map<String, dynamic> toJson() => {'id': id, 'title': title, 'completed': completed};
}

class TaskModel extends TaskItem {
  const TaskModel({
    required super.id,
    required super.titleAr,
    required super.titleEn,
    required super.durationMinutes,
    super.scheduledTime,
    super.completed = false,
    required super.category,
    super.subTasks = const [],
  });

  factory TaskModel.fromJson(Map<String, dynamic> json) => TaskModel(
        id: json['id'] as String,
        titleAr: _str(json['titleAr']) ?? '',
        titleEn: _str(json['titleEn']) ?? '',
        durationMinutes: (json['durationMinutes'] as num?)?.toInt() ?? 25,
        scheduledTime: _str(json['scheduledTime']),
        completed: json['completed'] == true,
        category: _str(json['category']) ?? 'work',
        subTasks: (json['subTasks'] as List?)
                ?.map((e) => SubTaskModel.fromJson(e as Map<String, dynamic>))
                .toList() ??
            const [],
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'titleAr': titleAr,
        'titleEn': titleEn,
        'durationMinutes': durationMinutes,
        'scheduledTime': scheduledTime,
        'completed': completed,
        'category': category,
        'subTasks': subTasks.map((s) => SubTaskModel(id: s.id, title: s.title, completed: s.completed).toJson()).toList(),
      };
}

class ChatMessageModel extends ChatMessage {
  const ChatMessageModel({required super.id, required super.role, required super.content, required super.timestamp});

  factory ChatMessageModel.fromJson(Map<String, dynamic> json) => ChatMessageModel(
        id: json['id'] as String,
        role: _str(json['role']) ?? 'assistant',
        content: _str(json['content']) ?? '',
        timestamp: _str(json['timestamp']) ?? '',
      );

  Map<String, dynamic> toJson() => {'id': id, 'role': role, 'content': content, 'timestamp': timestamp};
}

class AIInsightModel extends AIInsight {
  const AIInsightModel({
    required super.riskPercent,
    required super.headlineAr,
    required super.headlineEn,
    required super.recommendationAr,
    required super.recommendationEn,
  });

  factory AIInsightModel.fromJson(Map<String, dynamic> json) => AIInsightModel(
        riskPercent: (json['riskPercent'] as num?)?.toInt() ?? 0,
        headlineAr: _str(json['headlineAr']) ?? '',
        headlineEn: _str(json['headlineEn']) ?? '',
        recommendationAr: _str(json['recommendationAr']) ?? '',
        recommendationEn: _str(json['recommendationEn']) ?? '',
      );

  Map<String, dynamic> toJson() => {
        'riskPercent': riskPercent,
        'headlineAr': headlineAr,
        'headlineEn': headlineEn,
        'recommendationAr': recommendationAr,
        'recommendationEn': recommendationEn,
      };
}

class HabitReminderModel extends HabitReminder {
  const HabitReminderModel({
    required super.habitId,
    super.enabled = true,
    required super.peakPeriod,
    required super.time,
    super.smartAdaptive = false,
  });

  factory HabitReminderModel.fromJson(Map<String, dynamic> json) => HabitReminderModel(
        habitId: json['habitId'] as String,
        enabled: json['enabled'] != false,
        peakPeriod: _peakFrom(_str(json['peakPeriod'])),
        time: _str(json['time']) ?? '20:00',
        smartAdaptive: json['smartAdaptive'] == true,
      );

  Map<String, dynamic> toJson() => {
        'habitId': habitId,
        'enabled': enabled,
        'peakPeriod': peakPeriod.name,
        'time': time,
        'smartAdaptive': smartAdaptive,
      };

  static PeakPeriod _peakFrom(String? v) {
    switch (v) {
      case 'morning':
        return PeakPeriod.morning;
      case 'afternoon':
        return PeakPeriod.afternoon;
      case 'night':
        return PeakPeriod.night;
      default:
        return PeakPeriod.evening;
    }
  }
}

class NotificationSettingsModel extends NotificationSettings {
  const NotificationSettingsModel({
    super.globalEnabled = true,
    super.browserPushEnabled = false,
    super.soundEnabled = true,
    super.reminders = const [],
  });

  factory NotificationSettingsModel.fromJson(Map<String, dynamic> json) => NotificationSettingsModel(
        globalEnabled: json['globalEnabled'] != false,
        browserPushEnabled: json['browserPushEnabled'] == true,
        soundEnabled: json['soundEnabled'] != false,
        reminders: (json['reminders'] as List?)
                ?.map((e) => HabitReminderModel.fromJson(e as Map<String, dynamic>))
                .toList() ??
            const [],
      );

  Map<String, dynamic> toJson() => {
        'globalEnabled': globalEnabled,
        'browserPushEnabled': browserPushEnabled,
        'soundEnabled': soundEnabled,
        'reminders': reminders.map((r) => HabitReminderModel(
              habitId: r.habitId,
              enabled: r.enabled,
              peakPeriod: r.peakPeriod,
              time: r.time,
              smartAdaptive: r.smartAdaptive,
            ).toJson()).toList(),
      };
}

class SmartNotificationModel extends SmartNotification {
  const SmartNotificationModel({
    required super.id,
    required super.habitId,
    required super.habitNameAr,
    required super.habitNameEn,
    required super.habitType,
    required super.peakPeriod,
    required super.scheduledTime,
    required super.titleAr,
    required super.titleEn,
    required super.bodyAr,
    required super.bodyEn,
    required super.triggeredAt,
    super.read = false,
    super.isUrgent = false,
    super.mutedInBedtime = false,
  });

  factory SmartNotificationModel.fromJson(Map<String, dynamic> json) => SmartNotificationModel(
        id: json['id'] as String,
        habitId: json['habitId'] as String,
        habitNameAr: _str(json['habitNameAr']) ?? '',
        habitNameEn: _str(json['habitNameEn']) ?? '',
        habitType: (_str(json['habitType'])) == 'quit' ? HabitType.quit : HabitType.build,
        peakPeriod: _peak(_str(json['peakPeriod'])),
        scheduledTime: _str(json['scheduledTime']) ?? '',
        titleAr: _str(json['titleAr']) ?? '',
        titleEn: _str(json['titleEn']) ?? '',
        bodyAr: _str(json['bodyAr']) ?? '',
        bodyEn: _str(json['bodyEn']) ?? '',
        triggeredAt: _str(json['triggeredAt']) ?? '',
        read: json['read'] == true,
        isUrgent: json['isUrgent'] == true,
        mutedInBedtime: json['mutedInBedtime'] == true,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'habitId': habitId,
        'habitNameAr': habitNameAr,
        'habitNameEn': habitNameEn,
        'habitType': habitType == HabitType.quit ? 'quit' : 'build',
        'peakPeriod': peakPeriod.name,
        'scheduledTime': scheduledTime,
        'titleAr': titleAr,
        'titleEn': titleEn,
        'bodyAr': bodyAr,
        'bodyEn': bodyEn,
        'triggeredAt': triggeredAt,
        'read': read,
        'isUrgent': isUrgent,
        'mutedInBedtime': mutedInBedtime,
      };

  static PeakPeriod _peak(String? v) {
    switch (v) {
      case 'morning':
        return PeakPeriod.morning;
      case 'afternoon':
        return PeakPeriod.afternoon;
      case 'night':
        return PeakPeriod.night;
      default:
        return PeakPeriod.evening;
    }
  }
}

class BedtimeSettingsModel extends BedtimeSettings {
  const BedtimeSettingsModel({
    super.enabled = true,
    super.startTime = '22:30',
    super.endTime = '06:30',
    super.muteNonEmergency = false,
    super.warmTintEnabled = true,
    super.manualOverride = BedtimeOverride.auto,
  });

  factory BedtimeSettingsModel.fromJson(Map<String, dynamic> json) => BedtimeSettingsModel(
        enabled: json['enabled'] != false,
        startTime: _str(json['startTime']) ?? '22:30',
        endTime: _str(json['endTime']) ?? '06:30',
        muteNonEmergency: json['muteNonEmergency'] == true,
        warmTintEnabled: json['warmTintEnabled'] != false,
        manualOverride: _overrideFrom(_str(json['manualOverride'])),
      );

  Map<String, dynamic> toJson() => {
        'enabled': enabled,
        'startTime': startTime,
        'endTime': endTime,
        'muteNonEmergency': muteNonEmergency,
        'warmTintEnabled': warmTintEnabled,
        'manualOverride': manualOverride.name,
      };

  static BedtimeOverride _overrideFrom(String? v) {
    switch (v) {
      case 'forceOn':
        return BedtimeOverride.forceOn;
      case 'forceOff':
        return BedtimeOverride.forceOff;
      default:
        return BedtimeOverride.auto;
    }
  }
}

class HabitProofModel extends HabitProofRecord {
  const HabitProofModel({
    required super.habitId,
    super.selected = false,
    super.status = ProofStatus.pending,
    super.imageDataUrl,
    super.aiConfidence,
    super.aiFeedback,
    super.detectedItems,
    super.verifiedAt,
  });

  factory HabitProofModel.fromJson(Map<String, dynamic> json) => HabitProofModel(
        habitId: json['habitId'] as String,
        selected: json['selected'] == true,
        status: _statusFrom(_str(json['status'])),
        imageDataUrl: _str(json['imageDataUrl']),
        aiConfidence: (json['aiConfidence'] as num?)?.toDouble(),
        aiFeedback: _str(json['aiFeedback']),
        detectedItems: (json['detectedItems'] as List?)?.cast<String>(),
        verifiedAt: _str(json['verifiedAt']),
      );

  Map<String, dynamic> toJson() => {
        'habitId': habitId,
        'selected': selected,
        'status': status.name,
        'imageDataUrl': imageDataUrl,
        'aiConfidence': aiConfidence,
        'aiFeedback': aiFeedback,
        'detectedItems': detectedItems,
        'verifiedAt': verifiedAt,
      };

  static ProofStatus _statusFrom(String? v) {
    switch (v) {
      case 'verified':
        return ProofStatus.verified;
      case 'rejected':
        return ProofStatus.rejected;
      default:
        return ProofStatus.pending;
    }
  }
}

class DailyReflectionModel extends DailyReflection {
  const DailyReflectionModel({
    required super.id,
    required super.dateKey,
    required super.timestamp,
    required super.content,
    required super.bedtimeMood,
    super.sentimentScore,
  });

  factory DailyReflectionModel.fromJson(Map<String, dynamic> json) => DailyReflectionModel(
        id: json['id'] as String,
        dateKey: _str(json['dateKey']) ?? '',
        timestamp: _str(json['timestamp']) ?? '',
        content: _str(json['content']) ?? '',
        bedtimeMood: (json['bedtimeMood'] as num?)?.toInt() ?? 5,
        sentimentScore: (json['sentimentScore'] as num?)?.toInt(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'dateKey': dateKey,
        'timestamp': timestamp,
        'content': content,
        'bedtimeMood': bedtimeMood,
        'sentimentScore': sentimentScore,
      };
}

class FocusSessionModel extends FocusSessionRecord {
  const FocusSessionModel({required super.dateKey, required super.minutes, required super.sessions});

  factory FocusSessionModel.fromJson(Map<String, dynamic> json) => FocusSessionModel(
        dateKey: json['dateKey'] as String,
        minutes: (json['minutes'] as num?)?.toInt() ?? 0,
        sessions: (json['sessions'] as num?)?.toInt() ?? 0,
      );

  Map<String, dynamic> toJson() => {'dateKey': dateKey, 'minutes': minutes, 'sessions': sessions};
}

/// Top-level persisted state model.
String? _str(dynamic v) => v is String ? v : null;

class PersistedStateModel {
  final PersistedState state;

  const PersistedStateModel(this.state);

  factory PersistedStateModel.fromJson(Map<String, dynamic> json) {
    final langStr = _str(json['lang']) ?? 'ar';
    final themeStr = _str(json['theme']) ?? 'light';
    return PersistedStateModel(PersistedState(
      screen: _str(json['screen']) ?? 'welcome',
      lang: langStr == 'en' ? Language.en : Language.ar,
      theme: themeStr == 'dark' ? AppThemeMode.dark : AppThemeMode.light,
      userFirstName: _str(json['userFirstName']) ?? AppConstants.defaultFirstName,
      userLastName: _str(json['userLastName']) ?? '',
      userName: _str(json['userName']) ?? AppConstants.defaultFirstName,
      userEmail: _str(json['userEmail']) ?? AppConstants.defaultEmail,
      userAvatar: _str(json['userAvatar']),
      userProfileText: _str(json['userProfileText']) ?? '',
      habits: (json['habits'] as List?)
              ?.map((e) => HabitModel.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const [],
      tasks: (json['tasks'] as List?)
              ?.map((e) => TaskModel.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const [],
      habitProofs: (json['habitProofs'] as List?)
              ?.map((e) => HabitProofModel.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const [],
      insight: json['insight'] != null
          ? AIInsightModel.fromJson(json['insight'] as Map<String, dynamic>)
          : const AIInsightModel(
              riskPercent: 78,
              headlineAr: 'خطر الانتكاس مرتفع الليلة (78%)',
              headlineEn: 'High relapse risk tonight (78%)',
              recommendationAr: '',
              recommendationEn: '',
            ),
      messages: (json['messages'] as List?)
              ?.map((e) => ChatMessageModel.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const [],
      notificationSettings: json['notificationSettings'] != null
          ? NotificationSettingsModel.fromJson(json['notificationSettings'] as Map<String, dynamic>)
          : const NotificationSettingsModel(),
      bedtimeSettings: json['bedtimeSettings'] != null
          ? BedtimeSettingsModel.fromJson(json['bedtimeSettings'] as Map<String, dynamic>)
          : const BedtimeSettingsModel(),
      notifications: (json['notifications'] as List?)
              ?.map((e) => SmartNotificationModel.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const [],
      triggeredKeys: (json['triggeredKeys'] as List?)?.cast<String>() ?? const [],
      snoozedUntil: (json['snoozedUntil'] as Map?)?.map((k, v) => MapEntry(k as String, (v as num).toInt())) ?? const {},
      joinedChallengeIds: (json['joinedChallengeIds'] as List?)?.cast<String>() ?? const ['ch-smoke-free'],
      reflections: (json['reflections'] as List?)
              ?.map((e) => DailyReflectionModel.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const [],
      focusHistory: (json['focusHistory'] as List?)
              ?.map((e) => FocusSessionModel.fromJson(e as Map<String, dynamic>))
              .toList() ??
          const [],
      guideSeen: json['guideSeen'] == true,
    ));
  }

  Map<String, dynamic> toJson() {
    final s = state;
    return {
      'screen': s.screen,
      'lang': s.lang == Language.en ? 'en' : 'ar',
      'theme': s.theme == AppThemeMode.dark ? 'dark' : 'light',
      'userFirstName': s.userFirstName,
      'userLastName': s.userLastName,
      'userName': s.userName,
      'userEmail': s.userEmail,
      'userAvatar': s.userAvatar,
      'userProfileText': s.userProfileText,
      'habits': s.habits.map((h) => HabitModel(
            id: h.id,
            nameAr: h.nameAr,
            nameEn: h.nameEn,
            type: h.type,
            category: h.category,
            streakDays: h.streakDays,
            goalDays: h.goalDays,
            unitAr: h.unitAr,
            unitEn: h.unitEn,
            motivationWhy: h.motivationWhy,
            archived: h.archived,
            archivedAt: h.archivedAt,
            checkIns: h.checkIns,
          ).toJson()).toList(),
      'tasks': s.tasks.map((t) => TaskModel(
            id: t.id,
            titleAr: t.titleAr,
            titleEn: t.titleEn,
            durationMinutes: t.durationMinutes,
            scheduledTime: t.scheduledTime,
            completed: t.completed,
            category: t.category,
            subTasks: t.subTasks,
          ).toJson()).toList(),
      'habitProofs': s.habitProofs.map((p) => HabitProofModel(
            habitId: p.habitId,
            selected: p.selected,
            status: p.status,
            imageDataUrl: p.imageDataUrl,
            aiConfidence: p.aiConfidence,
            aiFeedback: p.aiFeedback,
            detectedItems: p.detectedItems,
            verifiedAt: p.verifiedAt,
          ).toJson()).toList(),
      'insight': AIInsightModel(
        riskPercent: s.insight.riskPercent,
        headlineAr: s.insight.headlineAr,
        headlineEn: s.insight.headlineEn,
        recommendationAr: s.insight.recommendationAr,
        recommendationEn: s.insight.recommendationEn,
      ).toJson(),
      'messages': s.messages.map((m) => ChatMessageModel(id: m.id, role: m.role, content: m.content, timestamp: m.timestamp).toJson()).toList(),
      'notificationSettings': NotificationSettingsModel(
        globalEnabled: s.notificationSettings.globalEnabled,
        browserPushEnabled: s.notificationSettings.browserPushEnabled,
        soundEnabled: s.notificationSettings.soundEnabled,
        reminders: s.notificationSettings.reminders,
      ).toJson(),
      'bedtimeSettings': BedtimeSettingsModel(
        enabled: s.bedtimeSettings.enabled,
        startTime: s.bedtimeSettings.startTime,
        endTime: s.bedtimeSettings.endTime,
        muteNonEmergency: s.bedtimeSettings.muteNonEmergency,
        warmTintEnabled: s.bedtimeSettings.warmTintEnabled,
        manualOverride: s.bedtimeSettings.manualOverride,
      ).toJson(),
      'notifications': s.notifications.map((n) => SmartNotificationModel(
            id: n.id,
            habitId: n.habitId,
            habitNameAr: n.habitNameAr,
            habitNameEn: n.habitNameEn,
            habitType: n.habitType,
            peakPeriod: n.peakPeriod,
            scheduledTime: n.scheduledTime,
            titleAr: n.titleAr,
            titleEn: n.titleEn,
            bodyAr: n.bodyAr,
            bodyEn: n.bodyEn,
            triggeredAt: n.triggeredAt,
            read: n.read,
            isUrgent: n.isUrgent,
            mutedInBedtime: n.mutedInBedtime,
          ).toJson()).toList(),
      'triggeredKeys': s.triggeredKeys,
      'snoozedUntil': s.snoozedUntil,
      'joinedChallengeIds': s.joinedChallengeIds,
      'reflections': s.reflections.map((r) => DailyReflectionModel(
            id: r.id,
            dateKey: r.dateKey,
            timestamp: r.timestamp,
            content: r.content,
            bedtimeMood: r.bedtimeMood,
            sentimentScore: r.sentimentScore,
          ).toJson()).toList(),
      'focusHistory': s.focusHistory.map((f) => FocusSessionModel(dateKey: f.dateKey, minutes: f.minutes, sessions: f.sessions).toJson()).toList(),
      'guideSeen': s.guideSeen,
    };
  }

  String encode() => jsonEncode(toJson());
  static PersistedStateModel? decode(String raw) {
    try {
      return PersistedStateModel.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (e) {
      debugPrint('decode error: $e');
      return null;
    }
  }
}