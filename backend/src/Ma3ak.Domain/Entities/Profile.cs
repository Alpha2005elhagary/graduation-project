using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

/// <summary>حساب المستخدم العام — المفتاح هو نفس auth.users.id.</summary>
public sealed class Profile
{
    public Profile()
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

    public Guid Id { get; set; }
    public string? Email { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public string ProfileText { get; set; } = string.Empty;
    public string UserGender { get; set; } = "auto";
    public string? SnoozedUntilJson { get; set; }
    public string? CoachProfileJson { get; set; }
    public string? LearnedFactsJson { get; set; }
    public Language Language { get; set; } = Language.Ar;
    public ThemeMode Theme { get; set; } = ThemeMode.Light;
    public bool GuideSeen { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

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
