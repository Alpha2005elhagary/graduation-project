namespace Ma3ak.Infrastructure.Options;

public sealed class SupabaseOptions
{
    public string Url { get; set; } = string.Empty;
    public string JwtSecret { get; set; } = string.Empty;
    public string ServiceRoleKey { get; set; } = string.Empty;

    public string AuthIssuer => string.IsNullOrWhiteSpace(Url) ? string.Empty : $"{Url.TrimEnd('/')}/auth/v1";
}
