using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Services;

/// <summary>نتيجة تقييم كأس — مطابقة لـ TrophyStatus في الويب.</summary>
public sealed record TrophyResult(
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

/// <summary>سياسة الكؤوس — دالة نقية بلا تبعيات (SOLID: SRP).</summary>
public static class TrophyEvaluator
{
    public static IReadOnlyList<TrophyResult> Evaluate(IEnumerable<Habit> habits)
    {
        ArgumentNullException.ThrowIfNull(habits);

        Habit? earlyBirdHabit = null;
        HabitCheckIn? earlyBirdCheckIn = null;
        var earlyBirdCount = 0;
        var overcameCount = 0;
        Habit? maxStreakHabit = null;
        var maxStreak = 0;
        var activeCategories = new HashSet<HabitCategory>();

        foreach (var habit in habits)
        {
            if (habit.StreakDays > maxStreak)
            {
                maxStreak = habit.StreakDays;
                maxStreakHabit = habit;
            }

            if (habit.StreakDays >= 1)
            {
                activeCategories.Add(habit.Category);
            }

            foreach (var checkIn in habit.CheckIns)
            {
                if (checkIn.Outcome == CheckInOutcome.Overcame)
                {
                    overcameCount++;
                }

                if (checkIn.Outcome != CheckInOutcome.Relapsed)
                {
                    var hour = checkIn.LoggedHour ?? checkIn.LoggedTime?.Hour;
                    if (hour is >= 0 and < 8)
                    {
                        earlyBirdCount++;
                        if (earlyBirdHabit is null)
                        {
                            earlyBirdHabit = habit;
                            earlyBirdCheckIn = checkIn;
                        }
                    }
                }
            }
        }

        static int BuildProgress(int current, int target) =>
            Math.Min(100, (int)Math.Round((double)Math.Min(current, target) / Math.Max(1, target) * 100));

        return
        [
            new TrophyResult("early_bird", "amber", earlyBirdCount >= 1,
                Math.Min(earlyBirdCount, 1), 1, BuildProgress(earlyBirdCount, 1), "checkins",
                "طائر الصباح", "Early Bird",
                "إتمام عادة وتسجيلها بنجاح قبل الساعة 8:00 صباحاً.",
                "Complete and log a habit check-in before 8:00 AM.",
                earlyBirdHabit is not null
                    ? $"{earlyBirdHabit.NameAr} · {earlyBirdCheckIn!.CheckInDate:yyyy-MM-dd}"
                    : null,
                earlyBirdHabit is not null
                    ? $"{earlyBirdHabit.NameEn} · {earlyBirdCheckIn!.CheckInDate:yyyy-MM-dd}"
                    : null),

            new TrophyResult("streak_7", "teal", maxStreak >= 7,
                maxStreak, 7, BuildProgress(maxStreak, 7), "days",
                "زخم الأسبوع", "7-Day Momentum",
                "الوصول إلى سلسلة التزام لمدة 7 أيام متواصلة في عادة واحدة.",
                "Maintain a 7-day consecutive streak on any habit.",
                maxStreak >= 7 && maxStreakHabit is not null ? $"{maxStreakHabit.NameAr} · {maxStreakHabit.StreakDays} يوم" : null,
                maxStreak >= 7 && maxStreakHabit is not null ? $"{maxStreakHabit.NameEn} · {maxStreakHabit.StreakDays} days" : null),

            new TrophyResult("streak_21", "blue", maxStreak >= 21,
                maxStreak, 21, BuildProgress(maxStreak, 21), "days",
                "ترسيخ 21 يوماً", "21-Day Habit Anchor",
                "تحقيق 21 يوماً متواصلاً لتثبيت عادة يومية مستدامة.",
                "Reach a 21-day streak to anchor a lasting daily routine.",
                maxStreak >= 21 && maxStreakHabit is not null ? $"{maxStreakHabit.NameAr} · {maxStreakHabit.StreakDays} يوم" : null,
                maxStreak >= 21 && maxStreakHabit is not null ? $"{maxStreakHabit.NameEn} · {maxStreakHabit.StreakDays} days" : null),

            new TrophyResult("urge_conqueror", "emerald", overcameCount >= 3,
                overcameCount, 3, BuildProgress(overcameCount, 3), "urges",
                "قاهر الرغبات", "Urge Conqueror",
                "تجاوز 3 رغبات صعبة بنجاح وتدوين لحظة الصمود.",
                "Successfully overcome 3 logged cravings or difficult urges.",
                overcameCount >= 3 ? $"{overcameCount} رغبات متجاوزة" : null,
                overcameCount >= 3 ? $"{overcameCount} urges overcome" : null),

            new TrophyResult("all_rounder", "indigo", activeCategories.Count >= 3,
                activeCategories.Count, 3, BuildProgress(activeCategories.Count, 3), "categories",
                "التوازن الشامل", "Balanced Builder",
                "الحفاظ على سلاسل نشطة في 3 تصنيفات مختلفة للحياة.",
                "Hold active streaks across 3 distinct life categories.",
                activeCategories.Count >= 3 ? $"{activeCategories.Count} / 4 تصنيفات نشطة" : null,
                activeCategories.Count >= 3 ? $"{activeCategories.Count} / 4 active categories" : null),

            new TrophyResult("streak_100", "gold", maxStreak >= 100,
                maxStreak, 100, BuildProgress(maxStreak, 100), "days",
                "سلسلة المئة يوم", "100 Day Streak",
                "إنجاز استثنائي بالثبات 100 يوم متواصل على نفس العادة.",
                "Reach a monumental 100-day unbroken streak on a single habit.",
                maxStreak >= 100 && maxStreakHabit is not null ? $"{maxStreakHabit.NameAr} · {maxStreakHabit.StreakDays} يوم" : null,
                maxStreak >= 100 && maxStreakHabit is not null ? $"{maxStreakHabit.NameEn} · {maxStreakHabit.StreakDays} days" : null),
        ];
    }
}
