using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Ma3ak.Web.Services;

/// <summary>
/// Port of cleanHabitDisplayName / normalizeHabitPhrase / isProperNounHabitName
/// from web/src/utils/habitDuplicateModel.ts so the .NET endpoint agrees with server.ts.
/// </summary>
public static class HabitNameText
{
    private static readonly Regex BrandWordRegex = new(
        @"^(?:[A-Z][a-z]+[A-Z][A-Za-z0-9]*|[a-z][A-Z][A-Za-z0-9]*|[A-Z]{2,}[A-Za-z0-9]*)$");

    private static readonly HashSet<string> KnownProperNounBrands = new(StringComparer.OrdinalIgnoreCase)
    {
        "tiktok", "tik tok", "instagram", "facebook", "youtube", "netflix", "spotify", "whatsapp",
        "snapchat", "discord", "notion", "duolingo", "chatgpt", "reddit", "telegram", "twitter",
        "linkedin", "steam", "playstation", "xbox", "pubg", "fortnite", "valorant", "strava",
        "fitbit", "zoom", "slack", "github",
    };

    private static readonly string[] QuitPhrases =
    [
        "توقف عن", "التوقف عن", "اقلاع عن", "امتناع عن", "ابتعاد عن", "الابتعاد عن", "من غير",
        "لا لل", "لا ل", "give up", "giving up", "cut out", "cutting out", "no more", "free from",
        "free of", "quit", "quitting", "stop", "stopping", "avoid", "avoiding", "without", "no",
        "اقلاع", "ترك", "بطل", "تبطيل", "وقف", "اوقف", "توقف", "امتناع", "ابتعاد", "تجنب", "منع",
        "عدم", "بدون", "بغير", "بلا", "بلاش", "مفيش", "مافيش", "مش", "لا",
    ];

    private static readonly string[] ReducePhrases =
    [
        "تقليل من", "تخفيف من", "حد من", "cut down on", "cut down", "cutting down", "cut back on",
        "cut back", "cutting back", "تقليل", "تخفيف", "انقاص", "نقص", "اقل", "reduce", "reducing",
        "limit", "limiting", "less", "moderate", "moderating",
    ];

    private static readonly string[] BuildPhrases =
    [
        "الالتزام ب", "التزام ب", "مواظبه علي", "مداومه علي", "استمرار علي", "الاستمرار علي",
        "commit to", "habit of", "ممارسه", "التزام", "مواظبه", "مداومه", "استمرار", "عاده", "تحدي",
        "بناء", "practice", "practicing", "doing", "do", "build", "building", "maintain",
        "maintaining", "keep", "keeping", "habit", "challenge",
    ];

    private static readonly string[] FrequencyPhrases =
    [
        "بشكل يومي", "يوم بعد يوم", "كل يوم", "كل اسبوع", "كل شهر", "every day", "each day",
        "every week", "every month", "يوميا", "يومي", "يوميه", "اسبوعيا", "اسبوعي", "اسبوعيه",
        "شهريا", "دايما", "دائما", "daily", "everyday", "weekly", "monthly", "always",
    ];

    private static readonly HashSet<string> FillerWords = new()
    {
        "كبير", "كبيره", "صغير", "صغيره", "جدا", "جداً", "كتير", "شوية", "كويس", "بارد", "ساخن",
        "big", "large", "small", "very", "lot", "cold", "hot", "much", "little",
    };

    private static bool IsPunctuationOrSymbol(Rune rune)
    {
        var category = Rune.GetUnicodeCategory(rune);
        return category is UnicodeCategory.ConnectorPunctuation
            or UnicodeCategory.DashPunctuation
            or UnicodeCategory.OpenPunctuation
            or UnicodeCategory.ClosePunctuation
            or UnicodeCategory.InitialQuotePunctuation
            or UnicodeCategory.FinalQuotePunctuation
            or UnicodeCategory.OtherPunctuation
            or UnicodeCategory.MathSymbol
            or UnicodeCategory.CurrencySymbol
            or UnicodeCategory.ModifierSymbol
            or UnicodeCategory.OtherSymbol;
    }

    private static bool IsDiacriticOrTatweel(int cp) =>
        cp == 0x0640 ||
        (cp >= 0x0610 && cp <= 0x061A) ||
        (cp >= 0x064B && cp <= 0x065F) ||
        cp == 0x0670 ||
        (cp >= 0x06D6 && cp <= 0x06ED);

