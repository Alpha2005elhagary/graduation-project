using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class ChatMessage
{
    public ChatMessage()
    {
    }

    private ChatMessage(Guid userId, ChatRole role, string content, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        UserId = userId;
        Role = role;
        Content = content;
        CreatedAt = now;
    }

    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public ChatRole Role { get; set; }
    public string Content { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; }

    public static ChatMessage Create(Guid userId, ChatRole role, string content, DateTimeOffset now) =>
        new(userId, role, content, now);
}
