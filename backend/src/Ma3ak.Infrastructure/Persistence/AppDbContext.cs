using Ma3ak.Domain.Entities;
using Ma3ak.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Ma3ak.Infrastructure.Persistence;

public sealed class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<Profile> Profiles => Set<Profile>();
    public DbSet<NotificationSettings> NotificationSettings => Set<NotificationSettings>();
    public DbSet<BedtimeSettings> BedtimeSettings => Set<BedtimeSettings>();
    public DbSet<Insight> Insights => Set<Insight>();
    public DbSet<Challenge> Challenges => Set<Challenge>();
    public DbSet<ChallengeParticipant> ChallengeParticipants => Set<ChallengeParticipant>();
    public DbSet<Habit> Habits => Set<Habit>();
    public DbSet<HabitCheckIn> HabitCheckIns => Set<HabitCheckIn>();
    public DbSet<HabitProof> HabitProofs => Set<HabitProof>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();
    public DbSet<TaskSubTask> TaskSubTasks => Set<TaskSubTask>();
    public DbSet<FocusDay> FocusHistory => Set<FocusDay>();
    public DbSet<Reflection> Reflections => Set<Reflection>();
    public DbSet<HabitReminder> HabitReminders => Set<HabitReminder>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<NotificationTrigger> NotificationTriggers => Set<NotificationTrigger>();
    public DbSet<ChatMessage> Messages => Set<ChatMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Snake-case column names (first_name, user_id, ...) — applied to every property.
        ApplySnakeCaseColumnNames(modelBuilder);

        // ---- Profile ----
        modelBuilder.Entity<Profile>(e =>
        {
            e.ToTable("profiles");
            e.HasKey(x => x.Id);
            e.Property(x => x.Language).HasColumnName("lang").HasConversion(
                v => v == Language.Ar ? "ar" : "en",
                v => v == "ar" ? Language.Ar : Language.En);
            e.Property(x => x.Theme).HasConversion(
                v => v == ThemeMode.Light ? "light" : "dark",
                v => v == "light" ? ThemeMode.Light : ThemeMode.Dark);
        });

        // ---- NotificationSettings ----
        modelBuilder.Entity<NotificationSettings>(e =>
        {
            e.ToTable("notification_settings");
            e.HasKey(x => x.UserId);
        });

        // ---- BedtimeSettings ----
        modelBuilder.Entity<BedtimeSettings>(e =>
        {
            e.ToTable("bedtime_settings");
            e.HasKey(x => x.UserId);
            e.Property(x => x.ManualOverride).HasConversion(
                v => v == BedtimeOverride.ForceOn ? "force_on"
                    : v == BedtimeOverride.ForceOff ? "force_off" : "auto",
                v => v == "force_on" ? BedtimeOverride.ForceOn
                    : v == "force_off" ? BedtimeOverride.ForceOff : BedtimeOverride.Auto);
            e.Property(x => x.StartTime).HasColumnType("time");
            e.Property(x => x.EndTime).HasColumnType("time");
        });

        // ---- Insight ----
        modelBuilder.Entity<Insight>(e =>
        {
            e.ToTable("insights");
            e.HasKey(x => x.UserId);
        });

        // ---- Challenge ----
        modelBuilder.Entity<Challenge>(e =>
        {
            e.ToTable("challenges");
            e.HasKey(x => x.Id);
            e.Property(x => x.Type).HasConversion(
                v => v == HabitType.Quit ? "quit" : "build",
                v => v == "quit" ? HabitType.Quit : HabitType.Build);
        });

        // ---- ChallengeParticipant ----
        modelBuilder.Entity<ChallengeParticipant>(e =>
        {
            e.ToTable("challenge_participants");
            e.HasKey(x => new { x.UserId, x.ChallengeId });
            e.HasOne<Challenge>().WithMany().HasForeignKey(x => x.ChallengeId);
        });

        // ---- Habit ----
        modelBuilder.Entity<Habit>(e =>
        {
            e.ToTable("habits");
            e.HasKey(x => x.Id);
            e.Property(x => x.Type).HasConversion(
                v => v == HabitType.Quit ? "quit" : "build",
                v => v == "quit" ? HabitType.Quit : HabitType.Build);
            e.Property(x => x.Category).HasConversion(
                v => v.ToString().ToLowerInvariant(),
                v => Enum.Parse<HabitCategory>(v, true));
        });

        // ---- HabitCheckIn ----
        modelBuilder.Entity<HabitCheckIn>(e =>
        {
            e.ToTable("habit_check_ins");
            e.HasKey(x => x.Id);
            e.Property(x => x.Outcome).HasConversion(
                v => v.ToString().ToLowerInvariant(),
                v => Enum.Parse<CheckInOutcome>(v, true));
        });

        // ---- HabitProof ----
        modelBuilder.Entity<HabitProof>(e =>
        {
            e.ToTable("habit_proofs");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.HabitId).IsUnique();
            e.HasOne<Habit>().WithMany().HasForeignKey(x => x.HabitId).OnDelete(DeleteBehavior.Cascade);
            e.Property(x => x.Status).HasConversion(
                v => v.ToString().ToLowerInvariant(),
                v => Enum.Parse<ProofStatus>(v, true));
            e.Property(x => x.AiConfidence).HasColumnType("numeric(4,3)");
            e.Property(x => x.DetectedItemsJson).HasColumnName("detected_items").HasColumnType("jsonb");
        });

        // ---- TaskItem ----
        modelBuilder.Entity<TaskItem>(e =>
        {
            e.ToTable("tasks");
            e.HasKey(x => x.Id);
            e.Property(x => x.Category).HasConversion(
                v => v.ToString().ToLowerInvariant(),
                v => Enum.Parse<TaskCategory>(v, true));
        });

        // ---- TaskSubTask ----
        modelBuilder.Entity<TaskSubTask>(e =>
        {
            e.ToTable("task_sub_tasks");
            e.HasKey(x => x.Id);
            e.HasOne<TaskItem>().WithMany().HasForeignKey(x => x.TaskId);
        });

        modelBuilder.Entity<TaskItem>()
            .HasMany(t => t.SubTasks)
            .WithOne()
            .HasForeignKey(s => s.TaskId)
            .OnDelete(DeleteBehavior.Cascade);

        // ---- FocusDay ----
        modelBuilder.Entity<FocusDay>(e =>
        {
            e.ToTable("focus_history");
            e.HasKey(x => new { x.UserId, x.SessionDate });
        });

        // ---- Reflection ----
        modelBuilder.Entity<Reflection>(e =>
        {
            e.ToTable("reflections");
            e.HasKey(x => x.Id);
        });

        // ---- HabitReminder ----
        modelBuilder.Entity<HabitReminder>(e =>
        {
            e.ToTable("habit_reminders");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.HabitId).IsUnique();
            e.HasOne<Habit>().WithMany().HasForeignKey(x => x.HabitId).OnDelete(DeleteBehavior.Cascade);
            e.Property(x => x.PeakPeriod).HasConversion(
                v => v.ToString().ToLowerInvariant(),
                v => Enum.Parse<PeakPeriod>(v, true));
        });

        // ---- Notification ----
        modelBuilder.Entity<Notification>(e =>
        {
            e.ToTable("notifications");
            e.HasKey(x => x.Id);
            e.HasOne<Habit>().WithMany().HasForeignKey(x => x.HabitId).OnDelete(DeleteBehavior.SetNull);
            e.Property(x => x.HabitType).HasConversion(
                v => v == HabitType.Quit ? "quit" : "build",
                v => v == "quit" ? HabitType.Quit : HabitType.Build);
            e.Property(x => x.PeakPeriod).HasConversion(
                v => v.ToString().ToLowerInvariant(),
                v => Enum.Parse<PeakPeriod>(v, true));
            // DB column is "read"
            e.Property(x => x.IsRead).HasColumnName("read");
        });

        // ---- NotificationTrigger ----
        modelBuilder.Entity<NotificationTrigger>(e =>
        {
            e.ToTable("notification_triggers");
            e.HasKey(x => new { x.UserId, x.TriggerKey });
        });

        // ---- ChatMessage ----
        modelBuilder.Entity<ChatMessage>(e =>
        {
            e.ToTable("messages");
            e.HasKey(x => x.Id);
            e.Property(x => x.Role).HasConversion(
                v => v == ChatRole.Assistant ? "assistant" : "user",
                v => v == "assistant" ? ChatRole.Assistant : ChatRole.User);
        });
    }

    private static void ApplySnakeCaseColumnNames(ModelBuilder modelBuilder)
    {
        foreach (var entity in modelBuilder.Model.GetEntityTypes())
        {
            foreach (var property in entity.GetProperties())
            {
                var current = property.GetColumnName();
                // Only rename if no explicit column name was set (default == property name).
                if (string.Equals(current, property.Name, StringComparison.Ordinal))
                {
                    property.SetColumnName(ToSnakeCase(property.Name));
                }
            }
        }
    }

    private static string ToSnakeCase(string name)
    {
        if (string.IsNullOrEmpty(name))
        {
            return name;
        }

        var sb = new System.Text.StringBuilder();
        for (var i = 0; i < name.Length; i++)
        {
            var c = name[i];
            if (char.IsUpper(c))
            {
                if (i > 0)
                {
                    sb.Append('_');
                }
                sb.Append(char.ToLowerInvariant(c));
            }
            else
            {
                sb.Append(c);
            }
        }
        return sb.ToString();
    }
}
