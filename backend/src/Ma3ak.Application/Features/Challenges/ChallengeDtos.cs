namespace Ma3ak.Application.Features.Challenges;

/// <summary>تحدٍ مجتمعي — مطابق لـ CommunityChallenge في الويب.</summary>
public sealed record ChallengeDto(
    string Id,
    string TitleAr,
    string TitleEn,
    string DescriptionAr,
    string DescriptionEn,
    string Type,
    string? LinkedHabitId,
    int IndividualGoalDays,
    int SharedGoalDays,
    int CommunityBaseDays,
    int ParticipantsCount,
    bool Joined);
