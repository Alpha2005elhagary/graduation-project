import '../../../app_state/domain/entities/app_state.dart';
import '../repositories/coach_repository.dart';

class SendCoachMessageUseCase {
  const SendCoachMessageUseCase(this._repository);

  final CoachRepository _repository;

  Future<Map<String, dynamic>> call({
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
      _repository.sendMessage(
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

  Stream<Map<String, dynamic>> callStream({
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
      _repository.sendMessageStream(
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
}
