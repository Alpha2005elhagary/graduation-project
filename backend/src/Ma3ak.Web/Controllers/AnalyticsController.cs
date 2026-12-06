using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Analytics;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/analytics")]
[Authorize]
public class AnalyticsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IAnalyticsService _analytics;

    public AnalyticsController(ICurrentUser currentUser, IAnalyticsService analytics)
    {
        _currentUser = currentUser;
        _analytics = analytics;
    }

    [HttpGet("level")]
    public async Task<ActionResult<LevelProgressDto>> Level(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        return Ok(await _analytics.GetLevelProgressAsync(userId.Value, ct));
    }

    [HttpGet("trophies")]
    public async Task<ActionResult<List<TrophyStatusDto>>> Trophies(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        return Ok(await _analytics.GetTrophiesAsync(userId.Value, ct));
    }

    [HttpGet("weekly-sentiment")]
    public async Task<ActionResult<WeeklySentimentDto>> WeeklySentiment(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        return Ok(await _analytics.GetWeeklySentimentAsync(userId.Value, ct));
    }

    [HttpGet("progress")]
    public async Task<ActionResult<ProgressAnalysisDto>> Progress([FromQuery] int rangeDays, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        if (userId is null) return Unauthorized();
        return Ok(await _analytics.GetProgressAsync(userId.Value, rangeDays, ct));
    }
}
