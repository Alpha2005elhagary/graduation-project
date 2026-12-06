using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Settings;
using Ma3ak.Application.Features.State;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/settings")]
[Authorize]
public sealed class SettingsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly ISettingsService _settings;

    public SettingsController(ICurrentUser currentUser, ISettingsService settings)
    {
        _currentUser = currentUser;
        _settings = settings;
    }

    [HttpGet("notifications")]
    public async Task<IActionResult> GetNotifications(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized()
            : (await _settings.GetNotificationSettingsAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPut("notifications")]
    public async Task<IActionResult> SaveNotifications([FromBody] NotificationSettingsDto settings, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized()
            : (await _settings.SaveNotificationSettingsAsync(userId.Value, settings, ct)).ToActionResult();
    }

    [HttpGet("bedtime")]
    public async Task<IActionResult> GetBedtime(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized()
            : (await _settings.GetBedtimeSettingsAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPut("bedtime")]
    public async Task<IActionResult> SaveBedtime([FromBody] BedtimeSettingsDto settings, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized()
            : (await _settings.SaveBedtimeSettingsAsync(userId.Value, settings, ct)).ToActionResult();
    }
}
