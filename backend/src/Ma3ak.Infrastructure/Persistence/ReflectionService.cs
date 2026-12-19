using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Reflections;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Common;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class ReflectionService : IReflectionService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public ReflectionService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Result<List<DailyReflectionDto>>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var list = await _db.Reflections.AsNoTracking()
            .Where(r => r.UserId == userId)
            .OrderBy(r => r.CheckInDate)
            .ToListAsync(ct);

        return Result<List<DailyReflectionDto>>.Success(list.Select(StateMappers.ToDto).ToList());
    }

    public async Task<Result<DailyReflectionDto>> AddAsync(Guid userId, DailyReflectionDto reflection, CancellationToken ct = default)
    {
        try
        {
            var r = Reflection.Create(
                userId,
                reflection.Content,
                reflection.BedtimeMood,
                DateOnly.Parse(reflection.DateKey),
                _clock.UtcNow,
                reflection.SentimentScore is null ? null : (short)reflection.SentimentScore);

            r.Id = Guid.TryParse(reflection.Id, out var rid) ? rid : r.Id;
            r.LoggedAt = DateTimeOffset.TryParse(reflection.Timestamp, out var ts) ? ts.ToUniversalTime() : _clock.UtcNow;

            _db.Reflections.Add(r);
            await _db.SaveChangesAsync(ct);
            return Result<DailyReflectionDto>.Success(StateMappers.ToDto(r));
        }
        catch (DomainException ex)
        {
            return Result<DailyReflectionDto>.Failure("reflection.invalid", ex.Message);
        }
    }
}
