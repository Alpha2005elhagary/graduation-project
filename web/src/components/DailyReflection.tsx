import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Bot,
  Check,
  MoonStar,
  RefreshCw,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  DailyReflection as DailyReflectionEntry,
  Habit,
  Language,
  ScreenId,
  WeeklySentimentDay,
} from "../types";
import { TRANSLATIONS } from "../i18n";
import {
  buildLocalWeeklySentiment,
  toReflectionDateKey,
} from "../utils/reflectionSentiment";

interface DailyReflectionProps {
  lang: Language;
  userName: string;
  habits: Habit[];
  reflections: DailyReflectionEntry[];
  onSaveReflection: (content: string, bedtimeMood: number) => void;
  onDeleteReflection: (id: string) => void;
  onNavigate: (screen: ScreenId) => void;
}

interface AiSummaryState {
  trendDirection?: string;
  headline?: string;
  summaryParagraph?: string;
  themes?: string[];
  coachNote?: string;
  dailyScores?: Array<{
    dateKey: string;
    sentimentScore: number;
    moodLabel: string;
  }>;
}

interface SentimentTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: WeeklySentimentDay }>;
  scoreLabel: string;
}

const SentimentChartTooltip: React.FC<SentimentTooltipProps> = ({
  active,
  payload,
  scoreLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="max-w-[230px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg p-3 text-xs space-y-1">
      <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
        <span>{point.dayLabel}</span>
        <span className="text-[#3B82F6] dark:text-blue-400 tabular-nums">
          {point.sentimentScore}%
        </span>
      </div>
      <div className="text-[11px] font-medium text-[#14B8A6]">
        {scoreLabel}: {point.moodLabel}
      </div>
      {point.snippet && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-0.5">
          {point.snippet}
        </p>
      )}
    </div>
  );
};

