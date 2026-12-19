using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Ma3ak.Application.Common.Interfaces;
using Ma3ak.Application.Features.Habits;
using Ma3ak.Application.Features.State;
using Ma3ak.Web.Results;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Ma3ak.Web.Controllers;

[ApiController]
[Route("api/habits")]
[Authorize]
public sealed class HabitsController : ControllerBase
{
    private const string GeminiModel = "gemini-3.5-flash-lite";
    private readonly ICurrentUser _currentUser;
    private readonly IHabitService _habits;
    private readonly IHttpClientFactory _httpFactory;
    private readonly IConfiguration _config;
    private readonly ILogger<HabitsController> _logger;

    public HabitsController(
        ICurrentUser currentUser,
        IHabitService habits,
        IHttpClientFactory httpFactory,
        IConfiguration config,
        ILogger<HabitsController> logger)
    {
        _currentUser = currentUser;
        _habits = habits;
        _httpFactory = httpFactory;
        _config = config;
        _logger = logger;
    }

    private string GeminiApiKey =>
        (_config["GEMINI_API_KEY"] ?? _config["GEMINI__APIKEY"] ?? _config["GEMINI__API_KEY"] ??
         Environment.GetEnvironmentVariable("GEMINI_API_KEY") ?? string.Empty).Trim();

    private static string StripJsonFences(string raw)
    {
        var text = raw.Trim();
        if (text.StartsWith("```", StringComparison.Ordinal))
        {
            var nl = text.IndexOf('\n');
            text = nl >= 0 ? text[(nl + 1)..] : text;
        }
        if (text.EndsWith("```", StringComparison.Ordinal)) text = text[..^3];
        return text.Trim();
    }

