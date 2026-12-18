import {
  DailyReflection,
  Language,
  WeeklySentimentAnalysis,
  WeeklySentimentDay,
} from "../types";

export function toReflectionDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

export function createInitialReflections(): DailyReflection[] {
  const daysAgo = (n: number) => {
    const d = new Date();
    d.setHours(22, 15, 0, 0);
    d.setDate(d.getDate() - n);
    return toReflectionDateKey(d);
  };

  return [
    {
      id: "ref-init-1",
      dateKey: daysAgo(1),
      timestamp: "10:25 م · 10:25 PM",
      content:
        "كان المساء أهدأ من أول الأسبوع، شربت شاي أعشاب بدلاً من القهوة ونمت براحة أكبر.",
      bedtimeMood: 8,
      sentimentScore: 82,
    },
    {
      id: "ref-init-2",
      dateKey: daysAgo(2),
      timestamp: "10:40 م · 10:40 PM",
      content:
        "حسيت بضغط بسيط بعد الشغل لكن تمرين التنفس فرق معايا جداً قبل النوم.",
      bedtimeMood: 7,
      sentimentScore: 73,
    },
    {
      id: "ref-init-3",
      dateKey: daysAgo(4),
      timestamp: "11:05 م · 11:05 PM",
      content:
        "يوم متعب شوية والرغبة كانت عالية في وقت متأخر، بس قدرت أتماسك وما أستسلمش.",
      bedtimeMood: 5,
      sentimentScore: 56,
    },
    {
      id: "ref-init-4",
      dateKey: daysAgo(6),
      timestamp: "10:50 م · 10:50 PM",
      content:
        "بداية أسبوع متوترة قليلاً، محتاج ألتزم أكثر بروتين القراءة والبعد عن التوتر بالليل.",
      bedtimeMood: 5,
      sentimentScore: 51,
    },
  ];
}

const POSITIVE_MARKERS = [
  "هادئ",
  "هدوء",
  "راحة",
  "ممتن",
  "أفضل",
  "سعيد",
  "نجحت",
  "تجاوزت",
  "ثقة",
  "إيجابي",
  "فخور",
  "فرق",
  "نمت",
  "calm",
  "peace",
  "grateful",
  "better",
  "proud",
  "steady",
  "rested",
  "relief",
  "good",
  "clear",
  "confident",
  "relaxed",
];

const STRAIN_MARKERS = [
  "توتر",
  "متوتر",
  "متعب",
  "ضغط",
  "قلق",
  "رغبة",
  "صعب",
  "تعب",
  "حزن",
  "إرهاق",
  "stress",
  "tired",
  "anxious",
  "craving",
  "hard",
  "exhausted",
  "overwhelmed",
  "urge",
  "worried",
  "rough",
];

export function scoreReflectionLocally(
  content: string,
  bedtimeMood: number
): number {
  const lower = content.toLowerCase();
  let score = bedtimeMood * 8 + 12; // mood 5 -> 52, mood 8 -> 76

  for (const word of POSITIVE_MARKERS) {
    if (lower.includes(word)) score += 4;
  }
  for (const word of STRAIN_MARKERS) {
    if (lower.includes(word)) score -= 4;
  }

  return Math.max(18, Math.min(96, Math.round(score)));
}

function getMoodLabelForScore(score: number, lang: Language): string {
  if (lang === "ar") {
    if (score >= 78) return "هدوء وإيجابية";
    if (score >= 62) return "توازن مستقر";
    if (score >= 46) return "تحدٍّ وتأقلم";
    return "إجهاد مسائي";
  }
  if (score >= 78) return "Calm & Positive";
  if (score >= 62) return "Steady Balance";
  if (score >= 46) return "Reflective Effort";
  return "Evening Strain";
}

