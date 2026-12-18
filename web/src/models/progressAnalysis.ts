import {
  DailyReflection,
  FocusSessionRecord,
  Habit,
  HabitCategory,
  HabitProofRecord,
  Language,
  ProgressAnalysisReport,
  ProgressCategoryStat,
  ProgressHabitBreakdown,
  ProgressTrendPoint,
  TaskItem,
} from "../types";
import { ExportRangeDays, computeExportSummary } from "./exportCsv";

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatShortDateLabel(date: Date, lang: Language): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
    day: "numeric",
    month: "numeric",
  }).format(date);
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function formatFixedProgressHeadline(
  rangeDays: ExportRangeDays,
  lang: Language
): string {
  if (lang === "ar") {
    if (rangeDays === 7) {
      return "خطوات متدرجة وبداية حقيقية خلال 7 أيام";
    }
    return `خطوات متدرجة وبداية حقيقية خلال ${rangeDays} يوماً`;
  }
  return `Gradual Steps & Real Progress Over ${rangeDays} Days`;
}

function formatArabicRangePhrase(rangeDays: ExportRangeDays): string {
  return rangeDays === 7 ? "7 أيام" : `${rangeDays} يوماً`;
}

function isDateKeyInWindow(
  dateKey: string | undefined,
  cutoffKey: string,
  todayKey: string
): boolean {
  if (!dateKey) return false;
  return dateKey >= cutoffKey && dateKey <= todayKey;
}

function getHabitDayCompleted(
  habit: Habit,
  dateKey: string,
  offsetFromToday: number,
  todayKey: string
): { completed: boolean; mood: number | null; craving: number | null } {
  const ci = habit.checkIns.find((c) => {
    const k =
      c.dateKey ??
      (c.timestamp.startsWith("اليوم") || c.timestamp.startsWith("Today")
        ? todayKey
        : undefined);
    return k === dateKey;
  });

  if (ci) {
    return {
      completed: ci.outcome !== "relapsed",
      mood: ci.mood,
      craving: ci.craving,
    };
  }

  if (offsetFromToday < habit.streakDays) {
    return { completed: true, mood: null, craving: null };
  }

  if (offsetFromToday > habit.streakDays && offsetFromToday <= 89) {
    const seed = hashSeed(`${habit.id}-${dateKey}`) % 10;
    return { completed: seed <= 5, mood: null, craving: null };
  }

  return { completed: false, mood: null, craving: null };
}

function computeHabitWindowConsistency(
  habit: Habit,
  rangeDays: ExportRangeDays
): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);

  let completed = 0;
  for (let offset = rangeDays - 1; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toDateKey(d);
    const status = getHabitDayCompleted(habit, key, offset, todayKey);
    if (status.completed) completed += 1;
  }
  return Math.round((completed / rangeDays) * 100);
}

function buildDailyTrendPoints(
  habits: Habit[],
  reflections: DailyReflection[],
  rangeDays: ExportRangeDays,
  lang: Language
): ProgressTrendPoint[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);

  const reflectionMoodByDate = new Map<string, number>();
  for (const r of reflections) {
    reflectionMoodByDate.set(r.dateKey, r.bedtimeMood);
  }

  const dailyRecords: Array<{
    date: Date;
    dateKey: string;
    consistencyPercent: number;
    mood: number;
    craving: number;
  }> = [];

  for (let offset = rangeDays - 1; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toDateKey(d);

    let completedCount = 0;
    const dayMoods: number[] = [];
    const dayCravings: number[] = [];

    for (const habit of habits) {
      const status = getHabitDayCompleted(habit, key, offset, todayKey);
      if (status.completed) completedCount += 1;
      if (status.mood !== null) dayMoods.push(status.mood);
      if (status.craving !== null) dayCravings.push(status.craving);
    }

    const consistencyPercent =
      habits.length > 0 ? Math.round((completedCount / habits.length) * 100) : 0;

    const fallbackMood =
      reflectionMoodByDate.get(key) ??
      Math.max(
        4,
        Math.min(
          9.5,
          Number((5.2 + (consistencyPercent / 100) * 3.6 + (hashSeed(key) % 10) * 0.08).toFixed(1))
        )
      );

    const mood =
      dayMoods.length > 0
        ? Number(
            (dayMoods.reduce((a, b) => a + b, 0) / dayMoods.length).toFixed(1)
          )
        : fallbackMood;

    const craving =
      dayCravings.length > 0
        ? Number(
            (
              dayCravings.reduce((a, b) => a + b, 0) / dayCravings.length
            ).toFixed(1)
          )
        : Math.max(2, Math.min(8, Number((7.5 - consistencyPercent / 22).toFixed(1))));

    dailyRecords.push({
      date: d,
      dateKey: key,
      consistencyPercent,
      mood,
      craving,
    });
  }

  const bucketSize =
    rangeDays === 7 ? 1 : rangeDays === 30 ? 3 : rangeDays === 60 ? 5 : 6;

  const points: ProgressTrendPoint[] = [];
  for (let i = 0; i < dailyRecords.length; i += bucketSize) {
    const slice = dailyRecords.slice(i, i + bucketSize);
    const lastItem = slice[slice.length - 1];
    const avgConsistency = Math.round(
      slice.reduce((s, x) => s + x.consistencyPercent, 0) / slice.length
    );
    const avgMood = Number(
      (slice.reduce((s, x) => s + x.mood, 0) / slice.length).toFixed(1)
    );
    const avgCraving = Number(
      (slice.reduce((s, x) => s + x.craving, 0) / slice.length).toFixed(1)
    );

    points.push({
      dateKey: lastItem.dateKey,
      label: formatShortDateLabel(lastItem.date, lang),
      consistencyPercent: avgConsistency,
      avgMood,
      avgCraving,
    });
  }

  return points;
}

