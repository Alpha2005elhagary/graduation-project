import '../entities/app_state.dart';

/// Contract for reading and saving the full user state.
abstract class StateRepository {
  /// Returns null when the account has no stored state yet.
  Future<AppState?> loadState();

  Future<void> saveState(AppState state);
}
