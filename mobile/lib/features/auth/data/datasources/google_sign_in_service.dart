import 'dart:convert';

import 'package:google_sign_in/google_sign_in.dart';
import 'package:http/http.dart' as http;

import '../../../../core/config/app_config.dart';
import '../models/google_account.dart';

/// Native Google sign-in inside the app.
///
/// The phone shows Google's own account sheet (no browser). Google returns an
/// ID token, and Supabase swaps it for a MA3AK session with the same endpoints
/// the web app uses.
class GoogleSignInService {
  const GoogleSignInService();

  static bool _initialized = false;

  Future<GoogleAccount> signIn() async {
    try {
      if (!_initialized) {
        await GoogleSignIn.instance.initialize(serverClientId: AppConfig.googleWebClientId);
        _initialized = true;
      }
      final GoogleSignInAccount account = await GoogleSignIn.instance.authenticate();
      final String? idToken = account.authentication.idToken;
      if (idToken == null || idToken.isEmpty) {
        throw const GoogleAuthException('Google did not return a sign-in token.');
      }
      return await _exchange(idToken, fallbackEmail: account.email, fallbackName: account.displayName ?? '');
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled) {
        final String detail = (error.description ?? '').toLowerCase();
        // Google answers "Account reauth failed" when the app (package + SHA-1)
        // is not registered as an Android OAuth client in the Google project.
        if (detail.contains('reauth') || detail.contains('[16]')) {
          throw const GoogleAuthException('Google sign-in is not set up for this build yet.');
        }
        throw const GoogleAuthException('Google sign-in was cancelled.');
      }
      throw GoogleAuthException(error.description ?? 'Google sign-in failed.');
    } on GoogleAuthException {
      rethrow;
    } catch (_) {
      throw const GoogleAuthException('Google sign-in failed. Try again.');
    }
  }

  Future<GoogleAccount> _exchange(String idToken, {required String fallbackEmail, required String fallbackName}) async {
    final http.Response response = await http.post(
      Uri.parse('${AppConfig.supabaseUrl}/auth/v1/token?grant_type=id_token'),
      headers: <String, String>{
        'Content-Type': 'application/json',
        'apikey': AppConfig.supabasePublishableKey,
      },
      body: jsonEncode(<String, String>{'provider': 'google', 'id_token': idToken}),
    );

    Map<String, dynamic> json = <String, dynamic>{};
    try {
      json = jsonDecode(response.body) as Map<String, dynamic>;
    } catch (_) {
      // Keep the empty map; the status check below reports the failure.
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final String message = (json['error_description'] ?? json['msg'] ?? json['message'] ?? 'Google sign-in failed.').toString();
      throw GoogleAuthException(message);
    }

    final String accessToken = (json['access_token'] ?? '') as String;
    final String refreshToken = (json['refresh_token'] ?? '') as String;
    if (accessToken.isEmpty) {
      throw const GoogleAuthException('Google did not return a session.');
    }

    final Map<String, dynamic> user = (json['user'] as Map<String, dynamic>?) ?? <String, dynamic>{};
    final Map<String, dynamic> meta = (user['user_metadata'] as Map<String, dynamic>?) ?? <String, dynamic>{};
    final Map<String, dynamic> claims = _claims(idToken);

    final String fullName = ((meta['full_name'] ?? meta['name'] ?? claims['name']) as String? ?? fallbackName).trim();
    final List<String> parts = fullName.split(RegExp(r'\s+')).where((String p) => p.isNotEmpty).toList();

    return GoogleAccount(
      accessToken: accessToken,
      refreshToken: refreshToken,
      userId: ((user['id'] ?? claims['sub']) as String? ?? ''),
      email: ((user['email'] ?? claims['email']) as String? ?? fallbackEmail),
      firstName: ((meta['given_name'] ?? claims['given_name']) as String? ?? (parts.isEmpty ? '' : parts.first)).trim(),
      lastName: ((meta['family_name'] ?? claims['family_name']) as String? ??
              (parts.length > 1 ? parts.sublist(1).join(' ') : ''))
          .trim(),
      avatarUrl: (meta['avatar_url'] ?? meta['picture'] ?? claims['picture']) as String?,
    );
  }

  static Map<String, dynamic> _claims(String token) {
    try {
      final List<String> parts = token.split('.');
      final String payload = parts.length > 1 ? parts[1] : '';
      final String normalized = base64Url.normalize(payload);
      return jsonDecode(utf8.decode(base64Url.decode(normalized))) as Map<String, dynamic>;
    } catch (_) {
      return <String, dynamic>{};
    }
  }
}

/// A sign-in attempt that did not finish. The message is safe to show.
class GoogleAuthException implements Exception {
  const GoogleAuthException(this.message);

  final String message;

  @override
  String toString() => message;
}
