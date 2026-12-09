using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Infrastructure.Email;
using Ma3ak.Infrastructure.Identity;
using Ma3ak.Infrastructure.Options;
using Ma3ak.Infrastructure.Persistence;
using Ma3ak.Infrastructure.Persistence.Repositories;
using Ma3ak.Infrastructure.Time;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Ma3ak.Infrastructure;

public static class InfrastructureServiceExtensions
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<SupabaseOptions>(configuration.GetSection("Supabase"));

        var connectionString = configuration.GetConnectionString("Ma3ak");
        services.AddDbContext<AppDbContext>(options =>
        {
            options.UseNpgsql(connectionString);
        });

        services.AddScoped<IProfileRepository, ProfileRepository>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<Ma3ak.Application.Features.State.IStateService, StateService>();
        services.AddScoped<Ma3ak.Application.Features.Habits.IHabitService, HabitService>();
        services.AddScoped<Ma3ak.Application.Features.Tasks.ITaskService, TaskService>();
        services.AddScoped<Ma3ak.Application.Features.Reflections.IReflectionService, ReflectionService>();
        services.AddScoped<Ma3ak.Application.Features.Focus.IFocusService, FocusService>();
        services.AddScoped<Ma3ak.Application.Features.Settings.ISettingsService, SettingsService>();
        services.AddScoped<Ma3ak.Application.Features.Notifications.INotificationService, NotificationService>();
        services.AddScoped<Ma3ak.Application.Features.Proofs.IProofService, ProofService>();
        services.AddHttpClient<Ma3ak.Application.Features.Auth.IAuthService, SupabaseAuthService>();
        services.AddSingleton<Ma3ak.Application.Features.Auth.IResetCodeStore, InMemoryResetCodeStore>();
        services.AddSingleton<Ma3ak.Application.Common.Interfaces.IEmailSender, SmtpEmailSender>();
        services.AddScoped<Ma3ak.Application.Features.Challenges.IChallengeService, ChallengeService>();
        services.AddScoped<Ma3ak.Application.Features.Analytics.IAnalyticsService, AnalyticsService>();

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddSingleton<IClock, SystemClock>();

        // Daily habit reminders: in-app notification + email, on Cairo time.
        services.Configure<Ma3ak.Application.Features.Notifications.ReminderOptions>(
            configuration.GetSection("Reminders"));
        services.AddHostedService<Ma3ak.Infrastructure.Reminders.DailyReminderService>();

        return services;
    }
}
