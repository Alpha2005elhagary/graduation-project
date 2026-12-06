using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Notifications;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class NotificationService : INotificationService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public NotificationService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<Result<List<SmartNotificationDto>>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var list = await _db.Notifications.AsNoTracking()
            .Where(n => n.UserId == userId)
            .ToListAsync(ct);

        return Result<List<SmartNotificationDto>>.Success(list.Select(StateMappers.ToDto).ToList());
    }

    public async Task<Result> MarkReadAsync(Guid userId, string notificationId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(notificationId, out var nid))
        {
            return Result.Failure("notification.invalid_id", "Notification id is invalid.");
        }

        var n = await _db.Notifications.FirstOrDefaultAsync(x => x.Id == nid && x.UserId == userId, ct);
        if (n is null)
        {
            return Result.Failure("notification.not_found", "Notification not found.");
        }

        n.IsRead = true;
        await _db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<List<string>>> GetTriggeredKeysAsync(Guid userId, CancellationToken ct = default)
    {
        var keys = await _db.NotificationTriggers.AsNoTracking()
            .Where(t => t.UserId == userId)
            .Select(t => t.TriggerKey)
            .ToListAsync(ct);

        return Result<List<string>>.Success(keys);
    }

    public async Task<Result> SaveTriggeredKeysAsync(Guid userId, List<string> keys, CancellationToken ct = default)
    {
        var old = await _db.NotificationTriggers.Where(t => t.UserId == userId).ToListAsync(ct);
        _db.NotificationTriggers.RemoveRange(old);
        await _db.SaveChangesAsync(ct);

        foreach (var k in keys)
        {
            _db.NotificationTriggers.Add(new NotificationTrigger
            {
                UserId = userId,
                TriggerKey = k,
                TriggeredAt = _clock.UtcNow,
            });
        }

        await _db.SaveChangesAsync(ct);
        return Result.Success();
    }
}