export const DailyReflection: React.FC<DailyReflectionProps> = ({
  lang,
  userName,
  habits,
  reflections,
  onSaveReflection,
  onDeleteReflection,
  onNavigate,
}) => {
  const t = TRANSLATIONS[lang];
  const refCopy = t.dashboard.reflection;
  const todayKey = useMemo(() => toReflectionDateKey(new Date()), []);
  const tonightEntry = reflections.find((r) => r.dateKey === todayKey);

  const [thought, setThought] = useState(tonightEntry?.content ?? "");
  const [bedtimeMood, setBedtimeMood] = useState(
    tonightEntry?.bedtimeMood ?? 7
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiOverride, setAiOverride] = useState<AiSummaryState | undefined>(
    undefined
  );

  const analysis = useMemo(
    () => buildLocalWeeklySentiment(reflections, lang, aiOverride),
    [reflections, lang, aiOverride]
  );

  const runAiSentimentAnalysis = async (
    entriesToAnalyze: DailyReflectionEntry[]
  ) => {
    if (entriesToAnalyze.length === 0) return;
    setIsAnalyzing(true);
    try {
      const response = await fetch("/api/coach/reflection-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userName,
          lang,
          reflections: entriesToAnalyze.slice(0, 7).map((r) => ({
            dateKey: r.dateKey,
            content: r.content,
            bedtimeMood: r.bedtimeMood,
          })),
          habits: habits.map((h) => ({
            name: lang === "ar" ? h.nameAr : h.nameEn,
            type: h.type,
            streakDays: h.streakDays,
          })),
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as AiSummaryState;
        if (data.headline && data.summaryParagraph) {
          setAiOverride(data);
        }
      }
    } catch {
      // Keep local sentiment baseline seamlessly if AI endpoint is unavailable
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = thought.trim();
    if (!trimmed) return;

    onSaveReflection(trimmed, bedtimeMood);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3200);

    // Synthesize updated reflections including tonight's entry with AI Coach
    const updatedList: DailyReflectionEntry[] = [
      {
        id: tonightEntry?.id ?? `ref-${Date.now()}`,
        dateKey: todayKey,
        timestamp: "",
        content: trimmed,
        bedtimeMood,
      },
      ...reflections.filter((r) => r.dateKey !== todayKey),
    ];
    await runAiSentimentAnalysis(updatedList);
  };

  const directionLabel =
    analysis.trendDirection === "upward"
      ? refCopy.directionUpward
      : analysis.trendDirection === "recovering"
      ? refCopy.directionRecovering
      : refCopy.directionSteady;

  const formatEntryDate = (dateKey: string) => {
    if (dateKey === todayKey) {
      return lang === "ar" ? "الليلة" : "Tonight";
    }
    const [y, m, d] = dateKey.split("-").map(Number);
    if (!y || !m || !d) return dateKey;
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      month: "short",
      day: "numeric",
    }).format(new Date(y, m - 1, d));
  };

  return (
    <section
      aria-label={refCopy.sectionTitle}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-6 sm:p-7 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <MoonStar className="w-5 h-5 text-[#3B82F6] dark:text-blue-400 shrink-0" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {refCopy.sectionTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => runAiSentimentAnalysis(reflections)}
          disabled={isAnalyzing || reflections.length === 0}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-xs sm:text-sm font-semibold text-[#3B82F6] dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-900/40 disabled:opacity-50 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isAnalyzing ? "animate-spin" : ""}`}
          />
          <span>
            {isAnalyzing ? refCopy.analyzingAiBtn : refCopy.analyzeAiBtn}
          </span>
        </button>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Start: Before-Bed Reflection Input + Recent Entries */}
        <div className="lg:col-span-5 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="daily-reflection-input"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2"
              >
                {refCopy.inputLabel}
              </label>
              <textarea
                id="daily-reflection-input"
                rows={4}
                value={thought}
                onChange={(e) => setThought(e.target.value)}
                placeholder={refCopy.inputPlaceholder}
                className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#3B82F6]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <label
                  htmlFor="bedtime-calm-slider"
                  className="text-slate-700 dark:text-slate-200"
                >
                  {refCopy.moodLabel}
                </label>
                <span className="text-[#3B82F6] dark:text-blue-400 tabular-nums">
                  {bedtimeMood} / 10
                </span>
              </div>
              <input
                id="bedtime-calm-slider"
                type="range"
                min={1}
                max={10}
                value={bedtimeMood}
                onChange={(e) => setBedtimeMood(Number(e.target.value))}
                className="w-full ma3ak-range ma3ak-range-blue"
              />
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{refCopy.moodLow}</span>
                <span>{refCopy.moodHigh}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              {savedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14B8A6]">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{refCopy.savedStatus}</span>
                </span>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={!thought.trim() || isAnalyzing}
                className="min-h-[42px] px-5 py-2 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tonightEntry ? refCopy.updateBtn : refCopy.saveBtn}
              </button>
            </div>
          </form>

          {/* Recent Reflections List */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              {refCopy.recentTitle}
            </h3>

            {reflections.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {refCopy.noEntries}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {reflections.slice(0, 3).map((entry) => (
                  <div
                    key={entry.id}
                    className="py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="text-slate-800 dark:text-slate-200">
                          {formatEntryDate(entry.dateKey)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {entry.bedtimeMood}/10
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                        {entry.content}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteReflection(entry.id)}
                      aria-label={refCopy.deleteEntry}
                      className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right/End: 7-Day Sentiment Analysis Chart + AI Coach Synthesis */}
        <div className="lg:col-span-7 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              {analysis.trendDirection === "upward" ? (
                <TrendingUp className="w-4 h-4 text-[#14B8A6] shrink-0" />
              ) : (
                <Activity className="w-4 h-4 text-[#3B82F6] shrink-0" />
              )}
              <span>{refCopy.trendTitle}</span>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="text-[#14B8A6]">{directionLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#3B82F6] dark:text-blue-400">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>
                  {analysis.aiGenerated ? refCopy.aiSyncedTag : refCopy.localTag}
                </span>
              </span>
            </div>
          </div>

          {/* Recharts 7-day Sentiment AreaChart */}
          <div className="h-[185px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={analysis.dailyScores}
                margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="sentimentFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="4 4"
                  vertical={false}
                  stroke="rgba(148,163,184,0.22)"
                />
                <XAxis
                  dataKey="dayLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[25, 50, 75, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                />
                <Tooltip
                  content={
                    <SentimentChartTooltip
                      scoreLabel={refCopy.sentimentScoreLabel}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="sentimentScore"
                  stroke="#3B82F6"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#sentimentFill)"
                  activeDot={{ r: 5, fill: "#14B8A6", stroke: "#FFFFFF", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Narrative Summary & AI Coach Note */}
          <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {analysis.headline}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {analysis.summaryParagraph}
            </p>

            {/* Unboxed Recurring Themes */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {refCopy.themesLabel}
              </span>
              {analysis.themes.map((themeItem, idx) => (
                <React.Fragment key={themeItem}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span className="text-[#0F766E] dark:text-teal-300 font-medium">
                    {themeItem}
                  </span>
                </React.Fragment>
              ))}
            </div>

            {/* AI Coach Bedtime Takeaway */}
            <div className="rounded-xl bg-white dark:bg-[#182235] border border-blue-200/70 dark:border-blue-800/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Bot className="w-4 h-4 text-[#3B82F6] dark:text-blue-400 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-[11px] font-bold text-[#3B82F6] dark:text-blue-400">
                    {refCopy.coachNoteLabel}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {analysis.coachNote}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(ScreenId.COACH)}
                className="min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold text-[#3B82F6] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
              >
                {refCopy.talkCoachBtn}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
