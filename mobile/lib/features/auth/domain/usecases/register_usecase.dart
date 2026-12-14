import '../entities/auth_session.dart';
import '../repositories/auth_repository.dart';

class RegisterUseCase {
  const RegisterUseCase(this._repository);

  final AuthRepository _repository;

  Future<AuthSession> call({
    required String email,
    required String password,
    String? firstName,
    String? lastName,
  }) =>
      _repository.register(
        email: email,
        password: password,
        firstName: firstName,
        lastName: lastName,
      );
}
