using System;
using System.Buffers.Binary;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Ma3ak.Web.Services;

public sealed record TtsOptions(
    string Text,
    string Lang,
    string? VoiceId,
    string? Persona,
    string? UserGender,
    bool PreferFastFallback);

public sealed record TtsResult(
    bool Streamed,
    string? AudioBase64,
    string? MimeType,
    string Engine,
    string VoiceId,
    string? ErrorMessage);

/// <summary>
/// Server-side speech synthesis: Gemini Live streaming TTS with native Egyptian
/// voices (ar-eg), Gemini TTS models as fallback, then Google Translate TTS.
/// Mirrors web/server.ts synthesizeTtsShared.
/// </summary>
public sealed class GeminiTtsService
{
    private readonly IHttpClientFactory _httpFactory;
    private readonly IConfiguration _config;
    private readonly ILogger<GeminiTtsService> _logger;

    private static readonly TimeSpan ModelCooldown = TimeSpan.FromMinutes(2);
    private static readonly ConcurrentDictionary<string, DateTimeOffset> ModelCooldownUntil = new();

    private static readonly string[] AllVoices = ["Puck", "Fenrir", "Charon", "Aoede", "Kore", "Zephyr"];
    private static readonly string[] FemaleVoices = ["Aoede", "Kore", "Zephyr"];
    private static readonly string[] AllPersonas =
        ["funny_best_friend", "supportive_friend", "strict_sergeant", "calm_mentor", "hype_partner"];

    private static readonly Dictionary<string, string> NativeEgyptianLiveVoiceMap = new()
    {
        ["Puck"] = "ar-eg-commercial-1",   // 29yo male, Egyptian Arabic, resonant & witty (أطلس)
        ["Fenrir"] = "ar-eg-podcaster-6",  // Egyptian Arabic male, bold & energetic (طارق)
        ["Charon"] = "ar-eg-podcaster-3",  // 45yo male, Egyptian Arabic, deep & calm (حكيم)
        ["Aoede"] = "ar-eg-podcaster-7",   // 34yo female, Egyptian Arabic, warm & engaging (سلمى)
        ["Kore"] = "ar-eg-csagent-2",      // 36yo female, Egyptian Arabic, clear & friendly (نور)
        ["Zephyr"] = "ar-eg-advisor-9",    // 40yo female, Egyptian Arabic, chill & comforting (ليلى)
    };

    private static readonly Dictionary<string, string> VoiceDesignProfilesAr = new()
    {
        ["Puck"] = "Young Egyptian male friend in his mid-20s from Cairo, warm cheerful timbre, crisp everyday conversational cadence",
        ["Fenrir"] = "Bold confident Egyptian male coach in his 30s from Cairo, deep resonant chest voice, crisp motivating punch and lively energy",
        ["Charon"] = "Calm mature Egyptian male mentor from Cairo, warm soothing deep baritone, steady unhurried rhythm, wise and reassuring",
        ["Aoede"] = "Warm friendly Egyptian woman in her late 20s from Cairo, expressive smiling tone, genuine empathy and lively conversational warmth",
        ["Kore"] = "Crisp articulate Egyptian woman coach from Cairo, bright encouraging clarity, smooth conversational warmth",
        ["Zephyr"] = "Soft gentle Egyptian female voice from Cairo, smooth calm comforting warmth, unhurried soothing cadence",
    };

    private static readonly Dictionary<string, string> VoiceDesignProfilesEn = new()
    {
        ["Puck"] = "Young upbeat male best friend in his mid-20s, bright witty tone, natural conversational cadence",
        ["Fenrir"] = "Bold energetic male coach in his 30s, deep resonant confident voice, crisp motivating drive",
        ["Charon"] = "Calm grounded male mentor, warm deep baritone, unhurried wise and soothing delivery",
        ["Aoede"] = "Warm expressive female friend, smiling genuine empathy, natural conversational clarity",
        ["Kore"] = "Crisp bright female coach, articulate encouraging tone, smooth warm energy",
        ["Zephyr"] = "Soft gentle female mentor, smooth relaxing warmth, calm unhurried pacing",
    };

    private const string UnifiedBestFriendVoiceDeliveryAr =
        "Deliver smoothly in the warm, playful, relatable Cairo best-friend (صاحبك الهزار) style with natural smiles, clean diction, and steady studio volume.";

    private const string UnifiedBestFriendVoiceDeliveryEn =
        "Deliver smoothly in a warm, witty, relatable best-friend style with natural conversational phrasing and clean studio clarity.";

    public GeminiTtsService(
        IHttpClientFactory httpFactory,
        IConfiguration config,
        ILogger<GeminiTtsService> logger)
    {
        _httpFactory = httpFactory;
        _config = config;
        _logger = logger;
    }

    private string GeminiApiKey =>
        (_config["GEMINI_API_KEY"] ?? _config["GEMINI__APIKEY"] ?? _config["GEMINI__API_KEY"] ??
         Environment.GetEnvironmentVariable("GEMINI_API_KEY") ?? string.Empty).Trim();

    public static bool IsFemaleCoachVoice(string voiceId) => FemaleVoices.Contains(voiceId);

    public static IReadOnlyList<string> GetVoiceFallbackChain(string voiceId)
    {
        if (IsFemaleCoachVoice(voiceId))
        {
            return new[] { voiceId, "Aoede", "Kore", "Zephyr" }.Distinct().ToList();
        }
        return new[] { voiceId, "Puck", "Charon", "Fenrir" }.Distinct().ToList();
    }

    public static string GetLiveVoiceNameForCoach(string voiceId, bool isArabic)
    {
        if (!isArabic) return voiceId;
        return NativeEgyptianLiveVoiceMap.TryGetValue(voiceId, out var mapped) ? mapped : voiceId;
    }

