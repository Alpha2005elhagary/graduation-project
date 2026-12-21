using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Ma3ak.Application.Features.State;
using Ma3ak.Domain.Entities;

namespace Ma3ak.Infrastructure.Persistence;

/// <summary>
/// تحويلات الكيانات ↔ DTOs وقواعد تحليل النصوص المشتركة.
/// مكان واحد يمنع تكرار الـ mapping (DRY) ويُبقي الخدمات صغيرة (SRP).
/// </summary>
internal static class StateMappers
{
    // ---------- Entity → DTO ----------

    public static HabitDto ToDto(Habit h) => new(
        h.Id.ToString(),
        h.NameAr, h.NameEn, h.Type.ToString().ToLowerInvariant(),
        h.Category.ToString().ToLowerInvariant(),
        h.StreakDays, h.GoalDays, h.UnitAr, h.UnitEn, h.MotivationWhy,
        h.Archived, h.ArchivedAt?.ToString("O"),
        h.CheckIns.Select(ToDto).ToList());

    public static HabitCheckInDto ToDto(HabitCheckIn c)
    {
        var timestamp = c.LoggedTime.HasValue
            ? new DateTimeOffset(c.CheckInDate.ToDateTime(c.LoggedTime.Value), TimeSpan.Zero)
            : c.CreatedAt;

        return new HabitCheckInDto(
            c.Id.ToString(),
            c.Outcome.ToString().ToLowerInvariant(),
            c.Mood, c.Craving, c.Note,
            timestamp.ToString("O"),
            c.CheckInDate.ToString("yyyy-MM-dd"),
            c.LoggedHour);
    }

    public static TaskItemDto ToDto(TaskItem t) => new(
        t.Id.ToString(), t.TitleAr, t.TitleEn, t.DurationMinutes,
        t.ScheduledTime?.ToString("HH:mm"), t.Completed,
        t.Category.ToString().ToLowerInvariant(),
        t.SubTasks.Select(s => new SubTaskItemDto(s.Id.ToString(), s.Title, s.Completed)).ToList());

    public static HabitProofRecordDto ToDto(HabitProof p)
    {
        List<string>? detected = null;
        if (!string.IsNullOrWhiteSpace(p.DetectedItemsJson))
        {
            try { detected = JsonSerializer.Deserialize<List<string>>(p.DetectedItemsJson); }
            catch { detected = null; }
        }

        return new HabitProofRecordDto(
            p.HabitId.ToString(), p.Selected, p.Status.ToString().ToLowerInvariant(),
            p.ImagePath, p.AiConfidence is null ? null : (double)p.AiConfidence,
            p.AiFeedback, detected, p.VerifiedAt?.ToString("O"));
    }

    public static AIInsightDto ToDto(Insight i) =>
        new(i.RiskPercent, i.HeadlineAr, i.HeadlineEn, i.RecommendationAr, i.RecommendationEn);

    public static ChatMessageDto ToDto(ChatMessage m) =>
        new(m.Id.ToString(), m.Role.ToString().ToLowerInvariant(), m.Content, m.CreatedAt.ToString("O"));

    public static DailyReflectionDto ToDto(Reflection r) =>
        new(r.Id.ToString(), r.CheckInDate.ToString("yyyy-MM-dd"), r.LoggedAt.ToString("O"),
            r.Content, r.BedtimeMood, r.SentimentScore);

    public static FocusSessionRecordDto ToDto(FocusDay f) =>
        new(f.SessionDate.ToString("yyyy-MM-dd"), f.Minutes, f.Sessions);

    public static SmartNotificationDto ToDto(Notification n) => new(
        n.Id.ToString(), n.HabitId?.ToString() ?? n.HabitKey ?? "", n.HabitNameAr, n.HabitNameEn,
        n.HabitType.ToString().ToLowerInvariant(), n.PeakPeriod.ToString().ToLowerInvariant(),
        n.ScheduledTime, n.TitleAr, n.TitleEn, n.BodyAr, n.BodyEn,
        n.TriggeredAt.ToString("O"), n.IsRead, n.IsUrgent, n.MutedInBedtime);

