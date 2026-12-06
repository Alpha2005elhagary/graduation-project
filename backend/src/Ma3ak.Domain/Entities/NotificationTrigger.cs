namespace Ma3ak.Domain.Entities;

public sealed class NotificationTrigger
{
    public NotificationTrigger()
    {
    }

    public Guid UserId { get; set; }
    public string TriggerKey { get; set; } = string.Empty;
    public DateTimeOffset TriggeredAt { get; set; }
}
