using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Profiles;
using Ma3ak.Application.Features.Profiles.GetProfile;
using Ma3ak.Application.Features.Profiles.UpdateProfile;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/me")]
[Authorize]
public sealed class MeController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly GetProfileQueryHandler _getProfile;
    private readonly UpdateProfileCommandHandler _updateProfile;

    public MeController(ICurrentUser currentUser, GetProfileQueryHandler getProfile,
        UpdateProfileCommandHandler updateProfile)
    {
        _currentUser = currentUser;
        _getProfile = getProfile;
        _updateProfile = updateProfile;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (_currentUser.Id is not { } userId)
        {
            return Unauthorized();
        }

        var result = await _getProfile.HandleAsync(new GetProfileQuery(userId), ct);
        return result.IsSuccess ? Ok(result.Value) : Problem(result.Error!.Message);
    }

    [HttpPut]
    public async Task<IActionResult> Put([FromBody] UpdateProfileRequest request, CancellationToken ct)
    {
        if (_currentUser.Id is not { } userId)
        {
            return Unauthorized();
        }

        var command = new UpdateProfileCommand(
            userId, request.FirstName, request.LastName, request.AvatarUrl,
            request.ProfileText, request.Language, request.Theme, request.GuideSeen);

        var result = await _updateProfile.HandleAsync(command, ct);
        return result.IsSuccess ? Ok(result.Value) : BadRequest(result.Error);
    }
}

public sealed record UpdateProfileRequest(
    string FirstName,
    string LastName,
    string? AvatarUrl,
    string ProfileText,
    string Language,
    string Theme,
    bool GuideSeen);
