using Ma3ak.Domain.Enums;

namespace Ma3ak.Application.Features.Profiles;

public sealed record ProfileDto(
    Guid Id,
    string? Email,
    string FirstName,
    string LastName,
    string? AvatarUrl,
    string ProfileText,
    string Language,
    string Theme,
    bool GuideSeen,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt)
{
    public string FullName => string.Join(' ', new[] { FirstName, LastName }
        .Where(p => !string.IsNullOrWhiteSpace(p)));
}