    public static BedtimeSettingsDto ToDto(BedtimeSettings b) => new(
        b.Enabled, b.StartTime.ToString("HH:mm"), b.EndTime.ToString("HH:mm"),
        b.MuteNonEmergency, b.WarmTintEnabled, ToDto(b.ManualOverride));

    public static NotificationSettingsDto ToDto(NotificationSettings? ns, List<HabitReminder> reminders) => new(
        ns?.GlobalEnabled ?? true,
        ns?.BrowserPushEnabled ?? true,
        ns?.SoundEnabled ?? true,
        reminders.Select(r => new HabitReminderDto(
            r.HabitId.ToString(), r.Enabled,
            r.PeakPeriod.ToString().ToLowerInvariant(),
            r.ReminderTime.ToString("HH:mm"), r.SmartAdaptive)).ToList());

    public static AIInsightDto DefaultInsight() => new(0, "", "", "", "");

    public static BedtimeSettingsDto DefaultBedtime() => new(false, "22:30", "06:30", false, false, "auto");

    // ---------- Text → enum ----------

    public static Ma3ak.Domain.Enums.HabitCategory ParseCategory(string s) => s switch
    {
        "health" => Ma3ak.Domain.Enums.HabitCategory.Health,
        "productivity" => Ma3ak.Domain.Enums.HabitCategory.Productivity,
        "mind" => Ma3ak.Domain.Enums.HabitCategory.Mind,
        "social" => Ma3ak.Domain.Enums.HabitCategory.Social,
        _ => Ma3ak.Domain.Enums.HabitCategory.Health,
    };

    public static Ma3ak.Domain.Enums.TaskCategory ParseTaskCategory(string s) => s switch
    {
        "health" => Ma3ak.Domain.Enums.TaskCategory.Health,
        "work" => Ma3ak.Domain.Enums.TaskCategory.Work,
        "mind" => Ma3ak.Domain.Enums.TaskCategory.Mind,
        _ => Ma3ak.Domain.Enums.TaskCategory.Work,
    };

    public static Ma3ak.Domain.Enums.CheckInOutcome ParseOutcome(string s) => s switch
    {
        "succeeded" => Ma3ak.Domain.Enums.CheckInOutcome.Succeeded,
        "overcame" => Ma3ak.Domain.Enums.CheckInOutcome.Overcame,
        "relapsed" => Ma3ak.Domain.Enums.CheckInOutcome.Relapsed,
        _ => Ma3ak.Domain.Enums.CheckInOutcome.Succeeded,
    };

    public static Ma3ak.Domain.Enums.ProofStatus ParseProofStatus(string s) => s switch
    {
        "verified" => Ma3ak.Domain.Enums.ProofStatus.Verified,
        "rejected" => Ma3ak.Domain.Enums.ProofStatus.Rejected,
        _ => Ma3ak.Domain.Enums.ProofStatus.Pending,
    };

    public static Ma3ak.Domain.Enums.BedtimeOverride ParseBedtimeOverride(string s) => s switch
    {
        "force_on" => Ma3ak.Domain.Enums.BedtimeOverride.ForceOn,
        "force_off" => Ma3ak.Domain.Enums.BedtimeOverride.ForceOff,
        _ => Ma3ak.Domain.Enums.BedtimeOverride.Auto,
    };

    public static string ToDto(Ma3ak.Domain.Enums.BedtimeOverride v) => v switch
    {
        Ma3ak.Domain.Enums.BedtimeOverride.ForceOn => "force_on",
        Ma3ak.Domain.Enums.BedtimeOverride.ForceOff => "force_off",
        _ => "auto",
    };

    // ---------- Misc shared helpers ----------

    public static Ma3ak.Domain.Enums.HabitType ParseHabitType(string s) =>
        s == "quit" ? Ma3ak.Domain.Enums.HabitType.Quit : Ma3ak.Domain.Enums.HabitType.Build;

    public static Ma3ak.Domain.Enums.ChatRole ParseChatRole(string s) =>
        s == "user" ? Ma3ak.Domain.Enums.ChatRole.User : Ma3ak.Domain.Enums.ChatRole.Assistant;
}
