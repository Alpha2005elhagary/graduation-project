using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class StateService : IStateService
{
    private readonly AppDbContext _db;
    private readonly IClock _clock;

    public StateService(AppDbContext db, IClock clock)
    {
        _db = db;
        _clock = clock;
    }

    // ---------- Bulk ----------

    public async Task<PersistedStateDto> GetStateAsync(Guid userId, CancellationToken ct = default)
    {
        var profile = await _db.Profiles.AsNoTracking().FirstOrDefaultAsync(p => p.Id == userId, ct);
        var habits = await _db.Habits.AsNoTracking().Include(h => h.CheckIns).Where(h => h.UserId == userId).ToListAsync(ct);
        var tasks = await _db.Tasks.AsNoTracking().Include(t => t.SubTasks).Where(t => t.UserId == userId).ToListAsync(ct);
        var proofs = await _db.HabitProofs.AsNoTracking().Where(p => p.UserId == userId).ToListAsync(ct);
        var insight = await _db.Insights.AsNoTracking().FirstOrDefaultAsync(i => i.UserId == userId, ct);
        var messages = await _db.Messages.AsNoTracking().Where(m => m.UserId == userId).OrderBy(m => m.CreatedAt).ToListAsync(ct);
        var notifSettings = await _db.NotificationSettings.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId, ct);
        var reminders = await _db.HabitReminders.AsNoTracking().Where(r => r.UserId == userId).ToListAsync(ct);
        var bedtime = await _db.BedtimeSettings.AsNoTracking().FirstOrDefaultAsync(b => b.UserId == userId, ct);
        var notifications = await _db.Notifications.AsNoTracking().Where(n => n.UserId == userId).ToListAsync(ct);
        var triggers = await _db.NotificationTriggers.AsNoTracking().Where(t => t.UserId == userId).ToListAsync(ct);
        var reflections = await _db.Reflections.AsNoTracking().Where(r => r.UserId == userId).OrderBy(r => r.CheckInDate).ToListAsync(ct);
        var focus = await _db.FocusHistory.AsNoTracking().Where(f => f.UserId == userId).ToListAsync(ct);
        var joined = await _db.ChallengeParticipants.AsNoTracking().Where(c => c.UserId == userId).Select(c => c.ChallengeId).ToListAsync(ct);

        return new PersistedStateDto(
            Screen: "dashboard",
            Lang: profile is null ? "ar" : (profile.Language == Ma3ak.Domain.Enums.Language.Ar ? "ar" : "en"),
            Theme: profile is null ? "light" : (profile.Theme == Ma3ak.Domain.Enums.ThemeMode.Dark ? "dark" : "light"),
            UserFirstName: profile?.FirstName ?? "",
            UserLastName: profile?.LastName ?? "",
            UserName: profile is null ? "" : $"{profile.FirstName} {profile.LastName}".Trim(),
            UserEmail: profile?.Email ?? "",
            UserAvatar: profile?.AvatarUrl,
            UserProfileText: profile?.ProfileText ?? "",
            Habits: habits.Select(MapHabit).ToList(),
            Tasks: tasks.Select(MapTask).ToList(),
            HabitProofs: proofs.Select(MapProof).ToList(),
            Insight: insight is null ? DefaultInsight() : MapInsight(insight),
            Messages: messages.Select(MapMessage).ToList(),
            NotificationSettings: MapNotifSettings(notifSettings, reminders),
            BedtimeSettings: bedtime is null ? DefaultBedtime() : MapBedtime(bedtime),
            Notifications: notifications.Select(MapNotification).ToList(),
            TriggeredKeys: triggers.Select(t => t.TriggerKey).ToList(),
            SnoozedUntil: new Dictionary<string, long>(),
            JoinedChallengeIds: joined,
            Reflections: reflections.Select(MapReflection).ToList(),
            FocusHistory: focus.Select(MapFocus).ToList());
    }

    public async Task SaveStateAsync(Guid userId, PersistedStateDto state, CancellationToken ct = default)
    {
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            // profile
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
            profile.Language = state.Lang == "ar" ? Ma3ak.Domain.Enums.Language.Ar : Ma3ak.Domain.Enums.Language.En;
            profile.Theme = state.Theme == "dark" ? Ma3ak.Domain.Enums.ThemeMode.Dark : Ma3ak.Domain.Enums.ThemeMode.Light;
            profile.UpdatedAt = _clock.UtcNow;

            // habits: replace all
            var oldHabits = await _db.Habits.Where(h => h.UserId == userId).ToListAsync(ct);
            _db.Habits.RemoveRange(oldHabits); // cascade checkins
            await _db.SaveChangesAsync(ct);

            foreach (var h in state.Habits)
            {
                var habit = new Habit
                {
                    Id = Guid.TryParse(h.Id, out var hid) ? hid : Guid.NewGuid(),
                    UserId = userId,
                    NameAr = h.NameAr,
                    NameEn = h.NameEn,
                    Type = h.Type == "quit" ? Ma3ak.Domain.Enums.HabitType.Quit : Ma3ak.Domain.Enums.HabitType.Build,
                    Category = ParseCategory(h.Category),
                    StreakDays = h.StreakDays,
                    GoalDays = h.GoalDays,
                    UnitAr = h.UnitAr,
                    UnitEn = h.UnitEn,
                    MotivationWhy = h.MotivationWhy,
                    Archived = h.Archived,
                    ArchivedAt = h.ArchivedAt is null ? null : DateTimeOffset.Parse(h.ArchivedAt),
                    SortOrder = 0,
                    CreatedAt = _clock.UtcNow,
                    UpdatedAt = _clock.UtcNow,
                };
                _db.Habits.Add(habit);
                foreach (var c in h.CheckIns)
                {
                    _db.HabitCheckIns.Add(new HabitCheckIn
                    {
                        Id = Guid.TryParse(c.Id, out var cid) ? cid : Guid.NewGuid(),
                        HabitId = habit.Id,
                        UserId = userId,
                        Outcome = ParseOutcome(c.Outcome),
                        Mood = c.Mood,
                        Craving = c.Craving,
                        Note = c.Note,
                        LoggedTime = c.Timestamp is null ? null : TimeOnly.FromDateTime(DateTime.Parse(c.Timestamp)),
                        CheckInDate = c.DateKey is null ? _clock.TodayUtc : DateOnly.Parse(c.DateKey),
                        LoggedHour = c.LoggedHour,
                        CreatedAt = _clock.UtcNow,
                    });
                }
            }

            // tasks: replace all
            var oldTasks = await _db.Tasks.Where(t => t.UserId == userId).ToListAsync(ct);
            _db.Tasks.RemoveRange(oldTasks);
            await _db.SaveChangesAsync(ct);

            foreach (var t in state.Tasks)
            {
                var task = new TaskItem
                {
                    Id = Guid.TryParse(t.Id, out var tid) ? tid : Guid.NewGuid(),
                    UserId = userId,
                    TitleAr = t.TitleAr,
                    TitleEn = t.TitleEn,
                    DurationMinutes = t.DurationMinutes,
                    ScheduledTime = t.ScheduledTime is null ? null : TimeOnly.Parse(t.ScheduledTime),
                    Completed = t.Completed,
                    Category = ParseTaskCategory(t.Category),
                    SortOrder = 0,
                    CreatedAt = _clock.UtcNow,
                    UpdatedAt = _clock.UtcNow,
                };
                _db.Tasks.Add(task);
                foreach (var s in t.SubTasks)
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

            // habit proofs: replace
            var oldProofs = await _db.HabitProofs.Where(p => p.UserId == userId).ToListAsync(ct);
            _db.HabitProofs.RemoveRange(oldProofs);
            await _db.SaveChangesAsync(ct);
            foreach (var p in state.HabitProofs)
            {
                _db.HabitProofs.Add(new HabitProof
                {
                    Id = Guid.NewGuid(),
                    HabitId = Guid.TryParse(p.HabitId, out var hid) ? hid : Guid.NewGuid(),
                    UserId = userId,
                    Status = ParseProofStatus(p.Status),
                    ImagePath = p.ImageDataUrl,
                    AiConfidence = p.AiConfidence is null ? null : (decimal)p.AiConfidence,
                    AiFeedback = p.AiFeedback,
                    DetectedItemsJson = p.DetectedItems is null ? null : System.Text.Json.JsonSerializer.Serialize(p.DetectedItems),
                    VerifiedAt = p.VerifiedAt is null ? null : DateTimeOffset.Parse(p.VerifiedAt),
                    UpdatedAt = _clock.UtcNow,
                });
            }

            // insight: upsert
            var existingInsight = await _db.Insights.FirstOrDefaultAsync(i => i.UserId == userId, ct);
            if (existingInsight is null)
            {
                existingInsight = new Insight { UserId = userId, UpdatedAt = _clock.UtcNow };
                _db.Insights.Add(existingInsight);
            }
            existingInsight.RiskPercent = state.Insight.RiskPercent;
            existingInsight.HeadlineAr = state.Insight.HeadlineAr;
            existingInsight.HeadlineEn = state.Insight.HeadlineEn;
            existingInsight.RecommendationAr = state.Insight.RecommendationAr;
            existingInsight.RecommendationEn = state.Insight.RecommendationEn;
            existingInsight.UpdatedAt = _clock.UtcNow;

            // messages: replace
            var oldMsgs = await _db.Messages.Where(m => m.UserId == userId).ToListAsync(ct);
            _db.Messages.RemoveRange(oldMsgs);
            await _db.SaveChangesAsync(ct);
            foreach (var m in state.Messages)
            {
                _db.Messages.Add(new ChatMessage
                {
                    Id = Guid.TryParse(m.Id, out var mid) ? mid : Guid.NewGuid(),
                    UserId = userId,
                    Role = m.Role == "user" ? Ma3ak.Domain.Enums.ChatRole.User : Ma3ak.Domain.Enums.ChatRole.Assistant,
                    Content = m.Content,
                    CreatedAt = DateTimeOffset.Parse(m.Timestamp),
                });
            }

            // notification settings: upsert + reminders
            var ns = await _db.NotificationSettings.FirstOrDefaultAsync(s => s.UserId == userId, ct);
            if (ns is null)
            {
                ns = new NotificationSettings { UserId = userId, UpdatedAt = _clock.UtcNow };
                _db.NotificationSettings.Add(ns);
            }
            ns.GlobalEnabled = state.NotificationSettings.GlobalEnabled;
            ns.BrowserPushEnabled = state.NotificationSettings.BrowserPushEnabled;
            ns.SoundEnabled = state.NotificationSettings.SoundEnabled;
            ns.UpdatedAt = _clock.UtcNow;

            var oldReminders = await _db.HabitReminders.Where(r => r.UserId == userId).ToListAsync(ct);
            _db.HabitReminders.RemoveRange(oldReminders);
            await _db.SaveChangesAsync(ct);
            foreach (var r in state.NotificationSettings.Reminders)
            {
                _db.HabitReminders.Add(new HabitReminder
                {
                    Id = Guid.NewGuid(),
                    HabitId = Guid.TryParse(r.HabitId, out var rid) ? rid : Guid.NewGuid(),
                    UserId = userId,
                    Enabled = r.Enabled,
                    PeakPeriod = Enum.Parse<Ma3ak.Domain.Enums.PeakPeriod>(r.PeakPeriod, true),
                    ReminderTime = TimeOnly.Parse(r.Time),
                    SmartAdaptive = r.SmartAdaptive,
                    UpdatedAt = _clock.UtcNow,
                });
            }

            // bedtime: upsert
            var bs = await _db.BedtimeSettings.FirstOrDefaultAsync(b => b.UserId == userId, ct);
            if (bs is null)
            {
                bs = new BedtimeSettings { UserId = userId, UpdatedAt = _clock.UtcNow };
                _db.BedtimeSettings.Add(bs);
            }
            bs.Enabled = state.BedtimeSettings.Enabled;
            bs.StartTime = TimeOnly.Parse(state.BedtimeSettings.StartTime);
            bs.EndTime = TimeOnly.Parse(state.BedtimeSettings.EndTime);
            bs.MuteNonEmergency = state.BedtimeSettings.MuteNonEmergency;
            bs.WarmTintEnabled = state.BedtimeSettings.WarmTintEnabled;
            bs.ManualOverride = ParseBedtimeOverride(state.BedtimeSettings.ManualOverride);
            bs.UpdatedAt = _clock.UtcNow;

            // notifications: replace
            var oldNotifs = await _db.Notifications.Where(n => n.UserId == userId).ToListAsync(ct);
            _db.Notifications.RemoveRange(oldNotifs);
            await _db.SaveChangesAsync(ct);
            foreach (var n in state.Notifications)
            {
                _db.Notifications.Add(new Notification
                {
                    Id = Guid.TryParse(n.Id, out var nid) ? nid : Guid.NewGuid(),
                    UserId = userId,
                    HabitId = Guid.TryParse(n.HabitId, out var hid2) ? hid2 : null,
                    HabitNameAr = n.HabitNameAr,
                    HabitNameEn = n.HabitNameEn,
                    HabitType = n.HabitType == "quit" ? Ma3ak.Domain.Enums.HabitType.Quit : Ma3ak.Domain.Enums.HabitType.Build,
                    PeakPeriod = Enum.Parse<Ma3ak.Domain.Enums.PeakPeriod>(n.PeakPeriod, true),
                    ScheduledTime = n.ScheduledTime,
                    TitleAr = n.TitleAr,
                    TitleEn = n.TitleEn,
                    BodyAr = n.BodyAr,
                    BodyEn = n.BodyEn,
                    TriggeredAt = DateTimeOffset.Parse(n.TriggeredAt),
                    IsRead = n.Read,
                    IsUrgent = n.IsUrgent ?? false,
                    MutedInBedtime = n.MutedInBedtime ?? false,
                });
            }

            // triggered keys: replace
            var oldTriggers = await _db.NotificationTriggers.Where(t => t.UserId == userId).ToListAsync(ct);
            _db.NotificationTriggers.RemoveRange(oldTriggers);
            await _db.SaveChangesAsync(ct);
            foreach (var k in state.TriggeredKeys)
            {
                _db.NotificationTriggers.Add(new NotificationTrigger
                {
                    UserId = userId,
                    TriggerKey = k,
                    TriggeredAt = _clock.UtcNow,
                });
            }

            // reflections: replace
            var oldRefl = await _db.Reflections.Where(r => r.UserId == userId).ToListAsync(ct);
            _db.Reflections.RemoveRange(oldRefl);
            await _db.SaveChangesAsync(ct);
            foreach (var r in state.Reflections)
            {
                _db.Reflections.Add(new Reflection
                {
                    Id = Guid.TryParse(r.Id, out var rid) ? rid : Guid.NewGuid(),
                    UserId = userId,
                    CheckInDate = DateOnly.Parse(r.DateKey),
                    Content = r.Content,
                    BedtimeMood = r.BedtimeMood,
                    SentimentScore = r.SentimentScore is null ? null : (short)r.SentimentScore,
                    LoggedAt = DateTimeOffset.Parse(r.Timestamp),
                });
            }

            // focus history: replace
            var oldFocus = await _db.FocusHistory.Where(f => f.UserId == userId).ToListAsync(ct);
            _db.FocusHistory.RemoveRange(oldFocus);
            await _db.SaveChangesAsync(ct);
            foreach (var f in state.FocusHistory)
            {
                _db.FocusHistory.Add(new FocusDay
                {
                    UserId = userId,
                    SessionDate = DateOnly.Parse(f.DateKey),
                    Minutes = f.Minutes,
                    Sessions = f.Sessions,
                    UpdatedAt = _clock.UtcNow,
                });
            }

            // challenge participants: replace
            var oldCp = await _db.ChallengeParticipants.Where(c => c.UserId == userId).ToListAsync(ct);
            _db.ChallengeParticipants.RemoveRange(oldCp);
            await _db.SaveChangesAsync(ct);
            foreach (var cid in state.JoinedChallengeIds)
            {
                _db.ChallengeParticipants.Add(new ChallengeParticipant
                {
                    UserId = userId,
                    ChallengeId = cid,
                    JoinedAt = _clock.UtcNow,
                });
            }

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

    // ---------- Minute: Habits ----------

    public async Task<List<HabitDto>> GetHabitsAsync(Guid userId, CancellationToken ct = default)
    {
        var habits = await _db.Habits.AsNoTracking().Include(h => h.CheckIns).Where(h => h.UserId == userId).ToListAsync(ct);
        return habits.Select(MapHabit).ToList();
    }

    public async Task<HabitDto> AddHabitAsync(Guid userId, HabitDto habit, CancellationToken ct = default)
    {
        var h = new Habit
        {
            Id = Guid.TryParse(habit.Id, out var hid) ? hid : Guid.NewGuid(),
            UserId = userId,
            NameAr = habit.NameAr,
            NameEn = habit.NameEn,
            Type = habit.Type == "quit" ? Ma3ak.Domain.Enums.HabitType.Quit : Ma3ak.Domain.Enums.HabitType.Build,
            Category = ParseCategory(habit.Category),
            StreakDays = habit.StreakDays,
            GoalDays = habit.GoalDays,
            UnitAr = habit.UnitAr,
            UnitEn = habit.UnitEn,
            MotivationWhy = habit.MotivationWhy,
            Archived = habit.Archived,
            ArchivedAt = habit.ArchivedAt is null ? null : DateTimeOffset.Parse(habit.ArchivedAt),
            SortOrder = 0,
            CreatedAt = _clock.UtcNow,
            UpdatedAt = _clock.UtcNow,
        };
        _db.Habits.Add(h);
        await _db.SaveChangesAsync(ct);
        return MapHabit(h);
    }

    public async Task<HabitDto?> UpdateHabitAsync(Guid userId, string habitId, HabitDto habit, CancellationToken ct = default)
    {
        if (!Guid.TryParse(habitId, out var hid)) return null;
        var h = await _db.Habits.FirstOrDefaultAsync(x => x.Id == hid && x.UserId == userId, ct);
        if (h is null) return null;
        h.NameAr = habit.NameAr;
        h.NameEn = habit.NameEn;
        h.Type = habit.Type == "quit" ? Ma3ak.Domain.Enums.HabitType.Quit : Ma3ak.Domain.Enums.HabitType.Build;
        h.Category = ParseCategory(habit.Category);
        h.StreakDays = habit.StreakDays;
        h.GoalDays = habit.GoalDays;
        h.UnitAr = habit.UnitAr;
        h.UnitEn = habit.UnitEn;
        h.MotivationWhy = habit.MotivationWhy;
        h.Archived = habit.Archived;
        h.ArchivedAt = habit.ArchivedAt is null ? null : DateTimeOffset.Parse(habit.ArchivedAt);
        h.UpdatedAt = _clock.UtcNow;
        await _db.SaveChangesAsync(ct);
        await _db.Entry(h).Collection(x => x.CheckIns).LoadAsync(ct);
        return MapHabit(h);
    }

    public async Task<bool> DeleteHabitAsync(Guid userId, string habitId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(habitId, out var hid)) return false;
        var h = await _db.Habits.FirstOrDefaultAsync(x => x.Id == hid && x.UserId == userId, ct);
        if (h is null) return false;
        _db.Habits.Remove(h);
        await _db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<HabitCheckInDto> AddCheckInAsync(Guid userId, string habitId, HabitCheckInDto checkIn, CancellationToken ct = default)
    {
        var hid = Guid.Parse(habitId);
        var c = new HabitCheckIn
        {
            Id = Guid.TryParse(checkIn.Id, out var cid) ? cid : Guid.NewGuid(),
            HabitId = hid,
            UserId = userId,
            Outcome = ParseOutcome(checkIn.Outcome),
            Mood = checkIn.Mood,
            Craving = checkIn.Craving,
            Note = checkIn.Note,
            LoggedTime = checkIn.Timestamp is null ? null : TimeOnly.FromDateTime(DateTime.Parse(checkIn.Timestamp)),
            CheckInDate = checkIn.DateKey is null ? _clock.TodayUtc : DateOnly.Parse(checkIn.DateKey),
            LoggedHour = checkIn.LoggedHour,
            CreatedAt = _clock.UtcNow,
        };
        _db.HabitCheckIns.Add(c);
        await _db.SaveChangesAsync(ct);
        return MapCheckIn(c);
    }

    // ---------- Minute: Tasks ----------

    public async Task<List<TaskItemDto>> GetTasksAsync(Guid userId, CancellationToken ct = default)
    {
        var tasks = await _db.Tasks.AsNoTracking().Include(t => t.SubTasks).Where(t => t.UserId == userId).ToListAsync(ct);
        return tasks.Select(MapTask).ToList();
    }

    public async Task<TaskItemDto> AddTaskAsync(Guid userId, TaskItemDto task, CancellationToken ct = default)
    {
        var t = new TaskItem
        {
            Id = Guid.TryParse(task.Id, out var tid) ? tid : Guid.NewGuid(),
            UserId = userId,
            TitleAr = task.TitleAr,
            TitleEn = task.TitleEn,
            DurationMinutes = task.DurationMinutes,
            ScheduledTime = task.ScheduledTime is null ? null : TimeOnly.Parse(task.ScheduledTime),
            Completed = task.Completed,
            Category = ParseTaskCategory(task.Category),
            SortOrder = 0,
            CreatedAt = _clock.UtcNow,
            UpdatedAt = _clock.UtcNow,
        };
        _db.Tasks.Add(t);
        foreach (var s in task.SubTasks)
        {
            _db.TaskSubTasks.Add(new TaskSubTask
            {
                Id = Guid.TryParse(s.Id, out var sid) ? sid : Guid.NewGuid(),
                TaskId = t.Id,
                Title = s.Title,
                Completed = s.Completed,
                SortOrder = 0,
            });
        }
        await _db.SaveChangesAsync(ct);
        await _db.Entry(t).Collection(x => x.SubTasks).LoadAsync(ct);
        return MapTask(t);
    }

    public async Task<TaskItemDto?> UpdateTaskAsync(Guid userId, string taskId, TaskItemDto task, CancellationToken ct = default)
    {
        if (!Guid.TryParse(taskId, out var tid)) return null;
        var t = await _db.Tasks.Include(x => x.SubTasks).FirstOrDefaultAsync(x => x.Id == tid && x.UserId == userId, ct);
        if (t is null) return null;
        t.TitleAr = task.TitleAr;
        t.TitleEn = task.TitleEn;
        t.DurationMinutes = task.DurationMinutes;
        t.ScheduledTime = task.ScheduledTime is null ? null : TimeOnly.Parse(task.ScheduledTime);
        t.Completed = task.Completed;
        t.Category = ParseTaskCategory(task.Category);
        t.UpdatedAt = _clock.UtcNow;
        await _db.SaveChangesAsync(ct);
        return MapTask(t);
    }

    public async Task<bool> DeleteTaskAsync(Guid userId, string taskId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(taskId, out var tid)) return false;
        var t = await _db.Tasks.FirstOrDefaultAsync(x => x.Id == tid && x.UserId == userId, ct);
        if (t is null) return false;
        _db.Tasks.Remove(t);
        await _db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<bool> ToggleSubTaskAsync(Guid userId, string taskId, string subTaskId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(taskId, out var tid) || !Guid.TryParse(subTaskId, out var sid)) return false;
        var st = await _db.TaskSubTasks.FirstOrDefaultAsync(s => s.Id == sid && s.TaskId == tid, ct);
        if (st is null) return false;
        // verify ownership
        var owns = await _db.Tasks.AnyAsync(t => t.Id == tid && t.UserId == userId, ct);
        if (!owns) return false;
        st.Completed = !st.Completed;
        await _db.SaveChangesAsync(ct);
        return true;
    }

    // ---------- Minute: Reflections ----------

    public async Task<List<DailyReflectionDto>> GetReflectionsAsync(Guid userId, CancellationToken ct = default)
    {
        var list = await _db.Reflections.AsNoTracking().Where(r => r.UserId == userId).OrderBy(r => r.CheckInDate).ToListAsync(ct);
        return list.Select(MapReflection).ToList();
    }

    public async Task<DailyReflectionDto> AddReflectionAsync(Guid userId, DailyReflectionDto reflection, CancellationToken ct = default)
    {
        var r = new Reflection
        {
            Id = Guid.TryParse(reflection.Id, out var rid) ? rid : Guid.NewGuid(),
            UserId = userId,
            CheckInDate = DateOnly.Parse(reflection.DateKey),
            Content = reflection.Content,
            BedtimeMood = reflection.BedtimeMood,
                                SentimentScore = reflection.SentimentScore is null ? null : (short)reflection.SentimentScore,
            LoggedAt = DateTimeOffset.Parse(reflection.Timestamp),
        };
        _db.Reflections.Add(r);
        await _db.SaveChangesAsync(ct);
        return MapReflection(r);
    }

    // ---------- Minute: Focus ----------

    public async Task<List<FocusSessionRecordDto>> GetFocusHistoryAsync(Guid userId, CancellationToken ct = default)
    {
        var list = await _db.FocusHistory.AsNoTracking().Where(f => f.UserId == userId).ToListAsync(ct);
        return list.Select(MapFocus).ToList();
    }

    public async Task AddFocusSessionAsync(Guid userId, FocusSessionRecordDto session, CancellationToken ct = default)
    {
        var existing = await _db.FocusHistory.FirstOrDefaultAsync(f => f.UserId == userId && f.SessionDate == DateOnly.Parse(session.DateKey), ct);
        if (existing is null)
        {
            _db.FocusHistory.Add(new FocusDay
            {
                UserId = userId,
                SessionDate = DateOnly.Parse(session.DateKey),
                Minutes = session.Minutes,
                Sessions = session.Sessions,
                UpdatedAt = _clock.UtcNow,
            });
        }
        else
        {
            existing.Minutes += session.Minutes;
            existing.Sessions += session.Sessions;
            existing.UpdatedAt = _clock.UtcNow;
        }
        await _db.SaveChangesAsync(ct);
    }

    // ---------- Minute: Settings ----------

    public async Task<NotificationSettingsDto> GetNotificationSettingsAsync(Guid userId, CancellationToken ct = default)
    {
        var ns = await _db.NotificationSettings.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId, ct);
        var reminders = await _db.HabitReminders.AsNoTracking().Where(r => r.UserId == userId).ToListAsync(ct);
        return MapNotifSettings(ns, reminders);
    }

    public async Task SaveNotificationSettingsAsync(Guid userId, NotificationSettingsDto settings, CancellationToken ct = default)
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
        foreach (var r in settings.Reminders)
        {
            _db.HabitReminders.Add(new HabitReminder
            {
                Id = Guid.NewGuid(),
                HabitId = Guid.TryParse(r.HabitId, out var rid) ? rid : Guid.NewGuid(),
                UserId = userId,
                Enabled = r.Enabled,
                PeakPeriod = Enum.Parse<Ma3ak.Domain.Enums.PeakPeriod>(r.PeakPeriod, true),
                ReminderTime = TimeOnly.Parse(r.Time),
                SmartAdaptive = r.SmartAdaptive,
                UpdatedAt = _clock.UtcNow,
            });
        }
        await _db.SaveChangesAsync(ct);
    }

    public async Task<BedtimeSettingsDto> GetBedtimeSettingsAsync(Guid userId, CancellationToken ct = default)
    {
        var bs = await _db.BedtimeSettings.AsNoTracking().FirstOrDefaultAsync(b => b.UserId == userId, ct);
        return bs is null ? DefaultBedtime() : MapBedtime(bs);
    }

    public async Task SaveBedtimeSettingsAsync(Guid userId, BedtimeSettingsDto settings, CancellationToken ct = default)
    {
        var bs = await _db.BedtimeSettings.FirstOrDefaultAsync(b => b.UserId == userId, ct);
        if (bs is null)
        {
            bs = new BedtimeSettings { UserId = userId, UpdatedAt = _clock.UtcNow };
            _db.BedtimeSettings.Add(bs);
        }
        bs.Enabled = settings.Enabled;
        bs.StartTime = TimeOnly.Parse(settings.StartTime);
        bs.EndTime = TimeOnly.Parse(settings.EndTime);
        bs.MuteNonEmergency = settings.MuteNonEmergency;
        bs.WarmTintEnabled = settings.WarmTintEnabled;
        bs.ManualOverride = ParseBedtimeOverride(settings.ManualOverride);
        bs.UpdatedAt = _clock.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    // ---------- Minute: Notifications ----------

    public async Task<List<SmartNotificationDto>> GetNotificationsAsync(Guid userId, CancellationToken ct = default)
    {
        var list = await _db.Notifications.AsNoTracking().Where(n => n.UserId == userId).ToListAsync(ct);
        return list.Select(MapNotification).ToList();
    }

    public async Task MarkNotificationReadAsync(Guid userId, string notificationId, CancellationToken ct = default)
    {
        if (!Guid.TryParse(notificationId, out var nid)) return;
        var n = await _db.Notifications.FirstOrDefaultAsync(x => x.Id == nid && x.UserId == userId, ct);
        if (n is null) return;
        n.IsRead = true;
        await _db.SaveChangesAsync(ct);
    }

    public async Task<List<string>> GetTriggeredKeysAsync(Guid userId, CancellationToken ct = default)
    {
        return await _db.NotificationTriggers.AsNoTracking().Where(t => t.UserId == userId).Select(t => t.TriggerKey).ToListAsync(ct);
    }

    public async Task SaveTriggeredKeysAsync(Guid userId, List<string> keys, CancellationToken ct = default)
    {
        var old = await _db.NotificationTriggers.Where(t => t.UserId == userId).ToListAsync(ct);
        _db.NotificationTriggers.RemoveRange(old);
        await _db.SaveChangesAsync(ct);
        foreach (var k in keys)
        {
            _db.NotificationTriggers.Add(new NotificationTrigger { UserId = userId, TriggerKey = k, TriggeredAt = _clock.UtcNow });
        }
        await _db.SaveChangesAsync(ct);
    }

    // ---------- Mapping helpers ----------

    private static HabitDto MapHabit(Habit h) => new(
        h.Id.ToString(),
        h.NameAr, h.NameEn, h.Type.ToString().ToLowerInvariant(),
        h.Category.ToString().ToLowerInvariant(),
        h.StreakDays, h.GoalDays, h.UnitAr, h.UnitEn, h.MotivationWhy,
        h.Archived, h.ArchivedAt?.ToString("O"),
        h.CheckIns.Select(MapCheckIn).ToList());

    private static HabitCheckInDto MapCheckIn(HabitCheckIn c) => new(
        c.Id.ToString(),
        c.Outcome.ToString().ToLowerInvariant(),
        c.Mood, c.Craving, c.Note,
        c.LoggedTime.HasValue ? DateTime.Today.Add(c.LoggedTime.Value.ToTimeSpan()).ToString("O") : c.CreatedAt.ToString("O"),
        c.CheckInDate.ToString("yyyy-MM-dd"),
        c.LoggedHour);

    private static TaskItemDto MapTask(TaskItem t) => new(
        t.Id.ToString(), t.TitleAr, t.TitleEn, t.DurationMinutes,
        t.ScheduledTime?.ToString("HH:mm"), t.Completed,
        t.Category.ToString().ToLowerInvariant(),
        t.SubTasks.Select(s => new SubTaskItemDto(s.Id.ToString(), s.Title, s.Completed)).ToList());

    private static HabitProofRecordDto MapProof(HabitProof p)
    {
        List<string>? detected = null;
        if (!string.IsNullOrWhiteSpace(p.DetectedItemsJson))
        {
            try { detected = System.Text.Json.JsonSerializer.Deserialize<List<string>>(p.DetectedItemsJson); }
            catch { detected = null; }
        }
        return new HabitProofRecordDto(
            p.HabitId.ToString(), false, p.Status.ToString().ToLowerInvariant(),
            p.ImagePath, p.AiConfidence is null ? null : (double)p.AiConfidence, p.AiFeedback, detected, p.VerifiedAt?.ToString("O"));
    }

    private static AIInsightDto MapInsight(Insight i) => new(i.RiskPercent, i.HeadlineAr, i.HeadlineEn, i.RecommendationAr, i.RecommendationEn);
    private static ChatMessageDto MapMessage(ChatMessage m) => new(m.Id.ToString(), m.Role.ToString().ToLowerInvariant(), m.Content, m.CreatedAt.ToString("O"));
    private static DailyReflectionDto MapReflection(Reflection r) => new(r.Id.ToString(), r.CheckInDate.ToString("yyyy-MM-dd"), r.LoggedAt.ToString("O"), r.Content, r.BedtimeMood, r.SentimentScore);
    private static FocusSessionRecordDto MapFocus(FocusDay f) => new(f.SessionDate.ToString("yyyy-MM-dd"), f.Minutes, f.Sessions);
    private static SmartNotificationDto MapNotification(Notification n) => new(
        n.Id.ToString(), n.HabitId?.ToString() ?? "", n.HabitNameAr, n.HabitNameEn,         n.HabitType.ToString().ToLowerInvariant(), n.PeakPeriod.ToString().ToLowerInvariant(), n.ScheduledTime, n.TitleAr, n.TitleEn, n.BodyAr, n.BodyEn,
        n.TriggeredAt.ToString("O"), n.IsRead, n.IsUrgent, n.MutedInBedtime);
    private static BedtimeSettingsDto MapBedtime(BedtimeSettings b) => new(
        b.Enabled, b.StartTime.ToString("HH:mm"), b.EndTime.ToString("HH:mm"),
        b.MuteNonEmergency, b.WarmTintEnabled, MapBedtimeOverride(b.ManualOverride));

    private static NotificationSettingsDto MapNotifSettings(NotificationSettings? ns, List<HabitReminder> reminders) => new(
        ns?.GlobalEnabled ?? true,
        ns?.BrowserPushEnabled ?? true,
        ns?.SoundEnabled ?? true,
        reminders.Select(r => new HabitReminderDto(r.HabitId.ToString(), r.Enabled, r.PeakPeriod.ToString().ToLowerInvariant(), r.ReminderTime.ToString("HH:mm"), r.SmartAdaptive)).ToList());

    private static AIInsightDto DefaultInsight() => new(0, "", "", "", "");
    private static BedtimeSettingsDto DefaultBedtime() => new(false, "22:30", "06:30", false, false, "auto");

    private static Ma3ak.Domain.Enums.HabitCategory ParseCategory(string s) => s switch
    {
        "health" => Ma3ak.Domain.Enums.HabitCategory.Health,
        "productivity" => Ma3ak.Domain.Enums.HabitCategory.Productivity,
        "mind" => Ma3ak.Domain.Enums.HabitCategory.Mind,
        "social" => Ma3ak.Domain.Enums.HabitCategory.Social,
        _ => Ma3ak.Domain.Enums.HabitCategory.Health,
    };

    private static Ma3ak.Domain.Enums.TaskCategory ParseTaskCategory(string s) => s switch
    {
        "health" => Ma3ak.Domain.Enums.TaskCategory.Health,
        "work" => Ma3ak.Domain.Enums.TaskCategory.Work,
        "mind" => Ma3ak.Domain.Enums.TaskCategory.Mind,
        _ => Ma3ak.Domain.Enums.TaskCategory.Work,
    };

    private static Ma3ak.Domain.Enums.CheckInOutcome ParseOutcome(string s) => s switch
    {
        "succeeded" => Ma3ak.Domain.Enums.CheckInOutcome.Succeeded,
        "overcame" => Ma3ak.Domain.Enums.CheckInOutcome.Overcame,
        "relapsed" => Ma3ak.Domain.Enums.CheckInOutcome.Relapsed,
        _ => Ma3ak.Domain.Enums.CheckInOutcome.Succeeded,
    };

    private static Ma3ak.Domain.Enums.ProofStatus ParseProofStatus(string s) => s switch
    {
        "verified" => Ma3ak.Domain.Enums.ProofStatus.Verified,
        "rejected" => Ma3ak.Domain.Enums.ProofStatus.Rejected,
        _ => Ma3ak.Domain.Enums.ProofStatus.Pending,
    };

    private static Ma3ak.Domain.Enums.BedtimeOverride ParseBedtimeOverride(string s) => s switch
    {
        "force_on" => Ma3ak.Domain.Enums.BedtimeOverride.ForceOn,
        "force_off" => Ma3ak.Domain.Enums.BedtimeOverride.ForceOff,
        _ => Ma3ak.Domain.Enums.BedtimeOverride.Auto,
    };

    private static string MapBedtimeOverride(Ma3ak.Domain.Enums.BedtimeOverride v) => v switch
    {
        Ma3ak.Domain.Enums.BedtimeOverride.ForceOn => "force_on",
        Ma3ak.Domain.Enums.BedtimeOverride.ForceOff => "force_off",
        _ => "auto",
    };
}
