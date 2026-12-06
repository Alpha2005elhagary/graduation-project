using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Features.Analytics;
using Ma3ak.Domain.Services;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class AnalyticsService : IAnalyticsService
{
    private readonly AppDbContext _db;

    public AnalyticsService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<LevelProgressDto> GetLevelProgressAsync(Guid userId, CancellationToken ct = default)
    {
        var streaks = await _db.Habits.AsNoTracking()
            .Where(h => h.UserId == userId)
            .Select(h => h.StreakDays)
            .ToListAsync(ct);

        var result = LevelCalculator.Calculate(streaks);
        return Map(result);
    }

    public async Task<List<TrophyStatusDto>> GetTrophiesAsync(Guid userId, CancellationToken ct = default)
    {
        var habits = await _db.Habits.AsNoTracking()
            .Include(h => h.CheckIns)
            .Where(h => h.UserId == userId)
            .ToListAsync(ct);

        return TrophyEvaluator.Evaluate(habits).Select(Map).ToList();
    }

    private static LevelProgressDto Map(LevelProgressResult r) =>
        new(
            r.TotalStreakDays,
            Map(r.CurrentTier, true),
            r.NextTier is null ? null : Map(r.NextTier, false),
            r.ProgressPercent,
            r.DaysToNext,
            r.Badges.Select(b => Map(b.Tier, b.Unlocked)).ToList());

    private static BadgeTierDto Map(LevelTier t, bool unlocked) =>
        new(t.Id, t.Level, t.MinDays, t.NameAr, t.NameEn, unlocked);

    private static TrophyStatusDto Map(TrophyResult t) =>
        new(t.Id, t.Accent, t.Unlocked, t.CurrentValue, t.TargetValue,
            t.ProgressPercent, t.UnitType, t.TitleAr, t.TitleEn,
            t.DescriptionAr, t.DescriptionEn, t.UnlockContextAr, t.UnlockContextEn);
}
