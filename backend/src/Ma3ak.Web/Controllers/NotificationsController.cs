using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Notifications;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/notifications")]
[Authorize]
public sealed class NotificationsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly INotificationService _notifications;

    public NotificationsController(ICurrentUser currentUser, INotificationService notifications)
    {
        _currentUser = currentUser;
        _notifications = notifications;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized()
            : (await _notifications.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost("{id}/read")]
    public async Task<IActionResult> Read(string id, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized()
            : (await _notifications.MarkReadAsync(userId.Value, id, ct)).ToActionResult();
    }

    [HttpGet("triggers")]
    public async Task<IActionResult> GetTriggers(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized()
            : (await _notifications.GetTriggeredKeysAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPut("triggers")]
    public async Task<IActionResult> PutTriggers([FromBody] List<string> keys, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();

        var result = await _notifications.SaveTriggeredKeysAsync(userId.Value, keys, ct);
        return result.IsSuccess ? Ok(keys) : result.ToActionResult();
    }
}
