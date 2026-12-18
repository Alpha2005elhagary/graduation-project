import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  MessageSquareText,
  ShieldCheck,
  X,
} from "lucide-react";
import { Habit, HabitCheckIn, Language } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";
import { formatCheckInTime, getTodayDateKey, toCairoDateKey } from "../models/timezone";

interface HabitCalendarProps {
  lang: Language;
  habits: Habit[];
  selectedHabitId: string;
  // First day of the record. Nothing is shown before the user joined.
  accountStartDate?: string | null;
  onSelectHabit: (habitId: string) => void;
}

type DayStatus = "completed" | "overcame" | "missed" | "empty" | "future";

interface CalendarCell {
  dateKey: string;
  dayNumber: number;
  date: Date;
  status: DayStatus;
  checkIn?: HabitCheckIn;
  checkIns: HabitCheckIn[];
  // One entry per habit logged on this day, so "all habits" can show each one.
  habitLogs: { habitId: string; outcome: HabitCheckIn["outcome"] }[];
  hasNote: boolean;
  isToday: boolean;
}

// The colour tells what happened in the day, not which habit was logged.
const OUTCOME_COLORS: Record<HabitCheckIn["outcome"], string> = {
  succeeded: "#16A34A",
  overcame: "#3B82F6",
  relapsed: "#E11D48",
};

/**
 * The day a check-in belongs to. A check-in always carries a date key; old ones
 * may only carry display text or an ISO timestamp.
 */
