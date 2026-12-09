using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Notifications;
using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Enums;
using Ma3ak.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Ma3ak.Infrastructure.Reminders;

/// <summary>
/// خدمة خلفية بتبعت تذكيرات العادات. كل دورة بتدوّر على التذكيرات المستحقة
/// (وقت التذكير عدّى، العادة مش مؤرشفة، مفيش تسجيل النهاردة، المستخدم مش قافل
/// الإشعارات) وتعمل إشعار جوه التطبيق + إيميل لو SMTP مضبوط.
/// التوقيت محسوب على القاهرة زي باقي التطبيق.
/// </summary>
public sealed class DailyReminderService : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly IOptions<ReminderOptions> _options;
    private readonly ILogger<DailyReminderService> _logger;

    public DailyReminderService(
        IServiceScopeFactory scopes,
        IOptions<ReminderOptions> options,
        ILogger<DailyReminderService> logger)
    {
        _scopes = scopes;
        _options = options;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = _options.Value;
        if (!options.Enabled)
        {
            _logger.LogInformation("Reminders are disabled (REMINDERS__ENABLED=false).");
            return;
        }

        var interval = TimeSpan.FromMinutes(Math.Max(1, options.IntervalMinutes));
        _logger.LogInformation("Reminder service started (every {Minutes} min).", interval.TotalMinutes);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var sent = await RunOnceAsync(stoppingToken);
                if (sent > 0)
                {
                    _logger.LogInformation("Reminders sent: {Count}", sent);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                // A failed cycle must not kill the service (e.g. DB briefly unreachable).
                _logger.LogWarning(ex, "Reminder cycle failed");
            }

            try
            {
                await Task.Delay(interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task<int> RunOnceAsync(CancellationToken ct)
    {
        var options = _options.Value;
        var nowLocal = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, CairoTimeZone);
        var nowTime = TimeOnly.FromDateTime(nowLocal.DateTime);
        var today = DateOnly.FromDateTime(nowLocal.DateTime);
        var nowUtc = DateTimeOffset.UtcNow;

        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var email = scope.ServiceProvider.GetRequiredService<IEmailSender>();

        var reminders = await db.HabitReminders
            .Where(r => r.Enabled && (r.SnoozedUntil == null || r.SnoozedUntil <= nowUtc))
            .Select(r => new { r.UserId, r.HabitId, r.ReminderTime })
            .ToListAsync(ct);

        var due = reminders
            .Where(r => ReminderWindow.IsDue(nowTime, r.ReminderTime, options.WindowMinutes))
            .ToList();
        if (due.Count == 0)
        {
            return 0;
        }

        var habitIds = due.Select(r => r.HabitId).Distinct().ToList();
        var userIds = due.Select(r => r.UserId).Distinct().ToList();

        var habits = await db.Habits
            .Where(h => habitIds.Contains(h.Id) && !h.Archived)
            .Select(h => new { h.Id, h.UserId, h.NameAr, h.NameEn, h.Type })
            .ToListAsync(ct);
        if (habits.Count == 0)
        {
            return 0;
        }

        var checkedInToday = await db.HabitCheckIns
            .Where(c => c.CheckInDate == today && habitIds.Contains(c.HabitId))
            .Select(c => c.HabitId)
            .Distinct()
            .ToListAsync(ct);

        var dayStartUtc = new DateTimeOffset(today.ToDateTime(TimeOnly.MinValue), CairoTimeZone.GetUtcOffset(nowLocal.DateTime)).ToUniversalTime();
        var alreadyNotified = await db.Notifications
            .Where(n => n.TriggeredAt >= dayStartUtc && n.HabitId != null && habitIds.Contains(n.HabitId.Value))
            .Select(n => n.HabitId!.Value)
            .Distinct()
            .ToListAsync(ct);

        var muted = await db.NotificationSettings
            .Where(s => userIds.Contains(s.UserId) && !s.GlobalEnabled)
            .Select(s => s.UserId)
            .ToListAsync(ct);

        var blocked = checkedInToday.Concat(alreadyNotified).ToHashSet();
        var candidates = due
            .Where(r => !blocked.Contains(r.HabitId) && !muted.Contains(r.UserId))
            .Join(habits, r => r.HabitId, h => h.Id, (r, h) => new { Reminder = r, Habit = h })
            .ToList();
        if (candidates.Count == 0)
        {
            return 0;
        }

        foreach (var item in candidates)
        {
            var habit = item.Habit;
            var notification = Notification.Create(habit.UserId, habit.Id, nowUtc);
            notification.SetContent(
                habit.NameAr, habit.NameEn, habit.Type, PeakPeriod.Evening,
                item.Reminder.ReminderTime.ToString("HH:mm"),
                "تذكير بعادتك", "Habit reminder",
                $"لسه مسجلتش «{habit.NameAr}» النهاردة. خد دقيقة وسجّلها.",
                $"You have not checked in on {habit.NameEn} today. Take a minute to log it.",
                isUrgent: false, mutedInBedtime: false);
            db.Notifications.Add(notification);
        }

        await db.SaveChangesAsync(ct);

        if (!options.EmailEnabled || !email.IsConfigured)
        {
            return candidates.Count;
        }

        var profiles = await db.Profiles
            .Where(p => userIds.Contains(p.Id) && p.Email != null)
            .Select(p => new { p.Id, p.Email, p.Language })
            .ToListAsync(ct);

        var sent = 0;
        foreach (var group in candidates.GroupBy(c => c.Habit.UserId))
        {
            var profile = profiles.FirstOrDefault(p => p.Id == group.Key);
            if (profile?.Email is null)
            {
                continue;
            }

            var arabic = profile.Language == Language.Ar;
            var names = group.Select(g => arabic ? g.Habit.NameAr : g.Habit.NameEn).ToList();
            var subject = arabic ? "تذكير — معاك" : "Reminder — MA3AK";
            var ok = await email.SendAsync(profile.Email, subject, BuildBody(names, arabic), ct);
            if (ok)
            {
                sent++;
            }
        }

        return sent > 0 ? sent : candidates.Count;
    }

    private static string BuildBody(List<string> habits, bool arabic)
    {
        var items = string.Join("", habits.Select(h => $"<li style=\"margin:6px 0\">{System.Net.WebUtility.HtmlEncode(h)}</li>"));
        return arabic
            ? $"""
              <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;line-height:1.9">
                <h2>تذكير بسيط</h2>
                <p>محتاج تسجّل النهاردة:</p>
                <ul>{items}</ul>
                <p>دقيقة واحدة كفاية. كمّل سلسلتك.</p>
              </div>
              """
            : $"""
              <div style="font-family:Arial,sans-serif;line-height:1.7">
                <h2>A small reminder</h2>
                <p>Still to log today:</p>
                <ul>{items}</ul>
                <p>One minute is enough. Keep your streak.</p>
              </div>
              """;
    }

    private static readonly TimeZoneInfo CairoTimeZone = ResolveCairo();

    private static TimeZoneInfo ResolveCairo()
    {
        foreach (var id in new[] { "Africa/Cairo", "Egypt Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.Utc;
    }
}
