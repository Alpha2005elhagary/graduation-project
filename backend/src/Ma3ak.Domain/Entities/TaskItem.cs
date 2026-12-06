using Ma3ak.Domain.Common;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

/// <summary>مهمة يومية مع مهام فرعية.</summary>
public sealed class TaskItem
{
    private readonly List<TaskSubTask> _subTasks = [];

    public TaskItem()
    {
    }

    private TaskItem(Guid userId, string titleAr, string titleEn, int durationMinutes,
        TimeOnly? scheduledTime, TaskCategory category, int sortOrder, DateTimeOffset now)
    {
        Id = Guid.NewGuid();
        UserId = userId;
        TitleAr = titleAr;
        TitleEn = titleEn;
        DurationMinutes = durationMinutes;
        ScheduledTime = scheduledTime;
        Category = category;
        SortOrder = sortOrder;
        CreatedAt = now;
        UpdatedAt = now;
    }

    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string TitleAr { get; set; } = string.Empty;
    public string TitleEn { get; set; } = string.Empty;
    public int DurationMinutes { get; set; }
    public TimeOnly? ScheduledTime { get; set; }
    public bool Completed { get; set; }
    public TaskCategory Category { get; set; }
    public int SortOrder { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    public IReadOnlyCollection<TaskSubTask> SubTasks => _subTasks.AsReadOnly();

    public static TaskItem Create(Guid userId, string titleAr, string titleEn, int durationMinutes,
        TimeOnly? scheduledTime, TaskCategory category, int sortOrder, DateTimeOffset now)
    {
        if (string.IsNullOrWhiteSpace(titleAr))
        {
            throw new DomainException("عنوان المهمة مطلوب.");
        }

        if (durationMinutes <= 0)
        {
            throw new DomainException("مدة المهمة يجب أن تكون أكبر من صفر.");
        }

        return new TaskItem(userId, titleAr.Trim(), titleEn.Trim(), durationMinutes,
            scheduledTime, category, sortOrder, now);
    }

    public TaskSubTask AddSubTask(string title, int sortOrder)
    {
        var subTask = TaskSubTask.Create(Id, title, sortOrder);
        _subTasks.Add(subTask);
        UpdatedAt = DateTimeOffset.UtcNow;
        return subTask;
    }

    public void Toggle(TaskCategory? category = null, int? durationMinutes = null)
    {
        if (durationMinutes is <= 0)
        {
            throw new DomainException("مدة المهمة يجب أن تكون أكبر من صفر.");
        }

        Completed = !Completed;
        if (category.HasValue)
        {
            Category = category.Value;
        }

        if (durationMinutes.HasValue)
        {
            DurationMinutes = durationMinutes.Value;
        }

        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void MarkCompleted(bool completed)
    {
        Completed = completed;
        UpdatedAt = DateTimeOffset.UtcNow;
    }
}
