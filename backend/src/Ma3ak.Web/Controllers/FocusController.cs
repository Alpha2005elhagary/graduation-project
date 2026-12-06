using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Focus;
using Ma3ak.Application.Features.State;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/focus")]
[Authorize]
public sealed class FocusController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IFocusService _focus;

    public FocusController(ICurrentUser currentUser, IFocusService focus)
    {
        _currentUser = currentUser;
        _focus = focus;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _focus.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost]
    public async Task<IActionResult> Add([FromBody] FocusSessionRecordDto session, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _focus.AddAsync(userId.Value, session, ct)).ToActionResult();
    }
}
