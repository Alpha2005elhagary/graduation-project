import '../../../../core/network/api_client.dart';
import '../../domain/entities/auth_session.dart';
import '../../domain/repositories/auth_repository.dart';
import '../datasources/auth_local_data_source.dart';
import '../datasources/auth_remote_data_source.dart';
import '../datasources/google_sign_in_service.dart';
import '../models/auth_session_model.dart';
import '../models/google_account.dart';

/// Default implementation: remote API first, then local storage.
class AuthRepositoryImpl implements AuthRepository {
  AuthRepositoryImpl({
    required AuthRemoteDataSource remote,
    required AuthLocalDataSource local,
    required GoogleSignInService google,
  })  : _remote = remote,
        _local = local,
        _google = google;

  final AuthRemoteDataSource _remote;
  final AuthLocalDataSource _local;
  final GoogleSignInService _google;

  @override
  Future<AuthSession> signInWithGoogle() async {
    try {
      final GoogleAccount account = await _google.signIn();
      final AuthSessionModel session = AuthSessionModel(
        accessToken: account.accessToken,
        refreshToken: account.refreshToken,
        user: AuthUserModel(
          id: account.userId,
          email: account.email,
          firstName: account.firstName,
          lastName: account.lastName,
        ),
      );
      await _local.saveSession(session);
      return session.toEntity();
    } on GoogleSignInException catch (error) {
      throw ApiException(error.message);
    }
  }

  @override
  Future<AuthSession> login({required String email, required String password}) async {
    final AuthSessionModel session = await _remote.login(email, password);
    await _local.saveSession(session);
    return session.toEntity();
  }

  @override
  Future<AuthSession> register({
    required String email,
    required String password,
    String? firstName,
    String? lastName,
  }) async {
    final AuthSessionModel session = await _remote.register(
      email: email,
      password: password,
      firstName: firstName,
      lastName: lastName,
    );
    await _local.saveSession(session);
    return session.toEntity();
  }

  @override
  Future<String?> requestPasswordReset(String email) => _remote.forgotPassword(email);

  @override
  Future<void> resetPassword({
    required String email,
    required String otp,
    required String newPassword,
  }) =>
      _remote.resetPassword(email: email, otp: otp, newPassword: newPassword);

  @override
  Future<AuthSession?> restoreSession() async {
    final String? token = await _local.readAccessToken();
    if (token == null || token.isEmpty) return null;

    final AuthUserModel? cached = _local.readUser();
    try {
      final Map<String, dynamic>? me = await _remote.whoAmI();
      if (me != null) {
        final AuthUser user = AuthUser(
          id: (me['userId'] ?? cached?.id ?? '') as String,
          email: (me['email'] ?? cached?.email ?? '') as String,
          firstName: cached?.firstName ?? '',
          lastName: cached?.lastName ?? '',
        );
        return AuthSession(
          accessToken: token,
          refreshToken: await _local.readRefreshToken() ?? '',
          user: user,
        );
      }
    } on ApiException catch (error) {
      if (!error.isUnauthorized && cached != null) {
        // Offline: keep the local session so the app still opens.
        return AuthSession(
          accessToken: token,
          refreshToken: await _local.readRefreshToken() ?? '',
          user: cached.toEntity(),
        );
      }
    }
    if (cached == null) return null;
    return AuthSession(
      accessToken: token,
      refreshToken: await _local.readRefreshToken() ?? '',
      user: cached.toEntity(),
    );
  }

  @override
  Future<String?> refreshSession() async {
    final String? refreshToken = await _local.readRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) return null;
    try {
      final Map<String, dynamic>? json = await _remote.refresh(refreshToken);
      final String? accessToken = json?['accessToken'] as String?;
      if (accessToken == null || accessToken.isEmpty) return null;
      final AuthUserModel user = _local.readUser() ??
          const AuthUserModel(id: '', email: '');
      await _local.saveSession(AuthSessionModel(
        accessToken: accessToken,
        refreshToken: (json?['refreshToken'] as String?) ?? refreshToken,
        user: user,
      ));
      return accessToken;
    } on ApiException {
      return null;
    }
  }

  @override
  Future<void> logout() => _local.clear();
}
