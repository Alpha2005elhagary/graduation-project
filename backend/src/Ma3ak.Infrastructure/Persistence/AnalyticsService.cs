using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Analytics;
using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Enums;
using Ma3ak.Domain.Services;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class AnalyticsService : IAnalyticsService
{
    private static readonly string[] ArabicDayNames =
        ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public AnalyticsService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    // ---------- Level / Trophies ----------

    public async Task<LevelProgressDto> GetLevelProgressAsync(Guid userId, CancellationToken ct = default)
    {
        var streaks = await _db.Habits.AsNoTracking()
            .Where(h => h.UserId == userId)
            .Select(h => h.StreakDays)
            .ToListAsync(ct);

        return Map(LevelCalculator.Calculate(streaks));
    }

    public async Task<List<TrophyStatusDto>> GetTrophiesAsync(Guid userId, CancellationToken ct = default)
    {
        var habits = await _db.Habits.AsNoTracking()
            .Include(h => h.CheckIns)
            .Where(h => h.UserId == userId)
            .ToListAsync(ct);

        return TrophyEvaluator.Evaluate(habits).Select(Map).ToList();
    }

    // ---------- Weekly sentiment ----------

    public async Task<WeeklySentimentDto> GetWeeklySentimentAsync(Guid userId, CancellationToken ct = default)
    {
        var today = _clock.TodayUtc;
        var from = today.AddDays(-6);

        var reflections = await _db.Reflections.AsNoTracking()
            .Where(r => r.UserId == userId && r.CheckInDate >= from && r.CheckInDate <= today)
            .ToListAsync(ct);

        var byDay = reflections
            .GroupBy(r => r.CheckInDate)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(r => r.LoggedAt).First());

        var days = new List<WeeklySentimentDayDto>();
        for (var d = from; d <= today; d = d.AddDays(1))
        {
            var hasEntry = byDay.TryGetValue(d, out var entry);
            var score = hasEntry ? (entry!.SentimentScore ?? entry.BedtimeMood * 10) : 0;
            days.Add(new WeeklySentimentDayDto(
                d.ToString("yyyy-MM-dd"),
                ArabicDayNames[(int)d.DayOfWeek],
                score,
                MoodLabel(score),
                hasEntry,
                hasEntry ? Snippet(entry!.Content) : null));
        }

        var entries = days.Where(x => x.HasEntry).ToList();
        var avg = entries.Count == 0 ? 0 : (int)Math.Round(entries.Average(x => x.SentimentScore));
        var trend = ComputeTrend(entries);
        var themes = ExtractThemes(reflections.Select(r => r.Content));

        var headline = entries.Count == 0
            ? "لا توجد تأملات هذا الأسبوع"
            : trend switch
            {
                "upward" => "مشاعرك في تحسّن هذا الأسبوع",
                "recovering" => "أسبوع متذبذب — بداية التعافي",
                _ => "مشاعرك مستقرة هذا الأسبوع",
            };

        var summary = entries.Count == 0
            ? "سجّل تأملك اليومي حتى نتمكن من رسم اتجاه مشاعرك عبر الأسبوع."
            : $"سجّلت {entries.Count} من 7 أيام بمتوسط {avg}/100. " +
              (trend == "upward" ? "الاتجاه صاعد مقارنة ببداية الأسبوع." :
               trend == "recovering" ? "لاحظنا هبوطاً في المنتصف ثم تحسناً نسبياً." :
               "الاتجاه مستقر بلا تغيير يُذكر.");

        var coachNote = avg >= 70
            ? "استمر على روتينك الحالي، فهو يدعم مزاجك بشكل واضح."
            : avg >= 45
                ? "حاول تثبيت وقت ثابت للتأمل قبل النوم لتعميق الوعي بمشاعرك."
                : "ابدأ بخطوة صغيرة: تأمل من سطرين ونوم أبكر بـ 30 دقيقة.";

        return new WeeklySentimentDto(trend, headline, summary, themes, coachNote, days, false);
    }

    // ---------- Progress analysis ----------

    public async Task<ProgressAnalysisDto> GetProgressAsync(Guid userId, int rangeDays, CancellationToken ct = default)
    {
        rangeDays = rangeDays is 7 or 30 or 60 or 90 ? rangeDays : 30;
        var today = _clock.TodayUtc;
        var from = today.AddDays(-(rangeDays - 1));

        var habits = await _db.Habits.AsNoTracking()
            .Include(h => h.CheckIns)
            .Where(h => h.UserId == userId)
            .ToListAsync(ct);

        var tasks = await _db.Tasks.AsNoTracking()
            .Include(t => t.SubTasks)
            .Where(t => t.UserId == userId)
            .ToListAsync(ct);

        var focus = await _db.FocusHistory.AsNoTracking()
            .Where(f => f.UserId == userId && f.SessionDate >= from)
            .ToListAsync(ct);

        var reflections = await _db.Reflections.AsNoTracking()
            .Where(r => r.UserId == userId && r.CheckInDate >= from)
            .ToListAsync(ct);

        var verifiedProofs = await _db.HabitProofs.AsNoTracking()
            .CountAsync(p => p.UserId == userId && p.Status == ProofStatus.Verified, ct);

        var windowCheckIns = habits
            .SelectMany(h => h.CheckIns)
            .Where(c => c.CheckInDate >= from && c.CheckInDate <= today)
            .ToList();

        var breakdowns = habits
            .Select(h => BuildHabitBreakdown(h, from, today, rangeDays))
            .ToList();

        var avgConsistency = breakdowns.Count == 0 ? 0 : (int)Math.Round(breakdowns.Average(b => b.ConsistencyPercent));
        var bestStreak = habits.Count == 0 ? 0 : habits.Max(h => h.StreakDays);
        var totalStreakDays = habits.Sum(h => h.StreakDays);
        var avgMood = windowCheckIns.Count == 0 ? (double?)null : Math.Round(windowCheckIns.Average(c => c.Mood), 1);
        var avgCraving = windowCheckIns.Count == 0 ? (double?)null : Math.Round(windowCheckIns.Average(c => c.Craving), 1);
        var overcame = windowCheckIns.Count(c => c.Outcome == CheckInOutcome.Overcame);

        var metrics = new ProgressMetricsDto(
            avgConsistency,
            bestStreak,
            totalStreakDays,
            avgMood,
            avgCraving,
            overcame,
            focus.Sum(f => f.Minutes),
            focus.Sum(f => f.Sessions),
            tasks.Count(t => t.Completed),
            tasks.Count,
            verifiedProofs,
            reflections.Count);

        var dailyTrend = BuildTrend(habits, from, today, rangeDays);
        var categories = breakdowns
            .GroupBy(b => b.Category)
            .Select(g => new ProgressCategoryStatDto(g.Key, g.Count(), (int)Math.Round(g.Average(x => x.ConsistencyPercent))))
            .ToList();

        var headline = avgConsistency >= 75 ? "التزام قوي ومستمر"
            : avgConsistency >= 45 ? "تقدّم جيد مع بعض التذبذب"
            : "بداية تحتاج إلى تثبيت الروتين";

        var summary = $"خلال {rangeDays} يوماً: متوسط الالتزام {avgConsistency}%، " +
                      $"أفضل سلسلة {bestStreak} يوم، ومجموع دقائق التركيز {metrics.TotalFocusMinutes}.";

        var strengths = new List<string>();
        if (bestStreak >= 7) strengths.Add($"أفضل سلسلة وصلت {bestStreak} يوم — استمر عليها.");
        if (metrics.TotalFocusMinutes > 0) strengths.Add($"أنجزت {metrics.TotalFocusMinutes} دقيقة تركيز.");
        if (overcame > 0) strengths.Add($"تجاوزت {overcame} رغبة صعبة.");
        if (strengths.Count == 0) strengths.Add("أنت هنا — مجرد المتابعة بداية قوية.");

        var watchouts = new List<string>();
        if (avgConsistency < 50) watchouts.Add("الالتزام أقل من النصف؛ اختر عادة واحدة للتركيز عليها.");
        if (avgCraving > 6) watchouts.Add("مستوى الرغبة مرتفع؛ جرّب بديلاً سريعاً وقت الذروة.");
        if (avgMood is not null && avgMood < 5) watchouts.Add("مزاجك منخفض؛ اهتم بالنوم والتأمل اليومي.");
        if (watchouts.Count == 0) watchouts.Add("لا توجد إشارات سلبية واضحة هذا الأسبوع.");

        var actionPlan = new List<string>
        {
            "حدّد وقتاً ثابتاً يومياً لتسجيل العادة.",
            "سجّل تأمل اليوم قبل النوم.",
            avgConsistency < 50 ? "ابدأ بهدف صغير: 3 أيام متواصلة." : "ارفع الهدف تدريجياً نحو الهدف الكامل.",
        };

        return new ProgressAnalysisDto(
            _clock.UtcNow.ToString("O"),
            rangeDays,
            headline,
            summary,
            strengths,
            watchouts,
            actionPlan,
            metrics,
            breakdowns,
            dailyTrend,
            categories,
            false);
    }

    // ---------- Helpers ----------

    private static ProgressHabitBreakdownDto BuildHabitBreakdown(Habit h, DateOnly from, DateOnly today, int rangeDays)
    {
        var inWindow = h.CheckIns
            .Where(c => c.CheckInDate >= from && c.CheckInDate <= today)
            .ToList();

        var successDays = inWindow
            .GroupBy(c => c.CheckInDate)
            .Count(g => g.Any(c => c.Outcome != CheckInOutcome.Relapsed)
                        && g.All(c => c.Outcome != CheckInOutcome.Relapsed));

        var consistency = (int)Math.Round((double)successDays / Math.Max(1, rangeDays) * 100);
        var goalPercent = h.GoalDays <= 0 ? 0 : Math.Min(100, (int)Math.Round((double)h.StreakDays / h.GoalDays * 100));

        return new ProgressHabitBreakdownDto(
            h.Id.ToString(),
            h.NameAr,
            h.Type.ToString().ToLowerInvariant(),
            h.Category.ToString().ToLowerInvariant(),
            h.StreakDays,
            h.GoalDays,
            goalPercent,
            consistency,
            inWindow.Count == 0 ? null : Math.Round(inWindow.Average(c => c.Mood), 1),
            inWindow.Count == 0 ? null : Math.Round(inWindow.Average(c => c.Craving), 1));
    }

    private static List<ProgressTrendPointDto> BuildTrend(
        List<Habit> habits, DateOnly from, DateOnly today, int rangeDays)
    {
        var activeHabits = habits.Count; // كل العادات كمرجع للتزامن اليومي
        var allCheckIns = habits.SelectMany(h => h.CheckIns).ToList();
        var points = new List<ProgressTrendPointDto>();

        for (var d = from; d <= today; d = d.AddDays(1))
        {
            var dayCheckIns = allCheckIns.Where(c => c.CheckInDate == d).ToList();
            var successHabits = dayCheckIns
                .GroupBy(c => c.HabitId)
                .Count(g => g.Any(c => c.Outcome != CheckInOutcome.Relapsed)
                            && g.All(c => c.Outcome != CheckInOutcome.Relapsed));

            var consistency = activeHabits == 0
                ? 0
                : (int)Math.Round((double)successHabits / activeHabits * 100);

            points.Add(new ProgressTrendPointDto(
                d.ToString("yyyy-MM-dd"),
                ArabicDayNames[(int)d.DayOfWeek],
                consistency,
                dayCheckIns.Count == 0 ? 0 : Math.Round(dayCheckIns.Average(c => c.Mood), 1),
                dayCheckIns.Count == 0 ? 0 : Math.Round(dayCheckIns.Average(c => c.Craving), 1)));
        }

        // نعرض حداً أقصى 30 نقطة لتخفيف الحجم
        return points.Count > 30 ? points.Skip(points.Count - 30).ToList() : points;
    }

    private static string ComputeTrend(List<WeeklySentimentDayDto> entries)
    {
        if (entries.Count < 3)
        {
            return "steady";
        }

        var half = entries.Count / 2;
        var firstAvg = entries.Take(half).Average(x => x.SentimentScore);
        var secondAvg = entries.Skip(entries.Count - half).Average(x => x.SentimentScore);
        var diff = secondAvg - firstAvg;

        return diff >= 5 ? "upward" : diff <= -5 ? "recovering" : "steady";
    }

    private static string MoodLabel(int score) => score switch
    {
        >= 75 => "إيجابي",
        >= 50 => "متوازن",
        >= 30 => "متذبذب",
        _ => "متعثر",
    };

    private static string Snippet(string content) =>
        content.Length <= 60 ? content : content[..57] + "…";

    private static List<string> ExtractThemes(IEnumerable<string> contents)
    {
        var keywords = new Dictionary<string, string[]>
        {
            ["النوم"] = ["نوم", "سهر", "أرق"],
            ["القلق"] = ["قلق", "توتر", "خوف"],
            ["العمل"] = ["عمل", "شغل", "دراسة", "امتحان"],
            ["الرياضة"] = ["رياضة", "تمرين", "مشي", "جيم"],
            ["العائلة"] = ["عائلة", "أهل", "أسرة", "أم", "أب"],
        };

        var all = string.Join(" ", contents);
        var found = keywords
            .Where(kv => kv.Value.Any(w => all.Contains(w, StringComparison.OrdinalIgnoreCase)))
            .Select(kv => kv.Key)
            .Take(3)
            .ToList();

        return found.Count > 0 ? found : ["التأمل اليومي"];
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
