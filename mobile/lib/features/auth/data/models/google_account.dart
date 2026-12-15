/// Tokens and profile data that Supabase returns after a Google sign-in.
class GoogleAccount {
  const GoogleAccount({
    required this.accessToken,
    required this.refreshToken,
    required this.userId,
    required this.email,
    required this.firstName,
    required this.lastName,
    this.avatarUrl,
  });

  final String accessToken;
  final String refreshToken;
  final String userId;
  final String email;
  final String firstName;
  final String lastName;
  final String? avatarUrl;
}
