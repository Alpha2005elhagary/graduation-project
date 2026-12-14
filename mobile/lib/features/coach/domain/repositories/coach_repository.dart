import '../../../app_state/domain/entities/app_state.dart';

/// Contract for the AI coach endpoints.
abstract class CoachRepository {
  Future<String> sendMessage({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required String userName,
    required String lang,
    String? profileText,
  });

  Future<AIInsight> refreshInsight({
    required List<Habit> habits,
    required String lang,
    String? profileText,
  });
}
