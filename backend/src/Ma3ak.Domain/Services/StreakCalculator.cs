using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Services;

/// <summary>
/// سياسة حساب الـ streak — دالة نقية بلا تبعيات، قابلة للاختبار وحدها.
/// اليوم يُحسب "ناجحاً" لو فيه سجل succeeded/overcame ولا يوجد relapsed في نفس اليوم.
/// </summary>
public static class StreakCalculator
{
    public static int Calculate(IEnumerable<HabitCheckIn> checkIns, HabitType type, DateOnly today)
    {
        ArgumentNullException.ThrowIfNull(checkIns);

        var byDay = checkIns
            .GroupBy(c => c.CheckInDate)
            .ToDictionary(g => g.Key, g => g.ToList());

        if (byDay.Count == 0)
        {
            return 0;
        }

        // نبدأ من اليوم لو فيه تسجيل، وإلا من آخر يوم مسجّل (السلوك نفسه في الويب: الـ streak لا يُصفَّر بمجرد عدم الفتح).
        var cursor = byDay.ContainsKey(today) ? today : byDay.Keys.Max();
        var streak = 0;

        while (byDay.TryGetValue(cursor, out var dayCheckIns))
        {
            if (!IsSuccessDay(dayCheckIns))
            {
                break;
            }

            streak++;
            cursor = cursor.AddDays(-1);
        }

        return streak;
    }

    private static bool IsSuccessDay(IReadOnlyCollection<HabitCheckIn> dayCheckIns) =>
        dayCheckIns.Any(c => c.Outcome != CheckInOutcome.Relapsed)
        && dayCheckIns.All(c => c.Outcome != CheckInOutcome.Relapsed);
}
