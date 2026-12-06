using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Profiles.GetProfile;
using Ma3ak.Application.Features.Profiles.UpdateProfile;
using Microsoft.Extensions.DependencyInjection;

namespace Ma3ak.Application;

public static class ApplicationServiceExtensions
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<GetProfileQueryHandler>();
        services.AddScoped<UpdateProfileCommandHandler>();
        return services;
    }
}
