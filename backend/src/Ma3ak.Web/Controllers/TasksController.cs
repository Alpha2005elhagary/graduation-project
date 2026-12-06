using System;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/tasks")]
[Authorize]
public class TasksController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IStateService _state;
    public TasksController(ICurrentUser currentUser, IStateService state) { _currentUser = currentUser; _state = state; }

    [HttpGet]
    public async Task<ActionResult> Get(CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.GetTasksAsync(u.Value, ct));
    }

    [HttpPost]
    public async Task<ActionResult> Create([FromBody] TaskItemDto task, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return Ok(await _state.AddTaskAsync(u.Value, task, ct));
    }

    [HttpPut("{id}")]
    public async Task<ActionResult> Update(string id, [FromBody] TaskItemDto task, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        var r = await _state.UpdateTaskAsync(u.Value, id, task, ct);
        return r is null ? NotFound() : Ok(r);
    }

    [HttpDelete("{id}")]
    public async Task<ActionResult> Delete(string id, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return await _state.DeleteTaskAsync(u.Value, id, ct) ? NoContent() : NotFound();
    }

    [HttpPost("{id}/subtasks/{subId}/toggle")]
    public async Task<ActionResult> ToggleSub(string id, string subId, CancellationToken ct)
    {
        var u = _currentUser.Id; if (u is null) return Unauthorized();
        return await _state.ToggleSubTaskAsync(u.Value, id, subId, ct) ? NoContent() : NotFound();
    }
}
