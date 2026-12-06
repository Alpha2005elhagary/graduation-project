using Ma3ak.Application.Common;
using Ma3ak.Application.Features.State;

namespace Ma3ak.Application.Features.Tasks;

public interface ITaskService
{
    Task<Result<List<TaskItemDto>>> GetAsync(Guid userId, CancellationToken ct = default);
    Task<Result<TaskItemDto>> AddAsync(Guid userId, TaskItemDto task, CancellationToken ct = default);
    Task<Result<TaskItemDto>> UpdateAsync(Guid userId, string taskId, TaskItemDto task, CancellationToken ct = default);
    Task<Result> DeleteAsync(Guid userId, string taskId, CancellationToken ct = default);
    Task<Result> ToggleSubTaskAsync(Guid userId, string taskId, string subTaskId, CancellationToken ct = default);
}
