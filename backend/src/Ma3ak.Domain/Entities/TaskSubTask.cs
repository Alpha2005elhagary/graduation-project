using Ma3ak.Domain.Common;

namespace Ma3ak.Domain.Entities;

public sealed class TaskSubTask
{
    private TaskSubTask()
    {
    }

    private TaskSubTask(Guid taskId, string title, int sortOrder)
    {
        Id = Guid.NewGuid();
        TaskId = taskId;
        Title = title;
        SortOrder = sortOrder;
    }

    public Guid Id { get; private set; }
    public Guid TaskId { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public bool Completed { get; private set; }
    public int SortOrder { get; private set; }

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
