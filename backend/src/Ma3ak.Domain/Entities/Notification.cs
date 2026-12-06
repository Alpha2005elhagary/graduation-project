using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class Notification
{
    private Notification()
    {
    }

    private Notification(Guid userId, Guid? habitId, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        UserId = userId;
        HabitId = habitId;
        TriggeredAt = now;
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public Guid? HabitId { get; private set; }
    public string HabitNameAr { get; private set; } = string.Empty;
    public string HabitNameEn { get; private set; } = string.Empty;
    public HabitType HabitType { get; private set; } = HabitType.Build;
    public PeakPeriod PeakPeriod { get; private set; } = PeakPeriod.Evening;
    public string ScheduledTime { get; private set; } = "20:00";
    public string TitleAr { get; private set; } = string.Empty;
    public string TitleEn { get; private set; } = string.Empty;
    public string BodyAr { get; private set; } = string.Empty;
    public string BodyEn { get; private set; } = string.Empty;
    public DateTimeOffset TriggeredAt { get; private set; }
    public bool IsRead { get; private set; }
    public bool IsUrgent { get; private set; }
    public bool MutedInBedtime { get; private set; }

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
