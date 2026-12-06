using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Ma3ak.Application.Features.Tasks;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/tasks")]
[Authorize]
public sealed class TasksController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly ITaskService _tasks;

    public TasksController(ICurrentUser currentUser, ITaskService tasks)
    {
        _currentUser = currentUser;
        _tasks = tasks;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _tasks.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] TaskItemDto task, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _tasks.AddAsync(userId.Value, task, ct)).ToActionResult();
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] TaskItemDto task, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _tasks.UpdateAsync(userId.Value, id, task, ct)).ToActionResult();
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _tasks.DeleteAsync(userId.Value, id, ct)).ToActionResult();
    }

    [HttpPost("{id}/subtasks/{subId}/toggle")]
    public async Task<IActionResult> ToggleSubTask(string id, string subId, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _tasks.ToggleSubTaskAsync(userId.Value, id, subId, ct)).ToActionResult();
    }
}
