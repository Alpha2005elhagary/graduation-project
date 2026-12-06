using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Ma3ak.Application.Features.Tasks;
using Ma3ak.Domain.Common;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class TaskService : ITaskService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public TaskService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Result<List<TaskItemDto>>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var tasks = await _db.Tasks.AsNoTracking()
            .Include(t => t.SubTasks)
            .Where(t => t.UserId == userId)
            .ToListAsync(ct);

        return Result<List<TaskItemDto>>.Success(tasks.Select(StateMappers.ToDto).ToList());
    }

    public async Task<Result<TaskItemDto>> AddAsync(Guid userId, TaskItemDto task, CancellationToken ct = default)
    {
        try
        {
            var t = TaskItem.Create(
                userId,
                task.TitleAr,
                task.TitleEn,
                task.DurationMinutes,
                task.ScheduledTime is null ? null : TimeOnly.Parse(task.ScheduledTime),
                StateMappers.ParseTaskCategory(task.Category),
                sortOrder: 0,
                _clock.UtcNow);

            t.Id = Guid.TryParse(task.Id, out var tid) ? tid : t.Id;
            t.Completed = task.Completed;
            _db.Tasks.Add(t);

            foreach (var s in task.SubTasks)
            {
                _db.TaskSubTasks.Add(new TaskSubTask
                {
                    Id = Guid.TryParse(s.Id, out var sid) ? sid : Guid.NewGuid(),
                    TaskId = t.Id,
                    Title = s.Title,
                    Completed = s.Completed,
                    SortOrder = 0,
                });
            }

            await _db.SaveChangesAsync(ct);
            var saved = await _db.Tasks.AsNoTracking().Include(x => x.SubTasks)
                .FirstAsync(x => x.Id == t.Id, ct);
            return Result<TaskItemDto>.Success(StateMappers.ToDto(saved));
        }
        catch (DomainException ex)
        {
            return Result<TaskItemDto>.Failure("task.invalid", ex.Message);
        }
    }

    public async Task<Result<TaskItemDto>> UpdateAsync(Guid userId, string taskId, TaskItemDto task, CancellationToken ct = default)
    {
        if (!Guid.TryParse(taskId, out var tid))
        {
            return Result<TaskItemDto>.Failure("task.invalid_id", "Task id is invalid.");
        }

        var t = await _db.Tasks.Include(x => x.SubTasks)
            .FirstOrDefaultAsync(x => x.Id == tid && x.UserId == userId, ct);
        if (t is null)
        {
            return Result<TaskItemDto>.Failure("task.not_found", "Task not found.");
        }

        if (task.DurationMinutes <= 0)
        {
            return Result<TaskItemDto>.Failure("task.invalid", "Duration must be greater than zero.");
        }

        t.TitleAr = task.TitleAr;
        t.TitleEn = task.TitleEn;
        t.DurationMinutes = task.DurationMinutes;
        t.ScheduledTime = task.ScheduledTime is null ? null : TimeOnly.Parse(task.ScheduledTime);
        t.Completed = task.Completed;
        t.Category = StateMappers.ParseTaskCategory(task.Category);
        t.UpdatedAt = _clock.UtcNow;

        await _db.SaveChangesAsync(ct);
        return Result<TaskItemDto>.Success(StateMappers.ToDto(t));
    }

    public async Task<Result> DeleteAsync(Guid userId, string taskId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(taskId, out var tid))
        {
            return Result.Failure("task.invalid_id", "Task id is invalid.");
        }

        var t = await _db.Tasks.FirstOrDefaultAsync(x => x.Id == tid && x.UserId == userId, ct);
        if (t is null)
        {
            return Result.Failure("task.not_found", "Task not found.");
        }

        _db.Tasks.Remove(t);
        await _db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> ToggleSubTaskAsync(Guid userId, string taskId, string subTaskId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(taskId, out var tid) || !Guid.TryParse(subTaskId, out var sid))
        {
            return Result.Failure("subtask.invalid_id", "Task or subtask id is invalid.");
        }

        var owns = await _db.Tasks.AnyAsync(t => t.Id == tid && t.UserId == userId, ct);
        if (!owns)
        {
            return Result.Failure("task.not_found", "Task not found.");
        }

        var subTask = await _db.TaskSubTasks.FirstOrDefaultAsync(s => s.Id == sid && s.TaskId == tid, ct);
        if (subTask is null)
        {
            return Result.Failure("subtask.not_found", "Subtask not found.");
        }

        subTask.Completed = !subTask.Completed;
        await _db.SaveChangesAsync(ct);
        return Result.Success();
    }
}
