/// Domain entities for authentication. No JSON, no HTTP, no Flutter.
class AuthUser {
  const AuthUser({
    required this.id,
    required this.email,
    this.firstName = '',
    this.lastName = '',
  });

  final String id;
  final String email;
  final String firstName;
  final String lastName;

  String get fullName => '$firstName $lastName'.trim();

  String get displayName => fullName.isEmpty ? email.split('@').first : fullName;
}

class AuthSession {
  const AuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
  });

  final String accessToken;
  final String refreshToken;
  final AuthUser user;
}
