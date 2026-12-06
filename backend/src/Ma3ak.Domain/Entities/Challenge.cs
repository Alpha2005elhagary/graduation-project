using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class Challenge
{
    private Challenge()
    {
    }

    public string Id { get; private set; } = string.Empty;
    public string TitleAr { get; private set; } = string.Empty;
    public string TitleEn { get; private set; } = string.Empty;
    public string DescriptionAr { get; private set; } = string.Empty;
    public string DescriptionEn { get; private set; } = string.Empty;
    public HabitType Type { get; private set; }
    public string? LinkedHabitKey { get; private set; }
    public int IndividualGoalDays { get; private set; }
    public int SharedGoalDays { get; private set; }
    public int CommunityBaseDays { get; private set; }
    public bool IsActive { get; private set; } = true;
    public DateTimeOffset CreatedAt { get; private set; }
}
