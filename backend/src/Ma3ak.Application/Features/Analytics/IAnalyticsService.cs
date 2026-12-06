namespace Ma3ak.Application.Features.Analytics;

public interface IAnalyticsService
{
    Task<LevelProgressDto> GetLevelProgressAsync(Guid userId, CancellationToken ct = default);
    Task<List<TrophyStatusDto>> GetTrophiesAsync(Guid userId, CancellationToken ct = default);
    Task<WeeklySentimentDto> GetWeeklySentimentAsync(Guid userId, CancellationToken ct = default);
    Task<ProgressAnalysisDto> GetProgressAsync(Guid userId, int rangeDays, CancellationToken ct = default);
}
