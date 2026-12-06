namespace Ma3ak.Domain.Entities;

public sealed class NotificationSettings
{
    public NotificationSettings()
    {
    }

    private NotificationSettings(Guid userId, DateTimeOffset now)
    {
        UserId = userId;
        UpdatedAt = now;
    }

    public Guid UserId { get; set; }
    public bool GlobalEnabled { get; set; } = true;
    public bool BrowserPushEnabled { get; set; }
    public bool SoundEnabled { get; set; } = true;
    public DateTimeOffset UpdatedAt { get; set; }

    public static NotificationSettings Create(Guid userId, DateTimeOffset now) => new(userId, now);

    public void Update(bool globalEnabled, bool browserPushEnabled, bool soundEnabled, DateTimeOffset now)
    {
        GlobalEnabled = globalEnabled;
        BrowserPushEnabled = browserPushEnabled;
        SoundEnabled = soundEnabled;
        UpdatedAt = now;
    }
}
