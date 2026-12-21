import '../../../app_state/domain/entities/app_state.dart';

/// Contract for the AI coach endpoints.
abstract class CoachRepository {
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
  });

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
  });

  Future<Map<String, dynamic>> synthesize({
    required String text,
    required String lang,
    String? voiceId,
  });

  Future<String> transcribe({
    required String audioBase64,
    required String mimeType,
    required String lang,
  });

  Future<AIInsight> refreshInsight({
    required List<Habit> habits,
    required String lang,
    String? profileText,
  });
}
