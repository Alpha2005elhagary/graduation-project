using System;
using System.Globalization;

namespace Ma3ak.Infrastructure.Persistence;

/// <summary>
/// تحويل آمن للوقت الجاي من الواجهة. أي نص فاضي أو غير صالح يرجع null
/// بدل ما يرمي استثناء ويضيّع الحفظ كله.
/// </summary>
internal static class TimeParsing
{
    private static readonly string[] Formats =
    [
        "HH:mm", "H:mm", "HH:mm:ss", "H:mm:ss", "hh:mm tt", "h:mm tt",
    ];

    /// <summary>يرجع null لو النص فاضي أو مش وقت صحيح.</summary>
    public static TimeOnly? ParseOrNull(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        if (TimeOnly.TryParse(value.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
        {
            return parsed;
        }

        if (TimeOnly.TryParseExact(value.Trim(), Formats, CultureInfo.InvariantCulture,
                DateTimeStyles.None, out parsed))
        {
            return parsed;
        }

        return null;
    }

    /// <summary>نفس الفكرة لكن بقيمة افتراضية لما النص غير صالح.</summary>
    public static TimeOnly ParseOrDefault(string? value, TimeOnly fallback) =>
        ParseOrNull(value) ?? fallback;
}