    public static IReadOnlyList<string> GetLiveVoiceFallbackChain(string voiceId, bool isArabic)
    {
        if (!isArabic) return GetVoiceFallbackChain(voiceId);
        if (IsFemaleCoachVoice(voiceId))
        {
            var primary = GetLiveVoiceNameForCoach(voiceId, true);
            return new[]
            {
                primary, "ar-eg-podcaster-7", "ar-eg-csagent-2", "ar-eg-advisor-9", voiceId,
            }.Distinct().ToList();
        }
        var malePrimary = GetLiveVoiceNameForCoach(voiceId, true);
        return new[]
        {
            malePrimary, "ar-eg-commercial-1", "ar-eg-podcaster-6", "ar-eg-podcaster-3", voiceId,
        }.Distinct().ToList();
    }

    public static string BuildEgyptianVoiceDesignStyle(string voiceId, string persona, bool isArabic)
    {
        _ = persona;
        if (!isArabic)
        {
            var voicePartEn = VoiceDesignProfilesEn.TryGetValue(voiceId, out var en) ? en : VoiceDesignProfilesEn["Puck"];
            return $"{voicePartEn}. {UnifiedBestFriendVoiceDeliveryEn} Read continuously right through punctuation until the full message ends without stopping mid-sentence.";
        }

        const string dialectCore =
            "Speak strictly in authentic, natural Egyptian Arabic — Cairo dialect (العامية المصرية القاهرية). Pronounce ج as a hard 'g' like in 'go', use natural Cairene Egyptian vowel melody, stress, and relaxed everyday intonation. Never sound like Modern Standard Arabic (Fusha), Gulf, or Levantine Arabic.";
        var voicePart = VoiceDesignProfilesAr.TryGetValue(voiceId, out var ar) ? ar : VoiceDesignProfilesAr["Puck"];
        return $"{dialectCore} Voice character: {voicePart}. {UnifiedBestFriendVoiceDeliveryAr} Glide smoothly right through punctuation until the full sentence finishes without cutting off or stopping mid-sentence. Zero robotic stiffness and zero clipping.";
    }

    public static string BuildLiveTtsSystemInstruction(string voiceId, bool isArabic)
    {
        if (!isArabic)
        {
            var vibe = voiceId == "Fenrir"
                ? "bold, confident, and energizing"
                : "warm, playful, witty, and natural like a close friend";
            return $"You are a voice narrator with a {vibe} tone. Repeat ONLY the exact text the user sends, word for word, smoothly and continuously right through punctuation until the entire message is finished, without pausing awkwardly or stopping mid-sentence. Never answer questions, never greet, and never add or change any words.";
        }

        if (voiceId == "Fenrir")
        {
            return "كرر النص الذي يرسله المستخدم بصوت مصري قاهري واثق وحماسي بالضبط كلمة بكلمة وبانسيابية متصلة، وتخطَّ علامات الترقيم والفواصل بدون أي توقف أو تقطيع حتى تكمل الكلام كله للنهاية، دون الإجابة عن أي سؤال أو إضافة أي تعليق أو ترحيب.";
        }

        return "كرر النص الذي يرسله المستخدم بصوت مصري قاهري واضح وطبيعي وودود زي صاحبك الهزار بالضبط كلمة بكلمة، بنطق مصري سليم ومتواصل بدون التوقف عند علامات الترقيم أو الفواصل حتى تكمل الجمل كلها للنهاية، دون الإجابة عن أي سؤال أو إضافة أي كلمة أو تعليق.";
    }

