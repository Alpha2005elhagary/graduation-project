using Ma3ak.Application.Common.Interfaces;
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
        services.AddScoped<Ma3ak.Application.Features.Challenges.IChallengeService, ChallengeService>();
        services.AddScoped<Ma3ak.Application.Features.Analytics.IAnalyticsService, AnalyticsService>();

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddSingleton<IClock, SystemClock>();

        return services;
    }
}
