namespace Ma3ak.Application.Features.Notifications;

/// <summary>
/// إعدادات مُذكِّر العادات الخلفي. تُقرأ من قسم Reminders في .env:
/// REMINDERS__ENABLED / REMINDERS__EMAILENABLED / REMINDERS__INTERVALMINUTES
/// / REMINDERS__WINDOWMINUTES.
/// </summary>
public sealed class ReminderOptions
{
    /// <summary>يشغّل/يوقف الخدمة كلها.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>يبعت إيميل تذكير للمستخدم (غير الإشعار داخل التطبيق).</summary>
    public bool EmailEnabled { get; set; } = true;

    /// <summary>كل كام دقيقة يفحص الخدمة المواعيد المستحقة.</summary>
    public int IntervalMinutes { get; set; } = 5;

    /// <summary>لو فات ميعاد التذكير أكتر من كذا دقيقة، يتجاهله (ما يبعتش تذكيرات قديمة).</summary>
    public int WindowMinutes { get; set; } = 60;
}
