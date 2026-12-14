import '../entities/app_state.dart';
import '../repositories/state_repository.dart';

class SaveStateUseCase {
  const SaveStateUseCase(this._repository);

  final StateRepository _repository;

  Future<void> call(AppState state) => _repository.saveState(state);
}