    /// <summary>Strips stray punctuation/symbols (including emoji) and extra spaces.</summary>
    public static string CleanHabitDisplayName(string raw)
    {
        if (string.IsNullOrEmpty(raw)) return string.Empty;

        var runes = raw.EnumerateRunes().ToList();

        // Trim whitespace, punctuation and symbols (incl. astral emoji) from both ends.
        var start = 0;
        var end = runes.Count;
        while (start < end && (Rune.IsWhiteSpace(runes[start]) || IsPunctuationOrSymbol(runes[start])))
        {
            start++;
        }
        while (end > start && (Rune.IsWhiteSpace(runes[end - 1]) || IsPunctuationOrSymbol(runes[end - 1])))
        {
            end--;
        }
        if (end <= start) return string.Empty;

        var sb = new StringBuilder();
        var pendingSpace = false;
        for (var i = start; i < end; i++)
        {
            var rune = runes[i];
            if (Rune.IsWhiteSpace(rune))
            {
                if (sb.Length > 0) pendingSpace = true;
                continue;
            }
            if (pendingSpace)
            {
                sb.Append(' ');
                pendingSpace = false;
            }
            sb.Append(rune.ToString());
        }
        return sb.ToString().Trim();
    }

    private static string NormalizeDigits(string input)
    {
        var sb = new StringBuilder(input.Length);
        foreach (var ch in input)
        {
            if (ch >= '\u0660' && ch <= '\u0669') sb.Append((char)('0' + (ch - '\u0660')));
            else if (ch >= '\u06F0' && ch <= '\u06F9') sb.Append((char)('0' + (ch - '\u06F0')));
            else sb.Append(ch);
        }
        return sb.ToString();
    }

    private static string RemovePunctuationAndSymbols(string input, string replacement)
    {
        var sb = new StringBuilder(input.Length);
        foreach (var rune in input.EnumerateRunes())
        {
            if (IsPunctuationOrSymbol(rune)) sb.Append(replacement);
            else sb.Append(rune.ToString());
        }
        return sb.ToString();
    }

    private static string RemoveDiacriticsAndTatweel(string input)
    {
        var sb = new StringBuilder(input.Length);
        foreach (var rune in input.EnumerateRunes())
        {
            if (!IsDiacriticOrTatweel(rune.Value)) sb.Append(rune.ToString());
        }
        return sb.ToString();
    }

    private static string CollapseRepeatedChars(string text)
    {
        var outText = Regex.Replace(text, "ا{2,}", "ا");
        outText = Regex.Replace(outText, @"([^\s\d])\1{2,}", "$1");
        return outText;
    }

    private static string FoldOrthographicArabic(string text)
    {
        var sb = new StringBuilder(text.Length);
        foreach (var ch in text)
        {
            sb.Append(ch switch
            {
                'أ' or 'إ' or 'آ' or 'ٱ' => 'ا',
                'ؤ' => 'و',
                'ئ' => 'ي',
                'ى' => 'ي',
                'ة' => 'ه',
                'گ' => 'ك',
                'ڤ' => 'ف',
                'پ' => 'ب',
                _ => ch,
            });
        }
        return sb.ToString();
    }

    public static string NormalizeHabitTokenForMatching(string rawToken)
    {
        if (string.IsNullOrEmpty(rawToken)) return string.Empty;

        var token = rawToken.Normalize(NormalizationForm.FormKC).ToLowerInvariant();
        token = NormalizeDigits(token);
        token = RemoveDiacriticsAndTatweel(token);
        token = RemovePunctuationAndSymbols(token, string.Empty).Trim();
        if (token.Length == 0) return string.Empty;

        var hasArabic = token.Any(c => c >= '\u0600' && c <= '\u06FF');
        if (!hasArabic)
        {
            return Regex.Replace(token, @"([a-z])\1{2,}", "$1");
        }

        token = CollapseRepeatedChars(token);
        if (token.StartsWith("بال", StringComparison.Ordinal) && token.Length - 3 >= 3)
        {
            token = token[3..];
        }
        else if ((token.StartsWith("ال", StringComparison.Ordinal) ||
                  token.StartsWith("ٱل", StringComparison.Ordinal)) && token.Length - 2 >= 3)
        {
            token = token[2..];
        }

        token = FoldOrthographicArabic(token);
        token = CollapseRepeatedChars(token);
        return token;
    }

    public static string NormalizeHabitPhrase(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;

        var preExpanded = Regex.Replace(
            raw,
            @"([a-zA-Z0-9\u0600-\u06FF]+)-(free)\b",
            "$1 $2",
            RegexOptions.IgnoreCase);
        preExpanded = Regex.Replace(preExpanded, @"\bبـ\s*", "ب ");

        var lowered = NormalizeDigits(preExpanded.Normalize(NormalizationForm.FormKC)).ToLowerInvariant();
        lowered = RemoveDiacriticsAndTatweel(lowered);
        lowered = RemovePunctuationAndSymbols(lowered, " ").Trim();

        var words = lowered.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .Select(NormalizeHabitTokenForMatching)
            .Where(w => w.Length > 0)
            .ToList();
        return string.Join(' ', words);
    }

