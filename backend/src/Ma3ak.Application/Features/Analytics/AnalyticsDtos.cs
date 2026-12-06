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
