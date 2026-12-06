using Ma3ak.Application.Common;
using Ma3ak.Application.Features.State;

namespace Ma3ak.Application.Features.Settings;

public interface ISettingsService
{
    Task<Result<NotificationSettingsDto>> GetNotificationSettingsAsync(Guid userId, CancellationToken ct = default);
    Task<Result> SaveNotificationSettingsAsync(Guid userId, NotificationSettingsDto settings, CancellationToken ct = default);
    Task<Result<BedtimeSettingsDto>> GetBedtimeSettingsAsync(Guid userId, CancellationToken ct = default);
    Task<Result> SaveBedtimeSettingsAsync(Guid userId, BedtimeSettingsDto settings, CancellationToken ct = default);
}
