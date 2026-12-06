namespace Ma3ak.Application.Common.Interfaces;

/// <summary>ساعة النظام — قابلة للاستبدال في الاختبارات.</summary>
public interface IClock
{
    DateTimeOffset UtcNow { get; }
    DateOnly TodayUtc { get; }
}
