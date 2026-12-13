// Timezone utility - set to Egypt (Africa/Cairo) as requested.
// Egypt is UTC+2 (UTC+3 during daylight saving, but Egypt abolished DST in 2014).

const EGYPT_TIMEZONE = "Africa/Cairo";

export function getUserTimeZone(): string {
  return EGYPT_TIMEZONE;
}

export function useTimeZone(): string {
  return EGYPT_TIMEZONE;
}

export function formatTime(date: Date, lang: "ar" | "en", _tz?: string): string {
  const locale = lang === "ar" ? "ar" : "en-US";
  return date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: EGYPT_TIMEZONE,
  });
}

export function getCurrentHour(_tz?: string, at: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: false,
    timeZone: EGYPT_TIMEZONE,
  }).formatToParts(at);
  const hourPart = parts.find((p) => p.type === "hour");
  return hourPart ? parseInt(hourPart.value, 10) : at.getHours();
}

/**
 * A check-in saved by the server comes back as an ISO date, so it is shown as
 * "today · 02:11 ص" in Cairo time. Old check-ins keep their ready-made text.
 */
export function formatCheckInTime(value: string, lang: "ar" | "en"): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const dayKey = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: EGYPT_TIMEZONE,
  }).format(date);
  const time = formatTime(date, lang);
  if (dayKey === getTodayDateKey()) {
    return `${lang === "ar" ? "اليوم" : "Today"} · ${time}`;
  }

  const shortDate = new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en-US", {
    day: "numeric",
    month: "short",
    timeZone: EGYPT_TIMEZONE,
  }).format(date);
  return `${shortDate} · ${time}`;
}

/**
 * Chat bubbles store real ISO timestamps so a reload keeps the right order and
 * time. Old messages may still hold ready-made text, which is shown as it is.
 */
export function formatChatTimestamp(value: string, lang: "ar" | "en"): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const locale = lang === "ar" ? "ar" : "en-US";
  const dayKey = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: EGYPT_TIMEZONE,
  }).format(date);
  const time = formatTime(date, lang);
  if (dayKey === getTodayDateKey()) return time;

  const shortDate = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: EGYPT_TIMEZONE,
  }).format(date);
  return `${shortDate} · ${time}`;
}

/**
 * The calendar day (yyyy-mm-dd) of a moment in Cairo time. The calendar uses
 * the same key as a saved check-in, so a logged day always marks its own cell.
 */
export function toCairoDateKey(value: string | Date = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: EGYPT_TIMEZONE,
  }).format(date);
}

export function getTodayDateKey(_tz?: string): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: EGYPT_TIMEZONE,
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return `${year}-${month}-${day}`;
}