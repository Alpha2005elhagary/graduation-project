using System;

namespace Ma3ak.Application.Features.State;

public interface IStateService
{
    Task<PersistedStateDto> GetStateAsync(Guid userId, CancellationToken ct = default);
    Task SaveStateAsync(Guid userId, PersistedStateDto state, CancellationToken ct = default);
    Task ImportAsync(Guid userId, PersistedStateDto state, CancellationToken ct = default);

    // minute
    Task<List<HabitDto>> GetHabitsAsync(Guid userId, CancellationToken ct = default);
    Task<HabitDto> AddHabitAsync(Guid userId, HabitDto habit, CancellationToken ct = default);
    Task<HabitDto?> UpdateHabitAsync(Guid userId, string habitId, HabitDto habit, CancellationToken ct = default);
    Task<bool> DeleteHabitAsync(Guid userId, string habitId, CancellationToken ct = default);
    Task<HabitCheckInDto> AddCheckInAsync(Guid userId, string habitId, HabitCheckInDto checkIn, CancellationToken ct = default);

    Task<List<TaskItemDto>> GetTasksAsync(Guid userId, CancellationToken ct = default);
    Task<TaskItemDto> AddTaskAsync(Guid userId, TaskItemDto task, CancellationToken ct = default);
    Task<TaskItemDto?> UpdateTaskAsync(Guid userId, string taskId, TaskItemDto task, CancellationToken ct = default);
    Task<bool> DeleteTaskAsync(Guid userId, string taskId, CancellationToken ct = default);
    Task<bool> ToggleSubTaskAsync(Guid userId, string taskId, string subTaskId, CancellationToken ct = default);

    Task<List<DailyReflectionDto>> GetReflectionsAsync(Guid userId, CancellationToken ct = default);
    Task<DailyReflectionDto> AddReflectionAsync(Guid userId, DailyReflectionDto reflection, CancellationToken ct = default);

    Task<List<FocusSessionRecordDto>> GetFocusHistoryAsync(Guid userId, CancellationToken ct = default);
    Task AddFocusSessionAsync(Guid userId, FocusSessionRecordDto session, CancellationToken ct = default);

    Task<NotificationSettingsDto> GetNotificationSettingsAsync(Guid userId, CancellationToken ct = default);
    Task SaveNotificationSettingsAsync(Guid userId, NotificationSettingsDto settings, CancellationToken ct = default);
    Task<BedtimeSettingsDto> GetBedtimeSettingsAsync(Guid userId, CancellationToken ct = default);
    Task SaveBedtimeSettingsAsync(Guid userId, BedtimeSettingsDto settings, CancellationToken ct = default);

    Task<List<SmartNotificationDto>> GetNotificationsAsync(Guid userId, CancellationToken ct = default);
    Task MarkNotificationReadAsync(Guid userId, string notificationId, CancellationToken ct = default);
    Task<List<string>> GetTriggeredKeysAsync(Guid userId, CancellationToken ct = default);
    Task SaveTriggeredKeysAsync(Guid userId, List<string> keys, CancellationToken ct = default);
}
