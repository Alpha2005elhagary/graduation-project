using Ma3ak.Domain.Common;
using Ma3ak.Domain.Enums;

namespace Ma3ak.Domain.Entities;

/// <summary>مهمة يومية مع مهام فرعية.</summary>
public sealed class TaskItem
{
    private readonly List<TaskSubTask> _subTasks = [];

    private TaskItem()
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

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string TitleAr { get; private set; } = string.Empty;
    public string TitleEn { get; private set; } = string.Empty;
    public int DurationMinutes { get; private set; }
    public TimeOnly? ScheduledTime { get; private set; }
    public bool Completed { get; private set; }
    public TaskCategory Category { get; private set; }
    public int SortOrder { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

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
