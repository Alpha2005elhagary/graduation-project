namespace Ma3ak.Domain.Entities;

public sealed class Insight
{
    private Insight()
    {
    }

    private Insight(Guid userId, DateTimeOffset now)
    {
        UserId = userId;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid UserId { get; private set; }
    public int RiskPercent { get; private set; } = 22;
    public string HeadlineAr { get; private set; } = string.Empty;
    public string HeadlineEn { get; private set; } = string.Empty;
    public string RecommendationAr { get; private set; } = string.Empty;
    public string RecommendationEn { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public static Insight Create(Guid userId, DateTimeOffset now) => new(userId, now);

    public void Update(int riskPercent, string headlineAr, string headlineEn,
        string recommendationAr, string recommendationEn, DateTimeOffset now)
    {
        RiskPercent = riskPercent;
        HeadlineAr = headlineAr;
        HeadlineEn = headlineEn;
        RecommendationAr = recommendationAr;
        RecommendationEn = recommendationEn;
        UpdatedAt = now;
    }
}
