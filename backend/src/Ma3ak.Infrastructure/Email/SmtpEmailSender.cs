using System.Net;
using System.Net.Mail;
using Ma3ak.Application.Common.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Ma3ak.Infrastructure.Email;

/// <summary>
/// SMTP sender configured through SMTP__HOST / SMTP__PORT / SMTP__USER /
/// SMTP__PASSWORD / SMTP__FROM / SMTP__FROMNAME. When those are missing the
/// sender reports itself as not configured and the API keeps the preview code.
/// </summary>
public sealed class SmtpEmailSender : IEmailSender
{
    private readonly ILogger<SmtpEmailSender> _logger;
    private readonly string? _host;
    private readonly int _port;
    private readonly string? _user;
    private readonly string? _password;
    private readonly string? _from;
    private readonly string _fromName;
    private readonly bool _useSsl;

    public SmtpEmailSender(IConfiguration configuration, ILogger<SmtpEmailSender> logger)
    {
        _logger = logger;
        _host = Read(configuration, "HOST");
        _user = Read(configuration, "USER");
        _password = Read(configuration, "PASSWORD");
        _from = Read(configuration, "FROM") ?? _user;
        _fromName = Read(configuration, "FROMNAME") ?? "MA3AK";

        _port = int.TryParse(Read(configuration, "PORT"), out var port) ? port : 465;
        _useSsl = !bool.TryParse(Read(configuration, "SSL"), out var ssl) || ssl;
    }

    /// <summary>
    /// .env keys are SMTP__HOST. ASP.NET turns env-var names with __ into the
    /// nested key SMTP:HOST, so both spellings must be accepted.
    /// </summary>
    private static string? Read(IConfiguration configuration, string name)
    {
        var value = configuration[$"SMTP:{name}"] ?? configuration[$"SMTP__{name}"];
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(_host) &&
        !string.IsNullOrWhiteSpace(_user) &&
        !string.IsNullOrWhiteSpace(_password) &&
        !string.IsNullOrWhiteSpace(_from);

    public async Task<bool> SendAsync(
        string toEmail,
        string subject,
        string htmlBody,
        CancellationToken ct = default)
    {
        if (!IsConfigured)
        {
            return false;
        }

        try
        {
            using var client = new SmtpClient(_host, _port)
            {
                EnableSsl = _useSsl,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                UseDefaultCredentials = false,
                Credentials = new NetworkCredential(_user, _password),
                Timeout = 20_000,
            };

            using var message = new MailMessage
            {
                From = new MailAddress(_from!, _fromName),
                Subject = subject,
                Body = htmlBody,
                IsBodyHtml = true,
            };
            message.To.Add(toEmail);

            await client.SendMailAsync(message, ct);
            return true;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Sending OTP email to {Email} failed", toEmail);
            return false;
        }
    }
}
