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

export function getCurrentHour(_tz?: string): number {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: false,
    timeZone: EGYPT_TIMEZONE,
  }).formatToParts(now);
  const hourPart = parts.find((p) => p.type === "hour");
  return hourPart ? parseInt(hourPart.value, 10) : now.getHours();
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