    public async Task<TtsResult> SynthesizeAsync(
        TtsOptions options,
        Func<byte[], Task>? onPcmChunk,
        CancellationToken ct)
    {
        var resolvedGender = options.UserGender is "male" or "female" ? options.UserGender : "unknown";
        var cleaned = PrepareTtsTextForGender(PrepareArabicTextForEgyptianSpeech(options.Text), resolvedGender);
        if (string.IsNullOrWhiteSpace(cleaned))
        {
            return new TtsResult(false, null, null, "gemini", "Puck", "Text is required for TTS.");
        }

        var requestedVoice = options.VoiceId is not null && AllVoices.Contains(options.VoiceId) ? options.VoiceId : "Puck";
        var requestedPersona = options.Persona is not null && AllPersonas.Contains(options.Persona)
            ? options.Persona
            : "funny_best_friend";

        var hasArabicText = Regex.IsMatch(cleaned, @"[\u0600-\u06FF]");
        var isArabic = string.Equals(options.Lang, "ar", StringComparison.OrdinalIgnoreCase) || hasArabicText;
        var apiKey = GeminiApiKey;

        var state = new TtsRunState(cleaned, requestedVoice, requestedPersona, isArabic);
        var stylePrompt = BuildEgyptianVoiceDesignStyle(requestedVoice, requestedPersona, isArabic);

        if (!options.PreferFastFallback && !string.IsNullOrWhiteSpace(apiKey))
        {
            if (isArabic)
            {
                var streamedOk = await TryLiveTtsAllChunksAsync(state, apiKey, onPcmChunk, ct);
                if (streamedOk && onPcmChunk is not null)
                {
                    return new TtsResult(true, null, null, "gemini_live", requestedVoice, null);
                }
                if (state.InlineData is null && !state.StreamedAnyBytes && !ct.IsCancellationRequested)
                {
                    await TryTtsModelsAsync(state, apiKey, stylePrompt, ct);
                }
            }
            else
            {
                await TryTtsModelsAsync(state, apiKey, stylePrompt, ct);
                if (state.InlineData is null && !ct.IsCancellationRequested)
                {
                    var streamedOk = await TryLiveTtsAllChunksAsync(state, apiKey, onPcmChunk, ct);
                    if (streamedOk && onPcmChunk is not null)
                    {
                        return new TtsResult(true, null, null, "gemini_live", requestedVoice, null);
                    }
                }
            }
        }

        if (ct.IsCancellationRequested)
        {
            return new TtsResult(state.StreamedAnyBytes, null, null, "gemini_live", requestedVoice, null);
        }

        if (state.InlineData is null)
        {
            try
            {
                var mp3 = await SynthesizeGoogleTtsAsync(cleaned, isArabic, ct);
                if (mp3.Length > 0)
                {
                    return new TtsResult(
                        false,
                        Convert.ToBase64String(mp3),
                        "audio/mpeg",
                        "google_tts",
                        requestedVoice,
                        null);
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or OperationCanceledException)
            {
                state.LastError = ex;
            }

            return new TtsResult(
                false,
                null,
                null,
                "gemini",
                requestedVoice,
                FormatGeminiError(
                    state.LastError,
                    isArabic ? "تعذر توليد الصوت حالياً." : "Could not synthesize speech audio right now."));
        }

        var rawBuf = Convert.FromBase64String(state.InlineData.Value.Data);
        var rawMime = (state.InlineData.Value.MimeType ?? string.Empty).ToLowerInvariant();
        var hasRiffHeader = rawBuf.Length >= 12 &&
            Encoding.ASCII.GetString(rawBuf, 0, 4) == "RIFF";

        string finalBase64;
        string finalMime;
        if (!hasRiffHeader && (rawMime.Contains("pcm") || rawMime.Contains("l16") || !rawMime.Contains("mp3")))
        {
            var rateMatch = Regex.Match(rawMime, @"rate=(\d+)");
            var sampleRate = rateMatch.Success && int.TryParse(rateMatch.Groups[1].Value, out var parsedRate) && parsedRate > 0
                ? parsedRate
                : 24000;
            finalBase64 = Convert.ToBase64String(WrapRawPcmToWav(rawBuf, sampleRate));
            finalMime = "audio/wav";
        }
        else if (hasRiffHeader)
        {
            finalBase64 = state.InlineData.Value.Data;
            finalMime = "audio/wav";
        }
        else
        {
            finalBase64 = state.InlineData.Value.Data;
            finalMime = string.IsNullOrEmpty(rawMime) ? "audio/wav" : rawMime;
        }

        return new TtsResult(false, finalBase64, finalMime, state.EngineUsed, requestedVoice, null);
    }

    private sealed class TtsRunState
    {
        public TtsRunState(string cleanedText, string requestedVoice, string requestedPersona, bool isArabic)
        {
            CleanedText = cleanedText;
            RequestedVoice = requestedVoice;
            RequestedPersona = requestedPersona;
            IsArabic = isArabic;
        }

        public string CleanedText { get; }
        public string RequestedVoice { get; }
        public string RequestedPersona { get; }
        public bool IsArabic { get; }
        public (string Data, string? MimeType)? InlineData { get; set; }
        public string EngineUsed { get; set; } = "gemini";
        public bool StreamedAnyBytes { get; set; }
        public Exception? LastError { get; set; }
    }

    private static bool IsModelInCooldown(string model)
    {
        if (!ModelCooldownUntil.TryGetValue(model, out var until)) return false;
        if (DateTimeOffset.UtcNow >= until)
        {
            ModelCooldownUntil.TryRemove(model, out _);
            return false;
        }
        return true;
    }

    private static void MarkModelCooldown(string model, Exception? error)
    {
        var msg = error?.Message ?? string.Empty;
        var lower = msg.ToLowerInvariant();
        if (msg.Contains("429") || msg.Contains("RESOURCE_EXHAUSTED") || msg.Contains("404") ||
            msg.Contains("NOT_FOUND") || lower.Contains("abort") || lower.Contains("timeout") ||
            error is TaskCanceledException)
        {
            ModelCooldownUntil[model] = DateTimeOffset.UtcNow + ModelCooldown;
        }
    }

    private async Task TryTtsModelsAsync(
        TtsRunState state,
        string apiKey,
        string stylePrompt,
        CancellationToken ct)
    {
        var voiceCandidates = GetVoiceFallbackChain(state.RequestedVoice).Take(2).ToList();
        var ttsModels = new[] { "gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts" };

        foreach (var modelName in ttsModels)
        {
            if (ct.IsCancellationRequested) break;
            if (IsModelInCooldown(modelName)) continue;

            foreach (var voiceName in voiceCandidates)
            {
                if (ct.IsCancellationRequested) break;
                try
                {
                    var voiceStyle = voiceName == state.RequestedVoice
                        ? stylePrompt
                        : BuildEgyptianVoiceDesignStyle(voiceName, state.RequestedPersona, state.IsArabic);

                    var url =
                        $"https://generativelanguage.googleapis.com/v1beta/models/{modelName}:generateContent?key={Uri.EscapeDataString(apiKey)}";
                    var body = JsonSerializer.Serialize(new
                    {
                        contents = new[]
                        {
                            new
                            {
                                role = "user",
                                parts = new[]
                                {
                                    new
                                    {
                                        text = state.CleanedText,
                                        speechMetadata = new { style = voiceStyle },
                                    },
                                },
                            },
                        },
                        generationConfig = new
                        {
                            responseModalities = new[] { "AUDIO" },
                            speechConfig = new
                            {
                                voiceConfig = new
                                {
                                    prebuiltVoiceConfig = new { voiceName },
                                },
                            },
                        },
                    });

                    using var http = _httpFactory.CreateClient();
                    http.Timeout = TimeSpan.FromSeconds(15);
                    using var content = new StringContent(body, Encoding.UTF8, "application/json");
                    using var response = await http.PostAsync(url, content, ct);
                    var respBody = await response.Content.ReadAsStringAsync(ct);

                    if (!response.IsSuccessStatusCode)
                    {
                        var err = new HttpRequestException(
                            $"{(int)response.StatusCode} {respBody}");
                        state.LastError = err;
                        MarkModelCooldown(modelName, err);
                        if ((int)response.StatusCode is 404 or 429 || respBody.Contains("NOT_FOUND") ||
                            respBody.Contains("RESOURCE_EXHAUSTED"))
                        {
                            break;
                        }
                        continue;
                    }

                    using var doc = JsonDocument.Parse(respBody);
                    var root = doc.RootElement;
                    if (root.TryGetProperty("candidates", out var candidates) &&
                        candidates.ValueKind == JsonValueKind.Array && candidates.GetArrayLength() > 0 &&
                        candidates[0].TryGetProperty("content", out var contentEl) &&
                        contentEl.TryGetProperty("parts", out var parts) &&
                        parts.ValueKind == JsonValueKind.Array && parts.GetArrayLength() > 0)
                    {
                        var firstPart = parts[0];
                        if (firstPart.TryGetProperty("inlineData", out var inlineData))
                        {
                            var data = inlineData.TryGetProperty("data", out var d) ? d.GetString() : null;
                            if (!string.IsNullOrEmpty(data))
                            {
                                var mime = inlineData.TryGetProperty("mimeType", out var m) ? m.GetString() : null;
                                state.InlineData = (data, mime);
                                state.EngineUsed = "gemini";
                                return;
                            }
                        }
                    }
                }
                catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or OperationCanceledException or JsonException or InvalidOperationException)
                {
                    if (ex is OperationCanceledException && ct.IsCancellationRequested) break;
                    state.LastError = ex;
                    MarkModelCooldown(modelName, ex);
                    var msg = ex.Message ?? string.Empty;
                    if (msg.Contains("429") || msg.Contains("RESOURCE_EXHAUSTED") ||
                        msg.Contains("404") || msg.Contains("NOT_FOUND") ||
                        ex is TaskCanceledException || msg.ToLowerInvariant().Contains("timeout"))
                    {
                        break;
                    }
                }
            }
        }
    }

