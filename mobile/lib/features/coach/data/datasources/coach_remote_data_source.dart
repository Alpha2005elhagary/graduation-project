import '../../../../core/network/api_client.dart';
import '../../../app_state/domain/entities/app_state.dart';

/// Talks to `/api/coach/chat` and `/api/coach/insight`.
class CoachRemoteDataSource {
  CoachRemoteDataSource(this._api);

  final ApiClient _api;

  Future<String> chat({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required String userName,
    required String lang,
    String? profileText,
  }) async {
    final dynamic json = await _api.post('/api/coach/chat', body: <String, dynamic>{
      'messages': messages
          .map((ChatMessage m) => <String, String>{'role': m.role, 'content': m.content})
          .toList(growable: false),
      'userName': userName,
      'userProfileText': profileText ?? '',
      'lang': lang,
      'habits': habits.map(_habitPayload).toList(growable: false),
    });
    if (json is Map<String, dynamic>) {
      final dynamic reply = json['reply'] ?? json['message'];
      if (reply is String) return reply;
    }
    return '';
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
