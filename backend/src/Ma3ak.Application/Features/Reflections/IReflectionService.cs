using Ma3ak.Application.Common;
using Ma3ak.Application.Features.State;

namespace Ma3ak.Application.Features.Reflections;

public interface IReflectionService
{
    Task<Result<List<DailyReflectionDto>>> GetAsync(Guid userId, CancellationToken ct = default);
    Task<Result<DailyReflectionDto>> AddAsync(Guid userId, DailyReflectionDto reflection, CancellationToken ct = default);
}
