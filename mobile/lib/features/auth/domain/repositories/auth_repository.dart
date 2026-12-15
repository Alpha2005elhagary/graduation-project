import '../entities/auth_session.dart';

/// The auth contract the domain depends on. Implementations live in `data/`.
abstract class AuthRepository {
  Future<AuthSession> login({required String email, required String password});

  Future<AuthSession> register({
    required String email,
    required String password,
    String? firstName,
    String? lastName,
  });

  /// Signs in with a Google account through Supabase OAuth.
  Future<AuthSession> signInWithGoogle();

  /// Returns the development code when the server has no mail configured.
  Future<String?> requestPasswordReset(String email);

  Future<void> resetPassword({
    required String email,
    required String otp,
    required String newPassword,
  });

  /// Reads the stored session and validates it with the server.
  Future<AuthSession?> restoreSession();

  /// Uses the refresh token to get a new access token. Returns it or null.
  Future<String?> refreshSession();

  Future<void> logout();
}
