import '../entities/app_state.dart';
import '../repositories/state_repository.dart';

class LoadStateUseCase {
  const LoadStateUseCase(this._repository);

  final StateRepository _repository;

  Future<AppState?> call() => _repository.loadState();
}
