using Ma3ak.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class HealthController : ControllerBase
{
    private readonly AppDbContext _db;

    public HealthController(AppDbContext db) => _db = db;

    [HttpGet]
    [AllowAnonymous]
    public IActionResult Get() => Ok(new { status = "ok", service = "ma3ak-api" });

    [HttpGet("db")]
    [AllowAnonymous]
    public async Task<IActionResult> Db(CancellationToken ct)
    {
        try
        {
            await _db.Database.ExecuteSqlRawAsync("SELECT 1", ct);
            return Ok(new { status = "ok", database = "connected" });
        }
        catch (Exception ex)
        {
            // Safe diagnostic only — type + message, no secrets.
            return StatusCode(503, new { status = "error", database = ex.GetType().Name, detail = ex.Message });
        }
    }
}
