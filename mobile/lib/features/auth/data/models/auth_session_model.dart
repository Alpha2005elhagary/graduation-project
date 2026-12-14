import '../../domain/entities/auth_session.dart';

/// Maps the API JSON to the auth entities.
class AuthSessionModel {
  const AuthSessionModel({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
  });

  final String accessToken;
  final String refreshToken;
  final AuthUserModel user;

  factory AuthSessionModel.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic> user =
        (json['user'] as Map<String, dynamic>?) ?? <String, dynamic>{};
    return AuthSessionModel(
      accessToken: (json['accessToken'] ?? json['access_token'] ?? '') as String,
      refreshToken: (json['refreshToken'] ?? json['refresh_token'] ?? '') as String,
      user: AuthUserModel.fromJson(user),
    );
  }

  AuthSession toEntity() => AuthSession(
        accessToken: accessToken,
        refreshToken: refreshToken,
        user: user.toEntity(),
      );
}

class AuthUserModel {
  const AuthUserModel({
    required this.id,
    required this.email,
    this.firstName = '',
    this.lastName = '',
  });

  final String id;
  final String email;
  final String firstName;
  final String lastName;

  factory AuthUserModel.fromJson(Map<String, dynamic> json) => AuthUserModel(
        id: (json['id'] ?? '') as String,
        email: (json['email'] ?? '') as String,
        firstName: (json['firstName'] ?? json['first_name'] ?? '') as String,
        lastName: (json['lastName'] ?? json['last_name'] ?? '') as String,
      );

  AuthUser toEntity() => AuthUser(
        id: id,
        email: email,
        firstName: firstName,
        lastName: lastName,
      );
}
