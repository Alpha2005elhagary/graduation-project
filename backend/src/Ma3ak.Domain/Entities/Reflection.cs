using Ma3ak.Domain.Common;

namespace Ma3ak.Domain.Entities;

/// <summary>التأمل اليومي قبل النوم.</summary>
public sealed class Reflection
{
    private Reflection()
    {
    }

    private Reflection(Guid userId, string content, int bedtimeMood, DateOnly date,
        short? sentimentScore, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        UserId = userId;
        Content = content;
        BedtimeMood = bedtimeMood;
        CheckInDate = date;
        SentimentScore = sentimentScore;
        LoggedAt = now;
    }

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public DateOnly CheckInDate { get; private set; }
    public string Content { get; private set; } = string.Empty;
    public int BedtimeMood { get; private set; }
    public short? SentimentScore { get; private set; }
    public DateTimeOffset LoggedAt { get; private set; }

    public static Reflection Create(Guid userId, string content, int bedtimeMood, DateOnly date,
        DateTimeOffset now, short? sentimentScore = null)
    {
        if (string.IsNullOrWhiteSpace(content))
        {
            throw new DomainException("نص التأمل مطلوب.");
        }

        if (bedtimeMood is < 1 or > 10)
        {
            throw new DomainException("مزاج ما قبل النوم يجب أن يكون بين 1 و10.");
        }

        if (sentimentScore is < 0 or > 100)
        {
            throw new DomainException("درجة المشاعر يجب أن تكون بين 0 و100.");
        }

        return new Reflection(userId, content.Trim(), bedtimeMood, date, sentimentScore, now);
    }

    public void AttachSentiment(short score)
    {
        if (score is < 0 or > 100)
        {
            throw new DomainException("درجة المشاعر يجب أن تكون بين 0 و100.");
        }

        SentimentScore = score;
    }
}
