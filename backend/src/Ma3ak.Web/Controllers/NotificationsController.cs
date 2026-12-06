using System;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/notifications")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IStateService _state;
    public NotificationsController(ICurrentUser currentUser, IStateService state) { _currentUser = currentUser; _state = state; }

    [HttpGet]
    public async Task<ActionResult> Get(CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.GetNotificationsAsync(u.Value, ct));
    }

    [HttpPost("{id}/read")]
    public async Task<ActionResult> Read(string id, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        await _state.MarkNotificationReadAsync(u.Value, id, ct);
        return NoContent();
    }

    [HttpGet("triggers")]
    public async Task<ActionResult> GetTriggers(CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.GetTriggeredKeysAsync(u.Value, ct));
    }

    [HttpPut("triggers")]
    public async Task<ActionResult> PutTriggers([FromBody] List<string> keys, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        await _state.SaveTriggeredKeysAsync(u.Value, keys, ct);
        return Ok(keys);
    }
}
