using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Ma3ak.Web.Services;

/// <summary>
/// Client for the RouterPlus gateway (https://api.routerplus.com/v1), an
/// OpenAI-compatible API that reaches every major model with one key.
/// The key is read from the ROUTERPLUS_API_KEY environment variable on the server.
/// </summary>
public sealed class RouterPlusClient
{
    public const string BillingUrl = "https://app.routerplus.com/console/billing";
    private const string BaseUrl = "https://api.routerplus.com/v1";

    private readonly HttpClient _http;
    private readonly IConfiguration _config;
    private readonly ILogger<RouterPlusClient> _logger;

    public RouterPlusClient(HttpClient http, IConfiguration config, ILogger<RouterPlusClient> logger)
    {
        _http = http;
        _config = config;
        _logger = logger;
        _http.Timeout = TimeSpan.FromSeconds(60);
    }

    private string ApiKey =>
        (_config["ROUTERPLUS_API_KEY"] ?? Environment.GetEnvironmentVariable("ROUTERPLUS_API_KEY") ?? string.Empty).Trim();

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ApiKey);

    private string Model => _config["RouterPlus:Model"] is { Length: > 0 } m ? m : "gpt-4o-mini";

    private int MaxTokens =>
        int.TryParse(_config["RouterPlus:MaxTokens"], out var n) && n > 0 ? n : 1024;

    public sealed record Message(string Role, string Content);

    public sealed record CompletionResult(
        bool Ok,
        string? Text,
        string? ErrorType,
        string? ErrorMessage,
        string? RequestId,
        decimal? Cost)
    {
        public bool InsufficientQuota => string.Equals(ErrorType, "insufficient_quota", StringComparison.Ordinal);
    }

    public async Task<CompletionResult> CompleteAsync(
        string systemPrompt,
        IReadOnlyList<Message> messages,
        string? sessionId,
        CancellationToken ct)
    {
        var key = ApiKey;
        if (string.IsNullOrWhiteSpace(key))
        {
            return new CompletionResult(false, null, "not_configured", "ROUTERPLUS_API_KEY is not set.", null, null);
        }

        var payload = new List<object> { new { role = "system", content = systemPrompt } };
        foreach (var m in messages)
        {
            payload.Add(new { role = m.Role == "assistant" ? "assistant" : "user", content = m.Content });
        }

        var body = JsonSerializer.Serialize(new
        {
            model = Model,
            max_tokens = MaxTokens,
            messages = payload,
        });

        // One wait-and-retry for rate_limit only. insufficient_quota stops at once.
        for (var attempt = 0; ; attempt++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{BaseUrl}/chat/completions");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
            request.Headers.TryAddWithoutValidation("X-Title", "MA3AK");
            if (!string.IsNullOrWhiteSpace(sessionId))
            {
                request.Headers.TryAddWithoutValidation("x-session-id", sessionId);
            }
            request.Content = new StringContent(body, Encoding.UTF8, "application/json");

            using var response = await _http.SendAsync(request, ct);
            var responseBody = await response.Content.ReadAsStringAsync(ct);
            var requestId = response.Headers.TryGetValues("x-request-id", out var ids)
                ? string.Join(",", ids)
                : null;

            if (response.IsSuccessStatusCode)
            {
                try
                {
                    using var doc = JsonDocument.Parse(responseBody);
                    var root = doc.RootElement;
                    var text = root.GetProperty("choices")[0].GetProperty("message").GetProperty("content").GetString();
                    decimal? cost = null;
                    if (root.TryGetProperty("usage", out var usage) &&
                        usage.TryGetProperty("cost", out var costEl) &&
                        costEl.ValueKind == JsonValueKind.Number)
                    {
                        cost = costEl.GetDecimal();
                    }

                    _logger.LogInformation(
                        "RouterPlus call ok model={Model} requestId={RequestId} cost={Cost}",
                        Model, requestId, cost);
                    return new CompletionResult(true, text?.Trim(), null, null, requestId, cost);
                }
                catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or IndexOutOfRangeException)
                {
                    _logger.LogWarning(ex, "RouterPlus returned an unexpected body. requestId={RequestId}", requestId);
                    return new CompletionResult(false, null, "invalid_response", "RouterPlus returned an unexpected response.", requestId, null);
                }
            }

            var errorType = ReadErrorType(responseBody);
            var errorMessage = ReadErrorMessage(responseBody) ?? $"RouterPlus returned {(int)response.StatusCode}.";
            _logger.LogWarning(
                "RouterPlus call failed status={Status} errorType={ErrorType} requestId={RequestId}",
                (int)response.StatusCode, errorType, requestId);

            if (string.Equals(errorType, "insufficient_quota", StringComparison.Ordinal))
            {
                // Money or a spend cap: a retry cannot help.
                return new CompletionResult(false, null, errorType,
                    $"RouterPlus has no credit for this key. Add at least $25 at {BillingUrl} before testing.",
                    requestId, null);
            }

            if (string.Equals(errorType, "rate_limit", StringComparison.Ordinal) && attempt == 0)
            {
                var wait = TimeSpan.FromSeconds(2);
                if (response.Headers.RetryAfter?.Delta is { } delta)
                {
                    wait = delta > TimeSpan.FromSeconds(10) ? TimeSpan.FromSeconds(10) : delta;
                }
                else if (response.Headers.RetryAfter?.Date is { } date)
                {
                    var until = date - DateTimeOffset.UtcNow;
                    wait = until > TimeSpan.FromSeconds(10) ? TimeSpan.FromSeconds(10) : (until > TimeSpan.Zero ? until : TimeSpan.Zero);
                }

                await Task.Delay(wait, ct);
                continue;
            }

            return new CompletionResult(false, null, errorType, errorMessage, requestId, null);
        }
    }

    private static string? ReadErrorType(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            if (root.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.Object)
            {
                if (err.TryGetProperty("metadata", out var meta) &&
                    meta.ValueKind == JsonValueKind.Object &&
                    meta.TryGetProperty("error_type", out var et) &&
                    et.ValueKind == JsonValueKind.String)
                {
                    return et.GetString();
                }
                if (err.TryGetProperty("error_type", out var direct) && direct.ValueKind == JsonValueKind.String)
                {
                    return direct.GetString();
                }
            }
        }
        catch (JsonException)
        {
            // Not JSON; the status code decides.
        }

        return null;
    }

    private static string? ReadErrorMessage(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.Object &&
                err.TryGetProperty("message", out var msg) && msg.ValueKind == JsonValueKind.String)
            {
                return msg.GetString();
            }
        }
        catch (JsonException)
        {
            // Not JSON.
        }

        return null;
    }
}
