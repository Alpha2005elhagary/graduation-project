using System.Collections.Concurrent;
using System.Security.Cryptography;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Auth;

namespace Ma3ak.Infrastructure.Identity;

/// <summary>
/// Process-local OTP store. Codes live for 10 minutes and allow 5 attempts.
/// Swap for a distributed cache when the API runs on more than one instance.
/// </summary>
public sealed class InMemoryResetCodeStore : IResetCodeStore
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);
    private const int MaxAttempts = 5;

    private sealed record Entry(string Code, DateTimeOffset ExpiresAt, int Attempts);

    private readonly ConcurrentDictionary<string, Entry> _entries =
        new(StringComparer.OrdinalIgnoreCase);

    private readonly IClock _clock;

    public InMemoryResetCodeStore(IClock clock) => _clock = clock;

    public string Issue(string email)
    {
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        _entries[email.Trim()] = new Entry(code, _clock.UtcNow.Add(Lifetime), 0);
        return code;
    }

    public bool Validate(string email, string code)
    {
        var key = email.Trim();
        if (!_entries.TryGetValue(key, out var entry))
        {
            return false;
        }

        if (entry.ExpiresAt < _clock.UtcNow || entry.Attempts >= MaxAttempts)
        {
            _entries.TryRemove(key, out _);
            return false;
        }

        if (!string.Equals(entry.Code, code.Trim(), StringComparison.Ordinal))
        {
            _entries[key] = entry with { Attempts = entry.Attempts + 1 };
            return false;
        }

        return true;
    }

    public void Consume(string email) => _entries.TryRemove(email.Trim(), out _);
}
