import { Habit, HabitCategory, HabitCheckIn, TrophyStatus } from "../types";

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function normalizeDigits(input: string): string {
  return input.replace(/[٠-٩]/g, (ch) => {
    const idx = ARABIC_INDIC_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

/**
 * Extracts the 24-hour clock hour (0-23) from a HabitCheckIn.
 * Prefers explicit `loggedHour` when stored, and parses localized
 * timestamps like "اليوم · 07:15 ص", "08:30 م", or "07:15 AM".
 */
export function parseCheckInHour(checkIn: HabitCheckIn): number | null {
  if (
    typeof checkIn.loggedHour === "number" &&
    checkIn.loggedHour >= 0 &&
    checkIn.loggedHour <= 23
  ) {
    return checkIn.loggedHour;
  }

  const normalized = normalizeDigits(checkIn.timestamp).trim();
  const match = normalized.match(/(\d{1,2}):(\d{2})\s*(ص|م|AM|PM|am|pm)?/);
  if (!match) return null;

  let hour = Number(match[1]);
  const meridiem = match[3]?.toLowerCase();

  if (meridiem === "ص" || meridiem === "am") {
    if (hour === 12) hour = 0;
  } else if (meridiem === "م" || meridiem === "pm") {
    if (hour < 12) hour += 12;
  }

  if (Number.isNaN(hour) || hour < 0 || hour > 23) return null;
  return hour;
}

export function evaluateTrophies(habits: Habit[]): TrophyStatus[] {
  let earlyBirdMatch: { habit: Habit; checkIn: HabitCheckIn } | null = null;
  let earlyBirdCount = 0;
  let overcameCount = 0;
  let maxStreakHabit: Habit | null = null;
  let maxStreak = 0;
  const activeCategories = new Set<HabitCategory>();

  for (const habit of habits) {
    if (habit.streakDays > maxStreak) {
      maxStreak = habit.streakDays;
      maxStreakHabit = habit;
    }
    if (habit.streakDays >= 1) {
      activeCategories.add(habit.category);
    }

    for (const checkIn of habit.checkIns) {
      if (checkIn.outcome === "overcame") {
        overcameCount += 1;
      }
      if (checkIn.outcome !== "relapsed") {
        const hour = parseCheckInHour(checkIn);
        if (hour !== null && hour < 8) {
          earlyBirdCount += 1;
          if (!earlyBirdMatch) {
            earlyBirdMatch = { habit, checkIn };
          }
        }
      }
    }
  }

  const buildProgress = (current: number, target: number) =>
    Math.min(100, Math.round((Math.min(current, target) / Math.max(1, target)) * 100));

  const trophies: TrophyStatus[] = [
    {
      id: "early_bird",
      accent: "amber",
      unlocked: earlyBirdCount >= 1,
      currentValue: Math.min(earlyBirdCount, 1),
      targetValue: 1,
      progressPercent: buildProgress(earlyBirdCount, 1),
      unitType: "checkins",
      titleAr: "طائر الصباح",
      titleEn: "Early Bird",
      descriptionAr: "إتمام عادة وتسجيلها بنجاح قبل الساعة 8:00 صباحاً.",
      descriptionEn: "Complete and log a habit check-in before 8:00 AM.",
      unlockContextAr: earlyBirdMatch
        ? `${earlyBirdMatch.habit.nameAr} · ${earlyBirdMatch.checkIn.timestamp}`
        : undefined,
      unlockContextEn: earlyBirdMatch
        ? `${earlyBirdMatch.habit.nameEn} · ${earlyBirdMatch.checkIn.timestamp}`
        : undefined,
    },
    {
      id: "streak_7",
      accent: "teal",
      unlocked: maxStreak >= 7,
      currentValue: maxStreak,
      targetValue: 7,
      progressPercent: buildProgress(maxStreak, 7),
      unitType: "days",
      titleAr: "زخم الأسبوع",
      titleEn: "7-Day Momentum",
      descriptionAr: "الوصول إلى سلسلة التزام لمدة 7 أيام متواصلة في عادة واحدة.",
      descriptionEn: "Maintain a 7-day consecutive streak on any habit.",
      unlockContextAr:
        maxStreak >= 7 && maxStreakHabit
          ? `${maxStreakHabit.nameAr} · ${maxStreakHabit.streakDays} يوم`
          : undefined,
      unlockContextEn:
        maxStreak >= 7 && maxStreakHabit
          ? `${maxStreakHabit.nameEn} · ${maxStreakHabit.streakDays} days`
          : undefined,
    },
    {
      id: "streak_21",
      accent: "blue",
      unlocked: maxStreak >= 21,
      currentValue: maxStreak,
      targetValue: 21,
      progressPercent: buildProgress(maxStreak, 21),
      unitType: "days",
      titleAr: "ترسيخ 21 يوماً",
      titleEn: "21-Day Habit Anchor",
      descriptionAr: "تحقيق 21 يوماً متواصلاً لتثبيت عادة يومية مستدامة.",
      descriptionEn: "Reach a 21-day streak to anchor a lasting daily routine.",
      unlockContextAr:
        maxStreak >= 21 && maxStreakHabit
          ? `${maxStreakHabit.nameAr} · ${maxStreakHabit.streakDays} يوم`
          : undefined,
      unlockContextEn:
        maxStreak >= 21 && maxStreakHabit
          ? `${maxStreakHabit.nameEn} · ${maxStreakHabit.streakDays} days`
          : undefined,
    },
    {
      id: "urge_conqueror",
      accent: "emerald",
      unlocked: overcameCount >= 3,
      currentValue: overcameCount,
      targetValue: 3,
      progressPercent: buildProgress(overcameCount, 3),
      unitType: "urges",
      titleAr: "قاهر الرغبات",
      titleEn: "Urge Conqueror",
      descriptionAr: "تجاوز 3 رغبات صعبة بنجاح وتدوين لحظة الصمود.",
      descriptionEn: "Successfully overcome 3 logged cravings or difficult urges.",
      unlockContextAr:
        overcameCount >= 3 ? `${overcameCount} رغبات متجاوزة` : undefined,
      unlockContextEn:
        overcameCount >= 3 ? `${overcameCount} urges overcome` : undefined,
    },
    {
      id: "all_rounder",
      accent: "indigo",
      unlocked: activeCategories.size >= 3,
      currentValue: activeCategories.size,
      targetValue: 3,
      progressPercent: buildProgress(activeCategories.size, 3),
      unitType: "categories",
      titleAr: "التوازن الشامل",
      titleEn: "Balanced Builder",
      descriptionAr: "الحفاظ على سلاسل نشطة في 3 تصنيفات مختلفة للحياة.",
      descriptionEn: "Hold active streaks across 3 distinct life categories.",
      unlockContextAr:
        activeCategories.size >= 3
          ? `${activeCategories.size} / 4 تصنيفات نشطة`
          : undefined,
      unlockContextEn:
        activeCategories.size >= 3
          ? `${activeCategories.size} / 4 active categories`
          : undefined,
    },
    {
      id: "streak_100",
      accent: "gold",
      unlocked: maxStreak >= 100,
      currentValue: maxStreak,
      targetValue: 100,
      progressPercent: buildProgress(maxStreak, 100),
      unitType: "days",
      titleAr: "سلسلة المئة يوم",
      titleEn: "100 Day Streak",
      descriptionAr: "إنجاز استثنائي بالثبات 100 يوم متواصل على نفس العادة.",
      descriptionEn: "Reach a monumental 100-day unbroken streak on a single habit.",
      unlockContextAr:
        maxStreak >= 100 && maxStreakHabit
          ? `${maxStreakHabit.nameAr} · ${maxStreakHabit.streakDays} يوم`
          : undefined,
      unlockContextEn:
        maxStreak >= 100 && maxStreakHabit
          ? `${maxStreakHabit.nameEn} · ${maxStreakHabit.streakDays} days`
          : undefined,
    },
  ];

  return trophies;
}
