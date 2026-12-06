using Ma3ak.Application.Common;

namespace Ma3ak.Application.Features.Auth;

/// <summary>
/// تسجيل الدخول/الإنشاء عبر Supabase Auth من جهة الخادم (لأغراض الاختبار والديمو).
/// التطبيقات الفعلية يمكنها استخدام Supabase Auth مباشرة من العميل.
/// </summary>
public interface IAuthService
{
    Task<Result<AuthSessionDto>> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<Result<AuthUserDto>> RegisterAsync(LoginRequest request, CancellationToken ct = default);
}
