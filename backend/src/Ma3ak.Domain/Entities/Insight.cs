namespace Ma3ak.Domain.Entities;

public sealed class Insight
{
    public Insight()
    {
    }

    private Insight(Guid userId, DateTimeOffset now)
    {
        UserId = userId;
        UpdatedAt = now;
    }

    public Guid UserId { get; set; }
    public int RiskPercent { get; set; } = 22;
    public string HeadlineAr { get; set; } = string.Empty;
    public string HeadlineEn { get; set; } = string.Empty;
    public string RecommendationAr { get; set; } = string.Empty;
    public string RecommendationEn { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; set; }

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
