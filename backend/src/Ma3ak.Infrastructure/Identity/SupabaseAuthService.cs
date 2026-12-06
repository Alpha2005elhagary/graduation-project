using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Ma3ak.Application.Common;
using Ma3ak.Application.Features.Auth;
using Ma3ak.Infrastructure.Options;
using Microsoft.Extensions.Options;

namespace Ma3ak.Infrastructure.Identity;

public sealed class SupabaseAuthService : IAuthService
{
    private readonly HttpClient _http;
    private readonly SupabaseOptions _options;

    public SupabaseAuthService(HttpClient http, IOptions<SupabaseOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public async Task<Result<AuthSessionDto>> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
        {
            return Result<AuthSessionDto>.Failure("auth.invalid", "Email and password are required.");
        }

        if (string.IsNullOrWhiteSpace(_options.Url) || string.IsNullOrWhiteSpace(_options.ServiceRoleKey))
        {
            return Result<AuthSessionDto>.Failure("auth.not_configured", "Supabase auth is not configured.");
        }

        using var message = new HttpRequestMessage(
            HttpMethod.Post,
            $"{_options.Url.TrimEnd('/')}/auth/v1/token?grant_type=password")
        {
            Content = JsonContent.Create(new { email = request.Email, password = request.Password }),
        };
        AddServiceHeaders(message);

        using var response = await _http.SendAsync(message, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return Result<AuthSessionDto>.Failure("auth.invalid_credentials", DescribeError(body));
        }

        using var doc = JsonDocument.Parse(body);
        var root = doc.RootElement;

        var accessToken = root.TryGetProperty("access_token", out var at) ? at.GetString() ?? string.Empty : string.Empty;
        if (string.IsNullOrWhiteSpace(accessToken))
        {
            return Result<AuthSessionDto>.Failure("auth.invalid_response", "No access token returned.");
        }

        var refreshToken = root.TryGetProperty("refresh_token", out var rt) ? rt.GetString() ?? string.Empty : string.Empty;
        var tokenType = root.TryGetProperty("token_type", out var tt) ? tt.GetString() ?? "bearer" : "bearer";
        var expiresIn = root.TryGetProperty("expires_in", out var ei) && ei.TryGetInt32(out var e) ? e : 3600;

        var userId = string.Empty;
        var email = request.Email;
        if (root.TryGetProperty("user", out var user))
        {
            userId = user.TryGetProperty("id", out var id) ? id.GetString() ?? string.Empty : string.Empty;
            email = user.TryGetProperty("email", out var em) ? em.GetString() ?? request.Email : request.Email;
        }

        return Result<AuthSessionDto>.Success(
            new AuthSessionDto(accessToken, refreshToken, tokenType, expiresIn,
                new AuthUserDto(userId, email)));
    }

    public async Task<Result<AuthUserDto>> RegisterAsync(LoginRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
        {
            return Result<AuthUserDto>.Failure("auth.invalid", "Email and password are required.");
        }

        if (string.IsNullOrWhiteSpace(_options.Url) || string.IsNullOrWhiteSpace(_options.ServiceRoleKey))
        {
            return Result<AuthUserDto>.Failure("auth.not_configured", "Supabase auth is not configured.");
        }

        using var message = new HttpRequestMessage(
            HttpMethod.Post,
            $"{_options.Url.TrimEnd('/')}/auth/v1/admin/users")
        {
            Content = JsonContent.Create(new
            {
                email = request.Email,
                password = request.Password,
                email_confirm = true,
            }),
        };
        AddServiceHeaders(message);

        using var response = await _http.SendAsync(message, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return Result<AuthUserDto>.Failure("auth.register_failed", DescribeError(body));
        }

        using var doc = JsonDocument.Parse(body);
        var root = doc.RootElement;
        var userId = root.TryGetProperty("id", out var id) ? id.GetString() ?? string.Empty : string.Empty;
        var email = root.TryGetProperty("email", out var em) ? em.GetString() ?? request.Email : request.Email;

        return Result<AuthUserDto>.Success(new AuthUserDto(userId, email));
    }

    private void AddServiceHeaders(HttpRequestMessage message)
    {
        message.Headers.Add("apikey", _options.ServiceRoleKey);
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ServiceRoleKey);
    }

    private static string DescribeError(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            foreach (var key in new[] { "msg", "error_description", "message", "error" })
            {
                if (root.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String)
                {
                    var text = value.GetString();
                    if (!string.IsNullOrWhiteSpace(text))
                    {
                        return text;
                    }
                }
            }
        }
        catch (JsonException)
        {
            // ignore — return a generic message below
        }

        return "Authentication failed.";
    }
}
