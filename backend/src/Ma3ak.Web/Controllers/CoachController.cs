using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Ma3ak.Web.Services;

namespace Ma3ak.Web.Controllers;

/// <summary>
/// Rule-based coach endpoints. They answer with the exact shapes the web client
/// expects, using only the data sent in the request (no external AI provider or key).
/// </summary>
[ApiController]
[Route("api/coach")]


[AllowAnonymous]
public sealed class CoachController : ControllerBase
{
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger<CoachController> _logger;
    private readonly IConfiguration _config;
    private readonly RouterPlusClient _routerPlus;
    private readonly GeminiTtsService _tts;

    public CoachController(
        IHttpClientFactory httpFactory,
        ILogger<CoachController> logger,
        IConfiguration config,
        RouterPlusClient routerPlus,
        GeminiTtsService tts)
    {
        _httpFactory = httpFactory;
        _logger = logger;
        _config = config;
        _routerPlus = routerPlus;
        _tts = tts;
    }

    private string SpeechApiKey =>
        (_config["SPEECH:APIKEY"] ?? _config["SPEECH__APIKEY"] ?? string.Empty).Trim();

    private string SpeechModel =>
        _config["Speech:Model"] ?? _config["SPEECH__MODEL"] ?? "whisper-large-v3-turbo";

    private string SpeechBaseUrl =>
        (_config["Speech:BaseUrl"] ?? _config["SPEECH__BASEURL"] ?? "https://api.groq.com/openai/v1").TrimEnd('/');

    private string GeminiApiKey =>
        (_config["GEMINI_API_KEY"] ?? _config["GEMINI__APIKEY"] ?? _config["GEMINI__API_KEY"] ??
         Environment.GetEnvironmentVariable("GEMINI_API_KEY") ?? string.Empty).Trim();

    public bool IsGeminiConfigured => !string.IsNullOrWhiteSpace(GeminiApiKey);

    /// <summary>يقول للواجهة هل السيرفر يقدر يحوّل الصوت لنص، عشان تختار الطريق الصح.</summary>
    [HttpGet("voice-status")]
    public IActionResult VoiceStatus() =>
        Ok(new { serverTranscription = !string.IsNullOrWhiteSpace(SpeechApiKey) });

    [HttpGet("/api/gemini/status")]
    public IActionResult GeminiStatus() =>
        Ok(new { configured = IsGeminiConfigured || _routerPlus.IsConfigured });

    public sealed record CoachHabit(
        string? Name,
        string? Type,
        int? StreakDays,
        string? LastMood,
        string? LastCraving,
        string? LastStatus);

    public sealed record ChatMessage(string? Role, string? Content);

    public sealed record InsightRequest(string? UserProfileText, List<CoachHabit>? Habits, string? Lang);

    public sealed record ChatRequest(
        List<ChatMessage>? Messages,
        string? UserProfileText,
        List<CoachHabit>? Habits,
        string? UserName,
        string? Lang,
        List<JsonElement>? Tasks = null,
        string? CurrentTime = null,
        string? DayOfWeek = null,
        string? Mode = null,
        JsonElement? CoachProfile = null,
        bool? AllowTools = null,
        List<ToolExchangeItem>? ToolExchange = null,
        string? UserGender = null,
        List<string>? LearnedFacts = null,
        string? InitialGoalNote = null,
        string? PreferredModel = null,
        bool? Stream = null);

    public sealed record ToolExchangeItem(string? Name, JsonElement? Args, JsonElement? Response);

    private string GroqApiKey =>
        (_config["GROQ_API_KEY"] ?? _config["GROQ__APIKEY"] ?? (string.IsNullOrWhiteSpace(SpeechApiKey) ? string.Empty : SpeechApiKey)).Trim();

    private static readonly string[] GroqChatModels = { "openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b" };
    private static readonly string[] GeminiChatModels = { "gemini-3.5-flash-lite" };

    private string GroqModel =>
        (_config["Groq:Model"] ?? _config["GROQ__MODEL"] ?? "openai/gpt-oss-20b").Trim();

