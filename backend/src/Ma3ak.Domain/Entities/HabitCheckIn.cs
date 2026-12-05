using Ma3ak.Domain.Common;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

/// <summary>تسجيل يومي/لحظي للعادة — يمكن أكثر من تسجيل في نفس اليوم.</summary>
public sealed class HabitCheckIn
{
    private HabitCheckIn()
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

    public Guid Id { get; private set; }
    public Guid HabitId { get; private set; }
    public Guid UserId { get; private set; }
    public CheckInOutcome Outcome { get; private set; }
    public int Mood { get; private set; }
    public int Craving { get; private set; }
    public string? Note { get; private set; }
    public TimeOnly? LoggedTime { get; private set; }
    public DateOnly CheckInDate { get; private set; }
    public int? LoggedHour { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }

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
