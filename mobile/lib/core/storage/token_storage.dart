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
/// Each account gets its own cache key so two users never share data.
class LocalJsonCache {
  LocalJsonCache(this._prefs, {String Function()? accountKey})
      : _accountKey = accountKey;

  static const String stateKey = 'ma3ak_state_cache';
  static const String _stateKeyPrefix = 'ma3ak_state_cache_';

  final SharedPreferences _prefs;
  final String Function()? _accountKey;

  String get _key {
    final String raw = (_accountKey?.call() ?? 'guest').trim().toLowerCase();
    final String safe = raw.replaceAll(RegExp(r'[^a-z0-9@._+-]'), '_');
    return '$_stateKeyPrefix${safe.isEmpty ? 'guest' : safe}';
  }

  Map<String, dynamic>? readState() {
    final String? raw = _prefs.getString(_key);
    if (raw == null) return null;
    try {
      return jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  Future<void> writeState(Map<String, dynamic> state) =>
      _prefs.setString(_key, jsonEncode(state));

  Future<void> clearState() => _prefs.remove(_key);

  /// Removes cached data for every account on this device.
  Future<void> clearAllStates() async {
    final List<String> keys = _prefs
        .getKeys()
        .where((String k) => k == stateKey || k.startsWith(_stateKeyPrefix))
        .toList(growable: false);
    for (final String key in keys) {
      await _prefs.remove(key);
    }
  }
}
