namespace Ma3ak.Application.Common.Interfaces;

/// <summary>المستخدم الحالي (من JWT) — طبقة Application لا تعرف HttpContext.</summary>
public interface ICurrentUser
{
    Guid? Id { get; }
    string? Email { get; }
    bool IsAuthenticated { get; }
}
