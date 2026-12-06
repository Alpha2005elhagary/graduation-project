namespace Ma3ak.Domain.Entities;

public sealed class ChallengeParticipant
{
    private ChallengeParticipant()
    {
    }

    public Guid UserId { get; private set; }
    public string ChallengeId { get; private set; } = string.Empty;
    public DateTimeOffset JoinedAt { get; private set; }
}
