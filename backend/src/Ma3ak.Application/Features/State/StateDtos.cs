namespace Ma3ak.Application.Features.State;

public sealed record HabitCheckInDto(
    string Id,
    string Outcome,
    int Mood,
    int Craving,
    string? Note,
    string Timestamp,
    string? DateKey,
    int? LoggedHour);

public sealed record HabitDto(
    string Id,
    string NameAr,
    string NameEn,
    string Type,
    string Category,
    int StreakDays,
    int GoalDays,
    string UnitAr,
    string UnitEn,
    string? MotivationWhy,
    bool Archived,
    string? ArchivedAt,
    List<HabitCheckInDto> CheckIns);

public sealed record SubTaskItemDto(string Id, string Title, bool Completed);

public sealed record TaskItemDto(
    string Id,
    string TitleAr,
    string TitleEn,
    int DurationMinutes,
    string? ScheduledTime,
    bool Completed,
    string Category,
    // Optional: quick-added tasks arrive without sub-tasks.
    List<SubTaskItemDto>? SubTasks = null);

public sealed record ChatMessageDto(string Id, string Role, string Content, string Timestamp);

public sealed record AIInsightDto(
    int RiskPercent,
    string HeadlineAr,
    string HeadlineEn,
    string RecommendationAr,
    string RecommendationEn);

public sealed record HabitReminderDto(
    string HabitId,
    bool Enabled,
    string PeakPeriod,
    string Time,
    bool SmartAdaptive);

public sealed record NotificationSettingsDto(
    bool GlobalEnabled,
    bool BrowserPushEnabled,
    bool SoundEnabled,
    List<HabitReminderDto> Reminders);

public sealed record SmartNotificationDto(
    string Id,
    string HabitId,
    string HabitNameAr,
    string HabitNameEn,
    string HabitType,
    string PeakPeriod,
    string ScheduledTime,
    string TitleAr,
    string TitleEn,
    string BodyAr,
    string BodyEn,
    string TriggeredAt,
    bool Read,
    bool? IsUrgent,
    bool? MutedInBedtime);

public sealed record DailyReflectionDto(
    string Id,
    string DateKey,
    string Timestamp,
    string Content,
    int BedtimeMood,
    int? SentimentScore);

public sealed record FocusSessionRecordDto(string DateKey, int Minutes, int Sessions);

public sealed record BedtimeSettingsDto(
    bool Enabled,
    string StartTime,
    string EndTime,
    bool MuteNonEmergency,
    bool WarmTintEnabled,
    string ManualOverride);

public sealed record HabitProofRecordDto(
    string HabitId,
    bool Selected,
    string Status,
    string? ImageDataUrl,
    double? AiConfidence,
    string? AiFeedback,
    List<string>? DetectedItems,
    string? VerifiedAt);

public sealed record PersistedStateDto(
    string Screen,
    string Lang,
    string Theme,
    string UserFirstName,
    string UserLastName,
    string UserName,
    string UserEmail,
    string? UserAvatar,
    string UserProfileText,
    List<HabitDto> Habits,
    List<TaskItemDto> Tasks,
    List<HabitProofRecordDto> HabitProofs,
    AIInsightDto Insight,
    List<ChatMessageDto> Messages,
    NotificationSettingsDto NotificationSettings,
    BedtimeSettingsDto BedtimeSettings,
    List<SmartNotificationDto> Notifications,
    List<string> TriggeredKeys,
    Dictionary<string, long> SnoozedUntil,
    List<string> JoinedChallengeIds,
    List<DailyReflectionDto> Reflections,
    List<FocusSessionRecordDto> FocusHistory,
    // Gender preference for coach addressing (auto/male/female).
    string UserGender = "auto",
    // When the account was created. The calendar starts its record from this day.
    string? AccountCreatedAt = null,
    // Whether the user has seen the first-time guide.
    bool GuideSeen = false,
    // AI coach profile stored as JSON (web-only field, now synced).
    string? CoachProfileJson = null,
    // AI coach learned facts stored as JSON array (web-only field, now synced).
    string? LearnedFactsJson = null);
