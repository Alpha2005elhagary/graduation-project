using System;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Settings;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class SettingsService : ISettingsService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public SettingsService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Result<NotificationSettingsDto>> GetNotificationSettingsAsync(Guid userId, CancellationToken ct = default)
    {
        var ns = await _db.NotificationSettings.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId, ct);
        var reminders = await _db.HabitReminders.AsNoTracking().Where(r => r.UserId == userId).ToListAsync(ct);
        return Result<NotificationSettingsDto>.Success(StateMappers.ToDto(ns, reminders));
    }

    public async Task<Result> SaveNotificationSettingsAsync(Guid userId, NotificationSettingsDto settings, CancellationToken ct = default)
    {
        var ns = await _db.NotificationSettings.FirstOrDefaultAsync(s => s.UserId == userId, ct);
        if (ns is null)
        {
            ns = new NotificationSettings { UserId = userId, UpdatedAt = _clock.UtcNow };
            _db.NotificationSettings.Add(ns);
        }

        ns.GlobalEnabled = settings.GlobalEnabled;
        ns.BrowserPushEnabled = settings.BrowserPushEnabled;
        ns.SoundEnabled = settings.SoundEnabled;
        ns.UpdatedAt = _clock.UtcNow;

        var old = await _db.HabitReminders.Where(r => r.UserId == userId).ToListAsync(ct);
        _db.HabitReminders.RemoveRange(old);
        await _db.SaveChangesAsync(ct);

        try
        {
            foreach (var r in settings.Reminders)
            {
                _db.HabitReminders.Add(new HabitReminder
                {
                    Id = Guid.NewGuid(),
                    HabitId = Guid.TryParse(r.HabitId, out var rid) ? rid : Guid.NewGuid(),
                    UserId = userId,
                    Enabled = r.Enabled,
                    PeakPeriod = Enum.Parse<Ma3ak.Domain.Enums.PeakPeriod>(r.PeakPeriod, true),
                    ReminderTime = TimeParsing.ParseOrDefault(r.Time, new TimeOnly(20, 0)),
                    SmartAdaptive = r.SmartAdaptive,
                    UpdatedAt = _clock.UtcNow,
                });
            }

            await _db.SaveChangesAsync(ct);
            return Result.Success();
        }
        catch (Exception ex) when (ex is FormatException or ArgumentException)
        {
            return Result.Failure("settings.invalid", ex.Message);
        }
    }

    public async Task<Result<BedtimeSettingsDto>> GetBedtimeSettingsAsync(Guid userId, CancellationToken ct = default)
    {
        var bs = await _db.BedtimeSettings.AsNoTracking().FirstOrDefaultAsync(b => b.UserId == userId, ct);
        return Result<BedtimeSettingsDto>.Success(
            bs is null ? StateMappers.DefaultBedtime() : StateMappers.ToDto(bs));
    }

    public async Task<Result> SaveBedtimeSettingsAsync(Guid userId, BedtimeSettingsDto settings, CancellationToken ct = default)
    {
        var bs = await _db.BedtimeSettings.FirstOrDefaultAsync(b => b.UserId == userId, ct);
        if (bs is null)
        {
            bs = new BedtimeSettings { UserId = userId, UpdatedAt = _clock.UtcNow };
            _db.BedtimeSettings.Add(bs);
        }

        try
        {
            bs.Enabled = settings.Enabled;
            bs.StartTime = TimeParsing.ParseOrDefault(settings.StartTime, new TimeOnly(22, 0));
            bs.EndTime = TimeParsing.ParseOrDefault(settings.EndTime, new TimeOnly(7, 0));
            bs.MuteNonEmergency = settings.MuteNonEmergency;
            bs.WarmTintEnabled = settings.WarmTintEnabled;
            bs.ManualOverride = StateMappers.ParseBedtimeOverride(settings.ManualOverride);
            bs.UpdatedAt = _clock.UtcNow;

            await _db.SaveChangesAsync(ct);
            return Result.Success();
        }
        catch (FormatException ex)
        {
            return Result.Failure("settings.invalid", ex.Message);
        }
    }
}
