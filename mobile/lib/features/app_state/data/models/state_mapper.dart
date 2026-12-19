import 'dart:convert';

import '../../domain/entities/app_state.dart';

/// Converts the `/api/state` JSON document to and from the domain entities.
class StateMapper {
  const StateMapper._();

  static int _int(dynamic value, [int fallback = 0]) {
    if (value is int) return value;
    if (value is num) return value.toInt();
    if (value is String) return int.tryParse(value) ?? fallback;
    return fallback;
  }

  static String _str(dynamic value, [String fallback = '']) =>
      value is String ? value : fallback;

  static bool _bool(dynamic value, [bool fallback = false]) =>
      value is bool ? value : fallback;

  static List<String> _stringList(dynamic value) {
    if (value is String) {
      try {
        final dynamic parsed = jsonDecode(value);
        if (parsed is List) {
          return parsed.whereType<String>().toList(growable: false);
        }
      } catch (_) {
        // Not JSON — treat as empty.
      }
      return const <String>[];
    }
    if (value is List) {
      return value.whereType<String>().toList(growable: false);
    }
    return const <String>[];
  }

  static AppState fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic> insightJson =
        (json['insight'] as Map<String, dynamic>?) ?? <String, dynamic>{};
    final Map<String, dynamic> settingsJson =
        (json['notificationSettings'] as Map<String, dynamic>?) ?? <String, dynamic>{};
    final Map<String, dynamic> bedtimeJson =
        (json['bedtimeSettings'] as Map<String, dynamic>?) ?? <String, dynamic>{};

