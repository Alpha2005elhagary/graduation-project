namespace Ma3ak.Application.Common.Interfaces;

/// <summary>
/// Sends transactional email. Implementations may be SMTP or a provider API;
/// when no provider is configured the caller falls back to the preview code.
/// </summary>
public interface IEmailSender
{
    bool IsConfigured { get; }

    Task<bool> SendAsync(
        string toEmail,
        string subject,
        string htmlBody,
        CancellationToken ct = default);
}
