using System.Linq;

namespace Ma3ak.Application.Features.Auth;

/// <summary>
/// One password policy for sign-up and reset: at least 8 characters with a
/// lowercase letter, an uppercase letter, a digit and a symbol — matching the
/// policy configured in Supabase. This keeps the error text consistent.
/// </summary>
public static class PasswordPolicy
{
    public const int MinLength = 8;

    public static string? Validate(string? password, bool arabic = true)
    {
        if (string.IsNullOrWhiteSpace(password))
        {
            return arabic ? "كلمة المرور مطلوبة." : "Password is required.";
        }

        if (password.Length < MinLength)
        {
            return arabic
                ? $"كلمة المرور يجب ألا تقل عن {MinLength} أحرف."
                : $"Password must be at least {MinLength} characters.";
        }

        if (!password.Any(char.IsLower))
        {
            return arabic
                ? "كلمة المرور لازم تحتوي على حرف صغير (a-z)."
                : "Password must contain a lowercase letter.";
        }

        if (!password.Any(char.IsUpper))
        {
            return arabic
                ? "كلمة المرور لازم تحتوي على حرف كبير (A-Z)."
                : "Password must contain an uppercase letter.";
        }

        if (!password.Any(char.IsDigit))
        {
            return arabic
                ? "كلمة المرور لازم تحتوي على رقم واحد على الأقل."
                : "Password must contain at least one number.";
        }

        // Supabase's current policy also requires a symbol such as ! @ # $ %
        if (!password.Any(c => !char.IsLetterOrDigit(c) && !char.IsWhiteSpace(c)))
        {
            return arabic
                ? "كلمة المرور لازم تحتوي على رمز واحد على الأقل (@ # $ ! % ...)."
                : "Password must contain at least one symbol (! @ # $ % ...).";
        }

        return null;
    }

    /// <summary>Accepts Arabic-Indic (٠-٩) and Persian (۰-۹) digits for OTP codes.</summary>
    public static string NormalizeDigits(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        return new string(value.Select(ToAsciiDigit).ToArray());
    }

    private static char ToAsciiDigit(char c) => c switch
    {
        >= '\u0660' and <= '\u0669' => (char)('0' + (c - '\u0660')),
        >= '\u06F0' and <= '\u06F9' => (char)('0' + (c - '\u06F0')),
        _ => c,
    };
}
