using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/dedupe")]
[AllowAnonymous]
public sealed class DedupeController : ControllerBase
{
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger<DedupeController> _logger;
    private readonly IConfiguration _config;

    public DedupeController(IHttpClientFactory httpFactory, ILogger<DedupeController> logger, IConfiguration config)
    {
        _httpFactory = httpFactory;
        _logger = logger;
        _config = config;
    }

    private string GeminiApiKey =>
        (_config["GEMINI_API_KEY"] ?? _config["GEMINI__APIKEY"] ?? _config["GEMINI__API_KEY"] ??
         Environment.GetEnvironmentVariable("GEMINI_API_KEY") ?? string.Empty).Trim();

    private bool IsGeminiConfigured => !string.IsNullOrWhiteSpace(GeminiApiKey);

    public sealed record DedupeCandidate(string? Name, string? Type);
    public sealed record DedupeItem(string? Id, string? Name, string? Type);
    public sealed record DedupeRequest(object? Candidate, List<DedupeItem>? Existing, string? Kind, string? Lang);

    [HttpPost("check")]
    public async Task<IActionResult> Check([FromBody] DedupeRequest request, CancellationToken ct)
    {
        var candidateName = request?.Candidate is JsonElement je
            ? (je.ValueKind == JsonValueKind.String ? je.GetString() : je.TryGetProperty("name", out var n) ? n.GetString() : null)
            : request?.Candidate?.ToString();
        var candidateType = request?.Candidate is JsonElement je2 && je2.ValueKind == JsonValueKind.Object && je2.TryGetProperty("type", out var t) ? t.GetString() : null;

        var existing = request?.Existing ?? new List<DedupeItem>();
        if (!IsGeminiConfigured || existing.Count == 0 || string.IsNullOrWhiteSpace(candidateName))
        {
            return Ok(new { matches = Array.Empty<object>(), fallback = true });
        }

        var lang = string.Equals(request?.Lang, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "ar";
        var ar = lang == "ar";
        var itemsJson = JsonSerializer.Serialize(existing.Select(e => new { id = e.Id, name = e.Name, type = e.Type }));
        var prompt = ar
            ? $"أنت حكم دمج عادات/مهام. مرشح: \"{candidateName}\" (نوع: {candidateType ?? "?"}).\nالعناصر الموجودة: {itemsJson}\nلكل عنصر حدد العلاقة: same (نفس المعنى/الهدف) أو distinct (مختلف) أو related (مرتبط).\nأرجع JSON: {{\"matches\":[{{\"id\":\"...\",\"relation\":\"same|distinct|related\",\"confidence\":0.0-1.0,\"reason\":\"...\"}}]}}"
            : $"You are a habit/task dedupe judge. Candidate: \"{candidateName}\" (type: {candidateType ?? "?"}).\nExisting items: {itemsJson}\nFor each item decide relation: same (same meaning/goal) or distinct (different) or related (related).\nReturn JSON: {{\"matches\":[{{\"id\":\"...\",\"relation\":\"same|distinct|related\",\"confidence\":0.0-1.0,\"reason\":\"...\"}}]}}";

        try
        {
            var url = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={Uri.EscapeDataString(GeminiApiKey)}";
            var body = JsonSerializer.Serialize(new
            {
                contents = new[] { new { parts = new[] { new { text = prompt } } } },
                generationConfig = new { temperature = 0.2, maxOutputTokens = 1024 },
            });
            using var http = _httpFactory.CreateClient();
            http.Timeout = TimeSpan.FromSeconds(15);
            using var content = new StringContent(body, Encoding.UTF8, "application/json");
            using var response = await http.PostAsync(url, content, ct);
            var respBody = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Dedupe Gemini call failed status={Status}", (int)response.StatusCode);
                return Ok(new { matches = Array.Empty<object>(), fallback = true });
            }
            using var doc = JsonDocument.Parse(respBody);
            var text = doc.RootElement.GetProperty("candidates")[0].GetProperty("content").GetProperty("parts")[0].GetProperty("text").GetString() ?? "";
            // Strip markdown code fences
            text = text.Replace("```json", "").Replace("```", "").Trim();
            var start = text.IndexOf('{');
            var end = text.LastIndexOf('}');
            if (start >= 0 && end > start)
            {
                text = text.Substring(start, end - start + 1);
            }
            using var parsed = JsonDocument.Parse(text);
            if (parsed.RootElement.TryGetProperty("matches", out var matchesEl) && matchesEl.ValueKind == JsonValueKind.Array)
            {
                var matches = new List<object>();
                foreach (var m in matchesEl.EnumerateArray())
                {
                    matches.Add(new
                    {
                        id = m.TryGetProperty("id", out var id) ? id.GetString() : null,
                        relation = m.TryGetProperty("relation", out var rel) ? rel.GetString() : "related",
                        confidence = m.TryGetProperty("confidence", out var c) && c.ValueKind == JsonValueKind.Number ? c.GetDouble() : 0.7,
                        reason = m.TryGetProperty("reason", out var r) ? r.GetString() : "AI dedupe judge",
                    });
                }
                return Ok(new { matches });
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            _logger.LogWarning(ex, "Dedupe check failed");
        }

        return Ok(new { matches = Array.Empty<object>(), fallback = true });
    }
}
