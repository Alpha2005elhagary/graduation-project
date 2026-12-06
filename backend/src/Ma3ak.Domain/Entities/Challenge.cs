using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

public sealed class Challenge
{
    public Challenge()
    {
    }

    public string Id { get; set; } = string.Empty;
    public string TitleAr { get; set; } = string.Empty;
    public string TitleEn { get; set; } = string.Empty;
    public string DescriptionAr { get; set; } = string.Empty;
    public string DescriptionEn { get; set; } = string.Empty;
    public HabitType Type { get; set; }
    public string? LinkedHabitKey { get; set; }
    public int IndividualGoalDays { get; set; }
    public int SharedGoalDays { get; set; }
    public int CommunityBaseDays { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
}
