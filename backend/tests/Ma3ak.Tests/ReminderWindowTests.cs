using Ma3ak.Application.Features.Notifications;
using Xunit;

namespace Ma3ak.Tests;

public sealed class ReminderWindowTests
{
    [Fact]
    public void Due_when_time_matches_exactly()
    {
        Assert.True(ReminderWindow.IsDue(new TimeOnly(20, 0), new TimeOnly(20, 0), 60));
    }

    [Fact]
    public void Due_inside_the_window()
    {
        Assert.True(ReminderWindow.IsDue(new TimeOnly(20, 45), new TimeOnly(20, 0), 60));
    }

    [Fact]
    public void Not_due_before_the_time()
    {
        Assert.False(ReminderWindow.IsDue(new TimeOnly(19, 59), new TimeOnly(20, 0), 60));
    }

    [Fact]
    public void Not_due_after_the_window_closed()
    {
        Assert.False(ReminderWindow.IsDue(new TimeOnly(21, 30), new TimeOnly(20, 0), 60));
    }

    [Fact]
    public void Wraps_around_midnight()
    {
        Assert.True(ReminderWindow.IsDue(new TimeOnly(0, 5), new TimeOnly(23, 50), 60));
    }

    [Fact]
    public void Zero_window_never_fires()
    {
        Assert.False(ReminderWindow.IsDue(new TimeOnly(20, 0), new TimeOnly(20, 0), 0));
    }
}
