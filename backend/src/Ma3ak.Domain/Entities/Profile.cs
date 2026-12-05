using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

/// <summary>حساب المستخدم العام — المفتاح هو نفس auth.users.id.</summary>
public sealed class Profile
{
    private Profile()
    {
    }

    private Profile(Guid id, string? email, string firstName, string lastName,
        string? avatarUrl, DateTimeOffset now)
    {
        Id = id;
        Email = email;
        FirstName = firstName;
        LastName = lastName;
        AvatarUrl = avatarUrl;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid Id { get; private set; }
    public string? Email { get; private set; }
    public string FirstName { get; private set; } = string.Empty;
    public string LastName { get; private set; } = string.Empty;
    public string? AvatarUrl { get; private set; }
    public string ProfileText { get; private set; } = string.Empty;
    public Language Language { get; private set; } = Language.Ar;
    public ThemeMode Theme { get; private set; } = ThemeMode.Light;
    public bool GuideSeen { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public string FullName => string.Join(' ', new[] { FirstName, LastName }
        .Where(part => !string.IsNullOrWhiteSpace(part)));

    public static Profile Create(Guid id, string? email, string firstName, string lastName,
        string? avatarUrl, DateTimeOffset now) =>
        new(id, email, firstName.Trim(), lastName.Trim(), avatarUrl, now);

    public void UpdateIdentity(string firstName, string lastName, string? avatarUrl, DateTimeOffset now)
    {
        FirstName = firstName.Trim();
        LastName = lastName.Trim();
        AvatarUrl = avatarUrl;
        UpdatedAt = now;
    }

    public void UpdatePreferences(string profileText, Language language, ThemeMode theme, DateTimeOffset now)
    {
        ProfileText = profileText;
        Language = language;
        Theme = theme;
        UpdatedAt = now;
    }

    public void MarkGuideSeen(DateTimeOffset now)
    {
        GuideSeen = true;
        UpdatedAt = now;
    }
}
