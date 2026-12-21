import '../../../../core/network/api_client.dart';
import '../../../app_state/domain/entities/app_state.dart';

/// Talks to `/api/coach/*` and `/api/habits/verify-proof`.
class CoachRemoteDataSource {
  CoachRemoteDataSource(this._api);

  final ApiClient _api;

  Future<Map<String, dynamic>> chat({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required List<TaskItem> tasks,
    required String userName,
    required String lang,
    String? profileText,
    bool allowTools = true,
    List<Map<String, dynamic>>? toolExchange,
    String? preferredModel,
    DateTime? now,
    Map<String, dynamic>? coachProfile,
    List<String>? learnedFacts,
  }) async {
    final DateTime current = now ?? DateTime.now();
    final String time =
        '${current.hour.toString().padLeft(2, '0')}:${current.minute.toString().padLeft(2, '0')}';
    final dynamic json = await _api.post('/api/coach/chat', body: <String, dynamic>{
      'messages': messages
          .map((ChatMessage m) => <String, String>{'role': m.role, 'content': m.content})
          .toList(growable: false),
      'userName': userName,
      'userProfileText': profileText ?? '',
      'lang': lang,
      if (coachProfile != null) 'coachProfile': coachProfile,
      if (learnedFacts != null && learnedFacts.isNotEmpty) 'learnedFacts': learnedFacts,
      'habits': habits.map(_habitPayload).toList(growable: false),
      'tasks': tasks
          .map((TaskItem t) => <String, dynamic>{
                'title': t.titleAr,
                'titleAr': t.titleAr,
                'titleEn': t.titleEn,
                'completed': t.completed,
                'scheduledTime': t.scheduledTime,
                'durationMinutes': t.durationMinutes,
              })
          .toList(growable: false),
      'currentTime': time,
      'dayOfWeek': _weekday(current.weekday),
      'allowTools': allowTools,
      if (preferredModel != null && preferredModel.isNotEmpty) 'preferredModel': preferredModel,
      if (toolExchange != null && toolExchange.isNotEmpty) 'toolExchange': toolExchange,
    });
    return json is Map<String, dynamic> ? json : <String, dynamic>{};
  }

  /// Streams coach chat replies. The server may answer with SSE (`partial`/`reply`/
  /// `done`) for plain chat, or a single JSON object for tool/action requests.
  Stream<Map<String, dynamic>> chatStream({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required List<TaskItem> tasks,
    required String userName,
    required String lang,
    String? profileText,
    bool allowTools = true,
    List<Map<String, dynamic>>? toolExchange,
    String? preferredModel,
    DateTime? now,
    Map<String, dynamic>? coachProfile,
    List<String>? learnedFacts,
  }) {
    final DateTime current = now ?? DateTime.now();
    final String time =
        '${current.hour.toString().padLeft(2, '0')}:${current.minute.toString().padLeft(2, '0')}';
    return _api.postSse(
      '/api/coach/chat',
      timeout: const Duration(seconds: 45),
      body: <String, dynamic>{
        'messages': messages
            .map((ChatMessage m) => <String, String>{'role': m.role, 'content': m.content})
            .toList(growable: false),
        'userName': userName,
        'userProfileText': profileText ?? '',
        'lang': lang,
        if (coachProfile != null) 'coachProfile': coachProfile,
        if (learnedFacts != null && learnedFacts.isNotEmpty) 'learnedFacts': learnedFacts,
        'habits': habits.map(_habitPayload).toList(growable: false),
        'tasks': tasks
            .map((TaskItem t) => <String, dynamic>{
                  'title': t.titleAr,
                  'titleAr': t.titleAr,
                  'titleEn': t.titleEn,
                  'completed': t.completed,
                  'scheduledTime': t.scheduledTime,
                  'durationMinutes': t.durationMinutes,
                })
            .toList(growable: false),
        'currentTime': time,
        'dayOfWeek': _weekday(current.weekday),
        'allowTools': allowTools,
        if (preferredModel != null && preferredModel.isNotEmpty) 'preferredModel': preferredModel,
        if (toolExchange != null && toolExchange.isNotEmpty) 'toolExchange': toolExchange,
        'stream': true,
      },
    );
  }

  Future<Map<String, dynamic>> tts({
    required String text,
    required String lang,
    String? voiceId,
  }) async {
    final dynamic json = await _api.post(
      '/api/coach/tts',
      timeout: const Duration(seconds: 45),
      body: <String, dynamic>{
        'text': text,
        'lang': lang,
        if (voiceId != null && voiceId.isNotEmpty) 'voiceId': voiceId,
      },
    );
    return json is Map<String, dynamic> ? json : <String, dynamic>{};
  }

  /// Streams raw PCM audio lines from `/api/coach/tts-stream` so playback can
  /// start before the whole reply is synthesized.
  Stream<Map<String, dynamic>> ttsStream({
    required String text,
    required String lang,
    String? voiceId,
  }) =>
      _api.postNdjson(
        '/api/coach/tts-stream',
        timeout: const Duration(seconds: 45),
        body: <String, dynamic>{
          'text': text,
          'lang': lang,
          if (voiceId != null && voiceId.isNotEmpty) 'voiceId': voiceId,
        },
      );

  Future<String> transcribe({
    required String audioBase64,
    required String mimeType,
    required String lang,
  }) async {
    final dynamic json = await _api.post('/api/coach/transcribe', body: <String, dynamic>{
      'audioBase64': audioBase64,
      'mimeType': mimeType,
      'lang': lang,
    });
    if (json is Map<String, dynamic>) {
      final dynamic text = json['transcript'] ?? json['text'];
      if (text is String) return text.trim();
    }
    return '';
  }

  Future<Map<String, dynamic>> verifyProof({
    required String taskTitle,
    required String habitType,
    required String imageBase64,
    required String mimeType,
    required String lang,
    String? requirementNote,
  }) async {
    final dynamic json = await _api.post('/api/habits/verify-proof', body: <String, dynamic>{
      'taskTitle': taskTitle,
      'habitType': habitType,
      'imageBase64': imageBase64,
      'mimeType': mimeType,
      'lang': lang,
      if (requirementNote != null && requirementNote.isNotEmpty)
        'requirementNote': requirementNote,
    });
    return json is Map<String, dynamic> ? json : <String, dynamic>{};
  }

  Future<Map<String, dynamic>> insight({
    required List<Habit> habits,
    required String lang,
    String? profileText,
  }) async {
    final dynamic json = await _api.post('/api/coach/insight', body: <String, dynamic>{
      'userProfileText': profileText ?? '',
      'lang': lang,
      'habits': habits.map(_habitPayload).toList(growable: false),
    });
    return json is Map<String, dynamic> ? json : <String, dynamic>{};
  }

  static String _weekday(int weekday) {
    const List<String> names = <String>[
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ];
    return names[(weekday - 1).clamp(0, 6)];
  }

  static Map<String, dynamic> _habitPayload(Habit h) {
    final HabitCheckIn? last = h.checkIns.isEmpty ? null : h.checkIns.last;
    return <String, dynamic>{
      'name': h.nameAr,
      'type': h.type,
      'streakDays': h.streakDays,
      'lastMood': last?.mood.toString(),
      'lastCraving': last == null ? null : (last.craving >= 6 ? 'high' : 'low'),
      'lastStatus': last == null ? null : (last.outcome == 'relapsed' ? 'missed' : 'kept'),
    };
  }
}
