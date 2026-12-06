using System;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/habits")]
[Authorize]
public class HabitsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IStateService _state;
    public HabitsController(ICurrentUser currentUser, IStateService state) { _currentUser = currentUser; _state = state; }

    [HttpGet]
    public async Task<ActionResult> Get(CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.GetHabitsAsync(u.Value, ct));
    }

    [HttpPost]
    public async Task<ActionResult> Create([FromBody] HabitDto habit, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.AddHabitAsync(u.Value, habit, ct));
    }

    [HttpPut("{id}")]
    public async Task<ActionResult> Update(string id, [FromBody] HabitDto habit, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        var r = await _state.UpdateHabitAsync(u.Value, id, habit, ct);
        return r is null ? NotFound() : Ok(r);
    }

    [HttpDelete("{id}")]
    public async Task<ActionResult> Delete(string id, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return await _state.DeleteHabitAsync(u.Value, id, ct) ? NoContent() : NotFound();
    }

    [HttpPost("{id}/checkins")]
    public async Task<ActionResult> AddCheckIn(string id, [FromBody] HabitCheckInDto checkIn, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.AddCheckInAsync(u.Value, id, checkIn, ct));
    }
}
