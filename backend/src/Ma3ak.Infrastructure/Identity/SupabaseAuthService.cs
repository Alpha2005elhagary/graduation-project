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

        var normalizedEmail = NormalizeEmail(request.Email);

        using var message = new HttpRequestMessage(
            HttpMethod.Post,
            $"{_options.Url.TrimEnd('/')}/auth/v1/token?grant_type=password")
        {
            Content = JsonContent.Create(new { email = normalizedEmail, password = request.Password }),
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
        var email = normalizedEmail;
        string? firstName = null;
        string? lastName = null;
        if (root.TryGetProperty("user", out var user))
        {
            userId = user.TryGetProperty("id", out var id) ? id.GetString() ?? string.Empty : string.Empty;
            email = user.TryGetProperty("email", out var em) ? em.GetString() ?? request.Email : request.Email;
            ReadNames(user, out firstName, out lastName);
        }

        return Result<AuthSessionDto>.Success(
            new AuthSessionDto(accessToken, refreshToken, tokenType, expiresIn,
                new AuthUserDto(userId, email, firstName, lastName)));
    }

    public async Task<Result<AuthSessionDto>> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
        {
            return Result<AuthSessionDto>.Failure("auth.invalid", "Email and password are required.");
        }

        var arabic = !string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase);
        var policyError = PasswordPolicy.Validate(request.Password, arabic);
        if (policyError is not null)
        {
            return Result<AuthSessionDto>.Failure("auth.weak_password", policyError);
        }

        if (string.IsNullOrWhiteSpace(_options.Url) || string.IsNullOrWhiteSpace(_options.ServiceRoleKey))
        {
            return Result<AuthSessionDto>.Failure("auth.not_configured", "Supabase auth is not configured.");
        }

        var normalizedEmail = NormalizeEmail(request.Email);

        using var message = new HttpRequestMessage(
            HttpMethod.Post,
            $"{_options.Url.TrimEnd('/')}/auth/v1/admin/users")
        {
            Content = JsonContent.Create(new
            {
                email = normalizedEmail,
                password = request.Password,
                email_confirm = true,
                user_metadata = new
                {
                    first_name = request.FirstName ?? string.Empty,
                    last_name = request.LastName ?? string.Empty,
                },
            }),
        };
        AddServiceHeaders(message);

        using var response = await _http.SendAsync(message, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return Result<AuthSessionDto>.Failure("auth.register_failed", DescribeError(body));
        }

        // Sign the new account in right away so the client gets a usable token.
        var session = await LoginAsync(new LoginRequest(normalizedEmail, request.Password), ct);
        if (!session.IsSuccess)
        {
            return session;
        }

        using var doc = JsonDocument.Parse(body);
        var root = doc.RootElement;
        var userId = root.TryGetProperty("id", out var id) ? id.GetString() ?? string.Empty : string.Empty;
        var email = root.TryGetProperty("email", out var em) ? em.GetString() ?? request.Email : request.Email;

        var sessionValue = session.Value;
        return Result<AuthSessionDto>.Success(
            sessionValue with
            {
                User = sessionValue.User with
                {
                    Id = string.IsNullOrWhiteSpace(sessionValue.User.Id) ? userId : sessionValue.User.Id,
                    Email = string.IsNullOrWhiteSpace(sessionValue.User.Email) ? email : sessionValue.User.Email,
                    FirstName = sessionValue.User.FirstName ?? request.FirstName,
                    LastName = sessionValue.User.LastName ?? request.LastName,
                },
            });
    }

    public async Task<Result<AuthSessionDto>> RefreshAsync(string refreshToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return Result<AuthSessionDto>.Failure("auth.invalid", "A refresh token is required.");
        }

        if (string.IsNullOrWhiteSpace(_options.Url) || string.IsNullOrWhiteSpace(_options.ServiceRoleKey))
        {
            return Result<AuthSessionDto>.Failure("auth.not_configured", "Supabase auth is not configured.");
        }

        using var message = new HttpRequestMessage(
            HttpMethod.Post,
            $"{_options.Url.TrimEnd('/')}/auth/v1/token?grant_type=refresh_token")
        {
            Content = JsonContent.Create(new { refresh_token = refreshToken }),
        };
        AddServiceHeaders(message);

        using var response = await _http.SendAsync(message, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            return Result<AuthSessionDto>.Failure("auth.refresh_failed", DescribeError(body));
        }

        using var doc = JsonDocument.Parse(body);
        var root = doc.RootElement;
        var accessToken = root.TryGetProperty("access_token", out var at) ? at.GetString() ?? string.Empty : string.Empty;
        if (string.IsNullOrWhiteSpace(accessToken))
        {
            return Result<AuthSessionDto>.Failure("auth.invalid_response", "No access token returned.");
        }

        var nextRefresh = root.TryGetProperty("refresh_token", out var rt) ? rt.GetString() ?? refreshToken : refreshToken;
        var expiresIn = root.TryGetProperty("expires_in", out var ei) && ei.TryGetInt32(out var e) ? e : 3600;

        var userId = string.Empty;
        var email = string.Empty;
        string? firstName = null;
        string? lastName = null;
        if (root.TryGetProperty("user", out var user))
        {
            userId = user.TryGetProperty("id", out var id) ? id.GetString() ?? string.Empty : string.Empty;
            email = user.TryGetProperty("email", out var em) ? em.GetString() ?? string.Empty : string.Empty;
            ReadNames(user, out firstName, out lastName);
        }

        return Result<AuthSessionDto>.Success(
            new AuthSessionDto(accessToken, nextRefresh, "bearer", expiresIn,
                new AuthUserDto(userId, email, firstName, lastName)));
    }

    public async Task<Result<AuthUserDto>> FindUserByEmailAsync(string email, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(_options.Url) || string.IsNullOrWhiteSpace(_options.ServiceRoleKey))
        {
            return Result<AuthUserDto>.Failure("auth.not_configured", "Supabase auth is not configured.");
        }

        email = NormalizeEmail(email);

        using var message = new HttpRequestMessage(
            HttpMethod.Get,
            $"{_options.Url.TrimEnd('/')}/auth/v1/admin/users?page=1&per_page=1000");
        AddServiceHeaders(message);

        using var response = await _http.SendAsync(message, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            return Result<AuthUserDto>.Failure("auth.lookup_failed", DescribeError(body));
        }

        using var doc = JsonDocument.Parse(body);
        if (!doc.RootElement.TryGetProperty("users", out var users) || users.ValueKind != JsonValueKind.Array)
        {
            return Result<AuthUserDto>.Failure("auth.lookup_failed", "Unexpected users response.");
        }

        foreach (var user in users.EnumerateArray())
        {
            var userEmail = user.TryGetProperty("email", out var em) ? em.GetString() : null;
            if (!string.Equals(userEmail, email, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var userId = user.TryGetProperty("id", out var id) ? id.GetString() ?? string.Empty : string.Empty;
            ReadNames(user, out var firstName, out var lastName);
            return Result<AuthUserDto>.Success(new AuthUserDto(userId, userEmail ?? email, firstName, lastName));
        }

        return Result<AuthUserDto>.Failure("auth.user_not_found", "No account uses this email.");
    }

    public async Task<Result<bool>> UpdatePasswordAsync(
        string email,
        string newPassword,
        string? lang = null,
        CancellationToken ct = default)
    {
        email = NormalizeEmail(email);
        var arabic = !string.Equals(lang, "en", StringComparison.OrdinalIgnoreCase);
        var policyError = PasswordPolicy.Validate(newPassword, arabic);
        if (policyError is not null)
        {
            return Result<bool>.Failure("auth.weak_password", policyError);
        }

        var found = await FindUserByEmailAsync(email, ct);
        if (!found.IsSuccess)
        {
            return Result<bool>.Failure(
                found.Error?.Code ?? "auth.user_not_found",
                found.Error?.Message ?? "No account uses this email.");
        }

        using var message = new HttpRequestMessage(
            HttpMethod.Put,
            $"{_options.Url.TrimEnd('/')}/auth/v1/admin/users/{found.Value.Id}")
        {
            Content = JsonContent.Create(new { password = newPassword }),
        };
        AddServiceHeaders(message);

        using var response = await _http.SendAsync(message, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            return Result<bool>.Failure("auth.update_failed", DescribeError(body));
        }

        return Result<bool>.Success(true);
    }

    private static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();

    private static void ReadNames(JsonElement user, out string? firstName, out string? lastName)
    {
        firstName = null;
        lastName = null;
        if (!user.TryGetProperty("user_metadata", out var meta) || meta.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        if (meta.TryGetProperty("first_name", out var fn) && fn.ValueKind == JsonValueKind.String)
        {
            firstName = fn.GetString();
        }
        if (meta.TryGetProperty("last_name", out var ln) && ln.ValueKind == JsonValueKind.String)
        {
            lastName = ln.GetString();
        }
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
