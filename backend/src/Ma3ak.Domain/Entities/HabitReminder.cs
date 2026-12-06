using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class HabitReminder
{
    public HabitReminder()
    {
    }

    private HabitReminder(Guid habitId, Guid userId, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        HabitId = habitId;
        UserId = userId;
        UpdatedAt = now;
    }

    public Guid Id { get; set; }
    public Guid HabitId { get; set; }
    public Guid UserId { get; set; }
    public bool Enabled { get; set; } = true;
    public PeakPeriod PeakPeriod { get; set; } = PeakPeriod.Evening;
    public TimeOnly ReminderTime { get; set; } = new(20, 0);
    public bool SmartAdaptive { get; set; }
    public DateTimeOffset? SnoozedUntil { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    public static HabitReminder Create(Guid habitId, Guid userId, DateTimeOffset now) => new(habitId, userId, now);

    public void Update(bool enabled, PeakPeriod peakPeriod, TimeOnly reminderTime, bool smartAdaptive, DateTimeOffset now)
    {
        Enabled = enabled;
        PeakPeriod = peakPeriod;
        ReminderTime = reminderTime;
        SmartAdaptive = smartAdaptive;
        UpdatedAt = now;
    }

    public void SnoozeUntil(DateTimeOffset until, DateTimeOffset now)
    {
        SnoozedUntil = until;
        UpdatedAt = now;
    }
}
