import { Habit, HabitCheckIn, Language } from "../types";

export type ExportRangeDays = 7 | 30 | 60 | 90;

interface CsvDaySummary {
  completedDays: number;
  trackedDays: number;
  consistencyPercent: number;
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? "" : String(value);
  // Neutralize spreadsheet formula injection while keeping normal numbers intact
  const neutralized =
    typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
}

function mapCheckInsByDate(
  habit: Habit,
  todayKey: string
): Map<string, HabitCheckIn[]> {
  const map = new Map<string, HabitCheckIn[]>();
  for (const ci of habit.checkIns) {
    const key =
      ci.dateKey ??
      (ci.timestamp.startsWith("اليوم") || ci.timestamp.startsWith("Today")
        ? todayKey
        : undefined);
    if (key) {
      const list = map.get(key) ?? [];
      list.push(ci);
      map.set(key, list);
    }
  }
  return map;
}

type DayStatus = "completed" | "overcame" | "missed" | "empty";

function resolveDayStatus(
  habit: Habit,
  dateKey: string,
  diffDays: number,
  dayCheckIns: HabitCheckIn[]
): DayStatus {
  const primary = dayCheckIns[0];
  if (primary) {
    if (primary.outcome === "overcame") return "overcame";
    if (primary.outcome === "relapsed") return "missed";
    return "completed";
  }

  if (diffDays < habit.streakDays) {
    return "completed";
  }
  if (diffDays === habit.streakDays && habit.streakDays > 0) {
    return "missed";
  }
  if (diffDays <= 65) {
    const seed = hashSeed(`${habit.id}-${dateKey}`) % 10;
    if (seed <= 5) {
      return habit.type === "quit" && seed === 5 ? "overcame" : "completed";
    }
    if (seed === 6 || seed === 7) {
      return "missed";
    }
  }
  return "empty";
}

export function computeExportSummary(
  habits: Habit[],
  rangeDays: ExportRangeDays
): {
  habitCount: number;
  rowCount: number;
  checkInCount: number;
  avgConsistency: number;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);

  let totalConsistency = 0;
  let totalRows = 0;
  let totalCheckIns = 0;

  for (const habit of habits) {
    const checkInsByDate = mapCheckInsByDate(habit, todayKey);
    totalCheckIns += habit.checkIns.length;
    let completed = 0;

    for (let offset = rangeDays - 1; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toDateKey(d);
      const dayCheckIns = checkInsByDate.get(key) ?? [];
      const status = resolveDayStatus(habit, key, offset, dayCheckIns);
      if (status === "completed" || status === "overcame") {
        completed += 1;
      }
      totalRows += Math.max(1, dayCheckIns.length);
    }

    totalConsistency += Math.round((completed / rangeDays) * 100);
  }

  return {
    habitCount: habits.length,
    rowCount: totalRows,
    checkInCount: totalCheckIns,
    avgConsistency:
      habits.length > 0 ? Math.round(totalConsistency / habits.length) : 0,
  };
}

