using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class ChatMessage
{
    private ChatMessage()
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

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public ChatRole Role { get; private set; }
    public string Content { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; private set; }

    public static ChatMessage Create(Guid userId, ChatRole role, string content, DateTimeOffset now) =>
        new(userId, role, content, now);
}
