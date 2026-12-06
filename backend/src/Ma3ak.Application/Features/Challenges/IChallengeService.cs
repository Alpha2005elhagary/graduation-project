namespace Ma3ak.Application.Features.Challenges;

public interface IChallengeService
{
    Task<List<ChallengeDto>> GetChallengesAsync(Guid userId, CancellationToken ct = default);
    Task<bool> JoinAsync(Guid userId, string challengeId, CancellationToken ct = default);
    Task<bool> LeaveAsync(Guid userId, string challengeId, CancellationToken ct = default);
}
