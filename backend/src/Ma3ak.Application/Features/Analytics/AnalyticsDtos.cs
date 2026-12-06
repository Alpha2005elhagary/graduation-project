namespace Ma3ak.Application.Features.Analytics;

public sealed record BadgeTierDto(
    string Id,
    int Level,
    int MinDays,
    string NameAr,
    string NameEn,
    bool Unlocked);

public sealed record LevelProgressDto(
    int TotalStreakDays,
    BadgeTierDto CurrentTier,
    BadgeTierDto? NextTier,
    int ProgressPercent,
    int DaysToNext,
    List<BadgeTierDto> Badges);

public sealed record WeeklySentimentDayDto(
    string DateKey,
    string DayLabel,
    int SentimentScore,
    string MoodLabel,
    bool HasEntry,
    string? Snippet);

public sealed record WeeklySentimentDto(
    string TrendDirection,
    string Headline,
    string SummaryParagraph,
    List<string> Themes,
    string CoachNote,
    List<WeeklySentimentDayDto> DailyScores,
    bool AiGenerated);

public sealed record ProgressMetricsDto(
    int AvgConsistency,
    int BestStreak,
    int TotalStreakDays,
    double? AvgMood,
    double? AvgCraving,
    int OvercameCount,
    int TotalFocusMinutes,
    int TotalFocusSessions,
    int CompletedTasksCount,
    int TotalTasksCount,
    int VerifiedProofCount,
    int ReflectionsCount);

public sealed record ProgressHabitBreakdownDto(
    string Id,
    string Name,
    string Type,
    string Category,
    int StreakDays,
    int GoalDays,
    int GoalPercent,
    int ConsistencyPercent,
    double? AvgMood,
    double? AvgCraving);

public sealed record ProgressTrendPointDto(
    string DateKey,
    string Label,
    int ConsistencyPercent,
    double AvgMood,
    double AvgCraving);

public sealed record ProgressCategoryStatDto(
    string Category,
    int HabitCount,
    int AvgConsistency);

public sealed record ProgressAnalysisDto(
    string GeneratedAt,
    int RangeDays,
    string Headline,
    string OverallSummary,
    List<string> Strengths,
    List<string> Watchouts,
    List<string> ActionPlan,
    ProgressMetricsDto Metrics,
    List<ProgressHabitBreakdownDto> HabitBreakdowns,
    List<ProgressTrendPointDto> DailyTrend,
    List<ProgressCategoryStatDto> CategoryBreakdown,
    bool AiGenerated);

public sealed record TrophyStatusDto(
    string Id,
    string Accent,
    bool Unlocked,
    int CurrentValue,
    int TargetValue,
    int ProgressPercent,
    string UnitType,
    string TitleAr,
    string TitleEn,
    string DescriptionAr,
    string DescriptionEn,
    string? UnlockContextAr,
    string? UnlockContextEn);
