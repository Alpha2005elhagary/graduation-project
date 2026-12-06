using Ma3ak.Domain.Common;

namespace Ma3ak.Domain.Entities;

/// <summary>سجل تركيز مجمّع باليوم (PK = user_id + session_date).</summary>
public sealed class FocusDay
{
    public FocusDay()
    {
    }

    private FocusDay(Guid userId, DateOnly date, DateTimeOffset now)
    {
        UserId = userId;
        SessionDate = date;
        UpdatedAt = now;
    }

    public Guid UserId { get; set; }
    public DateOnly SessionDate { get; set; }
    public int Minutes { get; set; }
    public int Sessions { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    public static FocusDay Create(Guid userId, DateOnly date, DateTimeOffset now) => new(userId, date, now);

    public void Add(int minutes, int sessions, DateTimeOffset now)
    {
        if (minutes < 0 || sessions < 0)
        {
            throw new Common.DomainException("القيم يجب أن تكون غير سالبة.");
        }

        Minutes += minutes;
        Sessions += sessions;
        UpdatedAt = now;
    }
}
