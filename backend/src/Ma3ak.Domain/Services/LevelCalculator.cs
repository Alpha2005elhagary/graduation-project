namespace Ma3ak.Domain.Services;

/// <summary>مستوى شارة (Badge Tier) — نفس تعريفات الويب (leveling.ts).</summary>
public sealed record LevelTier(string Id, int Level, int MinDays, string NameAr, string NameEn);

/// <summary>نتيجة حساب المستوى — مطابقة لـ LevelProgress في الويب.</summary>
public sealed record LevelProgressResult(
    int TotalStreakDays,
    LevelTier CurrentTier,
    LevelTier? NextTier,
    int ProgressPercent,
    int DaysToNext,
    IReadOnlyList<LevelBadgeResult> Badges);

public sealed record LevelBadgeResult(LevelTier Tier, bool Unlocked);

/// <summary>سياسة المستويات — دالة نقية بلا تبعيات (SOLID: SRP).</summary>
public static class LevelCalculator
{
    public static readonly IReadOnlyList<LevelTier> Tiers =
    [
        new("starter", 1, 0, "المبتدئ", "Starter"),
        new("bronze", 2, 7, "البرونزي", "Bronze"),
        new("silver", 3, 21, "الفضي", "Silver"),
        new("gold", 4, 45, "الذهبي", "Gold"),
        new("platinum", 5, 90, "البلاتيني", "Platinum"),
        new("diamond", 6, 180, "الماسي", "Diamond"),
    ];

    public static LevelProgressResult Calculate(IEnumerable<int> streakDays)
    {
        ArgumentNullException.ThrowIfNull(streakDays);

        var totalStreakDays = streakDays.Sum(d => Math.Max(0, d));

        var currentIdx = 0;
        for (var i = 0; i < Tiers.Count; i++)
        {
            if (totalStreakDays >= Tiers[i].MinDays)
            {
                currentIdx = i;
            }
        }

        var currentTier = Tiers[currentIdx];
        var nextTier = currentIdx + 1 < Tiers.Count ? Tiers[currentIdx + 1] : null;

        var progressPercent = 100;
        var daysToNext = 0;

        if (nextTier is not null)
        {
            var span = Math.Max(1, nextTier.MinDays - currentTier.MinDays);
            var covered = Math.Max(0, totalStreakDays - currentTier.MinDays);
            progressPercent = Math.Min(100, (int)Math.Round((double)covered / span * 100));
            daysToNext = Math.Max(0, nextTier.MinDays - totalStreakDays);
        }

        var badges = Tiers
            .Where(t => t.Id != "starter")
            .Select(t => new LevelBadgeResult(t, totalStreakDays >= t.MinDays))
            .ToList();

        return new LevelProgressResult(totalStreakDays, currentTier, nextTier,
            progressPercent, daysToNext, badges);
    }
}
