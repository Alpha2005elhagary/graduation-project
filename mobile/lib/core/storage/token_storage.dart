import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Stores the auth session on the device. The interface lives in the core so
/// the auth data layer can depend on an abstraction, not on SharedPreferences.
abstract class TokenStorage {
  Future<String?> readAccessToken();
  Future<String?> readRefreshToken();
  Future<void> saveTokens({required String accessToken, required String refreshToken});
  Future<void> clear();
}

class SharedPreferencesTokenStorage implements TokenStorage {
  SharedPreferencesTokenStorage(this._prefs);

  static const String _accessKey = 'ma3ak_access_token';
  static const String _refreshKey = 'ma3ak_refresh_token';

  final SharedPreferences _prefs;

  @override
  Future<String?> readAccessToken() async => _prefs.getString(_accessKey);

  @override
  Future<String?> readRefreshToken() async => _prefs.getString(_refreshKey);

  @override
  Future<void> saveTokens({required String accessToken, required String refreshToken}) async {
    await _prefs.setString(_accessKey, accessToken);
    await _prefs.setString(_refreshKey, refreshToken);
  }

  @override
  Future<void> clear() async {
    await _prefs.remove(_accessKey);
    await _prefs.remove(_refreshKey);
  }
}

/// Small JSON cache so the app can open the last known state without network.
class LocalJsonCache {
  LocalJsonCache(this._prefs);

  static const String _stateKey = 'ma3ak_state_cache';

  final SharedPreferences _prefs;

  Map<String, dynamic>? readState() {
    final String? raw = _prefs.getString(_stateKey);
    if (raw == null) return null;
    try {
      return jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  Future<void> writeState(Map<String, dynamic> state) =>
      _prefs.setString(_stateKey, jsonEncode(state));

  Future<void> clearState() => _prefs.remove(_stateKey);
}
