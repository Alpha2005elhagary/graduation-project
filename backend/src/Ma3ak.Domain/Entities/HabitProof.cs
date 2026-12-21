using Ma3ak.Domain.Common;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class HabitProof
{
    public HabitProof()
    {
    }

    private HabitProof(Guid habitId, Guid userId, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        HabitId = habitId;
        UserId = userId;
        UpdatedAt = now;
    }

    public Guid Id { get; set; }
    public Guid HabitId { get; set; }
    public Guid UserId { get; set; }
    public ProofStatus Status { get; set; } = ProofStatus.Pending;
    public bool Selected { get; set; }
    public string? ImagePath { get; set; }
    public decimal? AiConfidence { get; set; }
    public string? AiFeedback { get; set; }
    public string? DetectedItemsJson { get; set; }
    public DateTimeOffset? VerifiedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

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
