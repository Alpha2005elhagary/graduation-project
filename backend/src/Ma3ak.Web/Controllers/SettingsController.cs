using System;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/settings")]
[Authorize]
public class SettingsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IStateService _state;
    public SettingsController(ICurrentUser currentUser, IStateService state) { _currentUser = currentUser; _state = state; }

    [HttpGet("notifications")]
    public async Task<ActionResult> GetNotifications(CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.GetNotificationSettingsAsync(u.Value, ct));
    }

    [HttpPut("notifications")]
    public async Task<ActionResult> PutNotifications([FromBody] NotificationSettingsDto settings, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        await _state.SaveNotificationSettingsAsync(u.Value, settings, ct);
        return Ok(await _state.GetNotificationSettingsAsync(u.Value, ct));
    }

    [HttpGet("bedtime")]
    public async Task<ActionResult> GetBedtime(CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.GetBedtimeSettingsAsync(u.Value, ct));
    }

    [HttpPut("bedtime")]
    public async Task<ActionResult> PutBedtime([FromBody] BedtimeSettingsDto settings, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        await _state.SaveBedtimeSettingsAsync(u.Value, settings, ct);
        return Ok(await _state.GetBedtimeSettingsAsync(u.Value, ct));
    }
}
