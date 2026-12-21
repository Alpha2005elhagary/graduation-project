using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class Notification
{
    public Notification()
    {
    }

    private Notification(Guid userId, Guid? habitId, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        UserId = userId;
        HabitId = habitId;
        TriggeredAt = now;
    }

    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid? HabitId { get; set; }
    public string? HabitKey { get; set; }
    public string HabitNameAr { get; set; } = string.Empty;
    public string HabitNameEn { get; set; } = string.Empty;
    public HabitType HabitType { get; set; } = HabitType.Build;
    public PeakPeriod PeakPeriod { get; set; } = PeakPeriod.Evening;
    public string ScheduledTime { get; set; } = "20:00";
    public string TitleAr { get; set; } = string.Empty;
    public string TitleEn { get; set; } = string.Empty;
    public string BodyAr { get; set; } = string.Empty;
    public string BodyEn { get; set; } = string.Empty;
    public DateTimeOffset TriggeredAt { get; set; }
    public bool IsRead { get; set; }
    public bool IsUrgent { get; set; }
    public bool MutedInBedtime { get; set; }

    public static Notification Create(Guid userId, Guid? habitId, DateTimeOffset now) => new(userId, habitId, now);

    public void SetContent(string habitNameAr, string habitNameEn, HabitType habitType, PeakPeriod peakPeriod,
        string scheduledTime, string titleAr, string titleEn, string bodyAr, string bodyEn,
        bool isUrgent, bool mutedInBedtime)
    {
        HabitNameAr = habitNameAr;
        HabitNameEn = habitNameEn;
        HabitType = habitType;
        PeakPeriod = peakPeriod;
        ScheduledTime = scheduledTime;
        TitleAr = titleAr;
        TitleEn = titleEn;
        BodyAr = bodyAr;
        BodyEn = bodyEn;
        IsUrgent = isUrgent;
        MutedInBedtime = mutedInBedtime;
    }

    public void MarkRead() => IsRead = true;
}
