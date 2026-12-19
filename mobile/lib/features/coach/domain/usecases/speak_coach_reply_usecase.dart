import '../repositories/coach_repository.dart';

class SpeakCoachReplyUseCase {
  const SpeakCoachReplyUseCase(this._repository);

  final CoachRepository _repository;

  Future<Map<String, dynamic>> call({
    required String text,
    required String lang,
    String? voiceId,
  }) =>
      _repository.synthesize(text: text, lang: lang, voiceId: voiceId);
}
