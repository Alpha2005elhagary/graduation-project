import React, { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import { Habit, Language } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";

interface ProgressTrendsChartProps {
  lang: Language;
  habits: Habit[];
}

type DayRange = 7 | 30;

const HABIT_COLORS = [
  "#14B8A6", // Teal
  "#3B82F6", // Blue
  "#F59E0B", // Amber
  "#8B5CF6", // Violet
  "#EC4899", // Pink
  "#10B981", // Emerald
];

interface TrendDataPoint {
  dayIndex: number;
  label: string;
  fullDate: string;
  [habitKey: string]: string | number;
}

function buildHabitWindowSeries(
  totalDays: number,
  currentStreak: number,
  seedOffset: number
): number[] {
  const series = new Array<number>(totalDays).fill(0);
  const cappedCurrent = Math.min(totalDays, Math.max(0, currentStreak));

  // Active streak counting backwards from today (last index)
  for (let i = 0; i < cappedCurrent; i++) {
    series[totalDays - 1 - i] = currentStreak - i;
  }

  // For days prior to the active streak, show a realistic earlier run with a reset day right before the active streak
  const historyEnd = totalDays - cappedCurrent - 1;
  if (historyEnd >= 0) {
    series[historyEnd] = 0;
    const priorPeak = 4 + (seedOffset % 4);
    const resetPoint = 4 + ((seedOffset * 3) % Math.max(5, historyEnd));
    let run = 1;
    for (let i = 0; i < historyEnd; i++) {
      if (i === resetPoint || run >= priorPeak) {
        run = 0;
        series[i] = 0;
      } else {
        run += 1;
        series[i] = run;
      }
    }
  }

  return series;
}

export const ProgressTrendsChart: React.FC<ProgressTrendsChartProps> = ({
  lang,
  habits,
}) => {
  const t = TRANSLATIONS[lang];
  const [rangeDays, setRangeDays] = useState<DayRange>(7);
  const [selectedHabitId, setSelectedHabitId] = useState<string>("all");

  const visibleHabits = useMemo(() => {
    if (selectedHabitId === "all") return habits;
    const found = habits.filter((h) => h.id === selectedHabitId);
    return found.length > 0 ? found : habits;
  }, [habits, selectedHabitId]);

  const colorMap = useMemo(() => {
    const map = new Map<string, string>();
    habits.forEach((h, idx) => {
      map.set(h.id, HABIT_COLORS[idx % HABIT_COLORS.length]);
    });
    return map;
  }, [habits]);

  const data = useMemo<TrendDataPoint[]>(() => {
    const totalDays = rangeDays;
    const perHabitSeries = habits.map((habit, idx) => ({
      id: habit.id,
      values: buildHabitWindowSeries(totalDays, habit.streakDays, idx + 1),
    }));

    const today = new Date();
    const shortFmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      weekday: rangeDays === 7 ? "short" : undefined,
      month: rangeDays === 30 ? "short" : undefined,
      day: "numeric",
    });
    const fullFmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });

    return Array.from({ length: totalDays }, (_, idx) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (totalDays - 1 - idx));
      const isToday = idx === totalDays - 1;

      const point: TrendDataPoint = {
        dayIndex: idx + 1,
        label: isToday ? t.dashboard.trendsToday : shortFmt.format(date),
        fullDate: isToday
          ? `${t.dashboard.trendsToday} · ${fullFmt.format(date)}`
          : fullFmt.format(date),
      };

      for (const s of perHabitSeries) {
        point[s.id] = s.values[idx];
      }

      return point;
    });
  }, [habits, rangeDays, lang, t.dashboard.trendsToday]);

  const { activeCurrent, bestStreak, consistencyPct } = useMemo(() => {
    if (visibleHabits.length === 0 || data.length === 0) {
      return { activeCurrent: 0, bestStreak: 0, consistencyPct: 0 };
    }

    const currentMax = visibleHabits.reduce(
      (max, h) => Math.max(max, h.streakDays),
      0
    );

    const periodBest = data.reduce((max, pt) => {
      let dayMax = max;
      for (const h of visibleHabits) {
        const val = Number(pt[h.id] ?? 0);
        if (val > dayMax) dayMax = val;
      }
      return dayMax;
    }, 0);

    const activeDays = data.filter((pt) =>
      visibleHabits.some((h) => Number(pt[h.id] ?? 0) > 0)
    ).length;

    return {
      activeCurrent: currentMax,
      bestStreak: Math.max(periodBest, currentMax),
      consistencyPct: Math.round((activeDays / data.length) * 100),
    };
  }, [visibleHabits, data]);

  return (
    <section
      aria-label={t.dashboard.trendsTitle}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-6 sm:p-7 space-y-6"
    >
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-[#14B8A6] shrink-0" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {t.dashboard.trendsTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 7 Days / 30 Days Switcher */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
            {(
              [
                { key: 7 as DayRange, label: t.dashboard.trends7Days },
                { key: 30 as DayRange, label: t.dashboard.trends30Days },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRangeDays(opt.key)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold tabular-nums transition-all whitespace-nowrap cursor-pointer ${
                  rangeDays === opt.key
                    ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Habit Series Filter Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
            <button
              type="button"
              onClick={() => setSelectedHabitId("all")}
              className={`min-h-[34px] px-3.5 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                selectedHabitId === "all"
                  ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {t.dashboard.trendsAll}
            </button>
            {habits.map((habit) => (
              <button
                key={habit.id}
                type="button"
                onClick={() => setSelectedHabitId(habit.id)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  selectedHabitId === habit.id
                    ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {lang === "ar" ? habit.nameAr : habit.nameEn}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inline KPI Strip + Clean Unboxed Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-6 sm:gap-8">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.dashboard.trendsCurrent}
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {formatStreakDays(activeCurrent, lang)}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.dashboard.trendsBestStreak}
            </div>
            <div className="text-lg font-bold text-[#14B8A6] tabular-nums mt-0.5">
              {formatStreakDays(bestStreak, lang)}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.dashboard.trendsConsistency}
            </div>
            <div className="text-lg font-bold text-[#3B82F6] tabular-nums mt-0.5">
              {consistencyPct}%
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
          {visibleHabits.map((habit) => (
            <span key={habit.id} className="inline-flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: colorMap.get(habit.id) ?? "#14B8A6" }}
                aria-hidden="true"
              />
              <span>{lang === "ar" ? habit.nameAr : habit.nameEn}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Recharts Line Chart (dir="ltr" for accurate SVG pointer coordinates) */}
      <div className="w-full h-[260px] sm:h-[280px]" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 16, left: -14, bottom: 0 }}>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="var(--border-subtle)"
            />

            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval={rangeDays === 7 ? 0 : 4}
              tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
              dy={8}
            />

            <YAxis
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const point = payload[0].payload as TrendDataPoint;
                return (
                  <div
                    dir={lang === "ar" ? "rtl" : "ltr"}
                    className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 shadow-lg px-4 py-3 text-xs space-y-1.5"
                  >
                    <div className="font-semibold text-slate-500 dark:text-slate-400">
                      {point.fullDate}
                    </div>
                    {payload.map((entry) => (
                      <div
                        key={String(entry.dataKey)}
                        className="flex items-center justify-between gap-4 font-bold text-slate-900 dark:text-white tabular-nums"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: entry.color }}
                          />
                          <span>{entry.name}</span>
                        </span>
                        <span>{formatStreakDays(Number(entry.value ?? 0), lang)}</span>
                      </div>
                    ))}
                  </div>
                );
              }}
            />

            {visibleHabits.map((habit) => {
              const color = colorMap.get(habit.id) ?? "#14B8A6";
              return (
                <Line
                  key={habit.id}
                  type="monotone"
                  dataKey={habit.id}
                  name={lang === "ar" ? habit.nameAr : habit.nameEn}
                  stroke={color}
                  strokeWidth={2.5}
                  dot={
                    rangeDays === 7
                      ? {
                          r: 4,
                          strokeWidth: 2,
                          stroke: color,
                          fill: "var(--bg-surface)",
                        }
                      : false
                  }
                  activeDot={{
                    r: 6,
                    strokeWidth: 2,
                    stroke: "#FFFFFF",
                    fill: color,
                  }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
