import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/storage/token_storage.dart';
import '../models/auth_session_model.dart';

/// Keeps the session and the last known user on the device.
class AuthLocalDataSource {
  AuthLocalDataSource(this._tokens, this._prefs);

  static const String _userKey = 'ma3ak_auth_user';

  final TokenStorage _tokens;
  final SharedPreferences _prefs;

  Future<String?> readAccessToken() => _tokens.readAccessToken();

  Future<String?> readRefreshToken() => _tokens.readRefreshToken();

  Future<void> saveSession(AuthSessionModel session) async {
    await _tokens.saveTokens(
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    );
    await _prefs.setString(
      _userKey,
      jsonEncode(<String, String>{
        'id': session.user.id,
        'email': session.user.email,
        'firstName': session.user.firstName,
        'lastName': session.user.lastName,
      }),
    );
  }

  AuthUserModel? readUser() {
    final String? raw = _prefs.getString(_userKey);
    if (raw == null) return null;
    try {
      return AuthUserModel.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> clear() async {
    await _tokens.clear();
    await _prefs.remove(_userKey);
    // Drop the cached app state so the next account never sees old data.
    await _prefs.remove(LocalJsonCache.stateKey);
  }
}
