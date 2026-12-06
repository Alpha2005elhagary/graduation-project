using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Reflections;
using Ma3ak.Application.Features.State;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/reflections")]
[Authorize]
public sealed class ReflectionsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IReflectionService _reflections;

    public ReflectionsController(ICurrentUser currentUser, IReflectionService reflections)
    {
        _currentUser = currentUser;
        _reflections = reflections;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _reflections.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] DailyReflectionDto reflection, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _reflections.AddAsync(userId.Value, reflection, ct)).ToActionResult();
    }
}
