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

    /// <summary>Checks a code without using it up, so a failed password save can be retried.</summary>
    bool Validate(string email, string code);

    /// <summary>Drops the code once the password was actually changed.</summary>
    void Consume(string email);
}