    return AppState(
      screen: _str(json['screen'], 'dashboard'),
      lang: _str(json['lang'], 'ar'),
      theme: _str(json['theme'], 'light'),
      userFirstName: _str(json['userFirstName']),
      userLastName: _str(json['userLastName']),
      userName: _str(json['userName']),
      userEmail: _str(json['userEmail']),
      userGender: _str(json['userGender'], 'auto'),
      userAvatar: json['userAvatar'] as String?,
      userProfileText: _str(json['userProfileText']),
      habits: ((json['habits'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(_habitFromJson)
          .toList(growable: false),
      tasks: ((json['tasks'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(_taskFromJson)
          .toList(growable: false),
      habitProofs: ((json['habitProofs'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map((Map<String, dynamic> e) => Map<String, dynamic>.from(e))
          .toList(growable: false),
      insight: AIInsight(
        riskPercent: _int(insightJson['riskPercent'], 55),
        headlineAr: _str(insightJson['headlineAr']),
        headlineEn: _str(insightJson['headlineEn']),
        recommendationAr: _str(insightJson['recommendationAr']),
        recommendationEn: _str(insightJson['recommendationEn']),
      ),
      messages: ((json['messages'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map((Map<String, dynamic> m) => ChatMessage(
                id: _str(m['id']),
                role: _str(m['role'], 'assistant'),
                content: _str(m['content']),
                timestamp: _str(m['timestamp']),
              ))
          .toList(growable: false),
      notificationSettings: NotificationSettings(
        globalEnabled: _bool(settingsJson['globalEnabled'], true),
        browserPushEnabled: _bool(settingsJson['browserPushEnabled']),
        soundEnabled: _bool(settingsJson['soundEnabled'], true),
        reminders: ((settingsJson['reminders'] as List<dynamic>?) ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map((Map<String, dynamic> r) => HabitReminder(
                  habitId: _str(r['habitId']),
                  enabled: _bool(r['enabled'], true),
                  peakPeriod: _str(r['peakPeriod'], 'morning'),
                  time: _str(r['time'], '09:00'),
                  smartAdaptive: _bool(r['smartAdaptive'], true),
                ))
            .toList(growable: false),
      ),
      bedtimeSettings: BedtimeSettings(
        enabled: _bool(bedtimeJson['enabled']),
        startTime: _str(bedtimeJson['startTime'], '22:30'),
        endTime: _str(bedtimeJson['endTime'], '06:30'),
        muteNonEmergency: _bool(bedtimeJson['muteNonEmergency'], true),
        warmTintEnabled: _bool(bedtimeJson['warmTintEnabled'], true),
        manualOverride: _str(bedtimeJson['manualOverride'], 'auto'),
      ),
      notifications: ((json['notifications'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(_notificationFromJson)
          .toList(growable: false),
      triggeredKeys: ((json['triggeredKeys'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<String>()
          .toList(growable: false),
      snoozedUntil: ((json['snoozedUntil'] as Map<String, dynamic>?) ?? <String, dynamic>{})
          .map((String key, dynamic value) => MapEntry<String, int>(key, _int(value))),
      joinedChallengeIds: ((json['joinedChallengeIds'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<String>()
          .toList(growable: false),
      reflections: ((json['reflections'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map((Map<String, dynamic> r) => DailyReflection(
                id: _str(r['id']),
                dateKey: _str(r['dateKey']),
                timestamp: _str(r['timestamp']),
                content: _str(r['content']),
                bedtimeMood: _int(r['bedtimeMood'], 5),
                sentimentScore: r['sentimentScore'] == null ? null : _int(r['sentimentScore']),
              ))
          .toList(growable: false),
      focusHistory: ((json['focusHistory'] as List<dynamic>?) ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map((Map<String, dynamic> f) => FocusSessionRecord(
                dateKey: _str(f['dateKey']),
                minutes: _int(f['minutes']),
                sessions: _int(f['sessions']),
              ))
          .toList(growable: false),
      accountCreatedAt: json['accountCreatedAt'] as String?,
      coachProfileJson: json['coachProfileJson'] as String?,
      learnedFacts: _stringList(json['learnedFactsJson']),
      guideSeen: _bool(json['guideSeen']),
    );
  }

  static Habit _habitFromJson(Map<String, dynamic> json) => Habit(
        id: _str(json['id']),
        nameAr: _str(json['nameAr']),
        nameEn: _str(json['nameEn'], _str(json['nameAr'])),
        type: _str(json['type'], 'build'),
        category: _str(json['category'], 'health'),
        streakDays: _int(json['streakDays']),
        goalDays: _int(json['goalDays'], 21),
        unitAr: _str(json['unitAr']),
        unitEn: _str(json['unitEn'], _str(json['unitAr'])),
        motivationWhy: json['motivationWhy'] as String?,
        archived: _bool(json['archived']),
        archivedAt: json['archivedAt'] as String?,
        checkIns: ((json['checkIns'] as List<dynamic>?) ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map((Map<String, dynamic> c) => HabitCheckIn(
                  id: _str(c['id']),
                  outcome: _str(c['outcome'], 'succeeded'),
                  mood: _int(c['mood'], 5),
                  craving: _int(c['craving']),
                  note: c['note'] as String?,
                  timestamp: _str(c['timestamp']),
                  dateKey: c['dateKey'] as String?,
                  loggedHour: c['loggedHour'] == null ? null : _int(c['loggedHour']),
                ))
            .toList(growable: false),
      );

  static TaskItem _taskFromJson(Map<String, dynamic> json) => TaskItem(
        id: _str(json['id']),
        titleAr: _str(json['titleAr']),
        titleEn: _str(json['titleEn'], _str(json['titleAr'])),
        durationMinutes: _int(json['durationMinutes'], 25),
        scheduledTime: json['scheduledTime'] as String?,
        completed: _bool(json['completed']),
        category: _str(json['category'], 'work'),
        subTasks: ((json['subTasks'] as List<dynamic>?) ?? <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map((Map<String, dynamic> s) => SubTaskItem(
                  id: _str(s['id']),
                  title: _str(s['title']),
                  completed: _bool(s['completed']),
                ))
            .toList(growable: false),
      );

  static SmartNotification _notificationFromJson(Map<String, dynamic> json) => SmartNotification(
        id: _str(json['id']),
        habitId: _str(json['habitId']),
        habitNameAr: _str(json['habitNameAr']),
        habitNameEn: _str(json['habitNameEn'], _str(json['habitNameAr'])),
        habitType: _str(json['habitType'], 'build'),
        peakPeriod: _str(json['peakPeriod'], 'morning'),
        scheduledTime: _str(json['scheduledTime']),
        titleAr: _str(json['titleAr']),
        titleEn: _str(json['titleEn'], _str(json['titleAr'])),
        bodyAr: _str(json['bodyAr']),
        bodyEn: _str(json['bodyEn'], _str(json['bodyAr'])),
        triggeredAt: _str(json['triggeredAt']),
        read: _bool(json['read']),
        isUrgent: json['isUrgent'] as bool?,
        mutedInBedtime: json['mutedInBedtime'] as bool?,
      );

  static Map<String, dynamic> toJson(AppState state) {
    return <String, dynamic>{
      'screen': state.screen,
      'lang': state.lang,
      'theme': state.theme,
      'userFirstName': state.userFirstName,
      'userLastName': state.userLastName,
      'userName': state.userName,
      'userEmail': state.userEmail,
      'userGender': state.userGender,
      'userAvatar': state.userAvatar,
      'userProfileText': state.userProfileText,
      'habits': state.habits.map(_habitToJson).toList(growable: false),
      'tasks': state.tasks.map(_taskToJson).toList(growable: false),
      'habitProofs': state.habitProofs,
      'insight': <String, dynamic>{
        'riskPercent': state.insight.riskPercent,
        'headlineAr': state.insight.headlineAr,
        'headlineEn': state.insight.headlineEn,
        'recommendationAr': state.insight.recommendationAr,
        'recommendationEn': state.insight.recommendationEn,
      },
      'messages': state.messages
          .map((ChatMessage m) => <String, dynamic>{
                'id': m.id,
                'role': m.role,
                'content': m.content,
                'timestamp': m.timestamp,
              })
          .toList(growable: false),
      'notificationSettings': <String, dynamic>{
        'globalEnabled': state.notificationSettings.globalEnabled,
        'browserPushEnabled': state.notificationSettings.browserPushEnabled,
        'soundEnabled': state.notificationSettings.soundEnabled,
        'reminders': state.notificationSettings.reminders
            .map((HabitReminder r) => <String, dynamic>{
                  'habitId': r.habitId,
                  'enabled': r.enabled,
                  'peakPeriod': r.peakPeriod,
                  'time': r.time,
                  'smartAdaptive': r.smartAdaptive,
                })
            .toList(growable: false),
      },
      'bedtimeSettings': <String, dynamic>{
        'enabled': state.bedtimeSettings.enabled,
        'startTime': state.bedtimeSettings.startTime,
        'endTime': state.bedtimeSettings.endTime,
        'muteNonEmergency': state.bedtimeSettings.muteNonEmergency,
        'warmTintEnabled': state.bedtimeSettings.warmTintEnabled,
        'manualOverride': state.bedtimeSettings.manualOverride,
      },
      'notifications': state.notifications
          .map((SmartNotification n) => <String, dynamic>{
                'id': n.id,
                'habitId': n.habitId,
                'habitNameAr': n.habitNameAr,
                'habitNameEn': n.habitNameEn,
                'habitType': n.habitType,
                'peakPeriod': n.peakPeriod,
                'scheduledTime': n.scheduledTime,
                'titleAr': n.titleAr,
                'titleEn': n.titleEn,
                'bodyAr': n.bodyAr,
                'bodyEn': n.bodyEn,
                'triggeredAt': n.triggeredAt,
                'read': n.read,
                'isUrgent': n.isUrgent,
                'mutedInBedtime': n.mutedInBedtime,
              })
          .toList(growable: false),
      'triggeredKeys': state.triggeredKeys,
      'snoozedUntil': state.snoozedUntil,
      'joinedChallengeIds': state.joinedChallengeIds,
      'reflections': state.reflections
          .map((DailyReflection r) => <String, dynamic>{
                'id': r.id,
                'dateKey': r.dateKey,
                'timestamp': r.timestamp,
                'content': r.content,
                'bedtimeMood': r.bedtimeMood,
                'sentimentScore': r.sentimentScore,
              })
          .toList(growable: false),
      'focusHistory': state.focusHistory
          .map((FocusSessionRecord f) => <String, dynamic>{
                'dateKey': f.dateKey,
                'minutes': f.minutes,
                'sessions': f.sessions,
              })
          .toList(growable: false),
      'accountCreatedAt': state.accountCreatedAt,
      'guideSeen': state.guideSeen,
      'coachProfileJson': state.coachProfileJson,
      'learnedFactsJson': jsonEncode(state.learnedFacts),
    };
  }

  static Map<String, dynamic> _habitToJson(Habit h) => <String, dynamic>{
        'id': h.id,
        'nameAr': h.nameAr,
        'nameEn': h.nameEn,
        'type': h.type,
        'category': h.category,
        'streakDays': h.streakDays,
        'goalDays': h.goalDays,
        'unitAr': h.unitAr,
        'unitEn': h.unitEn,
        'motivationWhy': h.motivationWhy,
        'archived': h.archived,
        'archivedAt': h.archivedAt,
        'checkIns': h.checkIns
            .map((HabitCheckIn c) => <String, dynamic>{
                  'id': c.id,
                  'outcome': c.outcome,
                  'mood': c.mood,
                  'craving': c.craving,
                  'note': c.note,
                  'timestamp': c.timestamp,
                  'dateKey': c.dateKey,
                  'loggedHour': c.loggedHour,
                })
            .toList(growable: false),
      };

  static Map<String, dynamic> _taskToJson(TaskItem t) => <String, dynamic>{
        'id': t.id,
        'titleAr': t.titleAr,
        'titleEn': t.titleEn,
        'durationMinutes': t.durationMinutes,
        'scheduledTime': t.scheduledTime,
        'completed': t.completed,
        'category': t.category,
        'subTasks': t.subTasks
            .map((SubTaskItem s) => <String, dynamic>{
                  'id': s.id,
                  'title': s.title,
                  'completed': s.completed,
                })
            .toList(growable: false),
      };
}
