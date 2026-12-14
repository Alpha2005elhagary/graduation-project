import '../../../app_state/domain/entities/app_state.dart';
import '../repositories/coach_repository.dart';

class SendCoachMessageUseCase {
  const SendCoachMessageUseCase(this._repository);

  final CoachRepository _repository;

  Future<String> call({
    required List<ChatMessage> messages,
    required List<Habit> habits,
    required String userName,
    required String lang,
    String? profileText,
  }) =>
      _repository.sendMessage(
        messages: messages,
        habits: habits,
        userName: userName,
        lang: lang,
        profileText: profileText,
      );
}
