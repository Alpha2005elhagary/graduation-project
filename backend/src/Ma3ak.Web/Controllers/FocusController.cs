using System;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/focus")]
[Authorize]
public class FocusController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IStateService _state;
    public FocusController(ICurrentUser currentUser, IStateService state) { _currentUser = currentUser; _state = state; }

    [HttpGet]
    public async Task<ActionResult> Get(CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.GetFocusHistoryAsync(u.Value, ct));
    }

    [HttpPost]
    public async Task<ActionResult> Add([FromBody] FocusSessionRecordDto session, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        await _state.AddFocusSessionAsync(u.Value, session, ct);
        return NoContent();
    }
}
