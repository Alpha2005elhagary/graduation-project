using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Infrastructure.Identity;

namespace Ma3ak.Tests;

public class ResetCodeStoreTests
{
    private const string Email = "student@example.com";

    private sealed class FakeClock : IClock
    {
        public DateTimeOffset Now { get; set; } = new(2026, 1, 1, 12, 0, 0, TimeSpan.Zero);

        public DateTimeOffset UtcNow => Now;
        public DateOnly TodayUtc => DateOnly.FromDateTime(Now.UtcDateTime);
    }

    private static (InMemoryResetCodeStore Store, FakeClock Clock) Create()
    {
        var clock = new FakeClock();
        return (new InMemoryResetCodeStore(clock), clock);
    }

    [Fact]
    public void Validate_DoesNotUseUpTheCode()
    {
        var (store, _) = Create();
        var code = store.Issue(Email);

        Assert.True(store.Validate(Email, code));
        // A rejected password save must leave the code usable for a retry.
        Assert.True(store.Validate(Email, code));
    }

    [Fact]
    public void Consume_DropsTheCode()
    {
        var (store, _) = Create();
        var code = store.Issue(Email);

        Assert.True(store.Validate(Email, code));
        store.Consume(Email);

        Assert.False(store.Validate(Email, code));
    }

    [Fact]
    public void Consume_ForUnknownEmail_IsHarmless()
    {
        var (store, _) = Create();
        var code = store.Issue(Email);

        store.Consume("someone-else@example.com");

        Assert.True(store.Validate(Email, code));
    }

    [Fact]
    public void FiveWrongAttempts_DropTheCode()
    {
        var (store, _) = Create();
        var code = store.Issue(Email);

        for (var i = 0; i < 5; i++)
        {
            Assert.False(store.Validate(Email, "000000"));
        }

        Assert.False(store.Validate(Email, code));
        // The locked-out code must not come back by trying again.
        Assert.False(store.Validate(Email, code));
    }

    [Fact]
    public void CodeExpiresAfterTenMinutes()
    {
        var (store, clock) = Create();
        var code = store.Issue(Email);

        clock.Now = clock.Now.AddMinutes(9);
        Assert.True(store.Validate(Email, code));

        clock.Now = clock.Now.AddMinutes(1).AddSeconds(1);
        Assert.False(store.Validate(Email, code));
    }

    [Fact]
    public void IssuingAgain_ReplacesThePreviousCode()
    {
        var (store, _) = Create();
        var first = store.Issue(Email);
        var second = store.Issue(Email);

        if (first != second)
        {
            Assert.False(store.Validate(Email, first));
        }

        Assert.True(store.Validate(Email, second));
    }

    [Fact]
    public void EmailIsCaseInsensitive()
    {
        var (store, _) = Create();
        var code = store.Issue(Email);

        Assert.True(store.Validate("STUDENT@example.COM", code));
    }
}
