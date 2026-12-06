using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Focus;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Common;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class FocusService : IFocusService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public FocusService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Result<List<FocusSessionRecordDto>>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var list = await _db.FocusHistory.AsNoTracking()
            .Where(f => f.UserId == userId)
            .ToListAsync(ct);

        return Result<List<FocusSessionRecordDto>>.Success(list.Select(StateMappers.ToDto).ToList());
    }

    public async Task<Result> AddAsync(Guid userId, FocusSessionRecordDto session, CancellationToken ct = default)
    {
        var date = DateOnly.Parse(session.DateKey);
        var existing = await _db.FocusHistory
            .FirstOrDefaultAsync(f => f.UserId == userId && f.SessionDate == date, ct);

        try
        {
            if (existing is null)
            {
                var day = FocusDay.Create(userId, date, _clock.UtcNow);
                day.Add(session.Minutes, session.Sessions, _clock.UtcNow);
                _db.FocusHistory.Add(day);
            }
            else
            {
                existing.Add(session.Minutes, session.Sessions, _clock.UtcNow);
            }

            await _db.SaveChangesAsync(ct);
            return Result.Success();
        }
        catch (DomainException ex)
        {
            return Result.Failure("focus.invalid", ex.Message);
        }
    }
}