export function buildLocalProgressReport(params: {
  userName: string;
  lang: Language;
  rangeDays: ExportRangeDays;
  habits: Habit[];
  tasks: TaskItem[];
  focusHistory: FocusSessionRecord[];
  reflections: DailyReflection[];
  habitProofs: HabitProofRecord[];
}): ProgressAnalysisReport {
  const {
    userName,
    lang,
    rangeDays,
    habits,
    tasks,
    focusHistory,
    reflections,
    habitProofs,
  } = params;
  const isAr = lang === "ar";
  const exportSummary = computeExportSummary(habits, rangeDays);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);
  const cutoffDate = new Date(today);
  cutoffDate.setDate(today.getDate() - (rangeDays - 1));
  const cutoffKey = toDateKey(cutoffDate);

  const scopedFocus = focusHistory.filter((r) =>
    isDateKeyInWindow(r.dateKey, cutoffKey, todayKey)
  );
  const scopedReflections = reflections.filter((r) =>
    isDateKeyInWindow(r.dateKey, cutoffKey, todayKey)
  );

  const habitBreakdowns: ProgressHabitBreakdown[] = habits.map((h) => {
    const scopedCheckIns = h.checkIns.filter((ci) => {
      const k =
        ci.dateKey ??
        (ci.timestamp.startsWith("اليوم") || ci.timestamp.startsWith("Today")
          ? todayKey
          : todayKey);
      return isDateKeyInWindow(k, cutoffKey, todayKey);
    });

    const moods = scopedCheckIns.map((c) => c.mood);
    const cravings = scopedCheckIns.map((c) => c.craving);
    const avgMood =
      moods.length > 0
        ? Number((moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1))
        : null;
    const avgCraving =
      cravings.length > 0
        ? Number(
            (cravings.reduce((a, b) => a + b, 0) / cravings.length).toFixed(1)
          )
        : null;
    return {
      id: h.id,
      name: isAr ? h.nameAr : h.nameEn,
      type: h.type,
      category: h.category,
      streakDays: h.streakDays,
      goalDays: h.goalDays,
      goalPercent: Math.min(
        100,
        Math.round((h.streakDays / Math.max(1, h.goalDays)) * 100)
      ),
      consistencyPercent: computeHabitWindowConsistency(h, rangeDays),
      avgMood,
      avgCraving,
    };
  });

  const allMoods = habits.flatMap((h) => h.checkIns.map((c) => c.mood));
  const allCravings = habits.flatMap((h) => h.checkIns.map((c) => c.craving));
  const overcameCount = habits.reduce(
    (sum, h) =>
      sum + h.checkIns.filter((c) => c.outcome === "overcame").length,
    0
  );

  const avgMood =
    allMoods.length > 0
      ? Number(
          (allMoods.reduce((a, b) => a + b, 0) / allMoods.length).toFixed(1)
        )
      : scopedReflections.length > 0
      ? Number(
          (
            scopedReflections.reduce((a, r) => a + r.bedtimeMood, 0) /
            scopedReflections.length
          ).toFixed(1)
        )
      : null;

  const avgCraving =
    allCravings.length > 0
      ? Number(
          (allCravings.reduce((a, b) => a + b, 0) / allCravings.length).toFixed(
            1
          )
        )
      : null;

  const bestStreak = habits.reduce(
    (max, h) => Math.max(max, h.streakDays),
    0
  );
  const totalStreakDays = habits.reduce((sum, h) => sum + h.streakDays, 0);
  const totalFocusMinutes = scopedFocus.reduce((s, r) => s + r.minutes, 0);
  const totalFocusSessions = scopedFocus.reduce((s, r) => s + r.sessions, 0);
  const completedTasksCount = tasks.filter((t) => t.completed).length;
  const verifiedProofCount = habitProofs.filter(
    (p) => p.selected && p.status === "verified"
  ).length;

  const sortedByConsistency = [...habitBreakdowns].sort(
    (a, b) => b.consistencyPercent - a.consistencyPercent
  );
  const topHabit = sortedByConsistency[0];
  const weakestHabit = sortedByConsistency[sortedByConsistency.length - 1];

  // Fixed, locked headline matching the selected period
  const headline = formatFixedProgressHeadline(rangeDays, lang);

  const rangePhraseAr = formatArabicRangePhrase(rangeDays);

  const overallSummary = isAr
    ? `يا ${userName}، خلال آخر ${rangePhraseAr} حققت متوسط التزام بلغ ${exportSummary.avgConsistency}% عبر ${habits.length} عادات نشطة، ووصلت أطول سلسلة حالية لديك إلى ${bestStreak} أيام بإجمالي ${totalStreakDays} يوم التزام متراكم. ${
        topHabit
          ? `تتصدر عادة "${topHabit.name}" التزامك بنسبة ${topHabit.consistencyPercent}%، `
          : ""
      }${
        totalFocusMinutes > 0
          ? `كما أنجزت ${totalFocusMinutes} دقيقة من العمل العميق عبر ${totalFocusSessions} جلسة تركيز.`
          : "استمر في استخدام مؤقت العمل العميق لرفع تركيزك اليومي."
      }`
    : `${userName}, across the past ${rangeDays} days you maintained an average consistency of ${exportSummary.avgConsistency}% across ${habits.length} active habits, reaching a top active streak of ${bestStreak} days (${totalStreakDays} combined streak days). ${
        topHabit
          ? `"${topHabit.name}" leads your routine at ${topHabit.consistencyPercent}% consistency, `
          : ""
      }${
        totalFocusMinutes > 0
          ? `and you logged ${totalFocusMinutes} Deep Work minutes across ${totalFocusSessions} focus sessions.`
          : "Pairing one daily Deep Work block will boost momentum further."
      }`;

  const strengths: string[] = isAr
    ? [
        topHabit
          ? `ثبات ممتاز في "${topHabit.name}" بسلسلة ${topHabit.streakDays} أيام ونسبة التزام ${topHabit.consistencyPercent}%.`
          : `الاستمرار في متابعة ${habits.length} عادات يومية بانتظام.`,
        overcameCount > 0
          ? `نجحت في تجاوز الرغبات الصعبة ${overcameCount} مرة دون انتكاس.`
          : `أنجزت ${completedTasksCount} من أصل ${tasks.length} مهام يومية مخططة.`,
        totalFocusMinutes > 0
          ? `تخصيص ${totalFocusMinutes} دقيقة عمل عميق خلال ${rangePhraseAr} لدعم تركيزك وإنتاجيتك.`
          : `تدوين ${scopedReflections.length} تأملات ليلية يساعدك على قراءة مشاعرك بوضوح.`,
      ]
    : [
        topHabit
          ? `Strong consistency in "${topHabit.name}" with a ${topHabit.streakDays}-day streak (${topHabit.consistencyPercent}%).`
          : `Consistent tracking across ${habits.length} daily habits.`,
        overcameCount > 0
          ? `Successfully rode out ${overcameCount} acute urge episode(s) without slipping.`
          : `Completed ${completedTasksCount} of ${tasks.length} planned daily tasks.`,
        totalFocusMinutes > 0
          ? `Completed ${totalFocusMinutes} minutes of Deep Work across ${totalFocusSessions} sessions in this ${rangeDays}-day window.`
          : `Logged ${scopedReflections.length} bedtime reflections to build emotional awareness.`,
      ];

  const watchouts: string[] = isAr
    ? [
        weakestHabit && weakestHabit.id !== topHabit?.id
          ? `عادة "${weakestHabit.name}" (${weakestHabit.consistencyPercent}%) تحتاج دفعة خفيفة ومؤقت تذكير واضح.`
          : "حافظ على وقت محدد يومياً لتجنب نسيان التسجيل في الأيام المزدحمة.",
        avgCraving !== null && avgCraving >= 6
          ? `متوسط شدة الرغبة (${avgCraving}/10) مرتفع نسبياً؛ استعد لها بتمرين التنفس 4-7-8 مسبقاً.`
          : "احرص على تدوين ملاحظة قصيرة عند كل تسجيل لفهم المحفزات اليومية.",
      ]
    : [
        weakestHabit && weakestHabit.id !== topHabit?.id
          ? `"${weakestHabit.name}" (${weakestHabit.consistencyPercent}%) would benefit from an earlier cue or anchor.`
          : "Keep a consistent daily check-in time so busy days don't break rhythm.",
        avgCraving !== null && avgCraving >= 6
          ? `Average craving intensity is elevated (${avgCraving}/10) — pre-schedule a 4-7-8 breathing reset before peak hours.`
          : "Add short daily notes during check-ins to spot hidden mood or stress triggers.",
      ];

  const actionPlan: string[] = isAr
    ? [
        weakestHabit
          ? `اجعل عادة "${weakestHabit.name}" مرتبطة بوقت ثابت بعد قهوة الصباح أو نهاية العمل.`
          : "ابدأ يومك بتسجيل أول عادة قبل الساعة 8 صباحاً لرفع الحافز.",
        "خصّص جلسة عمل عميق واحدة (25 دقيقة) يومياً لأهم مهمة في قائمتك.",
        verifiedProofCount === 0
          ? "جرّب توثيق عادة واحدة يومياً بصورة في تبويب إثبات التحقق لتعزيز الالتزام البصري."
          : `حافظ على زخمك في إثبات العادات بالصور (${verifiedProofCount} عادات موثقة حتى الآن).`,
      ]
    : [
        weakestHabit
          ? `Anchor "${weakestHabit.name}" to an existing daily cue such as morning water or finishing work.`
          : "Log your morning habit before 8 AM to lock in early-day momentum.",
        "Run at least one 25-minute Deep Work Pomodoro block on your top daily task.",
        verifiedProofCount === 0
          ? "Verify one habit with a photo in the Proof Verification tab to build visual accountability."
          : `Keep up your visual accountability (${verifiedProofCount} habit(s) verified so far).`,
      ];

  const categories: HabitCategory[] = [
    "health",
    "productivity",
    "mind",
    "social",
  ];
  const categoryBreakdown: ProgressCategoryStat[] = categories
    .map((category) => {
      const items = habitBreakdowns.filter((hb) => hb.category === category);
      if (items.length === 0) return null;
      const avgConsistency = Math.round(
        items.reduce((s, item) => s + item.consistencyPercent, 0) / items.length
      );
      return {
        category,
        habitCount: items.length,
        avgConsistency,
      };
    })
    .filter((x): x is ProgressCategoryStat => x !== null);

  const dailyTrend = buildDailyTrendPoints(
    habits,
    scopedReflections,
    rangeDays,
    lang
  );

  return {
    generatedAt: new Date().toLocaleDateString(
      isAr ? "ar-EG" : "en-US",
      { year: "numeric", month: "short", day: "numeric" }
    ),
    rangeDays,
    headline,
    overallSummary,
    strengths,
    watchouts,
    actionPlan,
    metrics: {
      avgConsistency: exportSummary.avgConsistency,
      bestStreak,
      totalStreakDays,
      avgMood,
      avgCraving,
      overcameCount,
      totalFocusMinutes,
      totalFocusSessions,
      completedTasksCount,
      totalTasksCount: tasks.length,
      verifiedProofCount,
      reflectionsCount: scopedReflections.length,
    },
    habitBreakdowns,
    dailyTrend,
    categoryBreakdown,
    aiGenerated: false,
  };
}

