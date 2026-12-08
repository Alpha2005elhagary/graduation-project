using Ma3ak.Infrastructure.Email;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Ma3ak.Tests;

public class SmtpEmailSenderTests
{
    private static SmtpEmailSender Create(params (string Key, string? Value)[] settings)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(settings.ToDictionary(s => s.Key, s => s.Value))
            .Build();

        return new SmtpEmailSender(config, NullLogger<SmtpEmailSender>.Instance);
    }

    [Fact]
    public void NoSettings_IsNotConfigured()
    {
        Assert.False(Create().IsConfigured);
    }

    [Fact]
    public void MissingPassword_IsNotConfigured()
    {
        var sender = Create(
            ("SMTP__HOST", "smtp.example.com"),
            ("SMTP__USER", "bot@example.com"));

        Assert.False(sender.IsConfigured);
    }

    [Fact]
    public void MissingFrom_FallsBackToUser()
    {
        var sender = Create(
            ("SMTP__HOST", "smtp.example.com"),
            ("SMTP__USER", "bot@example.com"),
            ("SMTP__PASSWORD", "secret"));

        Assert.True(sender.IsConfigured);
    }

    [Fact]
    public async Task NotConfigured_SendReportsFailureWithoutThrowing()
    {
        var sender = Create();

        var sent = await sender.SendAsync("user@example.com", "رمز التحقق", "<p>123456</p>");

        Assert.False(sent);
    }
}
