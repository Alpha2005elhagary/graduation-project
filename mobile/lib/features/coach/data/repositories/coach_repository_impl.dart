import '../../domain/repositories/coach_repository.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../datasources/coach_remote_data_source.dart';

class CoachRepositoryImpl implements CoachRepository {
  CoachRepositoryImpl(this._remote);

  final CoachRemoteDataSource _remote;

  @override
  Future<String> sendMessage({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required String userName,
    required String lang,
    String? profileText,
  }) =>
      _remote.chat(
        messages: messages,
        habits: habits,
        userName: userName,
        lang: lang,
        profileText: profileText,
      );

  @override
  Future<AIInsight> refreshInsight({
    required List<Habit> habits,
    required String lang,
    String? profileText,
  }) async {
    final Map<String, dynamic> json =
        await _remote.insight(habits: habits, lang: lang, profileText: profileText);
    return AIInsight(
      riskPercent: (json['riskPercent'] as num?)?.toInt() ?? 55,
      headlineAr: (json['headline'] ?? '') as String,
      headlineEn: (json['headline'] ?? '') as String,
      recommendationAr: (json['recommendation'] ?? '') as String,
      recommendationEn: (json['recommendation'] ?? '') as String,
    );
  }
}
