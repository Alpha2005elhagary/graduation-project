import '../../../../core/network/api_client.dart';
import '../models/auth_session_model.dart';

/// Talks to `/api/auth/*` and returns raw models.
class AuthRemoteDataSource {
  AuthRemoteDataSource(this._api);

  final ApiClient _api;

  Future<AuthSessionModel> login(String email, String password) async {
    final dynamic json = await _api.post(
      '/api/auth/login',
      body: <String, String>{'email': email, 'password': password},
      auth: false,
    );
    return AuthSessionModel.fromJson(json as Map<String, dynamic>);
  }

  Future<AuthSessionModel> register({
    required String email,
    required String password,
    String? firstName,
    String? lastName,
  }) async {
    final dynamic json = await _api.post(
      '/api/auth/register',
      body: <String, String?>{
        'email': email,
        'password': password,
        'firstName': firstName,
        'lastName': lastName,
        'lang': 'ar',
      },
      auth: false,
    );
    return AuthSessionModel.fromJson(json as Map<String, dynamic>);
  }

  Future<String?> forgotPassword(String email) async {
    final dynamic json = await _api.post(
      '/api/auth/forgot-password',
      body: <String, String>{'email': email, 'lang': 'ar'},
      auth: false,
    );
    if (json is Map<String, dynamic>) {
      return json['previewOtp'] as String?;
    }
    return null;
  }

  Future<void> resetPassword({
    required String email,
    required String otp,
    required String newPassword,
  }) async {
    await _api.post(
      '/api/auth/reset-password',
      body: <String, String>{
        'email': email,
        'otp': otp,
        'newPassword': newPassword,
        'lang': 'ar',
      },
      auth: false,
    );
  }

  Future<Map<String, dynamic>?> refresh(String refreshToken) async {
    final dynamic json = await _api.post(
      '/api/auth/refresh',
      body: <String, String>{'refreshToken': refreshToken},
      auth: false,
    );
    return json is Map<String, dynamic> ? json : null;
  }

  Future<Map<String, dynamic>?> whoAmI() async {
    final dynamic json = await _api.get('/api/auth/whoami');
    return json is Map<String, dynamic> ? json : null;
  }
}