    private async Task<string?> CallGeminiAsync(object payload, int timeoutSeconds, CancellationToken ct)
    {
        var key = GeminiApiKey;
        if (string.IsNullOrWhiteSpace(key)) return null;
        try
        {
            using var http = _httpFactory.CreateClient();
            http.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
            var url = $"https://generativelanguage.googleapis.com/v1beta/models/{GeminiModel}:generateContent?key={Uri.EscapeDataString(key)}";
            using var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
            using var response = await http.PostAsync(url, content, ct);
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Habits Gemini call failed status={Status}", (int)response.StatusCode);
                return null;
            }
            using var doc = JsonDocument.Parse(body);
            var parts = doc.RootElement.GetProperty("candidates")[0]
                .GetProperty("content").GetProperty("parts");
            var sb = new StringBuilder();
            foreach (var part in parts.EnumerateArray())
            {
                if (part.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String)
                    sb.Append(t.GetString());
            }
            return sb.Length > 0 ? sb.ToString().Trim() : null;
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Habits Gemini call failed");
            return null;
        }
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.GetAsync(userId.Value, ct)).ToActionResult();
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] HabitDto habit, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.AddAsync(userId.Value, habit, ct)).ToActionResult();
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] HabitDto habit, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.UpdateAsync(userId.Value, id, habit, ct)).ToActionResult();
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.DeleteAsync(userId.Value, id, ct)).ToActionResult();
    }

    [HttpPost("{id}/checkins")]
    public async Task<IActionResult> AddCheckIn(string id, [FromBody] HabitCheckInDto checkIn, CancellationToken ct)
    {
        var userId = _currentUser.Id;
        return userId is null
            ? Unauthorized()
            : (await _habits.AddCheckInAsync(userId.Value, id, checkIn, ct)).ToActionResult();
    }

    public sealed record GoalRecommendationRequest(string? Category, string? Type, string? HabitName, string? Lang);

    /// <summary>
    /// Deterministic goal recommendation mirroring the client fallback rules, so the
    /// add-habit dialog has a server answer even without an AI provider configured.
    /// </summary>
    [AllowAnonymous]
    [HttpPost("goal-recommendation")]
    public async Task<IActionResult> RecommendGoal([FromBody] GoalRecommendationRequest request, CancellationToken ct)
    {
        var arabic = !string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase);
        var category = request.Category ?? "health";
        var quit = string.Equals(request.Type, "quit", StringComparison.OrdinalIgnoreCase);

        if (!string.IsNullOrWhiteSpace(GeminiApiKey))
        {
            var habitName = (request.HabitName ?? string.Empty).Trim();
            var prompt = arabic
                ? $"أنت \"معاك\" (MA3AK)، مدرب عادات ذكي.\nيريد المستخدم إنشاء عادة جديدة:\n- التصنيف: {category} (health = الصحة، productivity = الإنتاجية، mind = الصفاء الذهني، social = اجتماعي)\n- النوع: {(quit ? "عادة للإقلاع" : "عادة يومية للبناء")}\n- الاسم: {(habitName.Length > 0 ? habitName : "لم يكتب اسماً بعد")}\nاقترح هدفاً محدداً وقابلاً للتحقيق. أرجع JSON فقط: recommendedDays (7-60)، suggestedTitle (4-7 كلمات)، rationale (جملة واحدة)."
                : $"You are MA3AK, a habit coach. The user is creating a habit.\nCategory: {category}\nType: {(quit ? "quit" : "build")}\nName: {(habitName.Length > 0 ? habitName : "not specified")}\nReturn strict JSON only: recommendedDays (7-60), suggestedTitle (4-7 words), rationale (one sentence).";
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
                            recommendedDays = new { type = "INTEGER" },
                            suggestedTitle = new { type = "STRING" },
                            rationale = new { type = "STRING" },
                        },
                        required = new[] { "recommendedDays", "suggestedTitle", "rationale" },
                    },
                    maxOutputTokens = 300,
                    thinkingConfig = new { thinkingLevel = "LOW" },
                },
            };
            var raw = await CallGeminiAsync(payload, 12, ct);
            if (!string.IsNullOrWhiteSpace(raw))
            {
                try
                {
                    using var doc = JsonDocument.Parse(StripJsonFences(raw));
                    var root = doc.RootElement;
                    var recDays = root.TryGetProperty("recommendedDays", out var d) && d.ValueKind == JsonValueKind.Number ? d.GetInt32() : 21;
                    var title = root.TryGetProperty("suggestedTitle", out var t) ? (t.GetString() ?? string.Empty).Trim() : string.Empty;
                    var why = root.TryGetProperty("rationale", out var r) ? (r.GetString() ?? string.Empty).Trim() : string.Empty;
                    if (title.Length > 0 && why.Length > 0)
                    {
                        return Ok(new
                        {
                            recommendedDays = Math.Clamp(recDays, 7, 60),
                            suggestedTitle = title,
                            rationale = why,
                        });
                    }
                }
                catch (JsonException)
                {
                    // Fall back to deterministic recommendation below.
                }
            }
        }

        var (days, titleAr, titleEn, whyAr, whyEn) = category switch
        {
            "productivity" when quit => (21,
                "تجنب تصفح الهاتف أول 45 دقيقة",
                "No phone scrolling for first 45m",
                "ثلاثة أسابيع تساعدك على استعادة تركيز الصباح وتقليل التشتت الرقمي.",
                "Three weeks helps rewire morning focus triggers and cut digital distraction."),
            "productivity" => (14,
                "جلسة عمل عميق 25 دقيقة صباحاً",
                "25-minute distraction-free morning block",
                "أسبوعان يمنحانك زخم إنجاز سريع وقابل للقياس دون ضغط مفرط.",
                "14 days builds quick, measurable focus momentum without burnout."),
            "mind" => (21,
                "10 دقائق قراءة أو تدوين قبل النوم",
                "10 minutes of quiet journaling before bed",
                "21 يوماً تثبّت طقساً ذهنياً هادئاً يخفف التوتر المسائي ويحسّن النوم.",
                "21 days establishes a calming wind-down anchor that eases evening stress."),
            "social" => (14,
                "رسالة أو اتصال صادق مع صديق يومياً",
                "One meaningful check-in with a friend",
                "هدف 14 يوماً يجعل التواصل الاجتماعي خفيفاً ومستمراً وسهل الالتزام.",
                "A 14-day window keeps social connection light, consistent, and realistic."),
            _ when quit => (30,
                "استبدال السكر أو التدخين بمشروب عشبي",
                "Swap evening cravings for herbal tea",
                "30 يوماً تمنح جسمك وقتاً كافياً لتقليل التعلق الجسدي وبناء بديل صحي.",
                "30 days gives your body enough time to reset physical cues with a healthy swap."),
            _ => (21,
                "مشي سريع 20 دقيقة يومياً",
                "20-minute brisk walk every day",
                "21 يوماً هي المدة المثالية لترسيخ عادة صحية يومية دون إرهاق.",
                "21 days is an achievable baseline to anchor a new daily health routine."),
        };

        return Ok(new
        {
            recommendedDays = days,
            suggestedTitle = arabic ? titleAr : titleEn,
            rationale = arabic ? whyAr : whyEn,
        });
    }

    [HttpPost("verify-proof")]
    [AllowAnonymous]
    public async Task<IActionResult> VerifyProof([FromBody] VerifyProofRequest request, CancellationToken ct)
    {
        var lang = string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "ar";
        var targetTitle = (request.TaskTitle ?? request.HabitTitle ?? string.Empty).Trim();
        var imageBase64 = (request.ImageBase64 ?? string.Empty).Trim();
        if (imageBase64.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            var comma = imageBase64.IndexOf(',');
            if (comma >= 0) imageBase64 = imageBase64[(comma + 1)..];
        }
        if (targetTitle.Length == 0 || imageBase64.Length == 0)
        {
            return BadRequest(new
            {
                error = lang == "ar"
                    ? "اسم المهمة والصورة مطلوبان للتحقق."
                    : "Task title and image are required for verification.",
            });
        }

        if (string.IsNullOrWhiteSpace(GeminiApiKey))
        {
            return Ok(new
            {
                verified = false,
                matchScore = 0,
                confidence = 0,
                reason = lang == "ar" ? "خدمة التحقق بالرؤية غير مهيأة على الخادم." : "Vision verification is not configured on the server.",
                localFallback = true,
            });
        }

        var isQuit = string.Equals(request.HabitType, "quit", StringComparison.OrdinalIgnoreCase) ||
            System.Text.RegularExpressions.Regex.IsMatch(targetTitle, @"\b(quit|stop|no)\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase) ||
            targetTitle.Contains("ترك") || targetTitle.Contains("إقلاع") || targetTitle.Contains("الاقلاع") || targetTitle.Contains("بدون");
        var note = (request.RequirementNote ?? string.Empty).Trim();
        string rules;
        if (lang == "ar")
        {
            rules = isQuit
                ? $"نوع العادة: إقلاع عن \"{targetTitle}\". إذا ظهر سيجارة أو فيب أو شيشة أو ولاعة أو دخان، أو كانت الصورة غير مرتبطة (سيلفي عشوائي، بدلة رسمية، حائط فارغ، صورة سوداء/مطموسة)، اجعل verified: false و matchScore بين 0 و 25. اجعل verified: true و matchScore >= 80 فقط مع دليل واضح على الالتزام (نشاط بديل صحي أو مساحة نظيفة خالية من التدخين)."
                : $"نوع العادة: بناء \"{targetTitle}\". إذا كانت الصورة غير مرتبطة بالعادة (بدلة رسمية لعادة مشي، سيلفي عشوائي، حائط فارغ) أو لا يوجد دليل بصري واضح، اجعل verified: false و matchScore بين 0 و 25. اجعل verified: true و matchScore >= 80 فقط عند وجود دليل بصري مباشر على ممارسة العادة.";
        }
        else
        {
            rules = isQuit
                ? $"QUIT HABIT (\"{targetTitle}\"). If any cigarette, vape, lighter, smoke is visible, or the photo is unrelated (random selfie, formal suit, blank wall, black/blurry image), set verified: false and matchScore 0-25. Set verified: true and matchScore >= 80 only with clear evidence of a healthy replacement or a clean smoke-free workspace."
                : $"BUILD HABIT (\"{targetTitle}\"). If the photo is unrelated (formal suit for walking, random selfie, blank wall) or lacks clear visual evidence, set verified: false and matchScore 0-25. Set verified: true and matchScore >= 80 only with clear direct visual evidence of doing the habit.";
        }
        var prompt = lang == "ar"
            ? $"أنت قاضٍ صارم للتحقق من إثبات العادات بالرؤية الحاسوبية. قارن الصورة بالعادة: \"{targetTitle}\".\n{rules}\n{(note.Length > 0 ? $"تفاصيل إضافية: \"{note}\"" : "")}\nأعد JSON فقط بالحقول: verified (boolean)، matchScore (0-100)، reason (جملة أو جملتان)."
            : $"You are a strict habit-verification judge. Compare the photo against: \"{targetTitle}\".\n{rules}\n{(note.Length > 0 ? $"Extra note: \"{note}\"" : "")}\nReturn strict JSON only: verified (boolean), matchScore (0-100), reason (1-2 sentences).";

        var mime = string.IsNullOrWhiteSpace(request.MimeType) ? "image/jpeg" : request.MimeType!;
        var payload = new
        {
            contents = new[]
            {
                new
                {
                    parts = new object[]
                    {
                        new { inlineData = new { mimeType = mime, data = imageBase64 } },
                        new { text = prompt },
                    },
                },
            },
            generationConfig = new
            {
                responseMimeType = "application/json",
                responseSchema = new
                {
                    type = "OBJECT",
                    properties = new
                    {
                        verified = new { type = "BOOLEAN" },
                        matchScore = new { type = "INTEGER" },
                        reason = new { type = "STRING" },
                    },
                    required = new[] { "verified", "matchScore", "reason" },
                },
                maxOutputTokens = 300,
            },
        };

        string? raw = null;
        try
        {
            raw = await CallGeminiAsync(payload, 20, ct);
            if (string.IsNullOrWhiteSpace(raw))
            {
                raw = await CallGeminiAsync(new
                {
                    contents = payload.contents,
                    generationConfig = new
                    {
                        responseMimeType = "application/json",
                        maxOutputTokens = 300,
                        thinkingConfig = new { thinkingLevel = "LOW" },
                    },
                }, 20, ct);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Proof vision check failed");
        }

        var verified = false;
        var matchScore = 0;
        var reason = lang == "ar" ? "الصورة لا تُظهر دليلاً مباشراً ومطابقاً لهذه العادة." : "The photo does not match or show clear visual evidence of this habit.";
        if (!string.IsNullOrWhiteSpace(raw))
        {
            try
            {
                var json = StripJsonFences(raw);
                using var doc = JsonDocument.Parse(json);
                var root = doc.RootElement;
                if (root.TryGetProperty("verified", out var v)) verified = v.ValueKind == JsonValueKind.True;
                if (root.TryGetProperty("matchScore", out var m))
                {
                    if (m.ValueKind == JsonValueKind.Number) matchScore = (int)Math.Round(m.GetDouble());
                    else if (m.ValueKind == JsonValueKind.String && int.TryParse(m.GetString(), out var parsed)) matchScore = parsed;
                }
                if (root.TryGetProperty("reason", out var rr) && rr.ValueKind == JsonValueKind.String)
                {
                    var trimmed = (rr.GetString() ?? string.Empty).Trim();
                    if (trimmed.Length > 0) reason = trimmed;
                }
                matchScore = Math.Clamp(matchScore, 0, 100);
                verified = verified && matchScore >= 80;
            }
            catch (JsonException)
            {
                var start = raw.IndexOf('{');
                var end = raw.LastIndexOf('}');
                if (start >= 0 && end > start)
                {
                    try
                    {
                        using var doc = JsonDocument.Parse(raw[start..(end + 1)]);
                        var root = doc.RootElement;
                        verified = root.TryGetProperty("verified", out var v) && v.ValueKind == JsonValueKind.True;
                        if (root.TryGetProperty("matchScore", out var m) && m.ValueKind == JsonValueKind.Number)
                            matchScore = Math.Clamp((int)Math.Round(m.GetDouble()), 0, 100);
                        if (root.TryGetProperty("reason", out var rr) && rr.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(rr.GetString()))
                            reason = rr.GetString()!.Trim();
                        verified = verified && matchScore >= 80;
                    }
                    catch (JsonException) { }
                }
            }
        }

        return Ok(new
        {
            verified,
            matchScore,
            confidence = matchScore,
            reason,
            feedback = reason,
            detectedItems = new[] { GeminiModel },
            modelUsed = GeminiModel,
            localFallback = false,
        });
    }

    public sealed record VerifyProofRequest(
        string? TaskTitle,
        string? HabitTitle,
        string? HabitType,
        string? RequirementNote,
        string? ImageBase64,
        string? MimeType,
        string? Lang);
}
