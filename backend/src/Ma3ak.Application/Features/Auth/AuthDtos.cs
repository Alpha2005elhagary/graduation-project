namespace Ma3ak.Application.Features.Auth;

public sealed record LoginRequest(string Email, string Password);

public sealed record AuthUserDto(string Id, string Email);

public sealed record AuthSessionDto(
    string AccessToken,
    string RefreshToken,
    string TokenType,
    int ExpiresIn,
    AuthUserDto User);
