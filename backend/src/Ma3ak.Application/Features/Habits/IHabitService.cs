using Ma3ak.Application.Common;
using Ma3ak.Application.Features.State;

namespace Ma3ak.Application.Features.Habits;

public interface IHabitService
{
    Task<Result<List<HabitDto>>> GetAsync(Guid userId, CancellationToken ct = default);
    Task<Result<HabitDto>> AddAsync(Guid userId, HabitDto habit, CancellationToken ct = default);
    Task<Result<HabitDto>> UpdateAsync(Guid userId, string habitId, HabitDto habit, CancellationToken ct = default);
    Task<Result> DeleteAsync(Guid userId, string habitId, CancellationToken ct = default);
    Task<Result<HabitCheckInDto>> AddCheckInAsync(Guid userId, string habitId, HabitCheckInDto checkIn, CancellationToken ct = default);
}
