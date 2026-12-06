using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class HabitReminder
{
    private HabitReminder()
    {
    }

    private HabitReminder(Guid habitId, Guid userId, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        HabitId = habitId;
        UserId = userId;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid Id { get; private set; }
    public Guid HabitId { get; private set; }
    public Guid UserId { get; private set; }
    public bool Enabled { get; private set; } = true;
    public PeakPeriod PeakPeriod { get; private set; } = PeakPeriod.Evening;
    public TimeOnly ReminderTime { get; private set; } = new(20, 0);
    public bool SmartAdaptive { get; private set; }
    public DateTimeOffset? SnoozedUntil { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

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