    private static List<string> RemoveFrequencyWords(List<string> tokens)
    {
        var output = new List<string>(tokens);
        foreach (var phrase in FrequencyPhrases)
        {
            var phraseWords = phrase.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (phraseWords.Length == 1)
            {
                output.RemoveAll(t => t == phraseWords[0]);
                continue;
            }
            for (var i = 0; i <= output.Count - phraseWords.Length;)
            {
                var match = true;
                for (var j = 0; j < phraseWords.Length; j++)
                {
                    if (output[i + j] != phraseWords[j])
                    {
                        match = false;
                        break;
                    }
                }
                if (match)
                {
                    output.RemoveRange(i, phraseWords.Length);
                }
                else
                {
                    i++;
                }
            }
        }
        return output;
    }

    private static List<string> RemoveFillerWords(List<string> tokens) =>
        tokens.Where(t => !FillerWords.Contains(t)).ToList();

    private static (List<string> Remaining, string? Matched, int PhraseWordCount) StripLeadingPhrases(
        List<string> tokens,
        string[] phrases)
    {
        var padded = string.Join(' ', tokens);
        foreach (var phrase in phrases)
        {
            if (padded == phrase || padded.StartsWith(phrase + " ", StringComparison.Ordinal))
            {
                var phraseLen = phrase.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;
                return (tokens.Skip(phraseLen).ToList(), phrase, phraseLen);
            }
        }
        return (tokens, null, 0);
    }

    private static (List<string> Remaining, bool Matched) StripTrailingFreeSuffix(List<string> tokens)
    {
        if (tokens.Count >= 2 && tokens[^1] == "free")
        {
            return (tokens.Take(tokens.Count - 1).ToList(), true);
        }
        return (tokens, false);
    }

    private static (bool HasReduce, bool HasQuit, bool HasBuild) DetectWrappers(string cleanedName)
    {
        var normalized = NormalizeHabitPhrase(cleanedName);
        var tokens = normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
        var hasReduce = false;
        var hasQuit = false;
        var hasBuild = false;

        tokens = RemoveFrequencyWords(tokens);
        tokens = RemoveFillerWords(tokens);

        for (var pass = 0; pass < 3; pass++)
        {
            var reduceRes = StripLeadingPhrases(tokens, ReducePhrases);
            if (reduceRes.Matched is not null)
            {
                hasReduce = true;
                tokens = reduceRes.Remaining;
                continue;
            }

            var quitRes = StripLeadingPhrases(tokens, QuitPhrases);
            if (quitRes.Matched is not null && quitRes.Remaining.Count > 0)
            {
                hasQuit = true;
                tokens = quitRes.Remaining;
                continue;
            }

            var freeRes = StripTrailingFreeSuffix(tokens);
            if (freeRes.Matched && freeRes.Remaining.Count > 0)
            {
                hasQuit = true;
                tokens = freeRes.Remaining;
                continue;
            }

            var buildRes = StripLeadingPhrases(tokens, BuildPhrases);
            if (buildRes.Matched is not null && buildRes.Remaining.Count > 0)
            {
                var actionWord = buildRes.Matched.Split(' ', StringSplitOptions.RemoveEmptyEntries)[0];
                if (actionWord != "عاده" && actionWord != "habit")
                {
                    hasBuild = true;
                }
                tokens = buildRes.Remaining;
                continue;
            }

            break;
        }

        return (hasReduce, hasQuit, hasBuild);
    }

    /// <summary>
    /// Detects standalone proper nouns / brand names that must stay untranslated.
    /// </summary>
    public static bool IsProperNounHabitName(string rawName)
    {
        var cleaned = CleanHabitDisplayName(rawName);
        if (cleaned.Length == 0) cleaned = rawName.Trim();
        if (cleaned.Length == 0) return false;
        if (cleaned.Any(c => c >= '\u0600' && c <= '\u06FF')) return false;

        var lower = Regex.Replace(cleaned.ToLowerInvariant(), @"\s+", " ").Trim();
        if (KnownProperNounBrands.Contains(lower)) return true;

        var words = cleaned.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
        if (words.Length >= 1 && words.Length <= 2 && words.All(w => BrandWordRegex.IsMatch(w)))
        {
            var (hasReduce, hasQuit, hasBuild) = DetectWrappers(cleaned);
            if (!hasQuit && !hasReduce && !hasBuild) return true;
        }

        return false;
    }
}
