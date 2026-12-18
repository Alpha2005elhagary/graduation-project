export const MAX_DURATION_MINUTES = 1440;
export const DEFAULT_TASK_DURATION_MINUTES = 25;
export const MIN_FOCUS_DURATION_MINUTES = 5;

export function getDurationLimitHint(lang: "ar" | "en"): string {
  return lang === "ar"
    ? "الحد الأقصى التقني 1440 دقيقة (24 ساعة)"
    : "Technical limit is 1440 minutes (24 hours)";
}

export function clampTaskDurationMinutes(
  rawMinutes: unknown,
  fallback = DEFAULT_TASK_DURATION_MINUTES
): { minutes: number; exceededMax: boolean } {
  if (rawMinutes === undefined || rawMinutes === null || rawMinutes === "") {
    return { minutes: fallback, exceededMax: false };
  }
  const num =
    typeof rawMinutes === "number" ? rawMinutes : Number(String(rawMinutes).trim());
  if (!Number.isFinite(num)) {
    return { minutes: fallback, exceededMax: false };
  }
  const rounded = Math.round(num);
  if (rounded > MAX_DURATION_MINUTES) {
    return { minutes: MAX_DURATION_MINUTES, exceededMax: true };
  }
  return { minutes: Math.max(1, rounded), exceededMax: false };
}

export function clampFocusDurationMinutes(
  rawMinutes: unknown,
  fallback = DEFAULT_TASK_DURATION_MINUTES
): { minutes: number; exceededMax: boolean } {
  if (rawMinutes === undefined || rawMinutes === null || rawMinutes === "") {
    return { minutes: fallback, exceededMax: false };
  }
  const num =
    typeof rawMinutes === "number" ? rawMinutes : Number(String(rawMinutes).trim());
  if (!Number.isFinite(num)) {
    return { minutes: fallback, exceededMax: false };
  }
  const rounded = Math.round(num);
  if (rounded > MAX_DURATION_MINUTES) {
    return { minutes: MAX_DURATION_MINUTES, exceededMax: true };
  }
  return { minutes: Math.max(MIN_FOCUS_DURATION_MINUTES, rounded), exceededMax: false };
}

/**
 * Normalizes a time input into 24-hour "HH:MM" format, or returns undefined if empty/invalid.
 */
export function normalizeTaskScheduledTime(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (match24) {
    const hh = Number(match24[1]);
    const mm = Number(match24[2]);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
    return undefined;
  }

  const match12 = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م)$/i.exec(trimmed);
  if (match12) {
    let hh = Number(match12[1]);
    const mm = Number(match12[2] ?? "0");
    const period = match12[3].toLowerCase();
    if (hh < 1 || hh > 12 || mm < 0 || mm > 59) return undefined;
    const isPm = period === "pm" || period === "م";
    if (isPm && hh < 12) hh += 12;
    if (!isPm && hh === 12) hh = 0;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }

  return undefined;
}

export function formatTaskTimeLabelForConfirm(
  scheduledTime: string | undefined,
  durationMinutes: number | undefined,
  lang: "ar" | "en",
  includeDuration = false
): string {
  const unit = lang === "ar" ? "د" : "min";
  const hasTime = Boolean(scheduledTime && scheduledTime.trim());
  const durPart =
    typeof durationMinutes === "number" && Number.isFinite(durationMinutes)
      ? `${durationMinutes} ${unit}`
      : "";

  if (hasTime && (!includeDuration || !durPart)) {
    return scheduledTime!.trim();
  }
  if (hasTime && includeDuration && durPart) {
    return `${scheduledTime!.trim()} (${durPart})`;
  }
  if (includeDuration && durPart) {
    return durPart;
  }
  return lang === "ar" ? "غير محدد" : "unscheduled";
}

/**
 * Pure task rename helper: preserves id, durationMinutes, scheduledTime, subTasks,
 * completed state, priority, and category while updating only titleAr and titleEn.
 */
export function applyTaskRename<
  T extends {
    id: string;
    titleAr: string;
    titleEn: string;
    translationPending?: boolean;
  }
>(
  task: T,
  names: {
    nameAr: string;
    nameEn: string;
    translationPending?: boolean;
  }
): T {
  const nextAr = names.nameAr.trim();
  const nextEn = names.nameEn.trim();

  const updated: T = {
    ...task,
    titleAr: nextAr,
    titleEn: nextEn,
  };

  if (names.translationPending) {
    updated.translationPending = true;
  } else if ("translationPending" in updated) {
    delete updated.translationPending;
  }

  return updated;
}