export function buildHabitsCsvContent(
  habits: Habit[],
  lang: Language,
  rangeDays: ExportRangeDays
): string {
  const isAr = lang === "ar";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);

  const headers = isAr
    ? [
        "التاريخ",
        "العادة",
        "النوع",
        "السلسلة الحالية (أيام)",
        "الهدف (أيام)",
        "نسبة الهدف (%)",
        `معدل الالتزام (${rangeDays} يوم %)`,
        "الحالة اليومية",
        "السلسلة في هذا اليوم",
        "نتيجة التسجيل",
        "المزاج (1-10)",
        "شدة الرغبة (1-10)",
        "وقت التسجيل",
        "الملاحظة اليومية",
      ]
    : [
        "Date",
        "Habit",
        "Type",
        "Current Streak (Days)",
        "Goal (Days)",
        "Goal Progress (%)",
        `${rangeDays}-Day Consistency (%)`,
        "Day Status",
        "Streak On Date",
        "Check-In Outcome",
        "Mood (1-10)",
        "Craving (1-10)",
        "Check-In Time",
        "Daily Note",
      ];

  const statusLabels: Record<DayStatus, string> = isAr
    ? {
        completed: "مكتمل",
        overcame: "تجاوز رغبة",
        missed: "تعثر / غياب",
        empty: "بدون تسجيل",
      }
    : {
        completed: "Completed",
        overcame: "Overcame Urge",
        missed: "Missed / Slip",
        empty: "No Log",
      };

  const outcomeLabels: Record<HabitCheckIn["outcome"], string> = isAr
    ? {
        succeeded: "نجحت",
        overcame: "تجاوزت",
        relapsed: "انتكست",
      }
    : {
        succeeded: "Succeeded",
        overcame: "Overcame",
        relapsed: "Relapsed",
      };

  const rows: string[][] = [headers];

  for (const habit of habits) {
    const habitName = isAr ? habit.nameAr : habit.nameEn;
    const habitType = isAr
      ? habit.type === "quit"
        ? "إقلاع"
        : "بناء"
      : habit.type === "quit"
      ? "Quit"
      : "Build";
    const goalProgress = Math.min(
      100,
      Math.round((habit.streakDays / Math.max(1, habit.goalDays)) * 100)
    );
    const checkInsByDate = mapCheckInsByDate(habit, todayKey);

    // First pass: calculate statuses & overall consistency for the selected window
    const timeline: Array<{
      dateKey: string;
      status: DayStatus;
      streakOnDate: number;
      dayCheckIns: HabitCheckIn[];
    }> = [];

    let completedCount = 0;
    let runningStreak = 0;

    for (let offset = rangeDays - 1; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toDateKey(d);
      const dayCheckIns = checkInsByDate.get(key) ?? [];
      const status = resolveDayStatus(habit, key, offset, dayCheckIns);

      if (status === "completed" || status === "overcame") {
        completedCount += 1;
        runningStreak += 1;
      } else {
        runningStreak = 0;
      }

      // Ensure active streak days ending today match habit.streakDays
      const streakOnDate =
        offset < habit.streakDays && (status === "completed" || status === "overcame")
          ? habit.streakDays - offset
          : runningStreak;

      timeline.push({
        dateKey: key,
        status,
        streakOnDate,
        dayCheckIns,
      });
    }

    const summary: CsvDaySummary = {
      completedDays: completedCount,
      trackedDays: rangeDays,
      consistencyPercent: Math.round((completedCount / rangeDays) * 100),
    };

    // Emit chronological rows (newest first for readability)
    for (let i = timeline.length - 1; i >= 0; i--) {
      const entry = timeline[i];
      if (entry.dayCheckIns.length === 0) {
        rows.push([
          entry.dateKey,
          habitName,
          habitType,
          String(habit.streakDays),
          String(habit.goalDays),
          String(goalProgress),
          String(summary.consistencyPercent),
          statusLabels[entry.status],
          String(entry.streakOnDate),
          "",
          "",
          "",
          "",
          "",
        ]);
      } else {
        for (const ci of entry.dayCheckIns) {
          rows.push([
            entry.dateKey,
            habitName,
            habitType,
            String(habit.streakDays),
            String(habit.goalDays),
            String(goalProgress),
            String(summary.consistencyPercent),
            statusLabels[entry.status],
            String(entry.streakOnDate),
            outcomeLabels[ci.outcome],
            String(ci.mood),
            String(ci.craving),
            ci.timestamp,
            ci.note ?? "",
          ]);
        }
      }
    }
  }

  const csvBody = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");

  // Prepend UTF-8 BOM so Arabic text opens cleanly in Excel & Google Sheets
  return `\uFEFF${csvBody}`;
}

export function downloadHabitsCsv(
  habits: Habit[],
  lang: Language,
  rangeDays: ExportRangeDays
): string {
  const csv = buildHabitsCsvContent(habits, lang, rangeDays);
  const todayStr = toDateKey(new Date());
  const filename = `ma3ak-habits-${rangeDays}d-${todayStr}.csv`;

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}
