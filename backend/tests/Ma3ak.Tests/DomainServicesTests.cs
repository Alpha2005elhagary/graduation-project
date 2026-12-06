using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Enums;
using Ma3ak.Domain.Services;

namespace Ma3ak.Tests;

public class LevelCalculatorTests
{
    [Fact]
    public void ZeroStreak_IsStarter()
    {
        var result = LevelCalculator.Calculate([]);

        Assert.Equal(0, result.TotalStreakDays);
        Assert.Equal("starter", result.CurrentTier.Id);
        Assert.Equal("bronze", result.NextTier!.Id);
        Assert.Equal(0, result.ProgressPercent);
        Assert.Equal(7, result.DaysToNext);
    }

    [Fact]
    public void SevenDays_IsBronze()
    {
        var result = LevelCalculator.Calculate([3, 4]);

        Assert.Equal(7, result.TotalStreakDays);
        Assert.Equal("bronze", result.CurrentTier.Id);
        Assert.Equal("silver", result.NextTier!.Id);
        Assert.Equal(0, result.ProgressPercent);
    }

    [Fact]
    public void Diamond_HasNoNextTier()
    {
        var result = LevelCalculator.Calculate([180]);

        Assert.Equal("diamond", result.CurrentTier.Id);
        Assert.Null(result.NextTier);
        Assert.Equal(100, result.ProgressPercent);
        Assert.Equal(0, result.DaysToNext);
    }

    [Fact]
    public void Badges_ExcludeStarter_AndUnlockByThreshold()
    {
        var result = LevelCalculator.Calculate([21]);

        Assert.Equal(5, result.Badges.Count);
        Assert.DoesNotContain(result.Badges, b => b.Tier.Id == "starter");
        Assert.True(result.Badges.Single(b => b.Tier.Id == "bronze").Unlocked);
        Assert.True(result.Badges.Single(b => b.Tier.Id == "silver").Unlocked);
        Assert.False(result.Badges.Single(b => b.Tier.Id == "gold").Unlocked);
    }
}

public class TrophyEvaluatorTests
{
    private static Habit NewHabit(HabitCategory category = HabitCategory.Mind) =>
        Habit.Create(Guid.NewGuid(), "قراءة", "Reading", HabitType.Build, category,
            goalDays: 21, "أيام", "days", null, 0, DateTimeOffset.UtcNow);

    [Fact]
    public void NoHabits_AllLocked()
    {
        var trophies = TrophyEvaluator.Evaluate([]);

        Assert.Equal(6, trophies.Count);
        Assert.All(trophies, t => Assert.False(t.Unlocked));
    }

    [Fact]
    public void SevenDayStreak_UnlocksStreakSeven()
    {
        var habit = NewHabit();
        habit.StreakDays = 7;

        var trophies = TrophyEvaluator.Evaluate([habit]);

        Assert.True(trophies.Single(t => t.Id == "streak_7").Unlocked);
        Assert.False(trophies.Single(t => t.Id == "streak_21").Unlocked);
    }

    [Fact]
    public void EarlyCheckIn_UnlocksEarlyBird()
    {
        var habit = NewHabit();
        var today = new DateOnly(2026, 12, 6);
        habit.RecordCheckIn(CheckInOutcome.Succeeded, 8, 2, null, today,
            new TimeOnly(7, 0), DateTimeOffset.UtcNow);

        var trophies = TrophyEvaluator.Evaluate([habit]);

        Assert.True(trophies.Single(t => t.Id == "early_bird").Unlocked);
    }

    [Fact]
    public void LateCheckIn_DoesNotUnlockEarlyBird()
    {
        var habit = NewHabit();
        var today = new DateOnly(2026, 12, 6);
        habit.RecordCheckIn(CheckInOutcome.Succeeded, 8, 2, null, today,
            new TimeOnly(21, 0), DateTimeOffset.UtcNow);

        var trophies = TrophyEvaluator.Evaluate([habit]);

        Assert.False(trophies.Single(t => t.Id == "early_bird").Unlocked);
    }

    [Fact]
    public void ThreeOvercame_UnlocksUrgeConqueror()
    {
        var habit = NewHabit();
        var today = new DateOnly(2026, 12, 6);
        for (var i = 0; i < 3; i++)
        {
            habit.RecordCheckIn(CheckInOutcome.Overcame, 5, 5, null,
                today.AddDays(-i), new TimeOnly(12, 0), DateTimeOffset.UtcNow);
        }

        var trophies = TrophyEvaluator.Evaluate([habit]);

        Assert.True(trophies.Single(t => t.Id == "urge_conqueror").Unlocked);
    }
}

public class StreakCalculatorTests
{
    [Fact]
    public void ConsecutiveDays_CountsBackwards()
    {
        var habit = NewHabitWithDays(
            new DateOnly(2026, 12, 6),
            new DateOnly(2026, 12, 5),
            new DateOnly(2026, 12, 4));

        var streak = StreakCalculator.Calculate(habit.CheckIns, HabitType.Build, new DateOnly(2026, 12, 6));

        Assert.Equal(3, streak);
    }

    [Fact]
    public void RelapsedDay_BreaksStreak()
    {
        var habit = Habit.Create(Guid.NewGuid(), "قراءة", "Reading", HabitType.Build,
            HabitCategory.Mind, 21, "أيام", "days", null, 0, DateTimeOffset.UtcNow);

        habit.RecordCheckIn(CheckInOutcome.Succeeded, 8, 2, null, new DateOnly(2026, 12, 6), null, DateTimeOffset.UtcNow);
        habit.RecordCheckIn(CheckInOutcome.Succeeded, 8, 2, null, new DateOnly(2026, 12, 5), null, DateTimeOffset.UtcNow);
        habit.RecordCheckIn(CheckInOutcome.Relapsed, 3, 8, null, new DateOnly(2026, 12, 4), null, DateTimeOffset.UtcNow);

        var streak = StreakCalculator.Calculate(habit.CheckIns, HabitType.Build, new DateOnly(2026, 12, 6));

        Assert.Equal(2, streak);
    }

    [Fact]
    public void NoCheckIns_IsZero()
    {
        var streak = StreakCalculator.Calculate([], HabitType.Build, new DateOnly(2026, 12, 6));
        Assert.Equal(0, streak);
    }

    private static Habit NewHabitWithDays(params DateOnly[] days)
    {
        var habit = Habit.Create(Guid.NewGuid(), "قراءة", "Reading", HabitType.Build,
            HabitCategory.Mind, 21, "أيام", "days", null, 0, DateTimeOffset.UtcNow);

        foreach (var day in days)
        {
            habit.RecordCheckIn(CheckInOutcome.Succeeded, 8, 2, null, day, null, DateTimeOffset.UtcNow);
        }

        return habit;
    }
}
