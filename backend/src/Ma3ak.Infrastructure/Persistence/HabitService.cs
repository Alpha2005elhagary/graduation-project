using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Habits;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Common;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class HabitService : IHabitService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public HabitService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Result<List<HabitDto>>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var habits = await _db.Habits.AsNoTracking()
            .Include(h => h.CheckIns)
            .Where(h => h.UserId == userId)
            .ToListAsync(ct);

        return Result<List<HabitDto>>.Success(habits.Select(StateMappers.ToDto).ToList());
    }

    public async Task<Result<HabitDto>> AddAsync(Guid userId, HabitDto habit, CancellationToken ct = default)
    {
        try
        {
            var h = Habit.Create(
                userId,
                habit.NameAr,
                habit.NameEn,
                StateMappers.ParseHabitType(habit.Type),
                StateMappers.ParseCategory(habit.Category),
                habit.GoalDays,
                habit.UnitAr,
                habit.UnitEn,
                habit.MotivationWhy,
                sortOrder: 0,
                _clock.UtcNow);

            h.Id = Guid.TryParse(habit.Id, out var hid) ? hid : h.Id;
            h.StreakDays = habit.StreakDays;

            if (habit.Archived)
            {
                h.Archive(_clock.UtcNow);
            }

            _db.Habits.Add(h);
            await _db.SaveChangesAsync(ct);
            return Result<HabitDto>.Success(StateMappers.ToDto(h));
        }
        catch (DomainException ex)
        {
            return Result<HabitDto>.Failure("habit.invalid", ex.Message);
        }
    }

    public async Task<Result<HabitDto>> UpdateAsync(Guid userId, string habitId, HabitDto habit, CancellationToken ct = default)
    {
        if (!Guid.TryParse(habitId, out var hid))
        {
            return Result<HabitDto>.Failure("habit.invalid_id", "Habit id is invalid.");
        }

        var h = await _db.Habits.Include(x => x.CheckIns)
            .FirstOrDefaultAsync(x => x.Id == hid && x.UserId == userId, ct);
        if (h is null)
        {
            return Result<HabitDto>.Failure("habit.not_found", "Habit not found.");
        }

        try
        {
            h.UpdateDetails(
                habit.NameAr,
                habit.NameEn,
                StateMappers.ParseHabitType(habit.Type),
                StateMappers.ParseCategory(habit.Category),
                habit.GoalDays,
                habit.UnitAr,
                habit.UnitEn,
                habit.MotivationWhy,
                _clock.UtcNow);

            h.StreakDays = habit.StreakDays;
            h.ArchivedAt = null;

            if (habit.Archived && !h.Archived)
            {
                h.Archive(_clock.UtcNow);
            }
            else if (!habit.Archived && h.Archived)
            {
                h.Restore(_clock.UtcNow);
            }

            await _db.SaveChangesAsync(ct);
            return Result<HabitDto>.Success(StateMappers.ToDto(h));
        }
        catch (DomainException ex)
        {
            return Result<HabitDto>.Failure("habit.invalid", ex.Message);
        }
    }

    public async Task<Result> DeleteAsync(Guid userId, string habitId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(habitId, out var hid))
        {
            return Result.Failure("habit.invalid_id", "Habit id is invalid.");
        }

        var h = await _db.Habits.FirstOrDefaultAsync(x => x.Id == hid && x.UserId == userId, ct);
        if (h is null)
        {
            return Result.Failure("habit.not_found", "Habit not found.");
        }

        _db.Habits.Remove(h);
        await _db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<HabitCheckInDto>> AddCheckInAsync(Guid userId, string habitId, HabitCheckInDto checkIn, CancellationToken ct = default)
    {
        if (!Guid.TryParse(habitId, out var hid))
        {
            return Result<HabitCheckInDto>.Failure("habit.invalid_id", "Habit id is invalid.");
        }

        var habit = await _db.Habits.Include(h => h.CheckIns)
            .FirstOrDefaultAsync(h => h.Id == hid && h.UserId == userId, ct);
        if (habit is null)
        {
            return Result<HabitCheckInDto>.Failure("habit.not_found", "Habit not found.");
        }

        try
        {
            var date = checkIn.DateKey is null ? _clock.TodayUtc : DateOnly.Parse(checkIn.DateKey);
            TimeOnly? loggedTime = checkIn.Timestamp is null ? null : TimeOnly.FromDateTime(DateTime.Parse(checkIn.Timestamp));

            var created = habit.RecordCheckIn(
                StateMappers.ParseOutcome(checkIn.Outcome),
                checkIn.Mood,
                checkIn.Craving,
                checkIn.Note,
                date,
                loggedTime,
                _clock.UtcNow);

            created.Id = Guid.TryParse(checkIn.Id, out var cid) ? cid : created.Id;
            created.LoggedHour = checkIn.LoggedHour ?? created.LoggedHour;

            // نضمن أن EF يتعامل مع السجل الجديد كـ Insert (لا Update).
            _db.HabitCheckIns.Add(created);

            // الـ streak يُحسب في الـ Domain، لا يُقبل من العميل.
            habit.RecalculateStreak(_clock.TodayUtc);

            await _db.SaveChangesAsync(ct);
            return Result<HabitCheckInDto>.Success(StateMappers.ToDto(created));
        }
        catch (DomainException ex)
        {
            return Result<HabitCheckInDto>.Failure("checkin.invalid", ex.Message);
        }
    }
}