export function buildLocalWeeklySentiment(
  reflections: DailyReflection[],
  lang: Language,
  aiOverrides?: {
    trendDirection?: string;
    headline?: string;
    summaryParagraph?: string;
    themes?: string[];
    coachNote?: string;
    dailyScores?: Array<{
      dateKey: string;
      sentimentScore: number;
      moodLabel: string;
    }>;
  }
): WeeklySentimentAnalysis {
  const isAr = lang === "ar";
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const byDate = new Map<string, DailyReflection>();
  for (const r of reflections) {
    if (!byDate.has(r.dateKey)) {
      byDate.set(r.dateKey, r);
    }
  }

  const aiScoreMap = new Map<
    string,
    { sentimentScore: number; moodLabel: string }
  >();
  if (aiOverrides?.dailyScores) {
    for (const item of aiOverrides.dailyScores) {
      aiScoreMap.set(item.dateKey, {
        sentimentScore: Math.max(10, Math.min(100, Math.round(item.sentimentScore))),
        moodLabel: item.moodLabel,
      });
    }
  }

  const shortFmt = new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", {
    weekday: "short",
  });

  const dailyScores: WeeklySentimentDay[] = [];
  let lastKnownScore = 60;

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toReflectionDateKey(d);
    const entry = byDate.get(key);
    const aiPoint = aiScoreMap.get(key);

    if (entry) {
      const score =
        aiPoint?.sentimentScore ??
        entry.sentimentScore ??
        scoreReflectionLocally(entry.content, entry.bedtimeMood);
      lastKnownScore = score;
      dailyScores.push({
        dateKey: key,
        dayLabel:
          offset === 0 ? (isAr ? "الليلة" : "Tonight") : shortFmt.format(d),
        sentimentScore: score,
        moodLabel: aiPoint?.moodLabel ?? getMoodLabelForScore(score, lang),
        hasEntry: true,
        snippet:
          entry.content.length > 72
            ? `${entry.content.slice(0, 72)}…`
            : entry.content,
      });
    } else {
      dailyScores.push({
        dateKey: key,
        dayLabel:
          offset === 0 ? (isAr ? "الليلة" : "Tonight") : shortFmt.format(d),
        sentimentScore: lastKnownScore,
        moodLabel: isAr ? "تقدير متواصل" : "Carryover",
        hasEntry: false,
      });
    }
  }

  const entriesInWindow = dailyScores.filter((d) => d.hasEntry);
  const firstScore = entriesInWindow[0]?.sentimentScore ?? 60;
  const lastScore =
    entriesInWindow[entriesInWindow.length - 1]?.sentimentScore ?? 60;
  const delta = lastScore - firstScore;
  const avgScore =
    entriesInWindow.length > 0
      ? Math.round(
          entriesInWindow.reduce((sum, d) => sum + d.sentimentScore, 0) /
            entriesInWindow.length
        )
      : 60;

  const computedDirection: WeeklySentimentAnalysis["trendDirection"] =
    delta >= 8 ? "upward" : delta <= -6 ? "recovering" : "steady";

  const trendDirection: WeeklySentimentAnalysis["trendDirection"] =
    aiOverrides?.trendDirection === "upward" ||
    aiOverrides?.trendDirection === "steady" ||
    aiOverrides?.trendDirection === "recovering"
      ? aiOverrides.trendDirection
      : computedDirection;

  const defaultHeadline = isAr
    ? trendDirection === "upward"
      ? "تحسن واضح في هدوء المساء هذا الأسبوع"
      : trendDirection === "recovering"
      ? "مسار تعافٍ مرن رغم ضغوط المساء"
      : "توازن عاطفي مستقر قبل النوم"
    : trendDirection === "upward"
    ? "Rising evening calm across your week"
    : trendDirection === "recovering"
    ? "Resilient recovery through evening strain"
    : "Steady bedtime emotional balance";

  const defaultSummary = isAr
    ? entriesInWindow.length === 0
      ? "ابدأ بكتابة أول تأمل قبل النوم الليلة ليقوم المدرب الذكي برسم منحنى المشاعر الأسبوعي لك."
      : `سجّلت ${entriesInWindow.length} تأملات ليلية هذا الأسبوع بمتوسط صفاء مشاعر ${avgScore}%، ${
          delta >= 5
            ? `مع صعود تدريجي بمقدار +${delta}% يعكس تحسن قدرتك على تهدئة التوتر المسائي.`
            : "مع استمرار قدرتك على ملاحظة مشاعرك وتخفيف اندفاع الرغبات قبل النوم."
        }`
    : entriesInWindow.length === 0
    ? "Write your first before-bed reflection tonight so the AI Coach can map your weekly sentiment trend."
    : `Across ${entriesInWindow.length} bedtime reflections this week, your emotional clarity averaged ${avgScore}%, ${
        delta >= 5
          ? `climbing +${delta} points as your evening wind-down habits strengthened.`
          : "showing consistent self-awareness as you navigate evening triggers before sleep."
      }`;

  const defaultThemes = isAr
    ? ["هدوء المساء", "مقاومة الرغبة", "روتين النوم"]
    : ["Evening Calm", "Urge Resilience", "Wind-Down Routine"];

  const defaultCoachNote = isAr
    ? "دقيقتان من تدوين ما تشعر به قبل النوم تفرّغان ذهنك من ضغط اليوم وتهيّئان صباحاً أكثر ثباتاً."
    : "Two quiet minutes of bedtime reflection offload the day's tension and set up a calmer tomorrow.";

  return {
    trendDirection,
    headline: aiOverrides?.headline || defaultHeadline,
    summaryParagraph: aiOverrides?.summaryParagraph || defaultSummary,
    themes:
      aiOverrides?.themes && aiOverrides.themes.length > 0
        ? aiOverrides.themes
        : defaultThemes,
    coachNote: aiOverrides?.coachNote || defaultCoachNote,
    dailyScores,
    aiGenerated: Boolean(aiOverrides?.headline),
  };
}
