using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Habits;
using Ma3ak.Application.Features.State;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/habits")]
[Authorize]
public sealed class HabitsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IHabitService _habits;

    public HabitsController(ICurrentUser currentUser, IHabitService habits)
    {
        _currentUser = currentUser;
        _habits = habits;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] HabitDto habit, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.AddAsync(userId.Value, habit, ct)).ToActionResult();
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] HabitDto habit, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.UpdateAsync(userId.Value, id, habit, ct)).ToActionResult();
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.DeleteAsync(userId.Value, id, ct)).ToActionResult();
    }

    [HttpPost("{id}/checkins")]
    public async Task<IActionResult> AddCheckIn(string id, [FromBody] HabitCheckInDto checkIn, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.AddCheckInAsync(userId.Value, id, checkIn, ct)).ToActionResult();
    }
}
