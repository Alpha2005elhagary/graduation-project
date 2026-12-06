using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Challenges;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/challenges")]
[Authorize]
public class ChallengesController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IChallengeService _challenges;

    public ChallengesController(ICurrentUser currentUser, IChallengeService challenges)
    {
        _currentUser = currentUser;
        _challenges = challenges;
    }

    [HttpGet]
    public async Task<ActionResult<List<ChallengeDto>>> GetAll(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        return Ok(await _challenges.GetChallengesAsync(userId.Value, ct));
    }

    [HttpPost("{id}/join")]
    public async Task<IActionResult> Join(string id, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        var ok = await _challenges.JoinAsync(userId.Value, id, ct);
        return ok ? NoContent() : NotFound();
    }

    [HttpDelete("{id}/join")]
    public async Task<IActionResult> Leave(string id, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        var ok = await _challenges.LeaveAsync(userId.Value, id, ct);
        return ok ? NoContent() : NotFound();
    }
}