export async function generateProgressReport(params: {
  userName: string;
  lang: Language;
  rangeDays: ExportRangeDays;
  habits: Habit[];
  tasks: TaskItem[];
  focusHistory: FocusSessionRecord[];
  reflections: DailyReflection[];
  habitProofs: HabitProofRecord[];
}): Promise<ProgressAnalysisReport> {
  const localReport = buildLocalProgressReport(params);

  try {
    const res = await fetch("/api/progress/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userName: params.userName,
        rangeDays: params.rangeDays,
        metrics: localReport.metrics,
        habitBreakdowns: localReport.habitBreakdowns,
        reflectionsCount: localReport.metrics.reflectionsCount,
        lang: params.lang,
      }),
    });

    if (!res.ok) return localReport;
    const data = (await res.json()) as {
      overallSummary?: string;
      strengths?: string[];
      watchouts?: string[];
      actionPlan?: string[];
    };

    if (
      data.overallSummary &&
      Array.isArray(data.strengths) &&
      Array.isArray(data.watchouts) &&
      Array.isArray(data.actionPlan)
    ) {
      const normalizedSummary =
        params.lang === "ar" && params.rangeDays === 7
          ? data.overallSummary
              .replace(/7\s*يوماً/g, "7 أيام")
              .replace(/٧\s*يوماً/g, "7 أيام")
          : data.overallSummary;

      return {
        ...localReport,
        // Always keep the fixed, standardized PDF headline
        headline: formatFixedProgressHeadline(params.rangeDays, params.lang),
        overallSummary: normalizedSummary,
        strengths: data.strengths.slice(0, 4),
        watchouts: data.watchouts.slice(0, 4),
        actionPlan: data.actionPlan.slice(0, 4),
        aiGenerated: true,
      };
    }
  } catch {
    // Graceful local fallback
  }

  return localReport;
}
