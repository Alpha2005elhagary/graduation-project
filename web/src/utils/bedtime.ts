import { BedtimeSettings } from "../types";
import { getCurrentHour } from "./timezone";

export const INITIAL_BEDTIME_SETTINGS: BedtimeSettings = {
  enabled: true,
  startTime: "22:30",
  endTime: "06:30",
  muteNonEmergency: true,
  warmTintEnabled: true,
  manualOverride: "auto",
};

function parseMinutesFromHHMM(time: string): number | null {
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

/**
 * Checks whether the current local clock falls within the user's nightly
 * bedtime window. Supports overnight ranges (e.g. 22:30 -> 06:30).
 */
export function isWithinBedtimeWindow(
  startTime: string,
  endTime: string,
  now: Date = new Date()
): boolean {
  const startMin = parseMinutesFromHHMM(startTime);
  const endMin = parseMinutesFromHHMM(endTime);
  if (startMin === null || endMin === null || startMin === endMin) {
    return false;
  }

  const currentMin = getCurrentHour() * 60 + now.getMinutes();

  if (startMin > endMin) {
    // Overnight window, e.g. 22:30 to 06:30
    return currentMin >= startMin || currentMin < endMin;
  }

  // Same-day window
  return currentMin >= startMin && currentMin < endMin;
}

export function isBedtimeModeActive(
  settings: BedtimeSettings,
  now: Date = new Date()
): boolean {
  if (settings.manualOverride === "force_on") return true;
  if (settings.manualOverride === "force_off") return false;
  if (!settings.enabled) return false;
  return isWithinBedtimeWindow(settings.startTime, settings.endTime, now);
}