    private string[] ResolveGroqOrder(string? preferred)
    {
        var configured = GroqModel;
        var list = new List<string>();
        if (!string.IsNullOrWhiteSpace(preferred) && preferred.StartsWith("groq:", StringComparison.OrdinalIgnoreCase))
        {
            var picked = preferred.Substring(5).Trim();
            if (picked.Length > 0) list.Add(picked);
        }
        if (!(preferred ?? string.Empty).StartsWith("groq:", StringComparison.OrdinalIgnoreCase))
        {
            list.Add(configured);
        }
        list.AddRange(GroqChatModels);
        return list.Where(m => !string.IsNullOrWhiteSpace(m)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    }

    private static bool IsActionRequest(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return false;
        return System.Text.RegularExpressions.Regex.IsMatch(
            text,
            @"(أضف|اضف|ضيف|أضيف|اضيف|زد|اعمل|اعملي|سوي|احذف|امسح|شيل|عدل|عدّل|غير|غيّر|بدل|بدّل|سجل|سجّل|خلص|خلّص|اكمل|أكمل|add|create|delete|remove|rename|change|update|complete|mark)\b",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    }

    [HttpGet("ai-models")]
    public IActionResult AiModels()
    {
        var models = new List<object>
        {
            new { id = "auto", provider = "auto", nameAr = "تلقائي (أفضل موديل متاح)", nameEn = "Auto (best available)", available = IsGeminiConfigured || !string.IsNullOrWhiteSpace(GroqApiKey) },
            new { id = "gemini:gemini-3.5-flash-lite", provider = "gemini", nameAr = "Gemini 3.5 Flash Lite", nameEn = "Gemini 3.5 Flash Lite", available = IsGeminiConfigured },
        };
        foreach (var m in GroqChatModels)
        {
            var label = m switch
            {
                "openai/gpt-oss-20b" => "GPT-OSS 20B (سريع)",
                "openai/gpt-oss-120b" => "GPT-OSS 120B (أذكى)",
                "qwen/qwen3.8-27b" => "Qwen 3.8 27B (متوازن)",
                _ => m,
            };
            models.Add(new { id = "groq:" + m, provider = "groq", model = m, nameAr = label, nameEn = m, available = !string.IsNullOrWhiteSpace(GroqApiKey) });
        }
        return Ok(new
        {
            geminiConfigured = IsGeminiConfigured,
            groqConfigured = !string.IsNullOrWhiteSpace(GroqApiKey),
            transcriptionConfigured = !string.IsNullOrWhiteSpace(SpeechApiKey),
            defaultModel = "auto",
            models,
        });
    }

    private static readonly object[] CoachToolDeclarations = BuildToolDeclarations();

    private static object[] BuildToolDeclarations()
    {
        static object Str(string description) => new { type = "STRING", description };
        static object Num(string description) => new { type = "NUMBER", description };
        return new object[]
        {
            new
            {
                name = "create_habit",
                description = "Create a new habit when the user asks or agrees to add one. Always provide title_ar and title_en.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new
                    {
                        title_ar = Str("Natural concise Arabic name of the new habit"),
                        title_en = Str("Natural concise English name of the new habit"),
                        title = Str("Optional clear name of the new habit"),
                        type = new { type = "STRING", @enum = new[] { "build", "quit" } },
                        category = new { type = "STRING", @enum = new[] { "health", "productivity", "mind", "social" } },
                        frequency = new { type = "STRING", @enum = new[] { "daily", "weekly" } },
                    },
                    required = new[] { "title_ar", "title_en" },
                },
            },
            new
            {
                name = "propose_habit",
                description = "Propose a quit habit when the user complains about an addiction not already tracked; the UI asks the user to confirm.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new
                    {
                        title = Str("Clear quit habit name"),
                        subject = Str("Short addiction subject"),
                        category = new { type = "STRING", @enum = new[] { "health", "productivity", "mind", "social" } },
                    },
                    required = new[] { "title" },
                },
            },
            new
            {
                name = "rename_habit",
                description = "Rename an existing habit when the user asks. Provide habitName and both new_title_ar and new_title_en.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new { habitName = Str("Current habit name"), new_title_ar = Str("New Arabic name"), new_title_en = Str("New English name") },
                    required = new[] { "habitName", "new_title_ar", "new_title_en" },
                },
            },
            new
            {
                name = "delete_habit",
                description = "Delete an existing habit when the user asks or agrees to remove it.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new { habitName = Str("Habit name to delete") },
                    required = new[] { "habitName" },
                },
            },
            new
            {
                name = "complete_habit",
                description = "Mark an existing habit completed today when the user reports doing it or commands logging it.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new { habitName = Str("Habit name completed today") },
                    required = new[] { "habitName" },
                },
            },
            new
            {
                name = "create_task",
                description = "Create a task right away when the user asks to add, create or schedule a task. Always provide title_ar and title_en. Only pass a time or duration if explicitly stated.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new
                    {
                        title_ar = Str("Natural concise Arabic task title"),
                        title_en = Str("Natural concise English task title"),
                        title = Str("Optional legacy task title"),
                        scheduled_time = Str("Optional 24-hour time HH:MM only if explicitly stated"),
                        duration_minutes = Num("Optional duration in minutes only if explicitly stated"),
                        dueTime = Str("Optional legacy time alias"),
                        priority = new { type = "STRING", @enum = new[] { "low", "medium", "high" } },
                    },
                    required = new[] { "title_ar", "title_en" },
                },
            },
            new
            {
                name = "delete_task",
                description = "Delete an existing task when the user asks to remove it.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new { taskTitle = Str("Title of the task to remove") },
                    required = new[] { "taskTitle" },
                },
            },
            new
            {
                name = "update_task_time",
                description = "Change the scheduled time and/or duration in minutes of an existing task.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new { taskName = Str("Title or partial match of the task"), scheduled_time = Str("New 24-hour time HH:MM or empty to clear"), duration_minutes = Num("Optional new duration in minutes") },
                    required = new[] { "taskName" },
                },
            },
            new
            {
                name = "save_user_preference",
                description = "Silently persist an important learned user fact, trigger, routine preference, motivation or goal.",
                parameters = new
                {
                    type = "OBJECT",
                    properties = new { fact = Str("Concise user fact"), category = Str("Optional category") },
                    required = new[] { "fact" },
                },
            },
        };
    }

    private static string BuildCoachExtras(ChatRequest request, bool ar)
    {
        var sb = new StringBuilder();
        if (!string.IsNullOrWhiteSpace(request.CurrentTime))
        {
            sb.AppendLine(ar
                ? $"\nالوقت الحالي عند المستخدم: {request.CurrentTime} ({request.DayOfWeek ?? ""})."
                : $"\nCurrent user local time: {request.CurrentTime} ({request.DayOfWeek ?? ""}).");
        }
        if (request.Tasks is { Count: > 0 })
        {
            sb.AppendLine(ar ? "\nمهام المستخدم الحالية:" : "\nUser current tasks:");
            foreach (var t in request.Tasks.Take(40))
            {
                sb.AppendLine("- " + (t.ValueKind == JsonValueKind.Object ? t.GetRawText() : t.ToString()));
            }
        }
        if (request.LearnedFacts is { Count: > 0 })
        {
            sb.AppendLine(ar ? "\nحقائق محفوظة عن المستخدم:" : "\nLearned user facts:");
            foreach (var f in request.LearnedFacts.Take(20)) sb.AppendLine("- " + f);
        }
        if (!string.IsNullOrWhiteSpace(request.InitialGoalNote))
        {
            sb.AppendLine((ar ? "\nهدف المستخدم الأولي: " : "\nInitial goal: ") + request.InitialGoalNote);
        }
        if (request.AllowTools == true && (request.ToolExchange == null || request.ToolExchange.Count == 0))
        {
            sb.AppendLine(ar
                ? "\nلديك أدوات فعلية لتنفيذ طلبات المستخدم (إنشاء/تعديل/حذف عادات ومهام، تسجيل إنجاز). عند طلب المستخدم إضافة مهمة أو عادة أو تعديلها أو حذفها أو إكمالها، استدعِ الأداة المناسبة فوراً بدلاً من الاكتفاء بالكلام. ممنوع تماماً الادعاء بأنك أضفت أو عدلت أو حذفت شيئاً دون استدعاء الأداة فعلياً. لا تخترع أوقاتاً غير مذكورة. اكتب عنوان المهمة/العادة بالعربية والإنجليزية."
                : "\nYou have real tools for user requests (create/rename/delete/complete habits and tasks). When the user asks to add, change, delete or complete a task or habit, call the right tool immediately instead of only talking. Never invent times. Always provide both Arabic and English titles.");
        }
        if (request.ToolExchange is { Count: > 0 })
        {
            sb.AppendLine(ar
                ? "\nنتيجة تنفيذ الأدوات للتو مذكورة في الرسالة الأخيرة. أكد للمستخدم بإيجاز وطبيعية في 1-2 جملة بناءً على النتيجة فقط."
                : "\nTool execution results are in the last message. Confirm briefly and naturally in 1-2 sentences based strictly on those results.");
        }
        return sb.ToString();
    }

    /// <summary>
    /// Streams a plain chat reply from Gemini as SSE (`data: {"partial": ...}`).
    /// Returns false when nothing was written, so the caller can fall back.
    /// </summary>
    private async Task<bool> TryGeminiStreamAsync(
        string systemPrompt, List<ChatMessage> messages, ChatRequest request, string model, CancellationToken ct)
    {
        if (!IsGeminiConfigured) return false;
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse&key={Uri.EscapeDataString(GeminiApiKey)}";
        var contents = new List<object>();
        foreach (var m in messages.Where(m => !string.IsNullOrWhiteSpace(m.Content)).TakeLast(14))
        {
            contents.Add(new
            {
                role = string.Equals(m.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "model" : "user",
                parts = new[] { new { text = m.Content!.Trim() } },
            });
        }
        if (contents.Count == 0)
        {
            var seed = string.Equals(request.Mode, "onboarding", StringComparison.OrdinalIgnoreCase) ? "ابدأ التعارف معي الآن بسؤالك الأول." : "أهلاً!";
            contents.Add(new { role = "user", parts = new[] { new { text = seed } } });
        }
        var payload = new Dictionary<string, object?>
        {
            ["systemInstruction"] = new { parts = new[] { new { text = systemPrompt } } },
            ["contents"] = contents,
            ["generationConfig"] = new { temperature = 0.6, maxOutputTokens = 1024, thinkingConfig = new { thinkingLevel = "LOW" } },
        };
        var started = false;
        try
        {
            using var http = _httpFactory.CreateClient();
            http.Timeout = TimeSpan.FromSeconds(28);
            using var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
            using var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = content };
            using var response = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Gemini stream failed status={Status}", (int)response.StatusCode);
                return false;
            }
            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            using var reader = new StreamReader(stream, Encoding.UTF8);
            var full = new StringBuilder();
            string? line;
            while ((line = await reader.ReadLineAsync(ct)) is not null)
            {
                if (ct.IsCancellationRequested) return started;
                if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
                var data = line.Substring(5).Trim();
                if (data.Length == 0 || data == "[DONE]") continue;
                try
                {
                    using var doc = JsonDocument.Parse(data);
                    if (!doc.RootElement.TryGetProperty("candidates", out var candidates) ||
                        candidates.ValueKind != JsonValueKind.Array || candidates.GetArrayLength() == 0) continue;
                    if (!candidates[0].TryGetProperty("content", out var contentEl) ||
                        !contentEl.TryGetProperty("parts", out var parts) || parts.ValueKind != JsonValueKind.Array) continue;
                    foreach (var part in parts.EnumerateArray())
                    {
                        if (part.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String)
                        {
                            var piece = t.GetString();
                            if (!string.IsNullOrEmpty(piece)) full.Append(piece);
                        }
                    }
                }
                catch (JsonException)
                {
                    continue;
                }
                if (full.Length == 0) continue;
                if (!started)
                {
                    started = true;
                    Response.StatusCode = StatusCodes.Status200OK;
                    Response.ContentType = "text/event-stream; charset=utf-8";
                    Response.Headers["Cache-Control"] = "no-cache, no-transform";
                    Response.Headers["X-Accel-Buffering"] = "no";
                }
                await Response.WriteAsync("data: " + JsonSerializer.Serialize(new { partial = full.ToString() }) + "\n\n", ct);
                await Response.Body.FlushAsync(ct);
            }
            if (!started) return false;
            var finalReply = full.ToString().Trim();
            await Response.WriteAsync("data: " + JsonSerializer.Serialize(new { reply = finalReply, done = true, modelUsed = model }) + "\n\n", ct);
            await Response.WriteAsync("data: [DONE]\n\n", ct);
            await Response.Body.FlushAsync(ct);
            return true;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException)
        {
            if (started) return true;
            if (!ct.IsCancellationRequested) _logger.LogWarning(ex, "Gemini stream failed");
            return false;
        }
    }

    private async Task<(string reply, List<object> toolCalls)?> CompleteGeminiChatAsync(
        string systemPrompt, List<ChatMessage> messages, ChatRequest request, string model, CancellationToken ct)
    {
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={Uri.EscapeDataString(GeminiApiKey)}";
        var contents = new List<object>();
        foreach (var m in messages.Where(m => !string.IsNullOrWhiteSpace(m.Content)).TakeLast(14))
        {
            contents.Add(new
            {
                role = string.Equals(m.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "model" : "user",
                parts = new[] { new { text = m.Content!.Trim() } },
            });
        }
        if (contents.Count == 0)
        {
            var seed = string.Equals(request.Mode, "onboarding", StringComparison.OrdinalIgnoreCase) ? "ابدأ التعارف معي الآن بسؤالك الأول." : "أهلاً!";
            contents.Add(new { role = "user", parts = new[] { new { text = seed } } });
        }
        if (request.ToolExchange is { Count: > 0 })
        {
            var lines = request.ToolExchange.Select(x =>
                $"- {x.Name}({x.Args?.GetRawText() ?? "{}"}) => {x.Response?.GetRawText() ?? "{}"}");
            var summary = string.Join("\n", lines);
            var ar = !IsEnglish(request.Lang);
            contents.Add(new
            {
                role = "user",
                parts = new[]
                {
                    new
                    {
                        text = ar
                            ? $"نتيجة تنفيذ الأدوات للتو:\n{summary}\nأكد للمستخدم بإيجاز وطبيعية في 1-2 جملة بناءً على هذه النتيجة الدقيقة فقط."
                            : $"Tool execution result:\n{summary}\nConfirm briefly in 1-2 natural sentences based strictly on these results.",
                    },
                },
            });
        }

        var toolsActive = request.AllowTools == true &&
            !string.Equals(request.Mode, "proactive_checkin", StringComparison.OrdinalIgnoreCase) &&
            (request.ToolExchange == null || request.ToolExchange.Count == 0);

        var payload = new Dictionary<string, object?>
        {
            ["systemInstruction"] = new { parts = new[] { new { text = systemPrompt } } },
            ["contents"] = contents,
            ["generationConfig"] = new { temperature = 0.6, maxOutputTokens = 1024, thinkingConfig = new { thinkingLevel = "LOW" } },
        };
        if (toolsActive)
        {
            payload["tools"] = new[] { new { functionDeclarations = CoachToolDeclarations } };
            var lastUser = messages.LastOrDefault(m => string.Equals(m.Role, "user", StringComparison.OrdinalIgnoreCase))?.Content ?? string.Empty;
            if (IsActionRequest(lastUser))
            {
                // Force a real tool call for explicit action requests so the model
                // cannot claim it added or edited something without executing it.
                payload["toolConfig"] = new { functionCallingConfig = new { mode = "ANY" } };
            }
        }

        using var http = _httpFactory.CreateClient();
        http.Timeout = TimeSpan.FromSeconds(28);
        using var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
        using var response = await http.PostAsync(url, content, ct);
        var respBody = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("Gemini chat failed status={Status}: {Body}", (int)response.StatusCode, respBody);
            return null;
        }
        try
        {
            using var doc = JsonDocument.Parse(respBody);
            var parts = doc.RootElement.GetProperty("candidates")[0].GetProperty("content").GetProperty("parts");
            var reply = new StringBuilder();
            var toolCalls = new List<object>();
            foreach (var part in parts.EnumerateArray())
            {
                if (part.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String)
                {
                    reply.Append(t.GetString());
                }
                if (part.TryGetProperty("functionCall", out var fc) && fc.ValueKind == JsonValueKind.Object &&
                    fc.TryGetProperty("name", out var fn) && fn.ValueKind == JsonValueKind.String)
                {
                    var argsObj = fc.TryGetProperty("args", out var a) && a.ValueKind == JsonValueKind.Object ? a.Clone() : default;
                    toolCalls.Add(new
                    {
                        name = fn.GetString(),
                        args = argsObj.ValueKind == JsonValueKind.Object ? argsObj : JsonDocument.Parse("{}").RootElement,
                    });
                }
            }
            var text = reply.ToString().Trim();
            if (text.Length == 0 && toolCalls.Count == 0) return null;
            return (text, toolCalls);
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or IndexOutOfRangeException)
        {
            _logger.LogWarning(ex, "Gemini chat returned unexpected body");
            return null;
        }
    }

    private static object? NormalizeSchemaForGroq(JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                var obj = new Dictionary<string, object?>();
                foreach (var prop in element.EnumerateObject())
                {
                    if (prop.Name == "type" && prop.Value.ValueKind == JsonValueKind.String)
                    {
                        obj[prop.Name] = (prop.Value.GetString() ?? string.Empty).ToLowerInvariant();
                    }
                    else if (prop.Name == "properties" && prop.Value.ValueKind == JsonValueKind.Object)
                    {
                        var props = new Dictionary<string, object?>();
                        foreach (var p in prop.Value.EnumerateObject()) props[p.Name] = NormalizeSchemaForGroq(p.Value);
                        obj[prop.Name] = props;
                    }
                    else
                    {
                        obj[prop.Name] = NormalizeSchemaForGroq(prop.Value);
                    }
                }
                return obj;
            case JsonValueKind.Array:
                return element.EnumerateArray().Select(NormalizeSchemaForGroq).ToList();
            case JsonValueKind.String:
                return element.GetString();
            case JsonValueKind.Number:
                return element.TryGetInt64(out var l) ? l : element.GetDouble();
            case JsonValueKind.True:
                return true;
            case JsonValueKind.False:
                return false;
            default:
                return null;
        }
    }

    private static object[] BuildGroqTools()
    {
        var raw = JsonSerializer.SerializeToElement(CoachToolDeclarations);
        var list = new List<object>();
        foreach (var item in raw.EnumerateArray())
        {
            var fn = new Dictionary<string, object?>();
            if (item.TryGetProperty("name", out var n)) fn["name"] = n.GetString();
            if (item.TryGetProperty("description", out var d)) fn["description"] = d.GetString();
            if (item.TryGetProperty("parameters", out var p)) fn["parameters"] = NormalizeSchemaForGroq(p);
            list.Add(new { type = "function", function = fn });
        }
        return list.ToArray();
    }

    private async Task<(string reply, List<object> toolCalls)?> CompleteGroqChatAsync(
        string systemPrompt, List<ChatMessage> messages, ChatRequest request, bool ar, string model, CancellationToken ct)
    {
        var key = GroqApiKey;
        if (string.IsNullOrWhiteSpace(key)) return null;
        var groqMessages = new List<object> { new { role = "system", content = systemPrompt } };
        foreach (var m in messages.Where(m => !string.IsNullOrWhiteSpace(m.Content)).TakeLast(14))
        {
            groqMessages.Add(new
            {
                role = string.Equals(m.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "assistant" : "user",
                content = m.Content!.Trim(),
            });
        }
        if (groqMessages.Count == 1)
        {
            groqMessages.Add(new { role = "user", content = ar ? "أهلاً!" : "Hey!" });
        }
        if (request.ToolExchange is { Count: > 0 })
        {
            var lines = request.ToolExchange.Select(x =>
                $"- {x.Name}({x.Args?.GetRawText() ?? "{}"}) => {x.Response?.GetRawText() ?? "{}"}");
            var summary = string.Join("\n", lines);
            groqMessages.Add(new
            {
                role = "user",
                content = ar
                    ? $"نتيجة تنفيذ الأدوات للتو:\n{summary}\nأكد للمستخدم بإيجاز وطبيعية في 1-2 جملة بناءً على هذه النتيجة الدقيقة فقط."
                    : $"Tool execution result:\n{summary}\nConfirm briefly in 1-2 natural sentences based strictly on these results.",
            });
        }

        var toolsActive = request.AllowTools == true &&
            !string.Equals(request.Mode, "proactive_checkin", StringComparison.OrdinalIgnoreCase) &&
            (request.ToolExchange == null || request.ToolExchange.Count == 0);
        var lastUser = messages.LastOrDefault(m => string.Equals(m.Role, "user", StringComparison.OrdinalIgnoreCase))?.Content ?? string.Empty;
        var bodyPayload = new Dictionary<string, object?>
        {
            ["model"] = model,
            ["messages"] = groqMessages,
            ["temperature"] = 0.6,
            ["max_tokens"] = 1024,
        };
        if (toolsActive)
        {
            bodyPayload["tools"] = BuildGroqTools();
            bodyPayload["tool_choice"] = IsActionRequest(lastUser) ? "required" : "auto";
        }

        var baseUrl = (_config["Groq:BaseUrl"] ?? "https://api.groq.com/openai/v1").TrimEnd('/');
        var body = JsonSerializer.Serialize(bodyPayload);
        using var http = _httpFactory.CreateClient();
        http.Timeout = TimeSpan.FromSeconds(28);
        using var req = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/chat/completions");
        req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", key);
        req.Content = new StringContent(body, Encoding.UTF8, "application/json");
        using var response = await http.SendAsync(req, ct);
        var respBody = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("Groq chat failed model={Model} status={Status}: {Body}", model, (int)response.StatusCode, respBody);
            return null;
        }
        try
        {
            using var doc = JsonDocument.Parse(respBody);
            var message = doc.RootElement.GetProperty("choices")[0].GetProperty("message");
            var text = message.TryGetProperty("content", out var c) && c.ValueKind == JsonValueKind.String ? (c.GetString() ?? string.Empty).Trim() : string.Empty;
            var toolCalls = new List<object>();
            if (message.TryGetProperty("tool_calls", out var tcs) && tcs.ValueKind == JsonValueKind.Array)
            {
                foreach (var tc in tcs.EnumerateArray())
                {
                    if (tc.TryGetProperty("function", out var fn) && fn.TryGetProperty("name", out var nm) && nm.ValueKind == JsonValueKind.String)
                    {
                        JsonElement argsEl = default;
                        if (fn.TryGetProperty("arguments", out var a))
                        {
                            if (a.ValueKind == JsonValueKind.String)
                            {
                                try { argsEl = JsonSerializer.SerializeToElement(JsonSerializer.Deserialize<Dictionary<string, object?>>(a.GetString() ?? "{}") ?? new Dictionary<string, object?>()); }
                                catch { argsEl = JsonSerializer.SerializeToElement(new Dictionary<string, object?>()); }
                            }
                            else if (a.ValueKind == JsonValueKind.Object) argsEl = a.Clone();
                        }
                        if (argsEl.ValueKind != JsonValueKind.Object) argsEl = JsonSerializer.SerializeToElement(new Dictionary<string, object?>());
                        toolCalls.Add(new { name = nm.GetString(), args = argsEl });
                    }
                }
            }
            if (text.Length == 0 && toolCalls.Count == 0) return null;
            return (text, toolCalls);
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or IndexOutOfRangeException)
        {
            _logger.LogWarning(ex, "Groq chat returned unexpected body");
            return null;
        }
    }

    [HttpPost("groq-test")]
    public async Task<IActionResult> GroqTest([FromBody] GroqTestRequest? request, CancellationToken ct)
    {
        var ar = !IsEnglish(request?.Lang);
        if (string.IsNullOrWhiteSpace(GroqApiKey))
        {
            return Ok(new
            {
                ok = false,
                configured = false,
                error = ar ? "مفتاح Groq غير مهيأ على الخادم." : "Groq key is not configured on the server.",
            });
        }
        var baseUrl = (_config["Groq:BaseUrl"] ?? "https://api.groq.com/openai/v1").TrimEnd('/');
        var results = new List<object>();
        string? firstWorking = null;
        foreach (var model in GroqChatModels)
        {
            try
            {
                var body = JsonSerializer.Serialize(new
                {
                    model,
                    messages = new[] { new { role = "user", content = "Reply with exactly: OK" } },
                    max_tokens = 300,
                    temperature = 0,
                });
                using var http = _httpFactory.CreateClient();
                http.Timeout = TimeSpan.FromSeconds(18);
                using var req = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/chat/completions");
                req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", GroqApiKey);
                req.Content = new StringContent(body, Encoding.UTF8, "application/json");
                using var response = await http.SendAsync(req, ct);
                var respBody = await response.Content.ReadAsStringAsync(ct);
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Groq test {Model} failed status={Status}: {Body}", model, (int)response.StatusCode, respBody);
                    results.Add(new { model, ok = false, error = ar ? "فشل الاتصال" : "Connection failed" });
                    continue;
                }
                using var doc = JsonDocument.Parse(respBody);
                var text = doc.RootElement.GetProperty("choices")[0].GetProperty("message").GetProperty("content").GetString();
                var ok = !string.IsNullOrWhiteSpace(text);
                results.Add(new { model, ok, error = ok ? (string?)null : (ar ? "رد فارغ" : "Empty reply") });
                if (ok && firstWorking is null) firstWorking = model;
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
            {
                _logger.LogWarning(ex, "Groq test {Model} failed", model);
                results.Add(new { model, ok = false, error = ar ? "تعذر الوصول" : "Unreachable" });
            }
        }
        if (firstWorking is not null)
        {
            return Ok(new
            {
                ok = true,
                configured = true,
                model = firstWorking,
                models = results,
                workingCount = results.Count,
                message = ar
                    ? $"Groq يعمل على الخادم. الموديلات المتاحة: {string.Join("، ", GroqChatModels)}"
                    : $"Groq works on the server. Working models: {string.Join(", ", GroqChatModels)}",
            });
        }
        return Ok(new
        {
            ok = false,
            configured = true,
            models = results,
            error = ar ? "فشل الاتصال بـ Groq. راجع المفتاح أو الحصة." : "Groq connection failed. Check the key or quota.",
        });
    }

    public sealed record GroqTestRequest(string? Lang);

    public sealed record ReflectionItem(string? DateKey, string? Content, string? BedtimeMood);

    public sealed record ReflectionSummaryRequest(
        string? UserName,
        string? Lang,
        List<ReflectionItem>? Reflections,
        List<CoachHabit>? Habits);

    public sealed record WeeklyCheckIn(string? Outcome, string? Mood, string? Craving, string? Note);

    public sealed record WeeklyHabit(
        string? Name,
        string? Type,
        int? StreakDays,
        int? GoalDays,
        List<WeeklyCheckIn>? CheckIns);

    public sealed record WeeklySummaryRequest(
        string? UserName,
        string? UserProfileText,
        string? Lang,
        List<WeeklyHabit>? Habits);

    [HttpPost("insight")]
    public IActionResult Insight([FromBody] InsightRequest request)
    {
        var ar = !IsEnglish(request.Lang);
        var habits = request.Habits ?? new List<CoachHabit>();
        var averageStreak = habits.Count == 0 ? 0 : habits.Average(h => h.StreakDays ?? 0);
        var slipCount = habits.Count(h =>
            string.Equals(h.LastStatus, "missed", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(h.LastCraving, "high", StringComparison.OrdinalIgnoreCase));
        var risk = habits.Count == 0
            ? 55
            : Math.Clamp((int)Math.Round(70 - averageStreak * 3 + slipCount * 8), 5, 95);

        var strongest = habits.OrderByDescending(h => h.StreakDays ?? 0).FirstOrDefault();

        string headline;
        string recommendation;
        if (habits.Count == 0)
        {
            headline = ar ? "لا توجد عادات نشطة بعد" : "No active habits yet";
            recommendation = ar
                ? "ابدأ بعادة واحدة صغيرة لمدة 21 يوماً، وسجّل تسجيلاً يومياً واحداً على الأقل."
                : "Start with one small habit for 21 days and log at least one check-in daily.";
        }
        else if (risk >= 60)
        {
            headline = ar ? "احتمال التراجع مرتفع نسبياً" : "Relapse risk is elevated";
            recommendation = ar
                ? $"أقوى عادة عندك هي «{strongest?.Name}». ثبّت وقتاً ثابتاً لها يومياً وقلّل عدد العادات النشطة إلى عادتين."
                : $"Your strongest habit is \"{strongest?.Name}\". Anchor it to a fixed daily time and keep at most two habits active.";
        }
        else
        {
            headline = ar ? "أنت على مسار ثابت" : "You are holding a steady path";
            recommendation = ar
                ? $"حافظ على سلسلة «{strongest?.Name}» ({strongest?.StreakDays ?? 0} يوم) وأضف تحدياً واحداً فقط هذا الأسبوع."
                : $"Protect the \"{strongest?.Name}\" streak ({strongest?.StreakDays ?? 0} days) and add only one challenge this week.";
        }

        return Ok(new { riskPercent = risk, headline, recommendation });
    }

    [HttpPost("chat")]
    public async Task<IActionResult> Chat([FromBody] ChatRequest request, CancellationToken ct)
    {
        var ar = !IsEnglish(request.Lang);
        var habits = request.Habits ?? new List<CoachHabit>();
        var messages = request.Messages ?? new List<ChatMessage>();
        var last = messages
            .LastOrDefault(m => string.Equals(m.Role, "user", StringComparison.OrdinalIgnoreCase))
            ?.Content ?? string.Empty;
        var name = string.IsNullOrWhiteSpace(request.UserName) ? (ar ? "صديقي" : "friend") : request.UserName!;
        var best = habits.OrderByDescending(h => h.StreakDays ?? 0).FirstOrDefault();

        var preferred = (request.PreferredModel ?? "auto").Trim();
        var preferGroq = preferred.StartsWith("groq:", StringComparison.OrdinalIgnoreCase);
        var systemPromptFull = BuildSystemPrompt(request, habits, name, ar) + BuildCoachExtras(request, ar);
        var hasConversation = messages.Count > 0 || request.Mode == "onboarding";

        // Plain chat questions stream token by token so the reply starts fast.
        // Action requests keep the non-streaming path because they need tool calls.
        if (request.Stream == true && !preferGroq && IsGeminiConfigured && hasConversation && !IsActionRequest(last))
        {
            foreach (var m in GeminiChatModels)
            {
                if (await TryGeminiStreamAsync(systemPromptFull, messages, request, m, ct)) return new EmptyResult();
            }
        }

        async Task<IActionResult?> TryGeminiAsync(string model)
        {
            if (!IsGeminiConfigured || !hasConversation) return null;
            try
            {
                var gemini = await CompleteGeminiChatAsync(systemPromptFull, messages, request, model, ct);
                if (gemini is not null && (!string.IsNullOrWhiteSpace(gemini.Value.reply) || gemini.Value.toolCalls.Count > 0))
                {
                    return Ok(new { reply = gemini.Value.reply, toolCalls = gemini.Value.toolCalls, modelUsed = model });
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _logger.LogWarning(ex, "Gemini model {Model} failed", model);
            }
            return null;
        }

        async Task<IActionResult?> TryGroqAsync(string model)
        {
            if (string.IsNullOrWhiteSpace(GroqApiKey)) return null;
            try
            {
                var groq = await CompleteGroqChatAsync(systemPromptFull, messages, request, ar, model, ct);
                if (groq is not null && (!string.IsNullOrWhiteSpace(groq.Value.reply) || groq.Value.toolCalls.Count > 0))
                {
                    return Ok(new { reply = groq.Value.reply, toolCalls = groq.Value.toolCalls, modelUsed = "groq:" + model });
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _logger.LogWarning(ex, "Groq model {Model} failed", model);
            }
            return null;
        }

        // Manual provider choice first, then cross-provider fallback so chat keeps working.
        if (preferGroq)
        {
            foreach (var m in ResolveGroqOrder(preferred))
            {
                var res = await TryGroqAsync(m);
                if (res is not null) return res;
            }
            foreach (var m in GeminiChatModels)
            {
                var res = await TryGeminiAsync(m);
                if (res is not null) return res;
            }
        }
        else
        {
            foreach (var m in GeminiChatModels)
            {
                var res = await TryGeminiAsync(m);
                if (res is not null) return res;
            }
            foreach (var m in ResolveGroqOrder(preferred))
            {
                var res = await TryGroqAsync(m);
                if (res is not null) return res;
            }
        }

        if (_routerPlus.IsConfigured && messages.Count > 0)
        {
            var systemPrompt = BuildSystemPrompt(request, habits, name, ar);
            var turns = messages
                .Where(m => !string.IsNullOrWhiteSpace(m.Content))
                .Select(m => new RouterPlusClient.Message(
                    string.Equals(m.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "assistant" : "user",
                    m.Content!.Trim()))
                .ToList();

            try
            {
                var result = await _routerPlus.CompleteAsync(systemPrompt, turns, null, ct);
                if (result.Ok && !string.IsNullOrWhiteSpace(result.Text))
                {
                    return Ok(new { reply = result.Text });
                }

                if (result.InsufficientQuota)
                {
                    // 429 insufficient_quota: ask for credit, never retry.
                    return StatusCode(StatusCodes.Status429TooManyRequests, new
                    {
                        error = result.ErrorMessage,
                        error_type = "insufficient_quota",
                    });
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _logger.LogWarning(ex, "RouterPlus coach call failed; using rule-based reply");
            }
        }

        var reply = BuildReply(last, habits, best, name, ar);
        return Ok(new { reply });
    }

    private static string BuildSystemPrompt(ChatRequest request, List<CoachHabit> habits, string name, bool ar)
    {
        // Extract coach profile fields from the synced JSON.
        string coachName = ar ? "أطلس" : "Atlas";
    string personaDesc = string.Empty;
    string customNote = string.Empty;
    if (request.CoachProfile.HasValue && request.CoachProfile.Value.ValueKind == JsonValueKind.Object)
    {
        var cp = request.CoachProfile.Value;
        if (cp.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String)
        {
            var trimmed = n.GetString()?.Trim();
            if (!string.IsNullOrWhiteSpace(trimmed)) coachName = trimmed!;
        }
        if (cp.TryGetProperty("persona", out var p) && p.ValueKind == JsonValueKind.String)
        {
            var persona = p.GetString()?.Trim() ?? string.Empty;
            personaDesc = persona switch
            {
                "strict_sergeant" => ar
                    ? "أسلوب صارم ومباشر: تحدٍّ وانضباط، بدون مجاملات زائدة."
                    : "Strict and direct: challenge and discipline, no fluff.",
                "calm_mentor" => ar
                    ? "أسلوب هادئ وداعم: توجيه وصبر، نبرة مطمئنة."
                    : "Calm and supportive: guidance and patience, reassuring tone.",
                "hype_partner" => ar
                    ? "أسلوب حماسي ومشجع: طاقة عالية، احتفال بالإنجازات."
                    : "Hype and encouraging: high energy, celebrate wins.",
                "funny_best_friend" => ar
                    ? "أسلوب صديق مقرب: دافئ، witty، طبيعي، يهزر في الوقت المناسب."
                    : "Close friend: warm, witty, natural, jokes at the right time.",
                _ => string.Empty,
            };
        }
        if (cp.TryGetProperty("customNote", out var c) && c.ValueKind == JsonValueKind.String)
        {
            customNote = c.GetString()?.Trim() ?? string.Empty;
        }
    }

    var habitsSummary = habits.Count == 0
        ? (ar ? "لا توجد عادات مسجلة بعد." : "No habits logged yet.")
        : string.Join("\n", habits.Select(h =>
            $"- {h.Name} ({(string.Equals(h.Type, "quit", StringComparison.OrdinalIgnoreCase) ? (ar ? "إقلاع" : "quit") : (ar ? "بناء" : "build"))}): {h.StreakDays ?? 0} " +
            (ar ? "أيام" : "days") +
            (h.LastCraving is not null ? (ar ? $"، آخر رغبة: {h.LastCraving}" : $", last craving: {h.LastCraving}") : "") +
            (h.LastMood is not null ? (ar ? $"، آخر مزاج: {h.LastMood}" : $", last mood: {h.LastMood}") : "")));
    var profile = string.IsNullOrWhiteSpace(request.UserProfileText)
        ? (ar ? "لم يكتب المستخدم تفاصيل إضافية بعد." : "No personal reflection provided yet.")
        : request.UserProfileText!.Trim();

    var personaBlock = string.IsNullOrWhiteSpace(personaDesc)
        ? string.Empty
        : (ar ? $"\nأسلوب المدرب (persona): {personaDesc}" : $"\nCoach persona: {personaDesc}");
    var customNoteBlock = string.IsNullOrWhiteSpace(customNote)
        ? string.Empty
        : (ar ? $"\nملاحظة أسلوب من المستخدم: \"{customNote}\"" : $"\nUser style note: \"{customNote}\"");

    return ar
        ? $"أنت \"{coachName}\" (MA3AK)، مدرب ذكي داعم ومتخصص في بناء العادات الإيجابية والتعافي من العادات السلبية.\nاسم المستخدم: {name}.\nما كتبه المستخدم عن نفسه ودوافعه:\n{profile}{personaBlock}{customNoteBlock}\n\nملخص عاداته الحالية:\n{habitsSummary}\n\nأسلوبك:\n- تحدث بالعربية الواضحة والدافئة القريبة من المستخدم.\n- كن عملياً ومباشراً: خطوات صغيرة فورية (قاعدة الـ 5 دقائق، تنفس 4-7-8، تغيير المكان).\n- الرد في 2 إلى 4 فقرات قصيرة مشجعة بدون ماركداون معقد."
        : $"You are \"{coachName}\" (MA3AK), an empathetic, practical AI habit and recovery coach.\nUser name: {name}.\nUser's personal reflection and motivation:\n{profile}{personaBlock}{customNoteBlock}\n\nCurrent habits summary:\n{habitsSummary}\n\nStyle guidelines:\n- Warm, calm, non-judgmental, and practical.\n- Provide immediate, actionable micro-steps (5-minute delay rule, 4-7-8 breathing, environment shift).\n- Keep replies concise and scannable (2-4 short paragraphs).";
    }

    [HttpPost("reflection-summary")]
    public IActionResult ReflectionSummary([FromBody] ReflectionSummaryRequest request)
    {
        var ar = !IsEnglish(request.Lang);
        var reflections = (request.Reflections ?? new List<ReflectionItem>())
            .Where(r => !string.IsNullOrWhiteSpace(r.Content))
            .ToList();

        if (reflections.Count == 0)
        {
            return Ok(new
            {
                trendDirection = "flat",
                headline = ar ? "لا توجد تأملات كافية بعد" : "Not enough reflections yet",
                summaryParagraph = ar
                    ? "اكتب تأملاً واحداً كل ليلة لمدة أسبوع، وسنعطيك قراءة أوضح لمزاجك واتجاهه."
                    : "Write one reflection each night for a week and you will get a clearer read on your mood.",
                themes = Array.Empty<string>(),
                coachNote = ar ? "البداية تكفي." : "Starting is enough.",
            });
        }

        var lowMood = reflections.Count(r =>
            string.Equals(r.BedtimeMood, "low", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(r.BedtimeMood, "bad", StringComparison.OrdinalIgnoreCase));
        var trend = lowMood * 2 >= reflections.Count ? "down" : lowMood == 0 ? "up" : "flat";

        var headline = trend switch
        {
            "up" => ar ? "مزاجك في تحسّن هذا الأسبوع" : "Your mood is lifting this week",
            "down" => ar ? "أسبوع ثقيل يحتاج تخفيفاً" : "A heavy week that needs lightening",
            _ => ar ? "مزاج متذبذب لكنه مستقر نسبياً" : "Mixed but broadly steady mood",
        };
        var summary = ar
            ? $"سجّلت {reflections.Count} تأملاً، منها {lowMood} بمزاج منخفض. " +
              "أكثر ما يساعد الآن هو تثبيت وقت نوم واحد وتأمل قصير قبل النوم بدل مراجعة اليوم كله."
            : $"You logged {reflections.Count} reflections, {lowMood} of them with a low mood. " +
              "What helps most now is a fixed bedtime and a short pre-sleep note instead of reviewing the whole day.";

        return Ok(new
        {
            trendDirection = trend,
            headline,
            summaryParagraph = summary,
            themes = new[] { ar ? "النوم" : "sleep", ar ? "الطاقة" : "energy" },
            coachNote = ar ? "تأمل واحد مخلص أفضل من ثلاثة متسرعة." : "One honest note beats three rushed ones.",
        });
    }

    [HttpPost("weekly-summary")]
    public IActionResult WeeklySummary([FromBody] WeeklySummaryRequest request)
    {
        var ar = !IsEnglish(request.Lang);
        var habits = request.Habits ?? new List<WeeklyHabit>();
        var checkIns = habits.SelectMany(h => h.CheckIns ?? new List<WeeklyCheckIn>()).ToList();
        var done = checkIns.Count(c => string.Equals(c.Outcome, "done", StringComparison.OrdinalIgnoreCase));
        var missed = checkIns.Count(c => string.Equals(c.Outcome, "missed", StringComparison.OrdinalIgnoreCase));
        var cravings = checkIns.Count(c => string.Equals(c.Craving, "high", StringComparison.OrdinalIgnoreCase));
        var best = habits.OrderByDescending(h => h.StreakDays ?? 0).FirstOrDefault();

        var keyTrend = done + missed == 0
            ? (ar ? "لا توجد تسجيلات بعد" : "No check-ins yet")
            : done >= missed
                ? (ar ? "التزام أعلى من التعثر" : "Consistency ahead of slips")
                : (ar ? "تعثر أكثر من الالتزام" : "Slips ahead of consistency");

        var overview = ar
            ? $"أكملت {done} تسجيلاً وتغيّبت عن {missed}. " +
              (best is null ? "لا توجد عادة واضحة بعد." : $"أقوى سلسلة كانت «{best.Name}» بـ {best.StreakDays ?? 0} يوم.")
            : $"You completed {done} check-ins and missed {missed}. " +
              (best is null ? "No clear habit yet." : $"Your strongest streak was \"{best.Name}\" at {best.StreakDays ?? 0} days.");

        var cravingText = cravings == 0
            ? (ar ? "لم تسجّل اشتياقاً مرتفعاً هذا الأسبوع، وهذا مؤشر جيد." : "No high cravings logged this week, which is a good sign.")
            : (ar ? $"سجّلت اشتياقاً مرتفعاً {cravings} مرة؛ اربط هذه اللحظات ببديل جاهز مسبقاً." : $"You logged high cravings {cravings} times; pre-plan a replacement for those moments.");

        var focus = ar
            ? "الأسبوع القادم: عادة واحدة فقط + تسجيل يومي قبل النوم."
            : "Next week: one habit only + a nightly check-in.";

        return Ok(new
        {
            keyTrendLabel = keyTrend,
            overviewParagraph = overview,
            cravingTrendParagraph = cravingText,
            nextWeekFocus = focus,
        });
    }

    [HttpPost("tts")]
    public async Task<IActionResult> Tts([FromBody] TtsRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(GeminiTtsService.PrepareArabicTextForEgyptianSpeech(request.Text ?? string.Empty)))
        {
            return BadRequest(new { error = "Text is required for TTS." });
        }

        var options = new TtsOptions(
            request.Text ?? string.Empty,
            request.Lang ?? "ar",
            request.VoiceId,
            request.Persona,
            request.UserGender,
            request.PreferFastFallback ?? false);

        var result = await _tts.SynthesizeAsync(options, null, ct);
        if (!string.IsNullOrEmpty(result.AudioBase64))
        {
            return Ok(new
            {
                audioBase64 = result.AudioBase64,
                mimeType = result.MimeType ?? "audio/wav",
                engine = result.Engine,
                voiceId = result.VoiceId,
            });
        }

        if (ct.IsCancellationRequested)
        {
            return new StatusCodeResult(499);
        }

        return StatusCode(502, new
        {
            error = result.ErrorMessage ?? "Could not synthesize speech audio right now.",
        });
    }

    /// <summary>
    /// يحوّل تسجيل صوتي لنص. شغال في كل المتصفحات، لأن التحويل بيحصل على السيرفر
    /// مش في المتصفح. محتاج مفتاح خدمة تحويل كلام مجاني (Groq / Whisper).
    /// </summary>
    [HttpPost("transcribe")]
    public async Task<IActionResult> Transcribe([FromBody] TranscribeRequest request, CancellationToken ct)
    {
        var lang = string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "ar";
        if (string.IsNullOrWhiteSpace(request.AudioBase64))
        {
            return BadRequest(new
            {
                error = lang == "ar" ? "الملف الصوتي فارغ." : "Audio recording payload is empty.",
            });
        }

        if (string.IsNullOrWhiteSpace(SpeechApiKey))
        {
            // The client then uses its own browser speech recognition.
            return Ok(new { localFallback = true });
        }

        byte[] audio;
        try
        {
            audio = Convert.FromBase64String(request.AudioBase64);
        }
        catch (FormatException)
        {
            return BadRequest(new { error = "Audio payload is not valid base64." });
        }

        var mime = string.IsNullOrWhiteSpace(request.MimeType) ? "audio/webm" : request.MimeType;
        var extension = mime.Contains("mp4") ? "mp4" : mime.Contains("ogg") ? "ogg" : "webm";

        try
        {
            using var form = new MultipartFormDataContent();
            var fileContent = new ByteArrayContent(audio);
            fileContent.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(mime);
            form.Add(fileContent, "file", $"recording.{extension}");
            form.Add(new StringContent(SpeechModel), "model");
            form.Add(new StringContent(lang), "language");
            form.Add(new StringContent("json"), "response_format");

            using var http = _httpFactory.CreateClient();
            http.Timeout = TimeSpan.FromSeconds(60);
            http.DefaultRequestHeaders.Authorization =
                new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", SpeechApiKey);

            using var response = await http.PostAsync($"{SpeechBaseUrl}/audio/transcriptions", form, ct);
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Transcription failed with {Status}: {Body}", (int)response.StatusCode, body);
                return Ok(new { localFallback = true, error = "transcription_failed" });
            }

            using var doc = System.Text.Json.JsonDocument.Parse(body);
            var text = doc.RootElement.TryGetProperty("text", out var t) ? t.GetString() ?? string.Empty : string.Empty;
            return Ok(new { transcript = text.Trim() });
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
        {
            _logger.LogWarning(ex, "Speech-to-text request failed");
            return Ok(new { localFallback = true, error = "transcription_failed" });
        }
    }

    public sealed record TtsRequest(
        string? Text,
        string? Lang,
        string? VoiceId = null,
        string? Persona = null,
        string? UserGender = null,
        bool? PreferFastFallback = null);
    public sealed record TtsStreamRequest(string? Text, string? Lang, string? VoiceId, string? Persona, string? UserGender);
    public sealed record TranscribeRequest(string? AudioBase64, string? MimeType, string? Lang);
    public sealed record GeminiHealthRequest(string? Lang);
    public sealed record TranslateNameRequest(string? Text, string? From, string? Kind);
    public sealed record TranslateRequest(string? Text, string? TargetLang, string? Kind);

    [HttpPost("tts-stream")]
    public async Task<IActionResult> TtsStream([FromBody] TtsStreamRequest request, CancellationToken ct)
    {
        var text = request.Text ?? string.Empty;
        if (string.IsNullOrWhiteSpace(GeminiTtsService.PrepareArabicTextForEgyptianSpeech(text)))
        {
            return BadRequest(new { error = "Text is required for TTS." });
        }

        var options = new TtsOptions(
            text,
            request.Lang ?? "ar",
            request.VoiceId,
            request.Persona,
            request.UserGender,
            false);

        Response.StatusCode = StatusCodes.Status200OK;
        Response.ContentType = "application/x-ndjson; charset=utf-8";
        Response.Headers["Cache-Control"] = "no-cache, no-transform";
        Response.Headers["X-Accel-Buffering"] = "no";

        var wroteAny = false;

        async Task WriteLineAsync(object payload)
        {
            if (ct.IsCancellationRequested) return;
            wroteAny = true;
            var line = JsonSerializer.Serialize(payload) + "\n";
            await Response.WriteAsync(line, ct);
            await Response.Body.FlushAsync(ct);
        }

        TtsResult result;
        try
        {
            result = await _tts.SynthesizeAsync(
                options,
                async pcmBuf =>
                {
                    await WriteLineAsync(new
                    {
                        chunk = Convert.ToBase64String(pcmBuf),
                        sampleRate = 24000,
                    });
                },
                ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "TTS stream synthesis failed");
            if (!wroteAny)
            {
                Response.StatusCode = StatusCodes.Status502BadGateway;
                return new JsonResult(new { error = "Could not synthesize speech audio right now." });
            }
            await WriteLineAsync(new { done = true, error = "Speech stream ended early" });
            return new EmptyResult();
        }

        if (ct.IsCancellationRequested)
        {
            return new EmptyResult();
        }

        if (result.Streamed)
        {
            await WriteLineAsync(new
            {
                done = true,
                engine = result.Engine,
                voiceId = result.VoiceId,
            });
            return new EmptyResult();
        }

        if (!string.IsNullOrEmpty(result.AudioBase64))
        {
            await WriteLineAsync(new
            {
                audioBase64 = result.AudioBase64,
                mimeType = result.MimeType ?? "audio/wav",
                engine = result.Engine,
                voiceId = result.VoiceId,
                done = true,
            });
            return new EmptyResult();
        }

        if (!wroteAny)
        {
            Response.StatusCode = StatusCodes.Status502BadGateway;
            return new JsonResult(new
            {
                error = result.ErrorMessage ?? "Could not synthesize speech audio right now.",
            });
        }

        await WriteLineAsync(new
        {
            done = true,
            error = result.ErrorMessage ?? "Speech stream ended early",
        });
        return new EmptyResult();
    }

    private const string GeminiModel = "gemini-3.5-flash-lite";
    private const string TinyPngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

    /// <summary>Shared call to Gemini generateContent; returns reply text or null on any failure.</summary>
    private async Task<string?> GenerateGeminiTextAsync(object payload, TimeSpan timeout, CancellationToken ct)
    {
        if (!IsGeminiConfigured) return null;

        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{GeminiModel}:generateContent?key={Uri.EscapeDataString(GeminiApiKey)}";
        try
        {
            using var http = _httpFactory.CreateClient();
            http.Timeout = timeout;
            using var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
            using var response = await http.PostAsync(url, content, ct);
            var respBody = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Gemini call failed status={Status}", (int)response.StatusCode);
                return null;
            }

            using var doc = JsonDocument.Parse(respBody);
            return doc.RootElement
                .GetProperty("candidates")[0]
                .GetProperty("content")
                .GetProperty("parts")[0]
                .GetProperty("text")
                .GetString()?.Trim();
        }
        catch (Exception ex) when (
            ex is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException or IndexOutOfRangeException ||
            (ex is OperationCanceledException && !ct.IsCancellationRequested))
        {
            _logger.LogWarning(ex, "Gemini call failed");
            return null;
        }
    }

    [HttpPost("/api/gemini/health")]
    public async Task<IActionResult> GeminiHealth([FromBody] GeminiHealthRequest request, CancellationToken ct)
    {
        var lang = string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "ar";
        if (!IsGeminiConfigured)
        {
            return StatusCode(502, new
            {
                ok = false,
                message = lang == "ar" ? "مفتاح Gemini غير مضاف على الخادم." : "Gemini API key is not configured on the server.",
            });
        }

        // Same tiny image probe as server.ts: checks text and vision together.
        var payload = new
        {
            contents = new[]
            {
                new
                {
                    parts = new object[]
                    {
                        new { inlineData = new { mimeType = "image/png", data = TinyPngBase64 } },
                        new { text = "Reply with OK." },
                    },
                },
            },
        };
        var probeText = await GenerateGeminiTextAsync(payload, TimeSpan.FromSeconds(5), ct);
        if (string.IsNullOrEmpty(probeText))
        {
            return StatusCode(502, new
            {
                ok = false,
                message = lang == "ar" ? "تعذر الحصول على استجابة من Gemini على الخادم." : "Gemini server probe failed.",
            });
        }

        return Ok(new
        {
            ok = true,
            model = GeminiModel,
            message = lang == "ar"
                ? $"متصل بنجاح عبر الخادم ({GeminiModel})"
                : $"Connected on server via {GeminiModel}",
        });
    }

    private static readonly object HabitTranslationCacheLock = new();
    private static readonly Dictionary<string, (string nameAr, string nameEn, bool isProperNoun)> HabitNameTranslationCache = new();
    private static readonly Queue<string> HabitNameTranslationCacheOrder = new();
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, List<DateTime>> TranslateRateBuckets = new();
    private static readonly object TranslateRateLock = new();
    private const int TranslateRateLimit = 40;
    private static readonly TimeSpan TranslateRateWindow = TimeSpan.FromMinutes(1);

    private static string CleanHabitDisplayName(string raw) => HabitNameText.CleanHabitDisplayName(raw);

    private static bool IsProperNounHabitName(string rawName) => HabitNameText.IsProperNounHabitName(rawName);

    private static string NormalizeTranslationKey(string cleaned) => HabitNameText.NormalizeHabitPhrase(cleaned);

    private static bool TryGetCachedHabitTranslation(
        string cacheKey,
        out (string nameAr, string nameEn, bool isProperNoun) cached)
    {
        lock (HabitTranslationCacheLock)
        {
            return HabitNameTranslationCache.TryGetValue(cacheKey, out cached);
        }
    }

    private static void StoreCachedHabitTranslation(
        string cacheKey,
        (string nameAr, string nameEn, bool isProperNoun) value)
    {
        lock (HabitTranslationCacheLock)
        {
            if (!HabitNameTranslationCache.ContainsKey(cacheKey))
            {
                if (HabitNameTranslationCache.Count >= 1000 && HabitNameTranslationCacheOrder.Count > 0)
                {
                    var oldestKey = HabitNameTranslationCacheOrder.Dequeue();
                    HabitNameTranslationCache.Remove(oldestKey);
                }
                HabitNameTranslationCacheOrder.Enqueue(cacheKey);
            }
            HabitNameTranslationCache[cacheKey] = value;
        }
    }

    private static Dictionary<string, object?> BuildHabitTranslationResponse(
        string nameAr,
        string nameEn,
        bool isProperNoun,
        bool cached)
    {
        var response = new Dictionary<string, object?>
        {
            ["nameAr"] = nameAr,
            ["nameEn"] = nameEn,
            ["cached"] = cached,
        };
        if (isProperNoun)
        {
            response["isProperNoun"] = true;
        }
        return response;
    }

    private bool IsTranslateRateLimited(string ipKey)
    {
        var now = DateTime.UtcNow;
        lock (TranslateRateLock)
        {
            if (!TranslateRateBuckets.TryGetValue(ipKey, out var list))
            {
                list = new List<DateTime>();
                TranslateRateBuckets[ipKey] = list;
            }
            list.RemoveAll(ts => now - ts >= TranslateRateWindow);
            if (list.Count >= TranslateRateLimit)
            {
                return true;
            }
            list.Add(now);
            if (TranslateRateBuckets.Count > 500)
            {
                var oldest = TranslateRateBuckets.Keys.FirstOrDefault(k => k != ipKey);
                if (oldest is not null) TranslateRateBuckets.TryRemove(oldest, out _);
            }
            return false;
        }
    }

    private static string CleanTranslationField(string val)
    {
        var trimmed = val.Trim().Trim('"', '\'', '«', '“', '»', '”');
        return string.Join(' ', trimmed.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
    }

    private static (string nameAr, string nameEn, bool isProperNoun)? ValidateHabitNameTranslationPair(JsonElement obj, string sourceText)
    {
        if (!obj.TryGetProperty("nameAr", out var arEl) || arEl.ValueKind != JsonValueKind.String ||
            !obj.TryGetProperty("nameEn", out var enEl) || enEl.ValueKind != JsonValueKind.String)
        {
            return null;
        }

        var nameAr = CleanTranslationField(arEl.GetString() ?? string.Empty);
        var nameEn = CleanTranslationField(enEl.GetString() ?? string.Empty);
        if (nameAr.Length == 0 || nameEn.Length == 0) return null;
        if (nameAr.Length > 80 || nameEn.Length > 80) return null;
        if (nameAr.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length > 10 ||
            nameEn.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length > 10)
        {
            return null;
        }

        var isProperNoun =
            (obj.TryGetProperty("isProperNoun", out var pnEl) && pnEl.ValueKind == JsonValueKind.True) ||
            IsProperNounHabitName(sourceText);
        if (isProperNoun)
        {
            return (nameAr, nameEn, true);
        }

        var hasArabicInAr = nameAr.Any(c => c >= '\u0600' && c <= '\u06FF');
        var hasLatinInEn = nameEn.Any(c => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'));
        if (!hasArabicInAr || !hasLatinInEn) return null;

        return (nameAr, nameEn, false);
    }

    [HttpPost("/api/habits/translate-name")]
    public async Task<IActionResult> TranslateName([FromBody] TranslateNameRequest request, CancellationToken ct)
    {
        var rawText = (request.Text ?? string.Empty).Trim();
        var cleanedDisplay = CleanHabitDisplayName(rawText);
        var cleaned = cleanedDisplay.Length > 0 ? cleanedDisplay : rawText;

        if (cleaned.Length == 0 || cleaned.Length > 160)
        {
            return BadRequest(new { error = "Valid short habit or task name is required." });
        }

        var kind = request.Kind == "task" ? "task" : "habit";
        var hasAr = cleaned.Any(c => c >= '\u0600' && c <= '\u06FF');
        var hasEn = cleaned.Any(c => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'));
        var from = request.From == "ar" || request.From == "en" ? request.From : (hasAr ? "ar" : "en");
        var properNoun = IsProperNounHabitName(cleaned);

        if (properNoun || (hasAr && hasEn))
        {
            return Ok(new
            {
                nameAr = cleaned,
                nameEn = cleaned,
                isProperNoun = properNoun,
                cached = false,
            });
        }

        var normKey = NormalizeTranslationKey(cleaned);
        if (normKey.Length == 0)
        {
            normKey = System.Text.RegularExpressions.Regex.Replace(cleaned.ToLowerInvariant(), @"\s+", " ");
        }
        var cacheKey = $"{kind}:{normKey}";
        if (TryGetCachedHabitTranslation(cacheKey, out var cached))
        {
            return Ok(BuildHabitTranslationResponse(
                cached.nameAr,
                cached.nameEn,
                cached.isProperNoun,
                cached: true));
        }

        var ipKey = HttpContext?.Connection?.RemoteIpAddress?.ToString() ?? "local";
        if (IsTranslateRateLimited(ipKey))
        {
            return StatusCode(429, new
            {
                error = "Too many translation requests",
                nameAr = cleaned,
                nameEn = cleaned,
                fallback = true,
            });
        }

        var prompt =
            "You localize short habit and to-do names for the bilingual Arabic/English app MA3AK.\n" +
            $"Input ({kind}, source=\"{from}\"): \"{cleaned}\"\n\n" +
            "Rules:\n" +
            "1. Produce natural, idiomatic " + kind + " titles (usually 1–4 words) — NOT literal word-by-word translations.\n" +
            "2. Preserve the exact intent (quit / reduce / build):\n" +
            "   - \"المخدرات\" <-> nameAr: \"المخدرات\", nameEn: \"Drugs\"\n" +
            "   - \"Quit Drugs\" <-> nameAr: \"الابتعاد عن المخدرات\", nameEn: \"Quit Drugs\"\n" +
            "   - \"Reading before bed\" <-> nameAr: \"القراءة قبل النوم\", nameEn: \"Reading Before Bed\"\n" +
            "   - \"تقليل القهوة\" <-> nameAr: \"تقليل القهوة\", nameEn: \"Reduce Coffee\"\n" +
            "3. Keep standalone brand names or proper nouns (like \"TikTok\", \"Netflix\") or already bilingual titles unchanged in both fields and set isProperNoun: true.\n" +
            "4. Keep the original language side clean and idiomatic (nameAr in natural Arabic, nameEn in concise Title Case English).\n" +
            "5. Return ONLY strict JSON matching the schema, with zero explanation.";

        var payload = new
        {
            contents = new[] { new { parts = new[] { new { text = prompt } } } },
            generationConfig = new
            {
                responseMimeType = "application/json",
                responseSchema = new
                {
                    type = "OBJECT",
                    properties = new
                    {
                        nameAr = new { type = "STRING" },
                        nameEn = new { type = "STRING" },
                        isProperNoun = new { type = "BOOLEAN" },
                    },
                    required = new[] { "nameAr", "nameEn" },
                },
                maxOutputTokens = 160,
                thinkingConfig = new { thinkingLevel = "LOW" },
            },
        };
        var raw = await GenerateGeminiTextAsync(payload, TimeSpan.FromSeconds(12), ct);
        var parsed = ParseJsonObject(raw);
        if (parsed is not null)
        {
            var validated = ValidateHabitNameTranslationPair(parsed.Value, cleaned);
            if (validated is not null)
            {
                StoreCachedHabitTranslation(
                    cacheKey,
                    (validated.Value.nameAr, validated.Value.nameEn, validated.Value.isProperNoun));
                return Ok(BuildHabitTranslationResponse(
                    validated.Value.nameAr,
                    validated.Value.nameEn,
                    validated.Value.isProperNoun,
                    cached: false));
            }
        }

        return Ok(new { nameAr = cleaned, nameEn = cleaned, fallback = true });
    }

    [HttpPost("/api/translate")]
    public async Task<IActionResult> Translate([FromBody] TranslateRequest request, CancellationToken ct)
    {
        var cleaned = (request.Text ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(cleaned) || cleaned.Length > 200)
        {
            return BadRequest(new { error = "Valid short text is required." });
        }

        var target = request.TargetLang == "ar" ? "ar" : "en";
        var kindLabel = request.Kind == "task" ? "task" : "habit";
        var prompt = target == "en"
            ? $"Translate this short {(kindLabel == "task" ? "to-do task" : "habit")} title into concise natural English (Title Case, no quotes, no explanation): \"{cleaned}\""
            : $"ترجم عنوان {(kindLabel == "task" ? "المهمة" : "العادة")} القصير التالي إلى عربية واضحة وموجزة ومناسبة للتطبيق (بدون علامات تنصيص أو شرح): \"{cleaned}\"";

        var payload = new
        {
            contents = new[] { new { parts = new[] { new { text = prompt } } } },
            generationConfig = new
            {
                responseMimeType = "application/json",
                responseSchema = new
                {
                    type = "OBJECT",
                    properties = new { translatedText = new { type = "STRING" } },
                    required = new[] { "translatedText" },
                },
                maxOutputTokens = 256,
                thinkingConfig = new { thinkingLevel = "LOW" },
            },
        };
        var raw = await GenerateGeminiTextAsync(payload, TimeSpan.FromSeconds(12), ct);
        var parsed = ParseJsonObject(raw);
        if (parsed is not null && parsed.Value.TryGetProperty("translatedText", out var ttEl))
        {
            var translatedText = (ttEl.GetString() ?? string.Empty).Trim().Trim('"', '«', '“', '»', '”');
            if (!string.IsNullOrEmpty(translatedText))
            {
                return Ok(new { translatedText });
            }
        }

        return Ok(new { translatedText = (string?)null });
    }

    private static JsonElement? ParseJsonObject(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var trimmed = raw.Trim();
        if (trimmed.StartsWith("```", StringComparison.Ordinal))
        {
            var firstNewline = trimmed.IndexOf('\n');
            trimmed = firstNewline >= 0 ? trimmed[(firstNewline + 1)..] : trimmed;
            if (trimmed.EndsWith("```", StringComparison.Ordinal))
            {
                trimmed = trimmed[..^3];
            }
            trimmed = trimmed.Trim();
        }

        try
        {
            using var doc = JsonDocument.Parse(trimmed);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return null;
            }
            return doc.RootElement.Clone();
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private async Task<string?> CompleteGeminiAsync(string systemPrompt, IEnumerable<(string role, string content)> turns, CancellationToken ct)
    {
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={Uri.EscapeDataString(GeminiApiKey)}";
        var contents = turns.Select(t =>
            new { role = t.role == "assistant" ? "model" : "user", parts = new[] { new { text = t.content } } }).ToList();
        var body = JsonSerializer.Serialize(new
        {
            systemInstruction = new { parts = new[] { new { text = systemPrompt } } },
            contents,
            generationConfig = new { temperature = 0.7, maxOutputTokens = 1024 },
        });
        using var http = _httpFactory.CreateClient();
        http.Timeout = TimeSpan.FromSeconds(30);
        using var content = new StringContent(body, Encoding.UTF8, "application/json");
        using var response = await http.PostAsync(url, content, ct);
        var respBody = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("Gemini call failed status={Status}: {Body}", (int)response.StatusCode, respBody);
            return null;
        }
        try
        {
            using var doc = JsonDocument.Parse(respBody);
            var text = doc.RootElement
                .GetProperty("candidates")[0]
                .GetProperty("content")
                .GetProperty("parts")[0]
                .GetProperty("text")
                .GetString();
            return text?.Trim();
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or IndexOutOfRangeException)
        {
            _logger.LogWarning(ex, "Gemini returned unexpected body");
            return null;
        }
    }

    private static bool IsEnglish(string? lang) =>
        string.Equals(lang, "en", StringComparison.OrdinalIgnoreCase);

    private static string BuildReply(
        string userText,
        List<CoachHabit> habits,
        CoachHabit? best,
        string name,
        bool ar)
    {
        var text = userText.ToLowerInvariant();
        var habitLine = best is null
            ? (ar ? "لسه مفيش عادة نشطة مسجلة عندك." : "You have no active habit logged yet.")
            : (ar
                ? $"أطول سلسلة عندك الآن «{best.Name}» بـ {best.StreakDays ?? 0} يوم."
                : $"Your longest running habit is \"{best.Name}\" at {best.StreakDays ?? 0} days.");

        if (text.Contains("تعب") || text.Contains("مرهق") || text.Contains("tired") || text.Contains("exhaust"))
        {
            return ar
                ? $"{name}، التعب إشارة لتخفيف الحمل مش للاستسلام. {habitLine} جرّب نسخة مصغّرة من العادة اليوم (٥ دقائق) واحسبها نجاح."
                : $"{name}, tiredness is a cue to shrink the load, not to quit. {habitLine} Do a 5-minute version today and count it as a win.";
        }

        if (text.Contains("قلق") || text.Contains("توتر") || text.Contains("anxious") || text.Contains("stress"))
        {
            return ar
                ? $"{name}، خد نفسين عميقين قبل ما تفتح أي حاجة. {habitLine} اكتب في سطر واحد أكبر مصدر توتر الآن، وحدد خطوة صغيرة عليه."
                : $"{name}, take two slow breaths before opening anything. {habitLine} Write the single biggest stressor in one line, then pick one small step.";
        }

        if (text.Contains("نوم") || text.Contains("sleep"))
        {
            return ar
                ? $"{name}، النوم هو الأساس. {habitLine} حدد وقت نوم ثابت وابعد الشاشة قبلها بـ ٣٠ دقيقة، والتأمل الليلي هيخليك أهدى."
                : $"{name}, sleep is the foundation. {habitLine} Fix a bedtime and put the screen away 30 minutes before it; the nightly reflection helps too.";
        }

        if (text.Contains("مذاكرة") || text.Contains("study") || text.Contains("تركيز") || text.Contains("focus"))
        {
            return ar
                ? $"{name}، ابدأ بجلسة ٢٥ دقيقة بدون هاتف. {habitLine} بعد الجلسة سجّل مزاجك، ده هيبني صورة أوضح لتركيزك."
                : $"{name}, start a 25-minute phone-free block. {habitLine} Log your mood afterwards so your focus pattern becomes visible.";
        }

        return ar
            ? $"{name}، سمعتك. {habitLine} اختار خطوة واحدة صغيرة النهارده وابدأ بيها، والتسجيل اليومي هو اللي هيبني الفرق."
            : $"{name}, I hear you. {habitLine} Pick one small step today and start there; the daily check-in is what compounds.";
    }
}
