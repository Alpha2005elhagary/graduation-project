import '../../../app_state/domain/entities/app_state.dart';
import '../repositories/coach_repository.dart';

class RefreshInsightUseCase {
  const RefreshInsightUseCase(this._repository);

  final CoachRepository _repository;

  Future<AIInsight> call({
    required List<Habit> habits,
    required String lang,
    String? profileText,
  }) =>
      _repository.refreshInsight(habits: habits, lang: lang, profileText: profileText);
}
