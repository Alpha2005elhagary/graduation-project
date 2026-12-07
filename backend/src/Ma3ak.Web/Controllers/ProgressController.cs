using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/progress")]
[AllowAnonymous]
public sealed class ProgressController : ControllerBase
{
    [HttpPost("analyze")]
    public IActionResult Analyze([FromBody] ProgressAnalyzeRequest request)
    {
        // No AI provider configured on the server -> client uses its local analysis.
        return Ok(new { localFallback = true });
    }

    public sealed record ProgressAnalyzeRequest(
        string? UserName,
        int? RangeDays,
        object? Metrics,
        object? HabitBreakdowns,
        int? ReflectionsCount,
        string? Lang);
}
