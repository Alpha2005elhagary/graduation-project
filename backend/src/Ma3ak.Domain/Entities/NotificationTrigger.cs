namespace Ma3ak.Domain.Entities;

public sealed class NotificationTrigger
{
    private NotificationTrigger()
    {
    }

    public Guid UserId { get; private set; }
    public string TriggerKey { get; private set; } = string.Empty;
    public DateTimeOffset TriggeredAt { get; private set; }
}
