using Ma3ak.Domain.Common;
using Ma3ak.Domain.Enums;
using Ma3ak.Domain.Services;

namespace Ma3ak.Domain.Entities;

/// <summary>العادة — جذر التجميع (Aggregate Root) مع سجلات التسجيل والإثبات والإشعار.</summary>
public sealed class Habit
{
    private readonly List<HabitCheckIn> _checkIns = [];

    private Habit()
    {
    }

    private Habit(Guid userId, string nameAr, string nameEn, HabitType type, HabitCategory category,
        int goalDays, string unitAr, string unitEn, string? motivationWhy, int sortOrder, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        UserId = userId;
        NameAr = nameAr;
        NameEn = nameEn;
        Type = type;
        Category = category;
        GoalDays = goalDays;
        UnitAr = unitAr;
        UnitEn = unitEn;
        MotivationWhy = motivationWhy;
        SortOrder = sortOrder;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string NameAr { get; private set; } = string.Empty;
    public string NameEn { get; private set; } = string.Empty;
    public HabitType Type { get; private set; }
    public HabitCategory Category { get; private set; }
    public int StreakDays { get; private set; }
    public int GoalDays { get; private set; }
    public string UnitAr { get; private set; } = "أيام";
    public string UnitEn { get; private set; } = "days";
    public string? MotivationWhy { get; private set; }
    public bool Archived { get; private set; }
    public DateTimeOffset? ArchivedAt { get; private set; }
    public int SortOrder { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public IReadOnlyCollection<HabitCheckIn> CheckIns => _checkIns.AsReadOnly();

    public static Habit Create(Guid userId, string nameAr, string nameEn, HabitType type,
        HabitCategory category, int goalDays, string unitAr, string unitEn,
        string? motivationWhy, int sortOrder, DateTimeOffset now)
    {
        if (string.IsNullOrWhiteSpace(nameAr) || string.IsNullOrWhiteSpace(nameEn))
        {
            throw new DomainException("اسم العادة مطلوب بالعربية والإنجليزية.");
        }

        if (goalDays <= 0)
        {
            throw new DomainException("هدف الأيام يجب أن يكون أكبر من صفر.");
        }

        return new Habit(userId, nameAr.Trim(), nameEn.Trim(), type, category, goalDays,
            unitAr, unitEn, motivationWhy, sortOrder, now);
    }

    public HabitCheckIn RecordCheckIn(CheckInOutcome outcome, int mood, int craving, string? note,
        DateOnly date, TimeOnly? loggedTime, DateTimeOffset now)
    {
        if (Archived)
        {
            throw new DomainException("لا يمكن تسجيل عادة مؤرشفة.");
        }

        var checkIn = HabitCheckIn.Create(Id, UserId, outcome, mood, craving, note, date, loggedTime, now);
        _checkIns.Add(checkIn);
        UpdatedAt = now;
        return checkIn;
    }

    /// <summary>يعيد حساب الـ streak من السجلات ويحدّث القيمة المخزّنة.</summary>
    public void RecalculateStreak(DateOnly today)
    {
        StreakDays = StreakCalculator.Calculate(_checkIns, Type, today);
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void UpdateDetails(string nameAr, string nameEn, HabitType type, HabitCategory category,
        int goalDays, string unitAr, string unitEn, string? motivationWhy, DateTimeOffset now)
    {
        if (goalDays <= 0)
        {
            throw new DomainException("هدف الأيام يجب أن يكون أكبر من صفر.");
        }

        NameAr = nameAr.Trim();
        NameEn = nameEn.Trim();
        Type = type;
        Category = category;
        GoalDays = goalDays;
        UnitAr = unitAr;
        UnitEn = unitEn;
        MotivationWhy = motivationWhy;
        UpdatedAt = now;
    }

    public void Archive(DateTimeOffset now)
    {
        Archived = true;
        ArchivedAt = now;
        UpdatedAt = now;
    }

    public void Restore(DateTimeOffset now)
    {
        Archived = false;
        ArchivedAt = null;
        UpdatedAt = now;
    }
}
