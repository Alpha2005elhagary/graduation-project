using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Challenges;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class ChallengeService : IChallengeService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public ChallengeService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<List<ChallengeDto>> GetChallengesAsync(Guid userId, CancellationToken ct = default)
    {
        var challenges = await _db.Challenges.AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.Id)
            .ToListAsync(ct);

        var counts = await _db.ChallengeParticipants.AsNoTracking()
            .GroupBy(p => p.ChallengeId)
            .Select(g => new { ChallengeId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ChallengeId, x => x.Count, ct);

        var joined = await _db.ChallengeParticipants.AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => p.ChallengeId)
            .ToListAsync(ct);

        var joinedSet = joined.ToHashSet();

        return challenges.Select(c => Map(c, counts.GetValueOrDefault(c.Id), joinedSet.Contains(c.Id))).ToList();
    }

    public async Task<bool> JoinAsync(Guid userId, string challengeId, CancellationToken ct = default)
    {
        var exists = await _db.Challenges.AnyAsync(c => c.Id == challengeId, ct);
        if (!exists)
        {
            return false;
        }

        var already = await _db.ChallengeParticipants
            .AnyAsync(p => p.UserId == userId && p.ChallengeId == challengeId, ct);
        if (already)
        {
            return true;
        }

        _db.ChallengeParticipants.Add(new ChallengeParticipant
        {
            UserId = userId,
            ChallengeId = challengeId,
            JoinedAt = _clock.UtcNow,
        });

        await _db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<bool> LeaveAsync(Guid userId, string challengeId, CancellationToken ct = default)
    {
        var participant = await _db.ChallengeParticipants
            .FirstOrDefaultAsync(p => p.UserId == userId && p.ChallengeId == challengeId, ct);
        if (participant is null)
        {
            return false;
        }

        _db.ChallengeParticipants.Remove(participant);
        await _db.SaveChangesAsync(ct);
        return true;
    }

    private static ChallengeDto Map(Challenge c, int participantsCount, bool joined) =>
        new(
            c.Id,
            c.TitleAr,
            c.TitleEn,
            c.DescriptionAr,
            c.DescriptionEn,
            c.Type == Ma3ak.Domain.Enums.HabitType.Quit ? "quit" : "build",
            c.LinkedHabitKey,
            c.IndividualGoalDays,
            c.SharedGoalDays,
            c.CommunityBaseDays,
            c.CommunityBaseDays + participantsCount,
            joined);
}
