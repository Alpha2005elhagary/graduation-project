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

    public CoachController(
        IHttpClientFactory httpFactory,
        ILogger<CoachController> logger,
        IConfiguration config,
        RouterPlusClient routerPlus)
    {
        _httpFactory = httpFactory;
        _logger = logger;
        _config = config;
        _routerPlus = routerPlus;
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
        string? Lang);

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

        if (!_routerPlus.IsConfigured && IsGeminiConfigured && messages.Count > 0)
        {
            try
            {
                var systemPrompt = BuildSystemPrompt(request, habits, name, ar);
                var turns = messages
                    .Where(m => !string.IsNullOrWhiteSpace(m.Content))
                    .Select(m => (role: (string.Equals(m.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "assistant" : "user"), content: m.Content!.Trim()))
                    .ToList();
                var geminiReply = await CompleteGeminiAsync(systemPrompt, turns, ct);
                if (!string.IsNullOrWhiteSpace(geminiReply))
                {
                    return Ok(new { reply = geminiReply });
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _logger.LogWarning(ex, "Gemini coach call failed; using rule-based reply");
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

        return ar
            ? $"أنت \"معاك\" (MA3AK)، مدرب ذكي داعم ومتخصص في بناء العادات الإيجابية والتعافي من العادات السلبية.\nاسم المستخدم: {name}.\nما كتبه المستخدم عن نفسه ودوافعه:\n{profile}\n\nملخص عاداته الحالية:\n{habitsSummary}\n\nأسلوبك:\n- تحدث بالعربية الواضحة والدافئة القريبة من المستخدم.\n- كن عملياً ومباشراً: خطوات صغيرة فورية (قاعدة الـ 5 دقائق، تنفس 4-7-8، تغيير المكان).\n- الرد في 2 إلى 4 فقرات قصيرة مشجعة بدون ماركداون معقد."
            : $"You are MA3AK, an empathetic, practical AI habit and recovery coach.\nUser name: {name}.\nUser's personal reflection and motivation:\n{profile}\n\nCurrent habits summary:\n{habitsSummary}\n\nStyle guidelines:\n- Warm, calm, non-judgmental, and practical.\n- Provide immediate, actionable micro-steps (5-minute delay rule, 4-7-8 breathing, environment shift).\n- Keep replies concise and scannable (2-4 short paragraphs).";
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
        var text = (request.Text ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(text))
        {
            return BadRequest(new { error = "Text is required for TTS." });
        }

        var lang = string.Equals(request.Lang, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "ar";

        try
        {
            var audio = await SynthesizeAsync(text, lang, ct);
            if (audio.Length > 0)
            {
                return Ok(new
                {
                    audioBase64 = Convert.ToBase64String(audio),
                    mimeType = "audio/mpeg",
                });
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or InvalidOperationException)
        {
            _logger.LogWarning(ex, "TTS synthesis failed");
        }

        // Nothing from the server -> the client falls back to browser speech synthesis.
        return Ok(new { localFallback = true });
    }

    /// <summary>
    /// يحوّل النص لصوت MP3 بخدمة قراءة مجانية (من غير مفتاح). النص الطويل
    /// بيتقسم لجمل قصيرة والملفات بتتلزق ورا بعضها في ملف صوتي واحد.
    /// </summary>
    private async Task<byte[]> SynthesizeAsync(string text, string lang, CancellationToken ct)
    {
        using var memory = new MemoryStream();
        foreach (var chunk in SplitForSpeech(text))
        {
            var url =
                "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=" + lang +
                "&q=" + Uri.EscapeDataString(chunk);

            using var http = _httpFactory.CreateClient();
            http.Timeout = TimeSpan.FromSeconds(15);
            http.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", "Mozilla/5.0");

            using var response = await http.GetAsync(url, ct);
            if (!response.IsSuccessStatusCode)
            {
                throw new HttpRequestException($"TTS returned {(int)response.StatusCode}.");
            }

            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            await stream.CopyToAsync(memory, ct);
        }

        return memory.ToArray();
    }

    /// <summary>يقسم النص لجزئيات ~180 حرف عند علامات الترقيم.</summary>
    private static IEnumerable<string> SplitForSpeech(string text, int max = 180)
    {
        var clean = string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        while (clean.Length > max)
        {
            var cut = clean.LastIndexOfAny(['.', '!', '؟', '?', '،', ',', ' '], max - 1);
            if (cut <= 20)
            {
                cut = max - 1;
            }

            yield return clean[..(cut + 1)].Trim();
            clean = clean[(cut + 1)..].Trim();
        }

        if (clean.Length > 0)
        {
            yield return clean;
        }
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

    public sealed record TtsRequest(string? Text, string? Lang);
    public sealed record TranscribeRequest(string? AudioBase64, string? MimeType, string? Lang);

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
