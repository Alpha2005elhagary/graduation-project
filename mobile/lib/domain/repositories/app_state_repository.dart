import '../entities/entities.dart';

/// Abstraction for persisted app state (Dependency Inversion / SOLID).
abstract class IAppStateRepository {
  Future<PersistedState?> load();
  Future<void> save(PersistedState state);
  Future<void> clear();
}