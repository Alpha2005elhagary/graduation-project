namespace Ma3ak.Application.Features.Notifications;

/// <summary>
/// قرار "هل التذكير مستحق دلوقتي؟" — دالة خالصة عشان تتختبر بسهولة.
/// </summary>
public static class ReminderWindow
{
    /// <summary>
    /// true لو الوقت الحالي عدّى ميعاد التذكير بأقل من <paramref name="windowMinutes"/>.
    /// الوقت بيتلف حول الـ 24 ساعة، فميعاد 23:50 ووقت 00:05 = فرق 15 دقيقة.
    /// </summary>
    public static bool IsDue(TimeOnly now, TimeOnly reminderAt, int windowMinutes)
    {
        if (windowMinutes <= 0)
        {
            return false;
        }

        var minutesSince = (now - reminderAt).TotalMinutes; // يلف تلقائياً على 24 ساعة
        return minutesSince >= 0 && minutesSince < windowMinutes;
    }
}
