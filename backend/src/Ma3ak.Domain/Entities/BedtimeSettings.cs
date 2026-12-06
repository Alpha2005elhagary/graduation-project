using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class BedtimeSettings
{
    private BedtimeSettings()
    {
    }

    private BedtimeSettings(Guid userId, DateTimeOffset now)
    {
        UserId = userId;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid UserId { get; private set; }
    public bool Enabled { get; private set; } = true;
    public TimeOnly StartTime { get; private set; } = new(22, 30);
    public TimeOnly EndTime { get; private set; } = new(6, 30);
    public bool MuteNonEmergency { get; private set; }
    public bool WarmTintEnabled { get; private set; } = true;
    public BedtimeOverride ManualOverride { get; private set; } = BedtimeOverride.Auto;
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public static BedtimeSettings Create(Guid userId, DateTimeOffset now) => new(userId, now);

    public void Update(bool enabled, TimeOnly startTime, TimeOnly endTime, bool muteNonEmergency,
        bool warmTintEnabled, BedtimeOverride manualOverride, DateTimeOffset now)
    {
        Enabled = enabled;
        StartTime = startTime;
        EndTime = endTime;
        MuteNonEmergency = muteNonEmergency;
        WarmTintEnabled = warmTintEnabled;
        ManualOverride = manualOverride;
        UpdatedAt = now;
    }
}