    private async Task<bool> TryLiveTtsAllChunksAsync(
        TtsRunState state,
        string apiKey,
        Func<byte[], Task>? onPcmChunk,
        CancellationToken ct)
    {
        const string liveModel = "gemini-4-live";
        if (ct.IsCancellationRequested || IsModelInCooldown(liveModel))
        {
            return false;
        }

        var liveCandidates = GetLiveVoiceFallbackChain(state.RequestedVoice, state.IsArabic).Take(2).ToList();
        var systemInstruction = BuildLiveTtsSystemInstruction(state.RequestedVoice, state.IsArabic);
        var speechChunks = SplitTextForSpeechChunks(state.CleanedText, 650, 380);

        var activeVoiceIndex = 0;
        var allBufferedPcm = new List<byte[]>();

        foreach (var chunkText in speechChunks)
        {
            if (ct.IsCancellationRequested) return false;
            var chunkCompleted = false;

            while (activeVoiceIndex < liveCandidates.Count && !chunkCompleted)
            {
                var liveVoiceName = liveCandidates[activeVoiceIndex];
                var chunkParts = new List<byte[]>();
                var chunkEmittedToStream = false;

                try
                {
                    var bytes = await RunSingleLiveChunkAsync(
                        apiKey,
                        liveModel,
                        liveVoiceName,
                        systemInstruction,
                        chunkText,
                        async buf =>
                        {
                            if (onPcmChunk is not null)
                            {
                                chunkEmittedToStream = true;
                                state.StreamedAnyBytes = true;
                                await onPcmChunk(buf);
                            }
                            else
                            {
                                chunkParts.Add(buf);
                            }
                        },
                        ct);

                    if (bytes >= 400)
                    {
                        chunkCompleted = true;
                        if (onPcmChunk is null)
                        {
                            allBufferedPcm.AddRange(chunkParts);
                        }
                    }
                    else
                    {
                        throw new InvalidOperationException("Gemini Live TTS returned insufficient chunk audio");
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
                {
                    state.LastError = ex;
                    _logger.LogWarning(ex, "Gemini Live TTS chunk failed for voice {Voice}", liveVoiceName);
                    var msg = ex.Message ?? string.Empty;
                    if (msg.Contains("429") || msg.Contains("RESOURCE_EXHAUSTED"))
                    {
                        MarkModelCooldown(liveModel, ex);
                        return false;
                    }
                    if (msg.Contains("Client disconnected"))
                    {
                        return false;
                    }
                    if (chunkEmittedToStream)
                    {
                        // Already streamed part of this chunk; proceed to next sentence cleanly.
                        chunkCompleted = true;
                        break;
                    }
                    activeVoiceIndex += 1;
                }
            }

            if (!chunkCompleted && activeVoiceIndex >= liveCandidates.Count)
            {
                if (!state.StreamedAnyBytes)
                {
                    return false;
                }
                break;
            }
        }

        if (onPcmChunk is not null && state.StreamedAnyBytes)
        {
            state.EngineUsed = "gemini_live";
            return true;
        }

        if (onPcmChunk is null && allBufferedPcm.Count > 0)
        {
            var combined = ConcatBytes(allBufferedPcm);
            if (combined.Length >= 1000)
            {
                var wav = WrapRawPcmToWav(combined, 24000);
                state.InlineData = (Convert.ToBase64String(wav), "audio/wav");
                state.EngineUsed = "gemini_live";
                return true;
            }
        }

        return false;
    }

    private async Task<int> RunSingleLiveChunkAsync(
        string apiKey,
        string model,
        string voiceName,
        string systemInstruction,
        string chunkText,
        Func<byte[], Task> onPcmData,
        CancellationToken ct)
    {
        var url =
            "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=" +
            Uri.EscapeDataString(apiKey);

        using var ws = new ClientWebSocket();
        ws.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);

        using var connectCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        connectCts.CancelAfter(11000);
        await ws.ConnectAsync(new Uri(url), connectCts.Token);

        var setup = JsonSerializer.Serialize(new
        {
            setup = new
            {
                model = "models/" + model,
                generationConfig = new
                {
                    responseModalities = new[] { "AUDIO" },
                    speechConfig = new
                    {
                        voiceConfig = new
                        {
                            prebuiltVoiceConfig = new { voiceName },
                        },
                    },
                },
                systemInstruction = new
                {
                    parts = new[] { new { text = systemInstruction } },
                },
            },
        });
        await SendTextAsync(ws, setup, ct);

        var clientContent = JsonSerializer.Serialize(new
        {
            clientContent = new
            {
                turns = new[]
                {
                    new
                    {
                        role = "user",
                        parts = new[] { new { text = chunkText } },
                    },
                },
                turnComplete = true,
            },
        });

        var overallDeadline = DateTimeOffset.UtcNow.AddSeconds(42);
        var startedAt = DateTimeOffset.UtcNow;
        var receivedBytes = 0;
        var contentSent = false;
        var finished = false;
        Exception? failure = null;

        try
        {
            while (!finished)
            {
                if (ct.IsCancellationRequested)
                {
                    throw new OperationCanceledException(ct);
                }

                var now = DateTimeOffset.UtcNow;
                var remainingOverall = overallDeadline - now;
                if (remainingOverall <= TimeSpan.Zero)
                {
                    throw new TimeoutException("Gemini Live TTS max chunk duration exceeded");
                }

                TimeSpan wait;
                if (receivedBytes > 0)
                {
                    wait = TimeSpan.FromSeconds(10);
                }
                else if (!contentSent)
                {
                    wait = TimeSpan.FromSeconds(11);
                }
                else
                {
                    var firstChunkRemaining = TimeSpan.FromSeconds(11) - (now - startedAt);
                    wait = firstChunkRemaining > TimeSpan.Zero ? firstChunkRemaining : TimeSpan.FromMilliseconds(1);
                }
                if (wait > remainingOverall) wait = remainingOverall;

                using var readCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                readCts.CancelAfter(wait);

                WebSocketMessage? msg;
                try
                {
                    msg = await ReceiveMessageAsync(ws, readCts.Token);
                }
                catch (OperationCanceledException) when (!ct.IsCancellationRequested)
                {
                    if (receivedBytes > 0) break;
                    throw new TimeoutException("Gemini Live TTS inactivity timeout");
                }

                if (msg is null || msg.Value.Type == WebSocketMessageType.Close)
                {
                    if (receivedBytes > 0) break;
                    throw new InvalidOperationException("Gemini Live TTS closed with no audio");
                }

                // Gemini Live sends JSON in binary frames; decode either frame type.
                var text = Encoding.UTF8.GetString(msg.Value.Payload);
                if (string.IsNullOrWhiteSpace(text)) continue;

                JsonDocument doc;
                try
                {
                    doc = JsonDocument.Parse(text);
                }
                catch (JsonException)
                {
                    continue;
                }

                using (doc)
                {
                    var root = doc.RootElement;
                    if (root.ValueKind != JsonValueKind.Object) continue;

                    if (root.TryGetProperty("error", out var errEl))
                    {
                        var errMsg = errEl.ValueKind == JsonValueKind.Object &&
                                     errEl.TryGetProperty("message", out var mEl)
                            ? mEl.GetString()
                            : errEl.ToString();
                        throw new InvalidOperationException(errMsg ?? "Gemini Live API error");
                    }

                    if (root.TryGetProperty("setupComplete", out _) && !contentSent)
                    {
                        await SendTextAsync(ws, clientContent, ct);
                        contentSent = true;
                        continue;
                    }

                    if (root.TryGetProperty("serverContent", out var serverContent) &&
                        serverContent.ValueKind == JsonValueKind.Object)
                    {
                        if (serverContent.TryGetProperty("modelTurn", out var modelTurn) &&
                            modelTurn.TryGetProperty("parts", out var parts) &&
                            parts.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var part in parts.EnumerateArray())
                            {
                                if (part.TryGetProperty("inlineData", out var inlineData) &&
                                    inlineData.TryGetProperty("data", out var dataEl))
                                {
                                    var data = dataEl.GetString();
                                    if (string.IsNullOrEmpty(data)) continue;
                                    byte[] buf;
                                    try
                                    {
                                        buf = Convert.FromBase64String(data);
                                    }
                                    catch (FormatException)
                                    {
                                        continue;
                                    }
                                    if (buf.Length > 0)
                                    {
                                        receivedBytes += buf.Length;
                                        await onPcmData(buf);
                                    }
                                }
                            }
                        }

                        if (serverContent.TryGetProperty("turnComplete", out var tc) &&
                            tc.ValueKind == JsonValueKind.True)
                        {
                            await Task.Delay(90, ct);
                            finished = true;
                        }
                    }
                }
            }
        }
        catch (Exception ex)
        {
            failure = ex;
        }
        finally
        {
            try
            {
                if (ws.State == WebSocketState.Open)
                {
                    using var closeCts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                    await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "done", closeCts.Token);
                }
            }
            catch
            {
                // Ignore close errors.
            }
        }

