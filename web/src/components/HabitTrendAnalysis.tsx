import React, { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { Activity } from "lucide-react";
import { DailyReflection, Habit, Language } from "../types";
import { TRANSLATIONS } from "../i18n";
import {
  DailyMoodSuccessPoint,
  buildHabitTrendAnalysis,
} from "../models/habitTrendCorrelation";

interface HabitTrendAnalysisProps {
  lang: Language;
  habits: Habit[];
  reflections: DailyReflection[];
}

type ChartView = "timeline" | "scatter";

const BAND_COLORS: Record<"low" | "steady" | "calm", string> = {
  low: "#F59E0B",
  steady: "#3B82F6",
  calm: "#14B8A6",
};

export const HabitTrendAnalysis: React.FC<HabitTrendAnalysisProps> = ({
  lang,
  habits,
  reflections,
}) => {
  const t = TRANSLATIONS[lang];
  const ht = t.dashboard.habitTrendAnalysis;

  const [selectedHabitId, setSelectedHabitId] = useState<string>("all");
  const [chartView, setChartView] = useState<ChartView>("timeline");

  const report = useMemo(
    () => buildHabitTrendAnalysis(habits, reflections, selectedHabitId, lang),
    [habits, reflections, selectedHabitId, lang]
  );

  const formattedR = `${report.correlationR >= 0 ? "+" : ""}${report.correlationR.toFixed(2)}`;

  return (
    <section
      aria-label={ht.sectionTitle}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-6 sm:p-7 space-y-6"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-[#3B82F6] shrink-0" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {ht.sectionTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Chart View Switcher (30-Day Timeline vs Correlation Scatter Plot) */}
          <div
            role="group"
            aria-label={ht.sectionTitle}
            className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl"
          >
            {(
              [
                { key: "timeline" as ChartView, label: ht.viewTimeline },
                { key: "scatter" as ChartView, label: ht.viewScatter },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setChartView(opt.key)}
                aria-pressed={chartView === opt.key}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  chartView === opt.key
                    ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Habit Selector */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
            <button
              type="button"
              onClick={() => setSelectedHabitId("all")}
              aria-pressed={selectedHabitId === "all"}
              className={`min-h-[34px] px-3.5 py-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedHabitId === "all"
                  ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {ht.allHabits}
            </button>

            {habits.map((habit) => (
              <button
                key={habit.id}
                type="button"
                onClick={() => setSelectedHabitId(habit.id)}
                aria-pressed={selectedHabitId === habit.id}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              {ht.correlationLabel}
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-lg font-bold text-[#3B82F6] tabular-nums">
                {formattedR}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                · {ht.strengthLabels[report.strength]}
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {ht.avgMoodLabel}
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {report.avgMood} / 10
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {ht.avgSuccessLabel}
            </div>
            <div className="text-lg font-bold text-[#14B8A6] tabular-nums mt-0.5">
              {report.avgSuccessPct}%
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {ht.peakMoodZoneLabel}
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {ht.bandLabels[report.bestMoodBand.band]} ·{" "}
              <span className="text-[#14B8A6]">
                {report.bestMoodBand.avgSuccessPct}%
              </span>
            </div>
          </div>
        </div>

        {/* Unboxed Legend */}
        {chartView === "timeline" ? (
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full bg-[#14B8A6] shrink-0"
                aria-hidden="true"
              />
              <span>{ht.successLegend}</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full bg-[#3B82F6] shrink-0"
                aria-hidden="true"
              />
              <span>{ht.moodLegend}</span>
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
            {(["low", "steady", "calm"] as const).map((band) => (
              <span key={band} className="inline-flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: BAND_COLORS[band] }}
                  aria-hidden="true"
                />
                <span>{ht.bandLabels[band]}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Recharts Visualization (dir="ltr" for accurate SVG pointer coordinates) */}
      <div className="w-full h-[270px] sm:h-[290px]" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          {chartView === "timeline" ? (
            <ComposedChart
              data={report.points}
              margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="habitSuccessFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--border-subtle)"
              />

              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                interval={4}
                tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                dy={8}
              />

              <YAxis
                yAxisId="left"
                domain={[0, 100]}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
                tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
              />

              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[1, 10]}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
              />

              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const point = payload[0].payload as DailyMoodSuccessPoint;
                  return (
                    <div
                      dir={lang === "ar" ? "rtl" : "ltr"}
                      className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 shadow-lg px-4 py-3 text-xs space-y-1.5"
                    >
                      <div className="font-semibold text-slate-500 dark:text-slate-400">
                        {point.fullDate}
                      </div>
                      <div className="flex items-center justify-between gap-5 font-bold text-[#14B8A6] tabular-nums">
                        <span>{ht.tooltipSuccess}</span>
                        <span>{point.successScore}%</span>
                      </div>
                      <div className="flex items-center justify-between gap-5 font-bold text-[#3B82F6] tabular-nums">
                        <span>{ht.tooltipMood}</span>
                        <span>{point.moodScore} / 10</span>
                      </div>
                      <div className="flex items-center justify-between gap-5 text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>{ht.tooltipCraving}</span>
                        <span>{point.cravingScore} / 10</span>
                      </div>
                    </div>
                  );
                }}
              />

              <Area
                yAxisId="left"
                type="monotone"
                dataKey="successScore"
                name={ht.successLegend}
                stroke="#14B8A6"
                strokeWidth={2.5}
                fill="url(#habitSuccessFill)"
                activeDot={{
                  r: 5,
                  strokeWidth: 2,
                  stroke: "#FFFFFF",
                  fill: "#14B8A6",
                }}
              />

              <Line
                yAxisId="right"
                type="monotone"
                dataKey="moodScore"
                name={ht.moodLegend}
                stroke="#3B82F6"
                strokeWidth={2.25}
                dot={false}
                activeDot={{
                  r: 5,
                  strokeWidth: 2,
                  stroke: "#FFFFFF",
                  fill: "#3B82F6",
                }}
              />
            </ComposedChart>
          ) : (
            <ScatterChart margin={{ top: 12, right: 16, left: -8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />

              <XAxis
                type="number"
                dataKey="moodScore"
                name={ht.moodAxisLabel}
                domain={[1, 10]}
                tickCount={10}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
              />

              <YAxis
                type="number"
                dataKey="successScore"
                name={ht.successAxisLabel}
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
              />

              <ZAxis
                type="number"
                dataKey="cravingScore"
                range={[65, 190]}
                name={ht.tooltipCraving}
              />

              <Tooltip
                cursor={{ strokeDasharray: "3 3" }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const point = payload[0].payload as DailyMoodSuccessPoint;
                  return (
                    <div
                      dir={lang === "ar" ? "rtl" : "ltr"}
                      className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 shadow-lg px-4 py-3 text-xs space-y-1.5"
                    >
                      <div className="font-semibold text-slate-500 dark:text-slate-400">
                        {point.fullDate}
                      </div>
                      <div className="flex items-center justify-between gap-5 font-bold text-[#3B82F6] tabular-nums">
                        <span>{ht.tooltipMood}</span>
                        <span>{point.moodScore} / 10</span>
                      </div>
                      <div className="flex items-center justify-between gap-5 font-bold text-[#14B8A6] tabular-nums">
                        <span>{ht.tooltipSuccess}</span>
                        <span>{point.successScore}%</span>
                      </div>
                      <div className="flex items-center justify-between gap-5 text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>{ht.tooltipCraving}</span>
                        <span>{point.cravingScore} / 10</span>
                      </div>
                    </div>
                  );
                }}
              />

              <Scatter data={report.points}>
                {report.points.map((point) => (
                  <Cell
                    key={point.dateKey}
                    fill={BAND_COLORS[point.moodBand]}
                    fillOpacity={0.85}
                  />
                ))}
              </Scatter>
            </ScatterChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Mood-Zone Trigger Breakdown (3-Column Hairline Grid + Insight Summary) */}
      <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {ht.triggerBreakdownTitle}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:divide-x md:divide-slate-100 dark:md:divide-slate-800 rtl:md:divide-x-reverse">
          {report.bandSummaries.map((band, idx) => {
            const topHabit = lang === "ar" ? band.topHabitAr : band.topHabitEn;
            const triggerHabit =
              lang === "ar" ? band.triggerHabitAr : band.triggerHabitEn;

            return (
              <div
                key={band.band}
                className={`space-y-2 ${
                  idx > 0 ? "md:ps-5 pt-4 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: BAND_COLORS[band.band] }}
                      aria-hidden="true"
                    />
                    <span>{ht.bandLabels[band.band]}</span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {band.daysCount} {ht.daysUnit}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {band.avgSuccessPct}%
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {ht.avgCravingShort} {band.avgCraving}/10
                  </span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  {topHabit && (
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">
                        {ht.bestPerformedLabel}{" "}
                      </span>
                      <span className="font-semibold text-[#0F766E] dark:text-teal-300">
                        {topHabit}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      {ht.mostTriggeredLabel}{" "}
                    </span>
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      {triggerHabit ?? ht.noTriggerRecorded}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
          {lang === "ar" ? report.insightAr : report.insightEn}
        </p>
      </div>
    </section>
  );
};
