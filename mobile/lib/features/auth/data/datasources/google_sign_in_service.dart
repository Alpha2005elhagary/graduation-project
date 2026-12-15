import 'dart:async';
import 'dart:convert';

import 'package:app_links/app_links.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/config/app_config.dart';
import '../models/google_account.dart';

/// Google sign-in through Supabase OAuth.
///
/// The phone browser opens the Supabase authorize page. After Google answers,
/// Supabase sends the session back to the app with the custom scheme
/// `com.ma3ak.ma3ak_mobile://login-callback`.
class GoogleSignInService {
  const GoogleSignInService();

  Future<GoogleAccount> signIn() async {
    final Completer<GoogleAccount> result = Completer<GoogleAccount>();
    final AppLinks links = AppLinks();
    StreamSubscription<Uri>? subscription;

    Future<void> handle(Uri uri) async {
      if (!uri.toString().startsWith(AppConfig.googleRedirectUrl)) return;
      if (result.isCompleted) return;
      final Map<String, String> params = <String, String>{
        ...uri.queryParameters,
        ...Uri.splitQueryString(uri.fragment),
      };
      final String? error = params['error_description'] ?? params['error'];
      if (error != null && error.isNotEmpty) {
        result.completeError(const GoogleSignInException('Google sign-in was cancelled.'));
        return;
      }
      final String accessToken = params['access_token'] ?? '';
      final String refreshToken = params['refresh_token'] ?? '';
      if (accessToken.isEmpty) {
        result.completeError(const GoogleSignInException('Google did not return a session.'));
        return;
      }
      result.complete(_accountFrom(accessToken, refreshToken));
    }

    try {
      subscription = links.uriLinkStream.listen((Uri uri) => handle(uri));
      final Uri? initial = await links.getInitialLink();
      if (initial != null) await handle(initial);

      final String url = '${AppConfig.supabaseUrl}/auth/v1/authorize'
          '?provider=google&redirect_to=${Uri.encodeComponent(AppConfig.googleRedirectUrl)}';
      final bool opened = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      if (!opened) {
        throw const GoogleSignInException('Could not open the browser.');
      }
      return await result.future.timeout(const Duration(minutes: 5));
    } on TimeoutException {
      throw const GoogleSignInException('Google sign-in took too long.');
    } finally {
      await subscription?.cancel();
    }
  }

  GoogleAccount _accountFrom(String accessToken, String refreshToken) {
    final Map<String, dynamic> claims = _claims(accessToken);
    final Map<String, dynamic> meta =
        (claims['user_metadata'] as Map<String, dynamic>?) ?? <String, dynamic>{};
    final String fullName = ((meta['full_name'] ?? meta['name']) as String? ?? '').trim();
    final List<String> parts = fullName.split(RegExp(r'\s+')).where((String p) => p.isNotEmpty).toList();
    return GoogleAccount(
      accessToken: accessToken,
      refreshToken: refreshToken,
      userId: (claims['sub'] as String?) ?? '',
      email: (claims['email'] as String?) ?? '',
      firstName: ((meta['given_name'] as String?) ?? (parts.isEmpty ? '' : parts.first)).trim(),
      lastName: ((meta['family_name'] as String?) ?? (parts.length > 1 ? parts.sublist(1).join(' ') : '')).trim(),
      avatarUrl: (meta['avatar_url'] ?? meta['picture']) as String?,
    );
  }

  static Map<String, dynamic> _claims(String token) {
    try {
      final String payload = token.split('.').length > 1 ? token.split('.')[1] : '';
      final String normalized = base64Url.normalize(payload);
      final Map<String, dynamic> json =
          jsonDecode(utf8.decode(base64Url.decode(normalized))) as Map<String, dynamic>;
      return json;
    } catch (_) {
      return <String, dynamic>{};
    }
  }
}

/// A sign-in attempt that did not finish. The message is safe to show.
class GoogleSignInException implements Exception {
  const GoogleSignInException(this.message);

  final String message;

  @override
  String toString() => message;
}
