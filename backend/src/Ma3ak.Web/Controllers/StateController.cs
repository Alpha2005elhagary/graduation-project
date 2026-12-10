using System;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/state")]
[Authorize]
public class StateController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IStateService _state;

    public StateController(ICurrentUser currentUser, IStateService state)
    {
        _currentUser = currentUser;
        _state = state;
    }

    [HttpGet]
    public async Task<ActionResult<PersistedStateDto>> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        var state = await _state.GetStateAsync(userId.Value, ct);
        return Ok(state);
    }

    [HttpPut]
    public async Task<IActionResult> Put([FromBody] PersistedStateDto state, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        // The client already has this state. Re-reading it here doubled the time
        // of every save, so the endpoint just confirms the write.
        await _state.SaveStateAsync(userId.Value, state, ct);
        return NoContent();
    }

    [HttpPost("import")]
    public async Task<ActionResult<PersistedStateDto>> Import([FromBody] PersistedStateDto state, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        await _state.ImportAsync(userId.Value, state, ct);
        var fresh = await _state.GetStateAsync(userId.Value, ct);
        return Ok(fresh);
    }
}
