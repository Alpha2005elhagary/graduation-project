import '../entities/auth_session.dart';
import '../repositories/auth_repository.dart';

/// Opens Google sign-in and stores the session it returns.
class SignInWithGoogleUseCase {
  const SignInWithGoogleUseCase(this._repository);

  final AuthRepository _repository;

  Future<AuthSession> call() => _repository.signInWithGoogle();
}
