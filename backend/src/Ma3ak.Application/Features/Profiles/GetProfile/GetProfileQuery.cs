using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Profiles;
using Ma3ak.Domain.Entities;

namespace Ma3ak.Application.Features.Profiles.GetProfile;

public sealed record GetProfileQuery(Guid UserId);

public sealed class GetProfileQueryHandler
{
    private readonly IProfileRepository _profiles;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IClock _clock;

    public GetProfileQueryHandler(IProfileRepository profiles, IUnitOfWork unitOfWork, IClock clock)
    {
        _profiles = profiles;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task<Result<ProfileDto>> HandleAsync(GetProfileQuery query, CancellationToken ct = default)
    {
        var profile = await _profiles.GetByIdAsync(query.UserId, ct);
        if (profile is null)
        {
            // Fallback: trigger should have created it; create a minimal one if missing.
            profile = Profile.Create(query.UserId, null, string.Empty, string.Empty, null, _clock.UtcNow);
            await _profiles.AddAsync(profile, ct);
            await _unitOfWork.SaveChangesAsync(ct);
        }

        return Result<ProfileDto>.Success(Map(profile));
    }

    private static ProfileDto Map(Profile p) => new(
        p.Id, p.Email, p.FirstName, p.LastName, p.AvatarUrl, p.ProfileText,
        p.Language.ToString().ToLowerInvariant(), p.Theme.ToString().ToLowerInvariant(),
        p.GuideSeen, p.CreatedAt, p.UpdatedAt);
}
