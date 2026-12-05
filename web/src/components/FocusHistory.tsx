import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, TrendingUp } from "lucide-react";
import { FocusSessionRecord, Language } from "../types";
import { TRANSLATIONS } from "../i18n";

interface FocusHistoryProps {
  lang: Language;
  focusHistory: FocusSessionRecord[];
}

interface ChartBarPoint {
  dateKey: string;
  dayLabel: string;
  fullDate: string;
  minutes: number;
  sessions: number;
  isToday: boolean;
}

interface CustomBarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartBarPoint }>;
  minutesUnit: string;
  sessionsUnit: string;
  sessionSingular: string;
  tooltipMinutesLabel: string;
}

const FocusBarTooltip: React.FC<CustomBarTooltipProps> = ({
  active,
  payload,
  minutesUnit,
  sessionsUnit,
  sessionSingular,
  tooltipMinutesLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg p-3 text-xs space-y-1">
      <div className="font-bold text-slate-900 dark:text-white">
        {point.fullDate}
      </div>
      <div className="flex items-center justify-between gap-4 text-[#14B8A6] font-semibold tabular-nums">
        <span>{tooltipMinutesLabel}</span>
        <span>
          {point.minutes} {minutesUnit}
        </span>
      </div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
        {point.sessions}{" "}
        {point.sessions === 1 ? sessionSingular : sessionsUnit}
      </div>
    </div>
  );
};

export const FocusHistory: React.FC<FocusHistoryProps> = ({
  lang,
  focusHistory,
}) => {
  const t = TRANSLATIONS[lang];
  const fh = t.tasks.focusHistory;

  const { chartData, weeklyTotal, todayMinutes, growthPercent } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const byDate = new Map<string, FocusSessionRecord>();
    for (const rec of focusHistory) {
      byDate.set(rec.dateKey, rec);
    }

    const shortFmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      weekday: "short",
    });
    const fullFmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });

    const points: ChartBarPoint[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const record = byDate.get(key);
      const isToday = offset === 0;

      points.push({
        dateKey: key,
        dayLabel: isToday ? fh.todayLabel : shortFmt.format(d),
        fullDate: isToday ? fh.todayLabel : fullFmt.format(d),
        minutes: record?.minutes ?? 0,
        sessions: record?.sessions ?? 0,
        isToday,
      });
    }

    const total = points.reduce((sum, p) => sum + p.minutes, 0);
    const todayMins = points[points.length - 1]?.minutes ?? 0;

    // Compare recent 3 days average vs earlier 4 days average for weekly productivity growth
    const earlierAvg =
      points.slice(0, 4).reduce((sum, p) => sum + p.minutes, 0) / 4;
    const recentAvg =
      points.slice(4).reduce((sum, p) => sum + p.minutes, 0) / 3;
    const growth =
      earlierAvg > 0
        ? Math.round(((recentAvg - earlierAvg) / earlierAvg) * 100)
        : recentAvg > 0
        ? 100
        : 0;

    return {
      chartData: points,
      weeklyTotal: total,
      todayMinutes: todayMins,
      growthPercent: growth,
    };
  }, [focusHistory, lang, fh.todayLabel]);

  return (
    <section
      aria-label={fh.title}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-6 sm:p-7 space-y-6"
    >
      {/* Header + Inline Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#14B8A6] shrink-0" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {fh.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-5 sm:gap-7 shrink-0">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {fh.weeklyTotal}
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {weeklyTotal} {t.tasks.minutes}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {fh.todayMinutes}
            </div>
            <div className="text-sm sm:text-base font-bold text-[#14B8A6] tabular-nums">
              {todayMinutes} {t.tasks.minutes}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {fh.growthLabel}
            </div>
            <div
              className={`text-sm sm:text-base font-bold tabular-nums inline-flex items-center gap-1 ${
                growthPercent >= 0
                  ? "text-[#14B8A6]"
                  : "text-amber-500 dark:text-amber-400"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>
                {growthPercent >= 0 ? `+${growthPercent}%` : `${growthPercent}%`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Bar Chart */}
      <div className="h-[220px] w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            barCategoryGap="24%"
          >
            <CartesianGrid
              strokeDasharray="4 4"
              vertical={false}
              stroke="rgba(148,163,184,0.22)"
            />
            <XAxis
              dataKey="dayLabel"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: "#94A3B8" }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#94A3B8" }}
            />
            <Tooltip
              cursor={{ fill: "rgba(148,163,184,0.1)" }}
              content={
                <FocusBarTooltip
                  minutesUnit={t.tasks.minutes}
                  sessionsUnit={fh.sessionsUnit}
                  sessionSingular={fh.sessionSingular}
                  tooltipMinutesLabel={fh.tooltipMinutes}
                />
              }
            />
            <Bar dataKey="minutes" radius={[8, 8, 0, 0]} maxBarSize={42}>
              {chartData.map((entry) => (
                <Cell
                  key={entry.dateKey}
                  fill={entry.isToday ? "#14B8A6" : "#3B82F6"}
                  fillOpacity={entry.isToday ? 1 : 0.78}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
