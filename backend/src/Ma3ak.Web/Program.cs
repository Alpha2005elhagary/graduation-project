using System.Text;
using DotNetEnv;
using Ma3ak.Application;
using Ma3ak.Infrastructure;
using Ma3ak.Infrastructure.Options;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

// Load .env (gitignored) if present — .NET config also reads env vars with __ separators.
string? envPath = null;
var dir = new DirectoryInfo(Directory.GetCurrentDirectory());
for (var i = 0; i < 4 && dir is not null; i++, dir = dir.Parent)
{
    var candidate = Path.Combine(dir.FullName, ".env");
    if (File.Exists(candidate)) { envPath = candidate; break; }
}
if (envPath is not null) Env.Load(envPath);

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddHttpClient<Ma3ak.Web.Services.RouterPlusClient>();
builder.Services.AddScoped<Ma3ak.Web.Services.GeminiTtsService>();
builder.Services.AddInfrastructure(builder.Configuration);

// Behind a hosting proxy (Render/Railway/Cloudflare) the scheme and client IP
// arrive in X-Forwarded-* headers; trusting them keeps https links correct.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

// --- Authentication: Supabase JWT (HS256 with the project's JWT secret) ---
var supabase = builder.Configuration.GetSection("Supabase").Get<SupabaseOptions>() ?? new SupabaseOptions();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        // Support both ES256 (asymmetric, via JWKS/OIDC discovery) and HS256 (legacy symmetric).
        if (!string.IsNullOrWhiteSpace(supabase.Url))
        {
            options.Authority = supabase.AuthIssuer;
            options.Audience = "authenticated";
            options.RequireHttpsMetadata = true;
        }

        var tvp = new TokenValidationParameters
        {
            ValidateIssuer = !string.IsNullOrWhiteSpace(supabase.AuthIssuer),
            ValidIssuer = supabase.AuthIssuer,
            ValidateAudience = true,
            ValidAudience = "authenticated",
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
        };

        // Support both ES256/RS256 (Supabase's current asymmetric signing keys,
        // fetched from JWKS) and the legacy HS256 symmetric secret.
        tvp.IssuerSigningKeyResolver = (token, securityToken, keyId, validationParameters) =>
        {
            var keys = new List<SecurityKey>();
            if (!string.IsNullOrWhiteSpace(supabase.JwtSecret))
            {
                keys.Add(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(supabase.JwtSecret)));
            }
            if (!string.IsNullOrWhiteSpace(supabase.Url) && options.ConfigurationManager is not null)
            {
                try
                {
                    var config = options.ConfigurationManager.GetConfigurationAsync(CancellationToken.None)
                        .GetAwaiter().GetResult();
                    if (config?.SigningKeys is not null) keys.AddRange(config.SigningKeys);
                }
                catch
                {
                    // Fall back to whatever keys we already have.
                }
            }
            return keys;
        };

        options.TokenValidationParameters = tvp;

        options.Events = new JwtBearerEvents
        {
            OnAuthenticationFailed = ctx =>
            {
                // Safe diagnostic: no token/secret values.
                ctx.Response.Headers["X-Auth-Error"] = ctx.Exception.GetType().Name;
                return Task.CompletedTask;
            },
        };
    });

builder.Services.AddAuthorization();

// CORS for the MA3AK mobile app (its web build runs on another port/origin).
// Auth uses the Authorization header (no cookies), so any origin is safe here.
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy => policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});

// Response compression for faster state sync
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProvider>();
    options.Providers.Add<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProvider>();
});

builder.Services
    .AddControllersWithViews()
    .AddJsonOptions(options =>
    {
        // A missing property must not reject the whole save. The app always
        // sends the full state, but an older local copy may lack a new field.
        options.JsonSerializerOptions.RespectRequiredConstructorParameters = false;
    });
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Ma3ak API",
        Version = "v1",
        Description =
            "MA3AK backend API (.NET 10 / Clean Architecture).\n\n" +
            "How to test:\n" +
            "1) Call POST /api/auth/login (or /api/auth/register first).\n" +
            "2) Copy accessToken from the response.\n" +
            "3) Press Authorize at the top and paste the token only (no Bearer word).\n" +
            "4) Try any protected route, for example /api/state or /api/me.",
    });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Supabase access token: Bearer <jwt>",
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } },
            Array.Empty<string>()
        },
    });
});

var app = builder.Build();

app.UseForwardedHeaders();
app.UseResponseCompression();
app.UseMiddleware<Ma3ak.Web.Middleware.ExceptionHandlingMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
    app.UseDeveloperExceptionPage();
}
else
{
    app.UseExceptionHandler("/Home/Error");
    app.UseHsts();
}

// Only redirect to HTTPS when HTTPS is actually available (Premium plan / support-activated).
// On the free tier HTTPS is not enabled, so redirecting would send users to a dead URL.
if (string.Equals(builder.Configuration["HTTPS_ENABLED"], "true", StringComparison.OrdinalIgnoreCase))
{
    app.UseHttpsRedirection();
}
app.UseDefaultFiles();
var apkProvider = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
apkProvider.Mappings[".apk"] = "application/vnd.android.package-archive";
app.UseStaticFiles(new Microsoft.AspNetCore.Builder.StaticFileOptions { ContentTypeProvider = apkProvider });
app.UseRouting();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");

app.Run();
