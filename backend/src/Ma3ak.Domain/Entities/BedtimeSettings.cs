using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class BedtimeSettings
{
    public BedtimeSettings()
    {
    }

    private BedtimeSettings(Guid userId, DateTimeOffset now)
    {
        UserId = userId;
        UpdatedAt = now;
    }

    public Guid UserId { get; set; }
    public bool Enabled { get; set; } = true;
    public TimeOnly StartTime { get; set; } = new(22, 30);
    public TimeOnly EndTime { get; set; } = new(6, 30);
    public bool MuteNonEmergency { get; set; }
    public bool WarmTintEnabled { get; set; } = true;
    public BedtimeOverride ManualOverride { get; set; } = BedtimeOverride.Auto;
    public DateTimeOffset UpdatedAt { get; set; }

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
