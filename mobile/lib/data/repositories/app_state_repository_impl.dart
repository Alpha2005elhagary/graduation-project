import 'package:shared_preferences/shared_preferences.dart';

import '../../core/constants/app_constants.dart';
import '../../data/models/models.dart';
import '../../domain/entities/entities.dart';
import '../../domain/repositories/app_state_repository.dart';

class AppStateRepositoryImpl implements IAppStateRepository {
  AppStateRepositoryImpl(this._prefs);

  final SharedPreferences _prefs;

  @override
  Future<PersistedState?> load() async {
    String? raw;
    try {
      raw = _prefs.getString(AppConstants.storageKey);
    } catch (_) {
      raw = null;
    }
    if (raw == null) return null;
    return PersistedStateModel.decode(raw)?.state;
  }

  @override
  Future<void> save(PersistedState state) async {
    await _prefs.setString(AppConstants.storageKey, PersistedStateModel(state).encode());
  }

  @override
  Future<void> clear() async {
    await _prefs.remove(AppConstants.storageKey);
  }
}