using Ma3ak.Domain.Common;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class HabitProof
{
    private HabitProof()
    {
    }

    private HabitProof(Guid habitId, Guid userId, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        HabitId = habitId;
        UserId = userId;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid Id { get; private set; }
    public Guid HabitId { get; private set; }
    public Guid UserId { get; private set; }
    public ProofStatus Status { get; private set; } = ProofStatus.Pending;
    public string? ImagePath { get; private set; }
    public decimal? AiConfidence { get; private set; }
    public string? AiFeedback { get; private set; }
    public string? DetectedItemsJson { get; private set; }
    public DateTimeOffset? VerifiedAt { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public static HabitProof Create(Guid habitId, Guid userId, DateTimeOffset now) => new(habitId, userId, now);

    public void SetPending(string? imagePath, DateTimeOffset now)
    {
        Status = ProofStatus.Pending;
        ImagePath = imagePath;
        UpdatedAt = now;
    }

    public void SetVerified(decimal confidence, string? feedback, string? detectedItemsJson, DateTimeOffset now)
    {
        Status = ProofStatus.Verified;
        AiConfidence = confidence;
        AiFeedback = feedback;
        DetectedItemsJson = detectedItemsJson;
        VerifiedAt = now;
        UpdatedAt = now;
    }

    public void SetRejected(string? feedback, DateTimeOffset now)
    {
        Status = ProofStatus.Rejected;
        AiFeedback = feedback;
        UpdatedAt = now;
    }
}