function resolveCheckInDateKey(
  checkIn: HabitCheckIn,
  todayKey: string
): string | undefined {
  if (checkIn.dateKey) return checkIn.dateKey;
  if (
    checkIn.timestamp.startsWith("اليوم") ||
    checkIn.timestamp.startsWith("Today")
  ) {
    return todayKey;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(checkIn.timestamp)) {
    const key = toCairoDateKey(checkIn.timestamp);
    return key || undefined;
  }
  return undefined;
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

export const HabitCalendar: React.FC<HabitCalendarProps> = ({
  lang,
  habits,
  selectedHabitId,
  accountStartDate,
  onSelectHabit,
}) => {
  const t = TRANSLATIONS[lang];
  const cal = t.habits.calendar;
  const isRtl = lang === "ar";

  // The calendar works in Cairo days, like the saved check-ins. Using the
  // device day here made a logged day land off the grid on some devices.
  const today = useMemo(() => {
    const [year, month, day] = getTodayDateKey().split("-").map(Number);
    return new Date(year, (month || 1) - 1, day || 1);
  }, []);
  const todayKey = toDateKey(today);

  // The record starts on the day the account was created. Without a saved date
  // the earliest real check-in is the start.
  const startKey = useMemo(() => {
    const saved = accountStartDate ? toCairoDateKey(accountStartDate) : "";
    // A missing or future date falls back to a sensible start.
    if (saved && saved <= todayKey) return saved;
    if (saved) return todayKey;
    const earliest = (habits.find((h) => h.id === selectedHabitId) ?? habits[0])
      ?.checkIns.map((ci) => ci.dateKey)
      .filter((key): key is string => Boolean(key))
      .sort()[0];
    return earliest && earliest <= todayKey ? earliest : todayKey;
  }, [accountStartDate, todayKey, habits, selectedHabitId]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0..11
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  // "all" puts every habit in one grid: a day counts when any habit is logged.
  const showAllHabits = selectedHabitId === "all";
  const activeHabit = showAllHabits
    ? null
    : habits.find((h) => h.id === selectedHabitId) ?? habits[0] ?? null;
  const sourceHabits = showAllHabits
    ? habits.filter((h) => !h.archived)
    : activeHabit
    ? [activeHabit]
    : [];
  const streakDays = showAllHabits
    ? sourceHabits.reduce((max, h) => Math.max(max, h.streakDays), 0)
    : activeHabit?.streakDays ?? 0;

  const weekdayLabels = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en-US", {
      weekday: "short",
    });
    // 2026-11-15 is a Sunday
    return Array.from({ length: 7 }, (_, i) =>
      fmt.format(new Date(2026, 10, 15 + i))
    );
  }, [lang]);

  const monthTitle = useMemo(() => {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en-US", {
      month: "long",
      year: "numeric",
    }).format(new Date(viewYear, viewMonth, 1));
  }, [lang, viewYear, viewMonth]);

  const { leadingEmptyCount, cells, completedInMonth, pastDaysInMonth } =
    useMemo(() => {
      if (sourceHabits.length === 0) {
        return {
          leadingEmptyCount: 0,
          cells: [] as CalendarCell[],
          completedInMonth: 0,
          pastDaysInMonth: 0,
        };
      }

      const firstOfMonth = new Date(viewYear, viewMonth, 1);
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const leadingEmpty = firstOfMonth.getDay(); // 0 (Sun) .. 6 (Sat)

      const checkInsByDate = new Map<
        string,
        { checkIn: HabitCheckIn; habitId: string }[]
      >();
      for (const habit of sourceHabits) {
        for (const ci of habit.checkIns) {
          const key = resolveCheckInDateKey(ci, todayKey);
          if (key) {
            const existing = checkInsByDate.get(key) ?? [];
            existing.push({ checkIn: ci, habitId: habit.id });
            checkInsByDate.set(key, existing);
          }
        }
      }

      const builtCells: CalendarCell[] = [];
      let completedCount = 0;
      let pastCount = 0;

      for (let day = 1; day <= daysInMonth; day++) {
        const cellDate = new Date(viewYear, viewMonth, day);
        const key = toDateKey(cellDate);
        const diffDays = Math.round(
          (today.getTime() - cellDate.getTime()) / (1000 * 60 * 60 * 24)
        );
        const dayEntries = checkInsByDate.get(key) ?? [];
        const dayCheckIns = dayEntries.map((entry) => entry.checkIn);
        // A habit can be logged twice in one day; show it once.
        const habitLogs: CalendarCell["habitLogs"] = [];
        for (const entry of dayEntries) {
          if (!habitLogs.some((log) => log.habitId === entry.habitId)) {
            habitLogs.push({
              habitId: entry.habitId,
              outcome: entry.checkIn.outcome,
            });
          }
        }
        const checkIn = dayCheckIns[0];
        const hasNote = dayCheckIns.some((c) => Boolean(c.note?.trim()));
        const beforeStart = key < startKey;

        let status: DayStatus = "empty";

        if (diffDays < 0) {
          status = "future";
        } else if (beforeStart) {
          // No record exists for these days.
          status = "empty";
        } else if (checkIn) {
          status =
            checkIn.outcome === "overcame"
              ? "overcame"
              : checkIn.outcome === "relapsed"
              ? "missed"
              : "completed";
        } else if (diffDays < streakDays) {
          status = "completed";
        }

        if (diffDays >= 0 && !beforeStart) {
          pastCount += 1;
          if (status === "completed" || status === "overcame") {
            completedCount += 1;
          }
        }

        builtCells.push({
          dateKey: key,
          dayNumber: day,
          date: cellDate,
          status,
          checkIn,
          checkIns: dayCheckIns,
          habitLogs,
          hasNote,
          isToday: key === todayKey,
        });
      }

      return {
        leadingEmptyCount: leadingEmpty,
        cells: builtCells,
        completedInMonth: completedCount,
        pastDaysInMonth: pastCount,
      };
    }, [
      sourceHabits,
      streakDays,
      viewYear,
      viewMonth,
      today,
      todayKey,
      startKey,
    ]);

  const consistencyPct =
    pastDaysInMonth > 0
      ? Math.round((completedInMonth / pastDaysInMonth) * 100)
      : 0;

  const selectedCell =
    cells.find((c) => c.dateKey === selectedDateKey) ??
    cells.find((c) => c.isToday) ??
    cells[cells.length - 1] ??
    null;

  const goToPrevMonth = () => {
    setHoveredDateKey(null);
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    setHoveredDateKey(null);
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToToday = () => {
    setHoveredDateKey(null);
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDateKey(todayKey);
  };

  const isViewingCurrentMonth =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

  if (sourceHabits.length === 0) return null;

  const selectedDateFormatted = selectedCell
    ? new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
      }).format(selectedCell.date)
    : "";

  const selectedStatusLabel = selectedCell
    ? selectedCell.status === "completed"
      ? cal.statusCompleted
      : selectedCell.status === "overcame"
      ? cal.statusOvercame
      : selectedCell.status === "missed"
      ? cal.statusRelapsed
      : selectedCell.status === "future"
      ? cal.statusFuture
      : cal.statusEmpty
    : "";

  const formatTooltipDate = (date: Date) =>
    new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(date);

  return (
    <section
      id="habit-calendar-section"
      aria-label={cal.title}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-4 sm:p-7 space-y-5 sm:space-y-6 min-w-0 max-w-full"
    >
      {/* Header + Habit Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarDays className="w-5 h-5 text-[#14B8A6] shrink-0" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
            {cal.title}
          </h2>
        </div>

        {/* Habit Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl w-full lg:w-auto max-w-full">
          <button
            type="button"
            onClick={() => {
              setHoveredDateKey(null);
              onSelectHabit("all");
            }}
            className={`min-h-[38px] sm:min-h-[34px] px-3 sm:px-3.5 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
              showAllHabits
                ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span>{lang === "ar" ? "كل العادات" : "All habits"}</span>
          </button>
          {habits.map((habit) => (
            <button
              key={habit.id}
              type="button"
              onClick={() => {
                setHoveredDateKey(null);
                onSelectHabit(habit.id);
              }}
              className={`min-h-[38px] sm:min-h-[34px] px-3 sm:px-3.5 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                !showAllHabits && activeHabit?.id === habit.id
                  ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>{lang === "ar" ? habit.nameAr : habit.nameEn}</span>
              {habit.archived && (
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  ({t.habits.archive.archivedTag})
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Month Controls + Monthly Summary Metrics */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 sm:gap-5 pb-4 sm:pb-5 border-b border-slate-100 dark:border-slate-800 min-w-0">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 min-w-0">
          <button
            type="button"
            onClick={goToPrevMonth}
            aria-label={cal.prevMonth}
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#2A374C] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            {isRtl ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>

          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white min-w-0 flex-1 sm:flex-initial sm:min-w-[148px] text-center tabular-nums truncate">
            {monthTitle}
          </h3>

          <button
            type="button"
            onClick={goToNextMonth}
            aria-label={cal.nextMonth}
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#2A374C] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            {isRtl ? (
              <ChevronLeft className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>

          {!isViewingCurrentMonth && (
            <button
              type="button"
              onClick={goToToday}
              className="min-h-[40px] sm:min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-[#0F766E] dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/35 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 cursor-pointer"
            >
              {cal.todayBtn}
            </button>
          )}
        </div>

        {/* Calm Monthly Summary Metrics */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-3.5 min-w-0">
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#111A2B]/65 border border-slate-200/70 dark:border-[#2A374C] px-2.5 sm:px-3.5 py-2 sm:py-2.5 space-y-0.5 min-w-0">
            <div className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 leading-tight truncate">
              {cal.completedDays}
            </div>
            <div className="text-xs sm:text-base font-bold text-slate-900 dark:text-white tabular-nums truncate">
              {completedInMonth} / {pastDaysInMonth}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/90 dark:bg-[#111A2B]/65 border border-slate-200/70 dark:border-[#2A374C] px-2.5 sm:px-3.5 py-2 sm:py-2.5 space-y-0.5 min-w-0">
            <div className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 leading-tight truncate">
              {cal.monthlyConsistency}
            </div>
            <div className="text-xs sm:text-base font-bold text-[#14B8A6] tabular-nums truncate">
              {consistencyPct}%
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/90 dark:bg-[#111A2B]/65 border border-slate-200/70 dark:border-[#2A374C] px-2.5 sm:px-3.5 py-2 sm:py-2.5 space-y-0.5 min-w-0">
            <div className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 leading-tight truncate">
              {cal.currentStreak}
            </div>
            <div className="text-xs sm:text-base font-bold text-[#3B82F6] dark:text-blue-400 tabular-nums truncate">
              {formatStreakDays(streakDays, lang)}
            </div>
          </div>
        </div>
      </div>

      {/* 7-Column Monthly Grid */}
      <div className="space-y-1.5 sm:space-y-2 min-w-0">
        <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
          {weekdayLabels.map((wd) => (
            <div
              key={wd}
              className="py-1 text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: leadingEmptyCount }, (_, idx) => (
            <div key={`empty-${idx}`} aria-hidden="true" className="h-9 sm:h-11" />
          ))}

          {cells.map((cell, cellIdx) => {
            const isSelected = selectedCell?.dateKey === cell.dateKey;
            const isCompletedDay =
              cell.status === "completed" || cell.status === "overcame";
            const isHovered = isCompletedDay && hoveredDateKey === cell.dateKey;
            const colIndex = (leadingEmptyCount + cellIdx) % 7;

            const horizontalAlignClass =
              colIndex <= 1
                ? "start-0"
                : colIndex >= 5
                ? "end-0"
                : "left-1/2 -translate-x-1/2";

            const notesList = cell.checkIns.filter((ci) =>
              Boolean(ci.note?.trim())
            );

            let cellClasses =
              "bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800";
            if (cell.status === "completed") {
              cellClasses =
                "bg-[#16A34A] text-white hover:bg-[#15803D] shadow-xs";
            } else if (cell.status === "overcame") {
              cellClasses =
                "bg-[#3B82F6] text-white hover:bg-blue-600 shadow-xs";
            } else if (cell.status === "missed") {
              cellClasses =
                "bg-[#E11D48] text-white hover:bg-rose-700 shadow-xs";
            } else if (cell.status === "future") {
              cellClasses =
                "bg-transparent text-slate-300 dark:text-slate-600 cursor-default";
            }

            return (
              <div
                key={cell.dateKey}
                className="relative"
                onMouseEnter={() => {
                  if (isCompletedDay) setHoveredDateKey(cell.dateKey);
                }}
                onMouseLeave={() => {
                  if (hoveredDateKey === cell.dateKey) setHoveredDateKey(null);
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  onFocus={() => {
                    if (isCompletedDay) setHoveredDateKey(cell.dateKey);
                  }}
                  onBlur={() => {
                    if (hoveredDateKey === cell.dateKey) setHoveredDateKey(null);
                  }}
                  aria-label={`${cell.dayNumber} · ${cell.status}${
                    cell.hasNote ? ` · ${cal.hasNoteHint}` : ""
                  }`}
                  aria-pressed={isSelected}
                  aria-describedby={
                    isHovered ? `cal-note-popover-${cell.dateKey}` : undefined
                  }
                  className={`relative w-full h-9 sm:h-11 rounded-lg sm:rounded-xl text-xs sm:text-sm font-bold tabular-nums flex items-center justify-center gap-1 transition-all cursor-pointer ${cellClasses} ${
                    cell.isToday
                      ? "ring-2 ring-slate-900 dark:ring-slate-100 ring-offset-1 sm:ring-offset-2 ring-offset-white dark:ring-offset-[#182235]"
                      : ""
                  } ${
                    isSelected && !cell.isToday
                      ? "ring-2 ring-[#3B82F6] ring-offset-1 ring-offset-white dark:ring-offset-[#182235]"
                      : ""
                  }`}
                >
                  <span className="flex flex-col items-center justify-center leading-none gap-[3px]">
                    <span>{cell.dayNumber}</span>
                    {showAllHabits && cell.habitLogs.length > 0 && (
                      <span
                        className="flex items-center gap-[3px]"
                        aria-hidden="true"
                      >
                        {cell.habitLogs.slice(0, 5).map((log) => (
                          <span
                            key={log.habitId}
                            className="w-1 h-1 sm:w-[5px] sm:h-[5px] rounded-full ring-1 ring-white/70 dark:ring-slate-900/50"
                            style={{ backgroundColor: OUTCOME_COLORS[log.outcome] }}
                          />
                        ))}
                      </span>
                    )}
                  </span>
                  {isCompletedDay && cell.hasNote && (
                    <MessageSquareText
                      className="absolute top-0.5 end-1 sm:top-1 sm:end-1.5 w-2.5 h-2.5 text-white/90 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {/* Hover / Focus Popover for Completed Days */}
                {isHovered && (
                  <div
                    id={`cal-note-popover-${cell.dateKey}`}
                    role="tooltip"
                    className={`hidden sm:block absolute bottom-full mb-2.5 ${horizontalAlignClass} z-30 w-64 sm:w-72 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 shadow-[0_14px_34px_rgba(15,23,42,0.18)] p-3.5 pointer-events-none text-start space-y-2.5`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatTooltipDate(cell.date)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          cell.status === "overcame"
                            ? "text-[#3B82F6] dark:text-blue-400"
                            : "text-[#0F766E] dark:text-teal-300"
                        }`}
                      >
                        {cell.status === "overcame" ? (
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {cell.status === "overcame"
                            ? cal.legendOvercame
                            : cal.legendCompleted}
                        </span>
                      </span>
                    </div>

                    {notesList.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <MessageSquareText className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                          <span>{cal.noteTooltipLabel}</span>
                        </div>
                        <div className="space-y-1.5">
                          {notesList.slice(0, 3).map((ci) => (
                            <div
                              key={ci.id}
                              className="rounded-xl bg-slate-50 dark:bg-slate-800/75 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                            >
                              <p>{ci.note}</p>
                              {ci.timestamp && (
                                <span className="block mt-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {formatCheckInTime(ci.timestamp, lang)}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                        {cal.noNoteTooltip}
                      </p>
                    )}

                    {cell.checkIn && (
                      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {t.habits.lastMood}: {cell.checkIn.mood}/10
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t.habits.lastCraving}: {cell.checkIn.craving}/10
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Day Inspection + Spacious Legend */}
      <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
        {selectedCell && (
          <div className="rounded-xl bg-slate-50/85 dark:bg-[#111A2B]/60 border border-slate-200/70 dark:border-[#2A374C] px-4 py-3 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white tabular-nums">
                {selectedCell.status === "completed" && (
                  <Check className="w-4 h-4 text-[#14B8A6] shrink-0" />
                )}
                {selectedCell.status === "overcame" && (
                  <ShieldCheck className="w-4 h-4 text-[#3B82F6] shrink-0" />
                )}
                {selectedCell.status === "missed" && (
                  <X className="w-4 h-4 text-rose-500 shrink-0" />
                )}
                <span>{selectedDateFormatted}</span>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {selectedStatusLabel}
              </span>
              {selectedCell.checkIn && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span className="tabular-nums">
                    {t.habits.lastMood}: <strong className="font-semibold text-slate-800 dark:text-slate-100">{selectedCell.checkIn.mood}/10</strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span className="tabular-nums">
                    {t.habits.lastCraving}: <strong className="font-semibold text-slate-800 dark:text-slate-100">{selectedCell.checkIn.craving}/10</strong>
                  </span>
                </>
              )}
            </div>

            {showAllHabits && selectedCell.habitLogs.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-500 dark:text-slate-400">
                  {cal.loggedHabitsLabel}:
                </span>
                {selectedCell.habitLogs.map((log) => {
                  const habit = habits.find((h) => h.id === log.habitId);
                  return (
                    <span
                      key={log.habitId}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: OUTCOME_COLORS[log.outcome] }}
                        aria-hidden="true"
                      />
                      <span
                        className={
                          log.outcome === "relapsed"
                            ? "text-rose-600 dark:text-rose-300"
                            : "text-slate-700 dark:text-slate-200"
                        }
                      >
                        {habit
                          ? lang === "ar"
                            ? habit.nameAr
                            : habit.nameEn
                          : ""}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}

            {selectedCell.checkIns.some((c) => Boolean(c.note?.trim())) && (
              <div className="flex flex-wrap items-start gap-2 pt-1 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                <MessageSquareText className="w-3.5 h-3.5 text-[#14B8A6] mt-0.5 shrink-0" />
                <div className="space-y-1">
                  {selectedCell.checkIns
                    .filter((c) => Boolean(c.note?.trim()))
                    .map((c) => (
                      <p key={c.id}>{c.note}</p>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Calm Legend */}
        <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-2 text-xs sm:text-[13px] font-medium text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#16A34A] shrink-0" aria-hidden="true" />
            <span>{cal.legendCompleted}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#3B82F6] shrink-0" aria-hidden="true" />
            <span>{cal.legendOvercame}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#E11D48] shrink-0" aria-hidden="true" />
            <span>{cal.legendMissed}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <MessageSquareText className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" aria-hidden="true" />
            <span>{cal.hasNoteHint}</span>
          </span>
        </div>

        {/* Meaning of the small dots inside a day */}
        {showAllHabits && habits.length > 1 && (
          <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-2 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              {cal.habitsColorsLabel}:
            </span>
            {(
              [
                ["succeeded", cal.legendCompleted],
                ["overcame", cal.legendOvercame],
                ["relapsed", cal.legendMissed],
              ] as const
            ).map(([outcome, label]) => (
              <span
                key={outcome}
                className="inline-flex items-center gap-1.5 min-w-0"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: OUTCOME_COLORS[outcome] }}
                  aria-hidden="true"
                />
                <span className="truncate max-w-[9rem]">{label}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
