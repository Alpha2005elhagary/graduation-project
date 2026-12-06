using Ma3ak.Application.Common;

namespace Ma3ak.Application.Features.Auth;

/// <summary>
/// Short-lived one-time codes for password reset. The API never stores the
/// plain code longer than its lifetime and verifies it server-side.
/// </summary>
public interface IResetCodeStore
{
    /// <summary>Creates (or replaces) a 6-digit code for the email and returns it.</summary>
    string Issue(string email);

    /// <summary>Checks a code and consumes it on success.</summary>
    bool Validate(string email, string code);
}
