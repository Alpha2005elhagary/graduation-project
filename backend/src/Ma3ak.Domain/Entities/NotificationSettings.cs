namespace Ma3ak.Domain.Entities;

public sealed class NotificationSettings
{
    private NotificationSettings()
    {
    }

    private NotificationSettings(Guid userId, DateTimeOffset now)
    {
        UserId = userId;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid UserId { get; private set; }
    public bool GlobalEnabled { get; private set; } = true;
    public bool BrowserPushEnabled { get; private set; }
    public bool SoundEnabled { get; private set; } = true;
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public static NotificationSettings Create(Guid userId, DateTimeOffset now) => new(userId, now);

    public void Update(bool globalEnabled, bool browserPushEnabled, bool soundEnabled, DateTimeOffset now)
    {
        GlobalEnabled = globalEnabled;
        BrowserPushEnabled = browserPushEnabled;
        SoundEnabled = soundEnabled;
        UpdatedAt = now;
    }
}
