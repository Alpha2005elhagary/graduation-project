using Ma3ak.Domain.Common;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

/// <summary>تسجيل يومي/لحظي للعادة — يمكن أكثر من تسجيل في نفس اليوم.</summary>
public sealed class HabitCheckIn
{
    public HabitCheckIn()
    {
    }

    private HabitCheckIn(Guid habitId, Guid userId, CheckInOutcome outcome, int mood, int craving,
        string? note, DateOnly date, TimeOnly? loggedTime, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        HabitId = habitId;
        UserId = userId;
        Outcome = outcome;
        Mood = mood;
        Craving = craving;
        Note = note;
        CheckInDate = date;
        LoggedTime = loggedTime;
        LoggedHour = loggedTime?.Hour;
        CreatedAt = now;
    }

    public Guid Id { get; set; }
    public Guid HabitId { get; set; }
    public Guid UserId { get; set; }
    public CheckInOutcome Outcome { get; set; }
    public int Mood { get; set; }
    public int Craving { get; set; }
    public string? Note { get; set; }
    public TimeOnly? LoggedTime { get; set; }
    public DateOnly CheckInDate { get; set; }
    public int? LoggedHour { get; set; }
    public DateTimeOffset CreatedAt { get; set; }

    internal static HabitCheckIn Create(Guid habitId, Guid userId, CheckInOutcome outcome,
        int mood, int craving, string? note, DateOnly date, TimeOnly? loggedTime, DateTimeOffset now)
    {
        if (mood is < 1 or > 10)
        {
            throw new DomainException("المزاج يجب أن يكون بين 1 و10.");
        }

        if (craving is < 1 or > 10)
        {
            throw new DomainException("الرغبة (craving) يجب أن تكون بين 1 و10.");
        }

        return new HabitCheckIn(habitId, userId, outcome, mood, craving,
            string.IsNullOrWhiteSpace(note) ? null : note.Trim(), date, loggedTime, now);
    }
}