        if (failure is not null)
        {
            throw failure;
        }
        return receivedBytes;
    }

    private static async Task SendTextAsync(ClientWebSocket ws, string text, CancellationToken ct)
    {
        var bytes = Encoding.UTF8.GetBytes(text);
        await ws.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, ct);
    }

    private readonly record struct WebSocketMessage(WebSocketMessageType Type, byte[] Payload);

    private static async Task<WebSocketMessage?> ReceiveMessageAsync(ClientWebSocket ws, CancellationToken ct)
    {
        var buffer = new byte[32768];
        using var ms = new MemoryStream();
        while (true)
        {
            var result = await ws.ReceiveAsync(new ArraySegment<byte>(buffer), ct);
            if (result.MessageType == WebSocketMessageType.Close)
            {
                return ms.Length > 0
                    ? new WebSocketMessage(WebSocketMessageType.Text, ms.ToArray())
                    : null;
            }
            ms.Write(buffer, 0, result.Count);
            if (result.EndOfMessage)
            {
                return new WebSocketMessage(result.MessageType, ms.ToArray());
            }
        }
    }

    private async Task<byte[]> SynthesizeGoogleTtsAsync(string cleaned, bool isArabic, CancellationToken ct)
    {
        var chunks = ChunkTextByWords(cleaned, 175);
        using var all = new MemoryStream();
        var tl = isArabic ? "ar-EG" : "en";
        foreach (var partText in chunks)
        {
            if (ct.IsCancellationRequested) break;
            var url =
                "https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=" + tl +
                "&q=" + Uri.EscapeDataString(partText);
            using var http = _httpFactory.CreateClient();
            http.Timeout = TimeSpan.FromSeconds(8);
            http.DefaultRequestHeaders.TryAddWithoutValidation(
                "User-Agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
            using var response = await http.GetAsync(url, ct);
            if (!response.IsSuccessStatusCode)
            {
                throw new HttpRequestException($"Google TTS fallback HTTP {(int)response.StatusCode}");
            }
            var bytes = await response.Content.ReadAsByteArrayAsync(ct);
            if (bytes.Length > 0)
            {
                await all.WriteAsync(bytes, ct);
            }
        }
        return all.ToArray();
    }

    private static List<string> ChunkTextByWords(string input, int maxLen)
    {
        var words = input.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        var chunks = new List<string>();
        var curr = string.Empty;
        foreach (var w in words)
        {
            var candidate = curr.Length > 0 ? curr + " " + w : w;
            if (candidate.Length <= maxLen)
            {
                curr = candidate;
            }
            else
            {
                if (curr.Length > 0) chunks.Add(curr);
                curr = w.Length > maxLen ? w[..maxLen] : w;
            }
        }
        if (curr.Length > 0) chunks.Add(curr);
        if (chunks.Count == 0)
        {
            chunks.Add(input.Length > maxLen ? input[..maxLen] : input);
        }
        return chunks;
    }

    private static string FormatGeminiError(Exception? error, string fallback)
    {
        var raw = (error?.Message ?? string.Empty).Trim();
        if (raw.StartsWith('{'))
        {
            try
            {
                using var doc = JsonDocument.Parse(raw);
                var root = doc.RootElement;
                string? nested = null;
                if (root.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.Object &&
                    err.TryGetProperty("message", out var msg))
                {
                    nested = msg.GetString();
                }
                else if (root.TryGetProperty("message", out var direct))
                {
                    nested = direct.GetString();
                }
                if (!string.IsNullOrWhiteSpace(nested)) return nested.Trim();
            }
            catch (JsonException)
            {
                // Keep raw message.
            }
        }
        return string.IsNullOrWhiteSpace(raw) ? fallback : raw;
    }

    public static byte[] AlignAndConditionPcm16(byte[] pcmBytes, int sampleRate = 24000)
    {
        var usableLength = pcmBytes.Length - (pcmBytes.Length % 2);
        if (usableLength <= 0) return [];

        var copy = new byte[usableLength];
        Array.Copy(pcmBytes, copy, usableLength);
        var totalSamples = usableLength / 2;
        var fadeSamples = Math.Min(totalSamples / 4, Math.Max(24, (int)Math.Round(sampleRate * 0.005)));

        if (fadeSamples > 0)
        {
            for (var i = 0; i < fadeSamples; i++)
            {
                var gain = (double)i / fadeSamples;

                var startIdx = i * 2;
                var startSample = BinaryPrimitives.ReadInt16LittleEndian(copy.AsSpan(startIdx, 2));
                var startFaded = (short)Math.Round(startSample * gain);
                BinaryPrimitives.WriteInt16LittleEndian(copy.AsSpan(startIdx, 2), startFaded);

                var tailIdx = (totalSamples - 1 - i) * 2;
                var endSample = BinaryPrimitives.ReadInt16LittleEndian(copy.AsSpan(tailIdx, 2));
                var endFaded = (short)Math.Round(endSample * gain);
                BinaryPrimitives.WriteInt16LittleEndian(copy.AsSpan(tailIdx, 2), endFaded);
            }
        }

        return copy;
    }

    public static byte[] WrapRawPcmToWav(byte[] pcmBytes, int sampleRate = 24000)
    {
        var conditioned = AlignAndConditionPcm16(pcmBytes, sampleRate);
        const int numChannels = 1;
        const int bitsPerSample = 16;
        var byteRate = sampleRate * numChannels * bitsPerSample / 8;
        const int blockAlign = numChannels * bitsPerSample / 8;

        var output = new byte[44 + conditioned.Length];
        WriteAscii(output, 0, "RIFF");
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(4, 4), (uint)(36 + conditioned.Length));
        WriteAscii(output, 8, "WAVE");
        WriteAscii(output, 12, "fmt ");
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(16, 4), 16);
        BinaryPrimitives.WriteUInt16LittleEndian(output.AsSpan(20, 2), 1);
        BinaryPrimitives.WriteUInt16LittleEndian(output.AsSpan(22, 2), numChannels);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(24, 4), (uint)sampleRate);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(28, 4), (uint)byteRate);
        BinaryPrimitives.WriteUInt16LittleEndian(output.AsSpan(32, 2), blockAlign);
        BinaryPrimitives.WriteUInt16LittleEndian(output.AsSpan(34, 2), bitsPerSample);
        WriteAscii(output, 36, "data");
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(40, 4), (uint)conditioned.Length);
        Array.Copy(conditioned, 0, output, 44, conditioned.Length);
        return output;
    }

    private static void WriteAscii(byte[] target, int offset, string text)
    {
        Encoding.ASCII.GetBytes(text, target.AsSpan(offset, text.Length));
    }

    private static byte[] ConcatBytes(List<byte[]> parts)
    {
        var total = parts.Sum(p => p.Length);
        var result = new byte[total];
        var offset = 0;
        foreach (var part in parts)
        {
            Array.Copy(part, 0, result, offset, part.Length);
            offset += part.Length;
        }
        return result;
    }

    public static List<string> SplitTextForSpeechChunks(string text, int maxChars = 650, int firstChunkMaxChars = 380)
    {
        var cleaned = Regex.Replace(text, @"\s+", " ").Trim();
        if (string.IsNullOrEmpty(cleaned)) return [];
        if (cleaned.Length <= firstChunkMaxChars) return [cleaned];

        var chunks = new List<string>();
        var remaining = cleaned;
        while (remaining.Length > 0)
        {
            var limit = chunks.Count == 0 ? firstChunkMaxChars : maxChars;
            if (remaining.Length <= limit)
            {
                chunks.Add(remaining);
                break;
            }

            var windowSlice = remaining[..limit];
            var splitIdx = -1;

            for (var i = windowSlice.Length - 1; i >= (int)Math.Floor(limit * 0.3); i--)
            {
                var ch = windowSlice[i];
                if (ch is '.' or '!' or '؟' or '\n')
                {
                    splitIdx = i + 1;
                    break;
                }
            }

            if (splitIdx == -1)
            {
                for (var i = windowSlice.Length - 1; i >= (int)Math.Floor(limit * 0.35); i--)
                {
                    var ch = windowSlice[i];
                    if (ch is '،' or ',' or '؛' or ';')
                    {
                        splitIdx = i + 1;
                        break;
                    }
                }
            }

            if (splitIdx == -1)
            {
                var lastSpace = windowSlice.LastIndexOf(' ');
                splitIdx = lastSpace > (int)Math.Floor(limit * 0.35) ? lastSpace : limit;
            }

            var piece = remaining[..splitIdx].Trim();
            if (piece.Length > 0) chunks.Add(piece);
            remaining = remaining[splitIdx..].Trim();
        }

        return chunks;
    }

    // ---------------------------------------------------------------------
    // Egyptian text preparation (port of web/src/utils/egyptianTts.ts)
    // ---------------------------------------------------------------------

    private static readonly (string Pattern, string Replacement)[] MsaToEgyptianPhrases =
    [
        ("أهلاً بكم", "أهلاً بيكم"),
        ("اهلا بكم", "أهلاً بيكم"),
        ("أهلاً بك", "أهلاً بيك"),
        ("اهلا بك", "أهلاً بيك"),
        ("مرحباً بك", "أهلاً بيك"),
        ("مرحبا بك", "أهلاً بيك"),
        ("كيف حالك", "إزيك عامل إيه"),
        ("شكراً جزيلاً", "شكراً أوي"),
        ("شكراً لك", "شكراً ليك"),
        ("شكرا لك", "شكراً ليك"),
        ("هيا بنا", "يلا بينا"),
        ("لا يوجد", "مفيش"),
        ("لا تقلق", "ما تقلقش"),
        ("ليس لديك", "معندكش"),
        ("لديك", "عندك"),
        ("يجب عليك", "لازم"),
        ("عليك أن", "لازم"),
        ("عليك ان", "لازم"),
        ("ينبغي", "لازم"),
        ("أريد أن", "عايز"),
        ("اريد ان", "عايز"),
        ("سأساعدك", "هساعدك"),
        ("يمكنك", "تقدر"),
        ("بإمكانك", "تقدر"),
        ("تستطيع", "تقدر"),
        ("أستطيع", "أقدر"),
        ("نستطيع", "نقدر"),
        ("بالتأكيد", "أكيد"),
        ("بالطبع", "طبعاً"),
        ("حسناً", "تمام"),
        ("حسنا", "تمام"),
        ("الآن", "دلوقتي"),
        ("الان", "دلوقتي"),
        ("جيد جداً", "كويس أوي"),
        ("جيد جدا", "كويس أوي"),
        ("جداً", "أوي"),
        ("جدا", "أوي"),
        ("كثيراً", "كتير"),
        ("كثيرا", "كتير"),
        ("قليلاً", "شوية"),
        ("قليلا", "شوية"),
        ("معاً", "سوا"),
        ("معا", "سوا"),
        ("أيضاً", "كمان"),
        ("ايضا", "كمان"),
        ("فقط", "بس"),
        ("ولكن", "بس"),
        ("لأن", "عشان"),
        ("من أجل", "عشان"),
        ("عندما", "لما"),
        ("لماذا", "ليه"),
        ("ماذا", "إيه"),
        ("كيف", "إزاي"),
        ("أين", "فين"),
        ("غداً", "بكرة"),
        ("أمس", "امبارح"),
        ("اليوم", "النهاردة"),
        ("نحن", "إحنا"),
        ("هذا", "ده"),
        ("هذه", "دي"),
        ("هؤلاء", "دول"),
        ("الذي", "اللي"),
        ("التي", "اللي"),
        ("الذين", "اللي"),
        ("إليك", "ليك"),
        ("أنت رائع", "انت هايل"),
        ("عزيزي", "يا صاحبي"),
        ("عزيزتي", "يا صاحبتي"),
    ];

    private const string ArabicBoundaryPrefix = @"(^|[\s،.!؟:؛()\[\]«»""'\-])";
    private const string ArabicBoundarySuffix = @"(?=$|[\s،.!؟:؛()\[\]«»""'\-])";

    private static readonly Regex WhitespaceRunRegex = new(@"\s{2,}", RegexOptions.Compiled);

    private static bool IsExtendedPictographic(int cp) =>
        (cp >= 0x1F000 && cp <= 0x1FAFF) ||
        (cp >= 0x2600 && cp <= 0x27BF) ||
        (cp >= 0x2300 && cp <= 0x23FF) ||
        (cp >= 0x2B00 && cp <= 0x2BFF) ||
        cp is 0x00A9 or 0x00AE or 0x203C or 0x2049 or 0x2122 or 0x2139 or 0x3030 or 0x303D or 0x3297 or 0x3299;

    public static string RemoveEmoji(string input)
    {
        var sb = new StringBuilder(input.Length);
        foreach (var rune in input.EnumerateRunes())
        {
            var v = rune.Value;
            if (v == 0xFE0F || v == 0x200D || IsExtendedPictographic(v)) continue;
            sb.Append(rune.ToString());
        }
        return sb.ToString();
    }

    public static string PrepareArabicTextForEgyptianSpeech(string rawText)
    {
        var outText = RemoveEmoji(rawText).Trim();
        outText = Regex.Replace(outText, @"\*\*|__|###?|```|`", string.Empty);
        outText = Regex.Replace(outText, @"(^|\s)(\d+)\.(?=\s)", "$1$2 ");
        outText = Regex.Replace(outText, @"\.\.\.|…", " ");
        outText = Regex.Replace(outText, @"[•·|—–()\[\]{}«»""؛;:،]", " ");
        outText = Regex.Replace(outText, @"(?<!\d),(?!\d)", " ");
        outText = Regex.Replace(outText, @"([!؟?.])\s*[!؟?.]+", "$1");
        outText = WhitespaceRunRegex.Replace(outText, " ").Trim();

        if (!Regex.IsMatch(outText, @"[\u0600-\u06FF]"))
        {
            return outText;
        }

        outText = Regex.Replace(outText, @"\bMA3AK\b", "معاك", RegexOptions.IgnoreCase);
        outText = Regex.Replace(outText, @"([\u0600-\u06FF])\s*/\s*([\u0600-\u06FF])", "$1 أو $2");
        outText = Regex.Replace(outText, @"(\d+)\s*%", "$1 في المية");

        foreach (var (pattern, replacement) in MsaToEgyptianPhrases)
        {
            var regex = new Regex(
                ArabicBoundaryPrefix + Regex.Escape(pattern) + ArabicBoundarySuffix);
            outText = regex.Replace(outText, "$1" + replacement);
        }

        outText = Regex.Replace(outText, @"[،؛;:]", " ");
        outText = Regex.Replace(outText, @"\s+([.!؟])", "$1");
        outText = Regex.Replace(outText, @"([.!؟])\s*([.!؟])+", "$1");
        outText = WhitespaceRunRegex.Replace(outText, " ").Trim();
        return outText;
    }

    // ---------------------------------------------------------------------
    // Gender conditioning (port of prepareTtsTextForGender in nameTitleModel.ts)
    // ---------------------------------------------------------------------

    private static readonly string[] SecondPersonKafWords =
    [
        "ازيك", "إزيك", "معاك", "ليك", "عليك", "بيك", "فيك", "منك", "عنك", "عندك",
        "قدامك", "وراك", "حواليك", "تحتك", "فوقك", "جنبك", "بينك", "ايدك", "إيدك", "نفسك",
        "روحك", "عمرك", "يومك", "حضرتك", "عادتك", "مهمتك", "خطوتك", "سلسلتك", "هدفك", "تركيزك",
        "وقتك", "دماغك", "صحتك", "مجهودك", "انجازك", "إنجازك", "حياتك", "راحتك", "طاقتك", "اخبارك",
        "أخبارك", "ظروفك", "شغلك", "بيتك", "كلامك", "سؤالك", "ردك", "طلبك", "قرارك", "اختيارك",
        "مكانك", "بالك", "قلبك", "عقلك", "جسمك", "نومك", "اكلك", "أكلك", "شربك", "تمرينك",
        "مذاكرتك", "قرايتك", "صيامك", "صلاتك", "مزاجك", "رغبتك", "تعبك", "فرحتك", "نجاحك", "تقدمك",
        "مستواك", "اسمك", "دلعك", "صاحبك", "زميلك", "مدربك", "اهلك", "أهلك", "اولادك", "أولادك",
        "صحابك", "عشانك", "علشانك", "بسببك", "بدالك", "غيرك", "هساعدك", "اساعدك", "أساعدك", "هفكرك",
        "هشجعك", "هقولك", "هاقولك", "اقولك", "أقولك", "بقولك", "عاجبك", "عجبك", "يهمك", "يلزمك",
        "ينفعك", "يفيدك", "يريحك", "يطمنك", "يسعدك", "يخليك", "يوفقك", "يديك", "يحفظك", "نفسيتك",
        "تجربتك", "حالتك", "مشكلتك", "خطتك", "طريقتك", "قدرتك", "نيتك", "بدايتك", "نهايتك", "فكرتك",
        "نظرتك", "قعدتك", "صحيتك", "نومتك", "شغلتك", "سعادتك", "سيادتك", "فخامتك", "قداستك", "فضيلتك",
    ];

    public static string PrepareTtsTextForGender(string text, string? gender)
    {
        if (string.IsNullOrEmpty(text)) return text;

        var outText = RemoveEmoji(text);
        outText = Regex.Replace(outText, @"[ \t]{2,}", " ");
        outText = Regex.Replace(outText, @"\s+\n", "\n");
        outText = outText.Trim();

        if (gender is not ("male" or "female") || !Regex.IsMatch(outText, @"[\u0600-\u06FF]"))
        {
            return outText;
        }

        var endVowel = gender == "female" ? "\u0650" : "\u064E";
        const string boundaryAfter = @"(?=$|[\s،.!؟:؛()\[\]«»""'\-])";
        const string boundaryBefore = @"(^|[\s،.!؟:؛()\[\]«»""'\-])";

        var kafWordsPattern = string.Join("|", SecondPersonKafWords.Select(Regex.Escape));
        var exactKafRe = new Regex(
            boundaryBefore + @"([وف]?)(" + kafWordsPattern + @")([\u064E\u0650])?" + boundaryAfter);
        outText = exactKafRe.Replace(outText, "$1$2$3" + endVowel);

        var possessiveRe = new Regex(
            boundaryBefore + @"([\u0621-\u064A]{2,}[^ي]تك)([\u064E\u0650])?" + boundaryAfter);
        outText = possessiveRe.Replace(outText, m =>
        {
            if (m.Groups.Count < 5) return m.Value;
            var prefix = m.Groups[1].Value;
            var word = m.Groups[2].Value;
            if (Regex.IsMatch(word, @"(?:ستيك|تيك|تك)$") &&
                Regex.IsMatch(word, @"(?:بلاست|اتومات|تكت|رومانت|ستيك|اوتومات)"))
            {
                return m.Value;
            }
            return prefix + word + endVowel;
        });

        if (gender == "female")
        {
            outText = Regex.Replace(outText,
                boundaryBefore + @"([وف]?)(?:إنت|انت|أنت)[\u064E\u0650]?" + boundaryAfter,
                "$1$2إنتِ");
            outText = Regex.Replace(outText,
                boundaryBefore + @"([وف]?)كنت[\u064E\u0650]?" + boundaryAfter,
                "$1$2كنتِ");
            outText = Regex.Replace(outText, boundaryBefore + "شغالة" + boundaryAfter, "$1شغّالة");
            outText = Regex.Replace(outText, boundaryBefore + "حابة" + boundaryAfter, "$1حابّة");
            outText = Regex.Replace(outText, boundaryBefore + "تحبي" + boundaryAfter, "$1تحبّي");
        }
        else
        {
            outText = Regex.Replace(outText,
                boundaryBefore + @"([وف]?)(?:إنت|انت|أنت)[\u064E\u0650]?" + boundaryAfter,
                "$1$2إنتَ");
            outText = Regex.Replace(outText,
                boundaryBefore + @"([وف]?)كنت[\u064E\u0650]?" + boundaryAfter,
                "$1$2كنتَ");
            outText = Regex.Replace(outText, boundaryBefore + "شغال" + boundaryAfter, "$1شغّال");
            outText = Regex.Replace(outText, boundaryBefore + "حابب?" + boundaryAfter, "$1حابّ");
            outText = Regex.Replace(outText, boundaryBefore + "تحب" + boundaryAfter, "$1تحبّ");
        }

        return outText;
    }
}
