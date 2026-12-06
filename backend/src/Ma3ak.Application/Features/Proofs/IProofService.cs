using Ma3ak.Application.Common;
using Ma3ak.Application.Features.State;

namespace Ma3ak.Application.Features.Proofs;

public interface IProofService
{
    Task<Result<List<HabitProofRecordDto>>> GetAsync(Guid userId, CancellationToken ct = default);
    Task<Result<HabitProofRecordDto>> SubmitAsync(Guid userId, HabitProofRecordDto proof, CancellationToken ct = default);
}
