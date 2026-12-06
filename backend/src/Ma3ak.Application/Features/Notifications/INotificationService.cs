using Ma3ak.Application.Common;
using Ma3ak.Application.Features.State;

namespace Ma3ak.Application.Features.Notifications;

public interface INotificationService
{
    Task<Result<List<SmartNotificationDto>>> GetAsync(Guid userId, CancellationToken ct = default);
    Task<Result> MarkReadAsync(Guid userId, string notificationId, CancellationToken ct = default);
    Task<Result<List<string>>> GetTriggeredKeysAsync(Guid userId, CancellationToken ct = default);
    Task<Result> SaveTriggeredKeysAsync(Guid userId, List<string> keys, CancellationToken ct = default);
}
