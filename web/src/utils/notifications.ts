import {
  AIInsight,
  Habit,
  HabitReminder,
  Language,
  NotificationSettings,
  PeakPeriod,
  SmartNotification,
} from "../types";
import { formatStreakDays } from "../i18n";
import { formatTime, getUserTimeZone, getCurrentHour, nextHourInCairo } from "./timezone";

export const DEFAULT_TIME_FOR_PERIOD: Record<PeakPeriod, string> = {
  morning: "07:30",
  afternoon: "15:30",
  evening: "20:00",
  night: "22:00",
};

export const DEFAULT_HABIT_REMINDERS: HabitReminder[] = [
  {
    habitId: "smoking",
    enabled: true,
    peakPeriod: "evening",
    time: "20:00",
    smartAdaptive: true,
  },
  {
    habitId: "exercise",
    enabled: true,
    peakPeriod: "morning",
    time: "07:30",
    smartAdaptive: true,
  },
  {
    habitId: "reading",
    enabled: true,
    peakPeriod: "night",
    time: "21:30",
    smartAdaptive: true,
  },
  {
    habitId: "sugar",
    enabled: true,
    peakPeriod: "afternoon",
    time: "15:30",
    smartAdaptive: true,
  },
];

export const INITIAL_NOTIFICATION_SETTINGS: NotificationSettings = {
  globalEnabled: true,
  browserPushEnabled: false,
  soundEnabled: true,
  reminders: DEFAULT_HABIT_REMINDERS,
};

export function inferPeakPeriodFromTime(time: string): PeakPeriod {
  const [hourStr] = time.split(":");
  const hour = Number(hourStr);
  if (Number.isNaN(hour)) return "evening";
  if (hour >= 6 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

export function createDefaultReminderForHabit(habit: Habit): HabitReminder {
  const existing = DEFAULT_HABIT_REMINDERS.find((r) => r.habitId === habit.id);
  if (existing) return existing;

  // Never suggest a time that already passed: at 02:11 a new habit is due at
  // 03:00, not at 08:30 in the morning.
  const time = nextHourInCairo();
  return {
    habitId: habit.id,
    enabled: true,
    peakPeriod: inferPeakPeriodFromTime(time),
    time,
    smartAdaptive: true,
  };
}

export function ensureHabitReminders(
  habits: Habit[],
  reminders: HabitReminder[]
): HabitReminder[] {
  const map = new Map(reminders.map((r) => [r.habitId, r]));
  return habits.map((h) => map.get(h.id) ?? createDefaultReminderForHabit(h));
}

export function formatTimeDisplay(time: string, lang: Language): string {
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;

  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toLocaleTimeString(lang === "ar" ? "ar" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: getUserTimeZone(),
  });
}

export function buildSmartNotification(
  habit: Habit,
  reminder: HabitReminder,
  insight: AIInsight,
  lang: Language
): SmartNotification {
  const now = new Date();
  const triggeredAt = now.toLocaleTimeString(lang === "ar" ? "ar" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: getUserTimeZone(),
  });

  const lastCheckIn = habit.checkIns[0];
  const highRisk =
    reminder.smartAdaptive &&
    ((habit.id === "smoking" && insight.riskPercent >= 60) ||
      (lastCheckIn && lastCheckIn.craving >= 6));

  const streakAr = formatStreakDays(habit.streakDays, "ar");
  const streakEn = formatStreakDays(habit.streakDays, "en");

  const periodLabelAr: Record<PeakPeriod, string> = {
    morning: "ذروة الصباح",
    afternoon: "ذروة الظهيرة",
    evening: "ذروة المساء",
    night: "ذروة الليل",
  };
  const periodLabelEn: Record<PeakPeriod, string> = {
    morning: "Morning Peak",
    afternoon: "Afternoon Peak",
    evening: "Evening Peak",
    night: "Night Peak",
  };

  let titleAr = `${periodLabelAr[reminder.peakPeriod]} · ${habit.nameAr}`;
  let titleEn = `${periodLabelEn[reminder.peakPeriod]} · ${habit.nameEn}`;

  let bodyAr: string;
  let bodyEn: string;

  if (habit.type === "quit") {
    if (highRisk) {
      bodyAr = `هذا وقت الذروة المعتاد للرغبة في ${habit.nameAr}. لديك سلسلة ${streakAr} — خذ نفساً عميقاً وسجّل حالتك الآن لتثبيت التقدم.`;
      bodyEn = `You're entering a high-craving window for ${habit.nameEn}. Protect your ${streakEn} streak — pause for a breath and log your status.`;
    } else {
      bodyAr = `حان موعد المتابعة الذكية لـ${habit.nameAr}. حافظ على سلسلتك (${streakAr}) وسجّل كيف تعاملت مع يومك.`;
      bodyEn = `Time for your ${habit.nameEn} peak check-in. You're at ${streakEn} — log how you handled today.`;
    }
  } else {
    bodyAr = `تذكير ذروة الإنجاز لـ${habit.nameAr} (${streakAr} من أصل ${formatStreakDays(habit.goalDays, "ar")}). خطوة صغيرة الآن تحافظ على الزخم.`;
    bodyEn = `Peak-time nudge for ${habit.nameEn} (${streakEn} of ${formatStreakDays(habit.goalDays, "en")}). A quick check-in keeps your momentum alive.`;
  }

  return {
    id: `notif-${habit.id}-${Date.now()}`,
    habitId: habit.id,
    habitNameAr: habit.nameAr,
    habitNameEn: habit.nameEn,
    habitType: habit.type,
    peakPeriod: reminder.peakPeriod,
    scheduledTime: reminder.time,
    titleAr,
    titleEn,
    bodyAr,
    bodyEn,
    triggeredAt,
    read: false,
    isUrgent: Boolean(highRisk),
  };
}

export function getNextUpcomingReminder(
  habits: Habit[],
  settings: NotificationSettings
): { habit: Habit; reminder: HabitReminder; minutesUntil: number } | null {
  if (!settings.globalEnabled) return null;

  const now = new Date();
  const nowMinutes = getCurrentHour() * 60 + now.getMinutes();

  let best: { habit: Habit; reminder: HabitReminder; minutesUntil: number } | null = null;

  for (const reminder of settings.reminders) {
    if (!reminder.enabled) continue;
    const habit = habits.find((h) => h.id === reminder.habitId);
    if (!habit || habit.archived) continue;

    const [hStr, mStr] = reminder.time.split(":");
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) continue;

    const targetMinutes = h * 60 + m;
    let diff = targetMinutes - nowMinutes;
    if (diff < 0) diff += 24 * 60;

    if (!best || diff < best.minutesUntil) {
      best = { habit, reminder, minutesUntil: diff };
    }
  }

  return best;
}

export function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25]; // C5 -> E5 gentle calming interval
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.07, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  } catch {
    // Ignore audio context restrictions
  }
}

export function dispatchBrowserNotification(
  notification: SmartNotification,
  lang: Language
): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    new Notification(lang === "ar" ? notification.titleAr : notification.titleEn, {
      body: lang === "ar" ? notification.bodyAr : notification.bodyEn,
      tag: `ma3ak-${notification.habitId}`,
    });
  } catch {
    // Ignore restricted notification environments
  }
}
