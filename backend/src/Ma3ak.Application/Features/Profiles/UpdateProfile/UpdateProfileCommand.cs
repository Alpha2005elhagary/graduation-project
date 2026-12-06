using Ma3ak.Application.Common;
using Ma3ak.Domain.Enums;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Profiles;

namespace Ma3ak.Application.Features.Profiles.UpdateProfile;

public sealed record UpdateProfileCommand(
    Guid UserId,
    string FirstName,
    string LastName,
    string? AvatarUrl,
    string ProfileText,
    string Language,
    string Theme,
    bool GuideSeen);

public sealed class UpdateProfileCommandHandler
{
    private readonly IProfileRepository _profiles;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IClock _clock;

    public UpdateProfileCommandHandler(IProfileRepository profiles, IUnitOfWork unitOfWork, IClock clock)
    {
        _profiles = profiles;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task<Result<ProfileDto>> HandleAsync(UpdateProfileCommand command, CancellationToken ct = default)
    {
        var profile = await _profiles.GetByIdAsync(command.UserId, ct);
        if (profile is null)
        {
            return Result<ProfileDto>.Failure("profile.not_found", "Profile not found.");
        }

        if (!Enum.TryParse<Domain.Enums.Language>(command.Language, true, out var lang))
        {
            return Result<ProfileDto>.Failure("profile.invalid_language", "Language must be 'ar' or 'en'.");
        }

        if (!Enum.TryParse<Domain.Enums.ThemeMode>(command.Theme, true, out var theme))
        {
            return Result<ProfileDto>.Failure("profile.invalid_theme", "Theme must be 'light' or 'dark'.");
        }

        profile.UpdateIdentity(command.FirstName, command.LastName, command.AvatarUrl, _clock.UtcNow);
        profile.UpdatePreferences(command.ProfileText, lang, theme, _clock.UtcNow);
        if (command.GuideSeen)
        {
            profile.MarkGuideSeen(_clock.UtcNow);
        }

        _profiles.Update(profile);
        await _unitOfWork.SaveChangesAsync(ct);

        return Result<ProfileDto>.Success(new ProfileDto(
            profile.Id, profile.Email, profile.FirstName, profile.LastName, profile.AvatarUrl,
            profile.ProfileText, profile.Language.ToString().ToLowerInvariant(),
            profile.Theme.ToString().ToLowerInvariant(), profile.GuideSeen, profile.CreatedAt, profile.UpdatedAt));
    }
}
