using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Microsoft.Extensions.DependencyInjection;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Services;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

/// <summary>
/// التزامن الكامل للحالة (bulk sync): قراءة/كتابة/استيراد PersistedState كاملة دفعة واحدة.
/// العمليات المصغّرة لكل كيان موجودة في خدمات منفصلة (HabitService, TaskService, ...).
/// </summary>
public sealed class StateService : IStateService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public StateService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    /// <summary>
    /// Reads the user's state. A single context keeps this simple and avoids
    /// opening many database connections for one sync.
    /// </summary>
    public async Task<PersistedStateDto> GetStateAsync(Guid userId, CancellationToken ct = default)
    {
        var profile = await _db.Profiles.AsNoTracking().FirstOrDefaultAsync(p => p.Id == userId, ct);
        var notifSettings = await _db.NotificationSettings.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId, ct);
        var bedtime = await _db.BedtimeSettings.AsNoTracking().FirstOrDefaultAsync(b => b.UserId == userId, ct);
        var triggers = await _db.NotificationTriggers.AsNoTracking().Where(t => t.UserId == userId).ToListAsync(ct);
        var habits = await _db.Habits.AsNoTracking().Include(h => h.CheckIns).Where(h => h.UserId == userId).ToListAsync(ct);
        var tasks = await _db.Tasks.AsNoTracking().Include(t => t.SubTasks).Where(t => t.UserId == userId).ToListAsync(ct);
        var proofs = await _db.HabitProofs.AsNoTracking().Where(p => p.UserId == userId).ToListAsync(ct);
        var focus = await _db.FocusHistory.AsNoTracking().Where(f => f.UserId == userId).ToListAsync(ct);
        var insight = await _db.Insights.AsNoTracking().FirstOrDefaultAsync(i => i.UserId == userId, ct);
        var messages = await _db.Messages.AsNoTracking().Where(m => m.UserId == userId).OrderBy(m => m.CreatedAt).ToListAsync(ct);
        var reminders = await _db.HabitReminders.AsNoTracking().Where(r => r.UserId == userId).ToListAsync(ct);
        var notifications = await _db.Notifications.AsNoTracking().Where(n => n.UserId == userId).ToListAsync(ct);
        var reflections = await _db.Reflections.AsNoTracking().Where(r => r.UserId == userId).OrderBy(r => r.CheckInDate).ToListAsync(ct);
        var joined = await _db.ChallengeParticipants.AsNoTracking().Where(c => c.UserId == userId).Select(c => c.ChallengeId).ToListAsync(ct);

        return new PersistedStateDto(
            Lang: profile is null ? "ar" : (profile.Language == Ma3ak.Domain.Enums.Language.Ar ? "ar" : "en"),
            Theme: profile is null ? "light" : (profile.Theme == Ma3ak.Domain.Enums.ThemeMode.Dark ? "dark" : "light"),
            UserFirstName: profile?.FirstName ?? "",
            UserLastName: profile?.LastName ?? "",
            UserName: profile is null ? "" : $"{profile.FirstName} {profile.LastName}".Trim(),
            UserEmail: profile?.Email ?? "",
            UserAvatar: profile?.AvatarUrl,
            UserProfileText: profile?.ProfileText ?? "",
            UserGender: string.IsNullOrWhiteSpace(profile?.UserGender) ? "auto" : profile!.UserGender,
            Habits: habits.Select(StateMappers.ToDto).ToList(),
            Tasks: tasks.Select(StateMappers.ToDto).ToList(),
            HabitProofs: proofs.Select(StateMappers.ToDto).ToList(),
            Insight: insight is null ? StateMappers.DefaultInsight() : StateMappers.ToDto(insight),
            Messages: messages.Select(StateMappers.ToDto).ToList(),
            NotificationSettings: StateMappers.ToDto(notifSettings, reminders),
            BedtimeSettings: bedtime is null ? StateMappers.DefaultBedtime() : StateMappers.ToDto(bedtime),
            Notifications: notifications.Select(StateMappers.ToDto).ToList(),
            TriggeredKeys: triggers.Select(t => t.TriggerKey).ToList(),
            SnoozedUntil: ParseSnoozedUntil(profile?.SnoozedUntilJson),
            JoinedChallengeIds: joined,
            Reflections: reflections.Select(StateMappers.ToDto).ToList(),
            FocusHistory: focus.Select(StateMappers.ToDto).ToList(),
            AccountCreatedAt: profile?.CreatedAt.ToString("O"),
            GuideSeen: profile?.GuideSeen ?? false,
            CoachProfileJson: profile?.CoachProfileJson,
            LearnedFactsJson: profile?.LearnedFactsJson);
    }

    public async Task SaveStateAsync(Guid userId, PersistedStateDto state, CancellationToken ct = default)
    {
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            // One statement clears every replaced collection, so save costs a few
            // round trips instead of one query per table.
            await DeleteUserCollectionsAsync(userId, ct);

            await UpsertProfileAsync(userId, state, ct);
            var habitIdMap = new Dictionary<string, Guid>(StringComparer.Ordinal);
            var habitIds = new HashSet<Guid>();
            ReplaceHabits(userId, state.Habits, habitIdMap, habitIds);
            ReplaceTasks(userId, state.Tasks);
            ReplaceProofs(userId, state.HabitProofs, habitIdMap, habitIds);
            await UpsertInsightAsync(userId, state.Insight, ct);
            await UpsertMessagesAsync(userId, state.Messages, ct);
            await UpsertNotificationSettingsAsync(userId, state.NotificationSettings, habitIdMap, habitIds, ct);
            await UpsertBedtimeAsync(userId, state.BedtimeSettings, ct);
            ReplaceNotifications(userId, state.Notifications, habitIdMap, habitIds);
            ReplaceTriggeredKeys(userId, state.TriggeredKeys);
            ReplaceReflections(userId, state.Reflections);
            ReplaceFocus(userId, state.FocusHistory);
            var validChallengeIds = await _db.Challenges
                .AsNoTracking()
                .Select(c => c.Id)
                .ToListAsync(ct);
            var validChallengeSet = new HashSet<string>(validChallengeIds, StringComparer.Ordinal);
            ReplaceChallengeParticipants(userId, state.JoinedChallengeIds, validChallengeSet);

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    public Task ImportAsync(Guid userId, PersistedStateDto state, CancellationToken ct = default)
        => SaveStateAsync(userId, state, ct);

    // ---------- Private bulk helpers ----------

    private Task DeleteUserCollectionsAsync(Guid userId, CancellationToken ct) =>
        _db.Database.ExecuteSqlInterpolatedAsync(
            $@"
            DELETE FROM task_sub_tasks WHERE task_id IN (SELECT id FROM tasks WHERE user_id = {userId});
            DELETE FROM tasks WHERE user_id = {userId};
            DELETE FROM habit_check_ins WHERE user_id = {userId};
            DELETE FROM habit_proofs WHERE user_id = {userId};
            DELETE FROM habit_reminders WHERE user_id = {userId};
            DELETE FROM notifications WHERE user_id = {userId};
            DELETE FROM habits WHERE user_id = {userId};
            DELETE FROM notification_triggers WHERE user_id = {userId};
            DELETE FROM reflections WHERE user_id = {userId};
            DELETE FROM focus_history WHERE user_id = {userId};
            DELETE FROM challenge_participants WHERE user_id = {userId};
            ",
            ct);

    // A bad date string must never throw: one exception would drop the whole save.
    private DateTimeOffset? ParseTimestampOrNull(string? value) =>
        DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed)
            ? parsed.ToUniversalTime()
            : null;

    private DateTimeOffset ParseTimestampOrNow(string? value) =>
        ParseTimestampOrNull(value) ?? _clock.UtcNow;

    private DateOnly ParseDateKey(string? value) =>
        DateOnly.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed)
            ? parsed
            : _clock.TodayUtc;

    private async Task UpsertProfileAsync(Guid userId, PersistedStateDto state, CancellationToken ct)
    {
        var profile = await _db.Profiles.FirstOrDefaultAsync(p => p.Id == userId, ct);
        if (profile is null)
        {
            profile = new Profile { Id = userId, CreatedAt = _clock.UtcNow, UpdatedAt = _clock.UtcNow };
            _db.Profiles.Add(profile);
        }

        profile.FirstName = state.UserFirstName;
        profile.LastName = state.UserLastName;
        profile.Email = state.UserEmail;
        profile.AvatarUrl = state.UserAvatar;
        profile.ProfileText = state.UserProfileText;
        profile.UserGender = string.IsNullOrWhiteSpace(state.UserGender) ? "auto" : state.UserGender;
        profile.SnoozedUntilJson = System.Text.Json.JsonSerializer.Serialize(state.SnoozedUntil);
        profile.GuideSeen = state.GuideSeen;
        profile.CoachProfileJson = state.CoachProfileJson;
        profile.LearnedFactsJson = state.LearnedFactsJson;
        profile.Language = state.Lang == "ar" ? Ma3ak.Domain.Enums.Language.Ar : Ma3ak.Domain.Enums.Language.En;
        profile.Theme = state.Theme == "dark" ? Ma3ak.Domain.Enums.ThemeMode.Dark : Ma3ak.Domain.Enums.ThemeMode.Light;
        profile.UpdatedAt = _clock.UtcNow;
    }

    private static Guid ResolveId(string? clientId, Dictionary<string, Guid> map)
    {
        if (Guid.TryParse(clientId, out var parsed))
        {
            return parsed;
        }

        if (string.IsNullOrWhiteSpace(clientId))
        {
            return Guid.NewGuid();
        }

        if (!map.TryGetValue(clientId, out var mapped))
        {
            mapped = Guid.NewGuid();
            map[clientId] = mapped;
        }

        return mapped;
    }

    private void ReplaceHabits(
        Guid userId,
        List<HabitDto> habits,
        Dictionary<string, Guid> habitIdMap,
        HashSet<Guid> habitIds)
    {
        foreach (var h in habits)
        {
            var habit = new Habit
            {
                Id = ResolveId(h.Id, habitIdMap),
                UserId = userId,
                NameAr = h.NameAr,
                NameEn = h.NameEn,
                Type = StateMappers.ParseHabitType(h.Type),
                Category = StateMappers.ParseCategory(h.Category),
                StreakDays = h.StreakDays,
                GoalDays = h.GoalDays,
                UnitAr = h.UnitAr,
                UnitEn = h.UnitEn,
                MotivationWhy = h.MotivationWhy,
                Archived = h.Archived,
                ArchivedAt = ParseTimestampOrNull(h.ArchivedAt),
                SortOrder = 0,
                CreatedAt = _clock.UtcNow,
                UpdatedAt = _clock.UtcNow,
            };
            _db.Habits.Add(habit);
            habitIds.Add(habit.Id);

            var checkInEntities = new List<HabitCheckIn>();
            foreach (var c in h.CheckIns)
            {
                var ci = new HabitCheckIn
                {
                    Id = Guid.TryParse(c.Id, out var cid) ? cid : Guid.NewGuid(),
                    HabitId = habit.Id,
                    UserId = userId,
                    Outcome = StateMappers.ParseOutcome(c.Outcome),
                    Mood = c.Mood,
                    Craving = c.Craving,
                    Note = c.Note,
                    LoggedTime = ParseLoggedTime(c.Timestamp),
                    CheckInDate = c.DateKey is null ? _clock.TodayUtc : ParseDateKey(c.DateKey),
                    LoggedHour = c.LoggedHour,
                    CreatedAt = _clock.UtcNow,
                };
                _db.HabitCheckIns.Add(ci);
                checkInEntities.Add(ci);
            }

            // Recalculate streak from check-ins instead of blindly trusting
            // the client's streakDays value — single source of truth.
            habit.StreakDays = StreakCalculator.Calculate(checkInEntities, habit.Type, _clock.TodayUtc);
        }
    }

    private void ReplaceTasks(Guid userId, List<TaskItemDto> tasks)
    {
        foreach (var t in tasks)
        {
            var task = new TaskItem
            {
                Id = Guid.TryParse(t.Id, out var tid) ? tid : Guid.NewGuid(),
                UserId = userId,
                TitleAr = t.TitleAr,
                TitleEn = t.TitleEn,
                DurationMinutes = t.DurationMinutes,
                ScheduledTime = TimeParsing.ParseOrNull(t.ScheduledTime),
                Completed = t.Completed,
                Category = StateMappers.ParseTaskCategory(t.Category),
                SortOrder = 0,
                CreatedAt = _clock.UtcNow,
                UpdatedAt = _clock.UtcNow,
            };
            _db.Tasks.Add(task);

            foreach (var s in t.SubTasks ?? [])
            {
                _db.TaskSubTasks.Add(new TaskSubTask
                {
                    Id = Guid.TryParse(s.Id, out var sid) ? sid : Guid.NewGuid(),
                    TaskId = task.Id,
                    Title = s.Title,
                    Completed = s.Completed,
                    SortOrder = 0,
                });
            }
        }
    }

    private void ReplaceProofs(
        Guid userId,
        List<HabitProofRecordDto> proofs,
        Dictionary<string, Guid> habitIdMap,
        HashSet<Guid> habitIds)
    {
        foreach (var p in proofs)
        {
            // Skip proofs that point at a habit the client no longer sends, otherwise
            // the insert would break the habit_proofs_habit_id_fkey constraint.
            var proofHabitId = Guid.TryParse(p.HabitId, out var parsedHabitId)
                ? parsedHabitId
                : habitIdMap.TryGetValue(p.HabitId ?? string.Empty, out var mapped)
                    ? mapped
                    : Guid.Empty;
            if (!habitIds.Contains(proofHabitId))
            {
                continue;
            }

            _db.HabitProofs.Add(new HabitProof
            {
                Id = Guid.NewGuid(),
                HabitId = proofHabitId,
                UserId = userId,
                Status = StateMappers.ParseProofStatus(p.Status),
                Selected = p.Selected,
                ImagePath = p.ImageDataUrl,
                AiConfidence = p.AiConfidence is null ? null : (decimal)p.AiConfidence,
                AiFeedback = p.AiFeedback,
                DetectedItemsJson = p.DetectedItems is null ? null : System.Text.Json.JsonSerializer.Serialize(p.DetectedItems),
                VerifiedAt = ParseTimestampOrNull(p.VerifiedAt),
                UpdatedAt = _clock.UtcNow,
            });
        }
    }

    private async Task UpsertInsightAsync(Guid userId, AIInsightDto insight, CancellationToken ct)
    {
        var existing = await _db.Insights.FirstOrDefaultAsync(i => i.UserId == userId, ct);
        if (existing is null)
        {
            existing = new Insight { UserId = userId, UpdatedAt = _clock.UtcNow };
            _db.Insights.Add(existing);
        }

        existing.RiskPercent = insight.RiskPercent;
        existing.HeadlineAr = insight.HeadlineAr;
        existing.HeadlineEn = insight.HeadlineEn;
        existing.RecommendationAr = insight.RecommendationAr;
        existing.RecommendationEn = insight.RecommendationEn;
        existing.UpdatedAt = _clock.UtcNow;
    }

    /// <summary>
    /// A chat message is never deleted by a save: a stale client cannot wipe the
    /// conversation. Only new messages are added.
    /// </summary>
    private async Task UpsertMessagesAsync(Guid userId, List<ChatMessageDto> messages, CancellationToken ct)
    {
        if (messages.Count == 0)
        {
            return;
        }

        var stored = await _db.Messages.AsNoTracking()
            .Where(m => m.UserId == userId)
            .Select(m => new { m.Id, m.Role, m.Content })
            .ToListAsync(ct);
        var knownIds = new HashSet<Guid>(stored.Select(s => s.Id));
        // Old bubbles may carry a text id, so the saved text is checked too.
        var knownTexts = new HashSet<string>(stored.Select(s => $"{s.Role.ToString().ToLowerInvariant()}|{s.Content}"));

        foreach (var m in messages)
        {
            var role = StateMappers.ParseChatRole(m.Role);
            var isStored = Guid.TryParse(m.Id, out var mid) && knownIds.Contains(mid);
            var textKey = $"{role.ToString().ToLowerInvariant()}|{m.Content}";
            if (isStored || (!Guid.TryParse(m.Id, out _) && knownTexts.Contains(textKey)))
            {
                continue;
            }

            var messageId = Guid.TryParse(m.Id, out var parsedId) ? parsedId : Guid.NewGuid();
            while (knownIds.Contains(messageId))
            {
                messageId = Guid.NewGuid();
            }
            knownIds.Add(messageId);
            knownTexts.Add(textKey);

            _db.Messages.Add(new ChatMessage
            {
                Id = messageId,
                UserId = userId,
                Role = role,
                Content = m.Content,
                CreatedAt = ParseTimestampOrNow(m.Timestamp),
            });
        }
    }

    private async Task UpsertNotificationSettingsAsync(
        Guid userId,
        NotificationSettingsDto settings,
        Dictionary<string, Guid> habitIdMap,
        HashSet<Guid> habitIds,
        CancellationToken ct)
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

        // habit_reminders allows one row per habit, so a repeated reminder would
        // fail the whole save.
        var seenHabitIds = new HashSet<Guid>();
        foreach (var r in settings.Reminders)
        {
            // Skip reminders for habits the client no longer sends (avoids FK failures).
            var reminderHabitId = Guid.TryParse(r.HabitId, out var parsedReminderHabitId)
                ? parsedReminderHabitId
                : habitIdMap.TryGetValue(r.HabitId ?? string.Empty, out var mappedReminderHabitId)
                    ? mappedReminderHabitId
                    : Guid.Empty;
            if (!habitIds.Contains(reminderHabitId) || !seenHabitIds.Add(reminderHabitId))
            {
                continue;
            }

            _db.HabitReminders.Add(new HabitReminder
            {
                Id = Guid.NewGuid(),
                HabitId = reminderHabitId,
                UserId = userId,
                Enabled = r.Enabled,
                PeakPeriod = Enum.Parse<Ma3ak.Domain.Enums.PeakPeriod>(r.PeakPeriod, true),
                ReminderTime = TimeParsing.ParseOrDefault(r.Time, new TimeOnly(20, 0)),
                SmartAdaptive = r.SmartAdaptive,
                UpdatedAt = _clock.UtcNow,
            });
        }
    }

    private async Task UpsertBedtimeAsync(Guid userId, BedtimeSettingsDto settings, CancellationToken ct)
    {
        var bs = await _db.BedtimeSettings.FirstOrDefaultAsync(b => b.UserId == userId, ct);
        if (bs is null)
        {
            bs = new BedtimeSettings { UserId = userId, UpdatedAt = _clock.UtcNow };
            _db.BedtimeSettings.Add(bs);
        }

        bs.Enabled = settings.Enabled;
        bs.StartTime = TimeParsing.ParseOrDefault(settings.StartTime, new TimeOnly(22, 0));
        bs.EndTime = TimeParsing.ParseOrDefault(settings.EndTime, new TimeOnly(7, 0));
        bs.MuteNonEmergency = settings.MuteNonEmergency;
        bs.WarmTintEnabled = settings.WarmTintEnabled;
        bs.ManualOverride = StateMappers.ParseBedtimeOverride(settings.ManualOverride);
        bs.UpdatedAt = _clock.UtcNow;
    }

    private void ReplaceNotifications(
        Guid userId,
        List<SmartNotificationDto> notifications,
        Dictionary<string, Guid> habitIdMap,
        HashSet<Guid> habitIds)
    {
        foreach (var n in notifications)
        {
            Guid? resolvedHabitId = null;
            string? habitKey = null;
            if (Guid.TryParse(n.HabitId, out var parsedHabitId))
            {
                resolvedHabitId = parsedHabitId;
            }
            else if (!string.IsNullOrWhiteSpace(n.HabitId) &&
                     habitIdMap.TryGetValue(n.HabitId, out var mappedHabitId))
            {
                resolvedHabitId = mappedHabitId;
            }
            else if (!string.IsNullOrWhiteSpace(n.HabitId))
            {
                // Keep non-GUID ids (e.g. task:...) so they survive the round trip.
                habitKey = n.HabitId;
            }

            _db.Notifications.Add(new Notification
            {
                Id = Guid.TryParse(n.Id, out var nid) ? nid : Guid.NewGuid(),
                UserId = userId,
                HabitId = resolvedHabitId,
                HabitKey = habitKey,
                HabitNameAr = n.HabitNameAr,
                HabitNameEn = n.HabitNameEn,
                HabitType = StateMappers.ParseHabitType(n.HabitType),
                PeakPeriod = Enum.Parse<Ma3ak.Domain.Enums.PeakPeriod>(n.PeakPeriod, true),
                ScheduledTime = n.ScheduledTime,
                TitleAr = n.TitleAr,
                TitleEn = n.TitleEn,
                BodyAr = n.BodyAr,
                BodyEn = n.BodyEn,
                TriggeredAt = ParseTimestampOrNow(n.TriggeredAt),
                IsRead = n.Read,
                IsUrgent = n.IsUrgent ?? false,
                MutedInBedtime = n.MutedInBedtime ?? false,
            });
        }
    }

    private void ReplaceTriggeredKeys(Guid userId, List<string> keys)
    {
        foreach (var k in keys)
        {
            _db.NotificationTriggers.Add(new NotificationTrigger
            {
                UserId = userId,
                TriggerKey = k,
                TriggeredAt = _clock.UtcNow,
            });
        }
    }

    private void ReplaceReflections(Guid userId, List<DailyReflectionDto> reflections)
    {
        foreach (var r in reflections)
        {
            _db.Reflections.Add(new Reflection
            {
                Id = Guid.TryParse(r.Id, out var rid) ? rid : Guid.NewGuid(),
                UserId = userId,
                CheckInDate = ParseDateKey(r.DateKey),
                Content = r.Content,
                BedtimeMood = r.BedtimeMood,
                SentimentScore = r.SentimentScore is null ? null : (short)r.SentimentScore,
                LoggedAt = ParseTimestampOrNow(r.Timestamp),
            });
        }
    }

    private void ReplaceFocus(Guid userId, List<FocusSessionRecordDto> focus)
    {
        foreach (var f in focus)
        {
            _db.FocusHistory.Add(new FocusDay
            {
                UserId = userId,
                SessionDate = ParseDateKey(f.DateKey),
                Minutes = f.Minutes,
                Sessions = f.Sessions,
                UpdatedAt = _clock.UtcNow,
            });
        }
    }

    private void ReplaceChallengeParticipants(Guid userId, List<string> challengeIds, HashSet<string> validChallengeIds)
    {
        foreach (var cid in challengeIds)
        {
            // Skip challenge ids that do not exist, so a stale client cannot
            // break the challenge_participants foreign key.
            if (string.IsNullOrWhiteSpace(cid) || !validChallengeIds.Contains(cid))
            {
                continue;
            }
            _db.ChallengeParticipants.Add(new ChallengeParticipant
            {
                UserId = userId,
                ChallengeId = cid,
                JoinedAt = _clock.UtcNow,
            });
        }
    }

    private TimeOnly? ParseLoggedTime(string? timestamp)
    {
        var parsed = ParseTimestampOrNull(timestamp);
        return parsed is null ? null : TimeOnly.FromDateTime(parsed.Value.LocalDateTime);
    }

    private static Dictionary<string, long> ParseSnoozedUntil(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new Dictionary<string, long>();
        }

        try
        {
            return System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, long>>(json)
                ?? new Dictionary<string, long>();
        }
        catch
        {
            return new Dictionary<string, long>();
        }
    }
}
