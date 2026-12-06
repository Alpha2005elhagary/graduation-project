namespace Ma3ak.Domain.Entities;

public sealed class ChallengeParticipant
{
    public ChallengeParticipant()
    {
    }

    public Guid UserId { get; set; }
    public string ChallengeId { get; set; } = string.Empty;
    public DateTimeOffset JoinedAt { get; set; }
}
