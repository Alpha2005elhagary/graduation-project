namespace Ma3ak.Application.Features.Auth;

public sealed record LoginRequest(string Email, string Password);

public sealed record RefreshRequest(string RefreshToken);

public sealed record RegisterRequest(
    string Email,
    string Password,
    string? FirstName = null,
    string? LastName = null,
    string? Lang = null);

public sealed record ForgotPasswordRequest(string Email, string? Lang = null);

public sealed record ResetPasswordRequest(
    string Email,
    string Otp,
    string NewPassword,
    string? Lang = null);

public sealed record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword,
    string? Lang = null);

public sealed record AuthUserDto(
    string Id,
    string Email,
    string? FirstName = null,
    string? LastName = null);

public sealed record AuthSessionDto(
    string AccessToken,
    string RefreshToken,
    string TokenType,
    int ExpiresIn,
    AuthUserDto User);
