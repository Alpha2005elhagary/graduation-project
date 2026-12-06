using Ma3ak.Domain.Common;

namespace Ma3ak.Domain.Entities;

public sealed class TaskSubTask
{
    public TaskSubTask()
    {
    }

    private TaskSubTask(Guid taskId, string title, int sortOrder)
    {
        Id = Guid.NewGuid();
        TaskId = taskId;
        Title = title;
        SortOrder = sortOrder;
    }

    public Guid Id { get; set; }
    public Guid TaskId { get; set; }
    public string Title { get; set; } = string.Empty;
    public bool Completed { get; set; }
    public int SortOrder { get; set; }

    internal static TaskSubTask Create(Guid taskId, string title, int sortOrder)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            throw new DomainException("عنوان المهمة الفرعية مطلوب.");
        }

        return new TaskSubTask(taskId, title.Trim(), sortOrder);
    }

    public void Toggle() => Completed = !Completed;
}
