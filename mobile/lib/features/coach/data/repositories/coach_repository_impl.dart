import '../../domain/repositories/coach_repository.dart';
import '../../../app_state/domain/entities/app_state.dart';
import '../datasources/coach_remote_data_source.dart';

class CoachRepositoryImpl implements CoachRepository {
  CoachRepositoryImpl(this._remote);

  final CoachRemoteDataSource _remote;

  @override
  Future<Map<String, dynamic>> sendMessage({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required List<TaskItem> tasks,
    required String userName,
    required String lang,
    String? profileText,
    bool allowTools = true,
    List<Map<String, dynamic>>? toolExchange,
    String? preferredModel,
    Map<String, dynamic>? coachProfile,
    List<String>? learnedFacts,
  }) =>
      _remote.chat(
        messages: messages,
        habits: habits,
        tasks: tasks,
        userName: userName,
        lang: lang,
        profileText: profileText,
        allowTools: allowTools,
        toolExchange: toolExchange,
        preferredModel: preferredModel,
        coachProfile: coachProfile,
        learnedFacts: learnedFacts,
      );

  @override
  Stream<Map<String, dynamic>> sendMessageStream({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required List<TaskItem> tasks,
    required String userName,
    required String lang,
    String? profileText,
    bool allowTools = true,
    List<Map<String, dynamic>>? toolExchange,
    String? preferredModel,
    Map<String, dynamic>? coachProfile,
    List<String>? learnedFacts,
  }) =>
      _remote.chatStream(
        messages: messages,
        habits: habits,
        tasks: tasks,
        userName: userName,
        lang: lang,
        profileText: profileText,
        allowTools: allowTools,
        toolExchange: toolExchange,
        preferredModel: preferredModel,
        coachProfile: coachProfile,
        learnedFacts: learnedFacts,
      );

  @override
  Future<Map<String, dynamic>> synthesize({
    required String text,
    required String lang,
    String? voiceId,
  }) =>
      _remote.tts(text: text, lang: lang, voiceId: voiceId);

  @override
  Future<String> transcribe({
    required String audioBase64,
    required String mimeType,
    required String lang,
  }) =>
      _remote.transcribe(audioBase64: audioBase64, mimeType: mimeType, lang: lang);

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
