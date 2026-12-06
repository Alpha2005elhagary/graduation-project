using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Proofs;
using Ma3ak.Application.Features.State;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/proofs")]
[Authorize]
public sealed class ProofsController : ControllerBase
{
    private readonly ICurrentUser _currentUser;
    private readonly IProofService _proofs;

    public ProofsController(ICurrentUser currentUser, IProofService proofs)
    {
        _currentUser = currentUser;
        _proofs = proofs;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _proofs.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost]
    public async Task<IActionResult> Submit([FromBody] HabitProofRecordDto proof, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null ? Unauthorized() : (await _proofs.SubmitAsync(userId.Value, proof, ct)).ToActionResult();
    }
}
