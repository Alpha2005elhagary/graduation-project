using Ma3ak.Application.Common;
using Ma3ak.Application.Features.State;

namespace Ma3ak.Application.Features.Focus;

public interface IFocusService
{
    Task<Result<List<FocusSessionRecordDto>>> GetAsync(Guid userId, CancellationToken ct = default);
    Task<Result> AddAsync(Guid userId, FocusSessionRecordDto session, CancellationToken ct = default);
}
