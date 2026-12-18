import { Habit, Language } from "../types";
import { formatStreakDays } from "../i18n";

export interface WeeklyHabitBreakdown {
  id: string;
  name: string;
  type: "quit" | "build";
  streakDays: number;
  goalDays: number;
  goalPct: number;
  sevenDayActiveDays: number;
  latestCraving: number | null;
  latestMood: number | null;
  latestOutcome: string | null;
}

export interface WeeklyAnalysisReport {
  dateRangeLabel: string;
  topStreakDays: number;
  topHabitName: string;
  avgCraving: number | null;
  avgMood: number | null;
  consistencyPct: number;
  keyTrendLabel: string;
  overviewParagraph: string;
  cravingTrendParagraph: string;
  nextWeekFocus: string;
  breakdowns: WeeklyHabitBreakdown[];
}

export function buildLocalWeeklyAnalysis(
  habits: Habit[],
  lang: Language,
  userName: string
): WeeklyAnalysisReport {
  const today = new Date();
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(today.getDate() - 6);

  const fmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
    month: "short",
    day: "numeric",
  });
  const dateRangeLabel = `${fmt.format(sevenDaysAgo)} – ${fmt.format(today)}`;

  const breakdowns: WeeklyHabitBreakdown[] = habits.map((h) => {
    const latest = h.checkIns[0];
    return {
      id: h.id,
      name: lang === "ar" ? h.nameAr : h.nameEn,
      type: h.type,
      streakDays: h.streakDays,
      goalDays: h.goalDays,
      goalPct: Math.min(100, Math.round((h.streakDays / Math.max(1, h.goalDays)) * 100)),
      sevenDayActiveDays: Math.min(7, h.streakDays),
      latestCraving: latest ? latest.craving : null,
      latestMood: latest ? latest.mood : null,
      latestOutcome: latest ? latest.outcome : null,
    };
  });

  const sortedByStreak = [...breakdowns].sort((a, b) => b.streakDays - a.streakDays);
  const topHabit = sortedByStreak[0];
  const lowestHabit = sortedByStreak[sortedByStreak.length - 1];

  const allCheckIns = habits.flatMap((h) => h.checkIns);
  const avgCraving =
    allCheckIns.length > 0
      ? Number(
          (
            allCheckIns.reduce((sum, ci) => sum + ci.craving, 0) / allCheckIns.length
          ).toFixed(1)
        )
      : null;

  const avgMood =
    allCheckIns.length > 0
      ? Number(
          (
            allCheckIns.reduce((sum, ci) => sum + ci.mood, 0) / allCheckIns.length
          ).toFixed(1)
        )
      : null;

  const totalPossibleDays = Math.max(1, habits.length * 7);
  const totalActiveDays = breakdowns.reduce((sum, b) => sum + b.sevenDayActiveDays, 0);
  const consistencyPct = Math.round((totalActiveDays / totalPossibleDays) * 100);

  const quitHabits = breakdowns.filter((b) => b.type === "quit");
  const buildHabits = breakdowns.filter((b) => b.type === "build");

  const highestCravingHabit = [...breakdowns]
    .filter((b) => b.latestCraving !== null)
    .sort((a, b) => (b.latestCraving ?? 0) - (a.latestCraving ?? 0))[0];

  const lowestCravingHabit = [...breakdowns]
    .filter((b) => b.latestCraving !== null)
    .sort((a, b) => (a.latestCraving ?? 0) - (b.latestCraving ?? 0))[0];

  const overcameCount = allCheckIns.filter((ci) => ci.outcome === "overcame").length;
  const relapsedCount = allCheckIns.filter((ci) => ci.outcome === "relapsed").length;

  let keyTrendLabel: string;
  let overviewParagraph: string;
  let cravingTrendParagraph: string;
  let nextWeekFocus: string;

  if (lang === "ar") {
    if (consistencyPct >= 75) {
      keyTrendLabel = "زخم قوي وتماسك مرتفع رغم التحديات";
    } else if (avgCraving !== null && avgCraving >= 6) {
      keyTrendLabel = "صمود ملحوظ أمام الرغبات المرتفعة";
    } else {
      keyTrendLabel = "تقدم متدرج وبناء مستقر للعادات";
    }

    if (!topHabit) {
      overviewParagraph =
        "لم تضف عادات بعد لتحليل مسارها خلال آخر 7 أيام. أضف عادتك الأولى لبدء تتبع تطور السلاسل الأسبوعي.";
    } else {
      const topStreakText = formatStreakDays(topHabit.streakDays, "ar");
      const lowestText =
        lowestHabit && lowestHabit.id !== topHabit.id
          ? ` بينما تتطلب عادة "${lowestHabit.name}" دعماً إضافياً عند ${formatStreakDays(
              lowestHabit.streakDays,
              "ar"
            )} (${lowestHabit.goalPct}% من الهدف).`
          : "";

      overviewParagraph = `خلال آخر 7 أيام حقق "${userName}" معدل التزام أسبوعي بلغ ${consistencyPct}% عبر ${habits.length} عادات نشطة. تتصدر عادة "${topHabit.name}" التقدم بسلسلة متواصلة وصلت إلى ${topStreakText} (${topHabit.goalPct}% من الهدف)${lowestText}`;
    }

    if (highestCravingHabit && highestCravingHabit.latestCraving !== null) {
      const highVal = highestCravingHabit.latestCraving;
      const comparePart =
        lowestCravingHabit && lowestCravingHabit.id !== highestCravingHabit.id
          ? ` مقارنةً بانخفاض شدة الرغبة في "${lowestCravingHabit.name}" (${lowestCravingHabit.latestCraving}/10 مع مزاج ${lowestCravingHabit.latestMood}/10).`
          : ".";
      const resilienceNote =
        relapsedCount === 0 && overcameCount > 0
          ? ` ورغم وصول الرغبة إلى ${highVal}/10 في "${highestCravingHabit.name}"، استطعت تجاوزها بنجاح والحفاظ على السلسلة دون انتكاس.`
          : relapsedCount > 0
          ? ` لوحظ ارتباط ارتفاع الرغبة (${highVal}/10) بزيادة احتمالية التعثر، مما يجعل أوقات الذروة نقطة التدخل الأهم.`
          : ` حافظ على مراقبة مستويات الرغبة (${avgCraving}/10 في المتوسط) وربطها بمزاجك اليومي (${avgMood}/10).`;

      cravingTrendParagraph = `عند مقارنة تطور السلسلة بشدة الرغبات، سجّلت "${highestCravingHabit.name}" أعلى شدة رغبة (${highVal}/10)${comparePart}${resilienceNote}`;
    } else {
      cravingTrendParagraph =
        "لا توجد تسجيلات كافية لشدة الرغبة والمزاج هذا الأسبوع. تسجيل حالتك اليومية داخل صفحة العادات يساعد في كشف الأوقات التي ترتفع فيها الرغبة مقارنةً بتماسك سلسلتك.";
    }

    const focusHabit = quitHabits[0] ?? lowestHabit ?? topHabit;
    if (focusHabit) {
      nextWeekFocus =
        focusHabit.type === "quit"
          ? `ركّز الأسبوع القادم على حماية سلسلة "${focusHabit.name}" أثناء فترات الذروة المسائية عبر تفعيل تذكير الذروة في الإعدادات واستخدام تمرين التنفس 4-7-8 فور تجاوز الرغبة 5/10.`
          : `حافظ على وتيرة "${focusHabit.name}" خلال الأسبوع القادم واربطها بوقت ثابت يومياً لتعزيز التقدم بعد يوم ${focusHabit.streakDays}.`;
    } else {
      nextWeekFocus =
        "أضف عادة يومية واحدة بسيطة وابدأ بتسجيل المزاج والرغبة لمدة 7 أيام لبناء خط أساس واضح.";
    }
  } else {
    if (consistencyPct >= 75) {
      keyTrendLabel = "Strong Momentum Across Weekly Streaks";
    } else if (avgCraving !== null && avgCraving >= 6) {
      keyTrendLabel = "Steady Resilience Against Elevated Cravings";
    } else {
      keyTrendLabel = "Gradual Progress & Emerging Routine Stability";
    }

    if (!topHabit) {
      overviewParagraph =
        "You haven't added any habits yet. Create your first habit to begin tracking 7-day streak progression.";
    } else {
      const topStreakText = formatStreakDays(topHabit.streakDays, "en");
      const lowestText =
        lowestHabit && lowestHabit.id !== topHabit.id
          ? `, while "${lowestHabit.name}" is still gaining traction at ${formatStreakDays(
              lowestHabit.streakDays,
              "en"
            )} (${lowestHabit.goalPct}% of goal).`
          : ".";

      overviewParagraph = `Over the past 7 days, ${userName} maintained a ${consistencyPct}% weekly consistency rate across ${habits.length} tracked habits. "${topHabit.name}" leads your progression with a ${topStreakText} streak (${topHabit.goalPct}% of goal)${lowestText}`;
    }

    if (highestCravingHabit && highestCravingHabit.latestCraving !== null) {
      const highVal = highestCravingHabit.latestCraving;
      const comparePart =
        lowestCravingHabit && lowestCravingHabit.id !== highestCravingHabit.id
          ? ` compared to low friction in "${lowestCravingHabit.name}" (${lowestCravingHabit.latestCraving}/10 craving, ${lowestCravingHabit.latestMood}/10 mood).`
          : ".";
      const resilienceNote =
        relapsedCount === 0 && overcameCount > 0
          ? ` Even when cravings peaked at ${highVal}/10 for "${highestCravingHabit.name}", you successfully overcame the urge without breaking your streak.`
          : relapsedCount > 0
          ? ` Elevated craving spikes (${highVal}/10) coincided with higher slip risk, signaling that peak-hour interventions matter most.`
          : ` Tracking both cravings (avg ${avgCraving}/10) and mood (avg ${avgMood}/10) shows a clear link between emotional calm and streak stability.`;

      cravingTrendParagraph = `Comparing streak progression against craving logs, "${highestCravingHabit.name}" showed the highest urge intensity (${highVal}/10)${comparePart}${resilienceNote}`;
    } else {
      cravingTrendParagraph =
        "Not enough craving and mood check-ins have been logged this week yet. Logging quick check-ins in Habits will reveal how urge spikes correlate with your streak progression.";
    }

    const focusHabit = quitHabits[0] ?? buildHabits[0] ?? lowestHabit ?? topHabit;
    if (focusHabit) {
      nextWeekFocus =
        focusHabit.type === "quit"
          ? `Next week, protect your "${focusHabit.name}" streak during peak evening hours using Smart Peak-Time Reminders and a 4-7-8 breathing reset whenever cravings pass 5/10.`
          : `Keep anchoring "${focusHabit.name}" to a consistent daily window next week to extend your ${focusHabit.streakDays}-day momentum.`;
    } else {
      nextWeekFocus =
        "Start with one core habit and log your mood and cravings for 7 days to establish a baseline.";
    }
  }

  return {
    dateRangeLabel,
    topStreakDays: topHabit?.streakDays ?? 0,
    topHabitName: topHabit?.name ?? "",
    avgCraving,
    avgMood,
    consistencyPct,
    keyTrendLabel,
    overviewParagraph,
    cravingTrendParagraph,
    nextWeekFocus,
    breakdowns,
  };
}

export function formatWeeklySummaryForClipboard(
  report: WeeklyAnalysisReport,
  lang: Language
): string {
  if (lang === "ar") {
    return [
      `الملخص الأسبوعي (${report.dateRangeLabel})`,
      `الاتجاه العام: ${report.keyTrendLabel}`,
      ``,
      `1. تطور سلاسل الالتزام:`,
      report.overviewParagraph,
      ``,
      `2. مقارنة الرغبات والمزاج بالسلسلة:`,
      report.cravingTrendParagraph,
      ``,
      `3. التركيز للأسبوع القادم:`,
      report.nextWeekFocus,
    ].join("\n");
  }

  return [
    `Weekly Habit Summary (${report.dateRangeLabel})`,
    `Key Trend: ${report.keyTrendLabel}`,
    ``,
    `1. Streak Progression:`,
    report.overviewParagraph,
    ``,
    `2. Cravings & Mood vs. Streak:`,
    report.cravingTrendParagraph,
    ``,
    `3. Focus for Next Week:`,
    report.nextWeekFocus,
  ].join("\n");
}
