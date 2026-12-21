import '../../../../core/network/api_client.dart';
import '../../../../core/storage/token_storage.dart';
import '../../domain/entities/app_state.dart';
import '../../domain/repositories/state_repository.dart';
import '../datasources/state_remote_data_source.dart';
import '../models/state_mapper.dart';

/// Remote state with a local cache so the app can open offline.
class StateRepositoryImpl implements StateRepository {
  StateRepositoryImpl({
    required StateRemoteDataSource remote,
    required LocalJsonCache cache,
  })  : _remote = remote,
        _cache = cache;

  final StateRemoteDataSource _remote;
  final LocalJsonCache _cache;

  @override
  Future<AppState?> loadState() async {
    try {
      final Map<String, dynamic>? json = await _remote.fetchState();
      if (json == null) return _readCache();
      final AppState state = StateMapper.fromJson(json);
      await _cache.writeState(json);
      return state;
    } on ApiException {
      return _readCache();
    }
  }

  @override
  Future<void> saveState(AppState state) async {
    final Map<String, dynamic> json = StateMapper.toJson(state);
    await _cache.writeState(json);
    await _remote.putState(json);
  }

  /// Last saved state on the device, available without the network.
  AppState? readCachedState() => _readCache();

  AppState? _readCache() {
    final Map<String, dynamic>? cached = _cache.readState();
    return cached == null ? null : StateMapper.fromJson(cached);
  }
}
