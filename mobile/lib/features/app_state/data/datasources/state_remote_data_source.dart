import '../../../../core/network/api_client.dart';

/// Reads and writes `GET/PUT /api/state`.
class StateRemoteDataSource {
  StateRemoteDataSource(this._api);

  final ApiClient _api;

  Future<Map<String, dynamic>?> fetchState() async {
    final dynamic json = await _api.get('/api/state');
    return json is Map<String, dynamic> ? json : null;
  }

  Future<void> putState(Map<String, dynamic> state) => _api.put('/api/state', body: state);
}
