import 'package:flutter/foundation.dart';

import '../../../../core/network/api_client.dart';
import '../../domain/entities/auth_session.dart';
import '../../domain/usecases/login_usecase.dart';
import '../../domain/usecases/logout_usecase.dart';
import '../../domain/usecases/register_usecase.dart';
import '../../domain/usecases/request_password_reset_usecase.dart';
import '../../domain/usecases/reset_password_usecase.dart';
import '../../domain/usecases/restore_session_usecase.dart';
import '../../domain/usecases/sign_in_with_google_usecase.dart';

/// MVVM view model for every auth screen. It exposes intent methods and the
/// view listens to `busy`, `error` and `currentUser`.
class AuthViewModel extends ChangeNotifier {
  AuthViewModel({
    required LoginUseCase login,
    required RegisterUseCase register,
    required LogoutUseCase logout,
    required RequestPasswordResetUseCase requestPasswordReset,
    required ResetPasswordUseCase resetPassword,
    required RestoreSessionUseCase restoreSession,
    required SignInWithGoogleUseCase signInWithGoogle,
  })  : _login = login,
        _register = register,
        _logout = logout,
        _requestPasswordReset = requestPasswordReset,
        _resetPassword = resetPassword,
        _restoreSession = restoreSession,
        _googleSignIn = signInWithGoogle;

  final LoginUseCase _login;
  final RegisterUseCase _register;
  final LogoutUseCase _logout;
  final RequestPasswordResetUseCase _requestPasswordReset;
  final ResetPasswordUseCase _resetPassword;
  final RestoreSessionUseCase _restoreSession;
  final SignInWithGoogleUseCase _googleSignIn;

  AuthSession? _session;
  bool _busy = false;
  String? _error;
  bool _initialized = false;

  bool get isAuthenticated => _session != null;
  bool get busy => _busy;
  String? get error => _error;
  bool get initialized => _initialized;
  AuthUser? get user => _session?.user;
  AuthSession? get session => _session;

  Future<void> restore() async {
    _setBusy(true);
    try {
      _session = await _restoreSession();
    } catch (_) {
      _session = null;
    } finally {
      _initialized = true;
      _setBusy(false);
    }
  }

  Future<bool> signIn({required String email, required String password}) async {
    return _run(() async {
      _session = await _login(email: email.trim(), password: password);
    });
  }

  Future<bool> signUp({
    required String email,
    required String password,
    required String firstName,
    required String lastName,
  }) async {
    return _run(() async {
      _session = await _register(
        email: email.trim(),
        password: password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      );
    });
  }

  /// Opens Google in the browser and waits for the session to come back.
  Future<bool> signInWithGoogle() async {
    return _run(() async {
      _session = await _googleSignIn();
    });
  }

  Future<String?> sendResetCode(String email) async {
    _error = null;
    _setBusy(true);
    try {
      return await _requestPasswordReset(email.trim());
    } on ApiException catch (error) {
      _error = error.message;
      return null;
    } catch (_) {
      _error = 'Something went wrong.';
      return null;
    } finally {
      _setBusy(false);
    }
  }

  Future<bool> confirmReset({
    required String email,
    required String otp,
    required String newPassword,
  }) async {
    return _run(() async {
      await _resetPassword(email: email.trim(), otp: otp.trim(), newPassword: newPassword);
    });
  }

  Future<void> signOut() async {
    await _logout();
    _session = null;
    notifyListeners();
  }

  void clearError() {
    if (_error == null) return;
    _error = null;
    notifyListeners();
  }

  Future<bool> _run(Future<void> Function() action) async {
    _error = null;
    _setBusy(true);
    try {
      await action();
      return true;
    } on ApiException catch (error) {
      _error = error.message;
      return false;
    } catch (_) {
      _error = 'Something went wrong.';
      return false;
    } finally {
      _setBusy(false);
    }
  }

  void _setBusy(bool value) {
    _busy = value;
    notifyListeners();
  }
}
