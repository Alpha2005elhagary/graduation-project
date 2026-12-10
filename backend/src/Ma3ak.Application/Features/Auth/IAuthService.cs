using Ma3ak.Application.Common;

namespace Ma3ak.Application.Features.Auth;

/// <summary>
/// تسجيل الدخول/الإنشاء عبر Supabase Auth من جهة الخادم (لأغراض الاختبار والديمو).
/// التطبيقات الفعلية يمكنها استخدام Supabase Auth مباشرة من العميل.
/// </summary>
public interface IAuthService
{
    Task<Result<AuthSessionDto>> LoginAsync(LoginRequest request, CancellationToken ct = default);

    /// <summary>Creates the account (email already confirmed) and returns a session.</summary>
    Task<Result<AuthSessionDto>> RegisterAsync(RegisterRequest request, CancellationToken ct = default);

    /// <summary>Keeps a signed-in session alive after the 1-hour access token ends.</summary>
    Task<Result<AuthSessionDto>> RefreshAsync(string refreshToken, CancellationToken ct = default);

    Task<Result<AuthUserDto>> FindUserByEmailAsync(string email, CancellationToken ct = default);

    Task<Result<bool>> UpdatePasswordAsync(
        string email,
        string newPassword,
        string? lang = null,
        CancellationToken ct = default);
}
