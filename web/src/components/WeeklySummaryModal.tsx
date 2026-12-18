import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  CalendarRange,
  Check,
  Copy,
  Flame,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { Habit, Language, ScreenId } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";
import {
  WeeklyAnalysisReport,
  buildLocalWeeklyAnalysis,
  formatWeeklySummaryForClipboard,
} from "../models/weeklyAnalysis";

interface WeeklySummaryModalProps {
  isOpen: boolean;
  lang: Language;
  userName: string;
  userProfileText: string;
  habits: Habit[];
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
}

interface AIEnhancedFields {
  keyTrendLabel: string;
  overviewParagraph: string;
  cravingTrendParagraph: string;
  nextWeekFocus: string;
}

export const WeeklySummaryModal: React.FC<WeeklySummaryModalProps> = ({
  isOpen,
  lang,
  userName,
  userProfileText,
  habits,
  onClose,
  onNavigate,
}) => {
  const t = TRANSLATIONS[lang];
  const ws = t.dashboard.weeklySummary;

  const [aiEnhanced, setAiEnhanced] = useState<AIEnhancedFields | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  // Reset transient AI override when habits or language change
  useEffect(() => {
    setAiEnhanced(null);
    setFallbackNotice(false);
  }, [lang, habits]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const localReport = useMemo<WeeklyAnalysisReport>(
    () => buildLocalWeeklyAnalysis(habits, lang, userName),
    [habits, lang, userName]
  );

  if (!isOpen) return null;

  const activeReport: WeeklyAnalysisReport = aiEnhanced
    ? { ...localReport, ...aiEnhanced }
    : localReport;

  const handleEnhanceWithAI = async () => {
    if (isEnhancing) return;
    setIsEnhancing(true);
    setFallbackNotice(false);

    try {
      const response = await fetch("/api/coach/weekly-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userName,
          userProfileText,
          lang,
          habits: habits.map((h) => ({
            name: lang === "ar" ? h.nameAr : h.nameEn,
            type: h.type,
            streakDays: h.streakDays,
            goalDays: h.goalDays,
            checkIns: h.checkIns.slice(0, 7).map((ci) => ({
              outcome: ci.outcome,
              mood: ci.mood,
              craving: ci.craving,
              note: ci.note,
            })),
          })),
        }),
      });

      if (!response.ok) {
        throw new Error("AI endpoint unavailable");
      }

      const data = (await response.json()) as Partial<AIEnhancedFields>;
      if (
        data.keyTrendLabel &&
        data.overviewParagraph &&
        data.cravingTrendParagraph &&
        data.nextWeekFocus
      ) {
        setAiEnhanced({
          keyTrendLabel: data.keyTrendLabel,
          overviewParagraph: data.overviewParagraph,
          cravingTrendParagraph: data.cravingTrendParagraph,
          nextWeekFocus: data.nextWeekFocus,
        });
      } else {
        setFallbackNotice(true);
      }
    } catch {
      setFallbackNotice(true);
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        formatWeeklySummaryForClipboard(activeReport, lang)
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-summary-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#14B8A6]/12 dark:bg-[#14B8A6]/20 text-[#14B8A6] flex items-center justify-center shrink-0 mt-0.5">
              <CalendarRange className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{ws.last7Days}</span>
                <span aria-hidden="true">·</span>
                <span>{activeReport.dateRangeLabel}</span>
                {aiEnhanced && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#3B82F6] dark:text-blue-400">
                      {ws.aiEnhancedTag}
                    </span>
                  </>
                )}
              </div>
              <h2
                id="weekly-summary-title"
                className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5"
              >
                {ws.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {ws.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={ws.closeBtn}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {/* Key Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {ws.metricBestStreak}
              </div>
              <div className="text-lg font-bold text-[#14B8A6] tabular-nums mt-0.5">
                {formatStreakDays(activeReport.topStreakDays, lang)}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {ws.metricConsistency}
              </div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {activeReport.consistencyPct}%
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {ws.metricAvgCraving}
              </div>
              <div className="text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {activeReport.avgCraving !== null
                  ? `${activeReport.avgCraving} / 10`
                  : "—"}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {ws.metricAvgMood}
              </div>
              <div className="text-lg font-bold text-[#3B82F6] dark:text-blue-400 tabular-nums mt-0.5">
                {activeReport.avgMood !== null
                  ? `${activeReport.avgMood} / 10`
                  : "—"}
              </div>
            </div>
          </div>

          {/* Headline Trend + AI Refine Trigger */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {activeReport.keyTrendLabel}
            </h3>

            <button
              type="button"
              onClick={handleEnhanceWithAI}
              disabled={isEnhancing}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-xs font-semibold text-[#3B82F6] dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isEnhancing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isEnhancing ? ws.enhancingAiBtn : ws.enhanceAiBtn}</span>
            </button>
          </div>

          {fallbackNotice && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ws.aiFallbackNote}
            </p>
          )}

          {/* Narrative Text Analysis Sections */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 space-y-5">
            <article className="space-y-1.5 pt-1">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {ws.streakSectionTitle}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeReport.overviewParagraph}
              </p>
            </article>

            <article className="space-y-1.5 pt-5">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {ws.cravingSectionTitle}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeReport.cravingTrendParagraph}
              </p>
            </article>

            <article className="space-y-1.5 pt-5">
              <h4 className="text-sm font-bold text-[#14B8A6]">
                {ws.nextWeekTitle}
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeReport.nextWeekFocus}
              </p>
            </article>
          </div>

          {/* Per-Habit Breakdown */}
          {activeReport.breakdowns.length > 0 && (
            <div className="pt-2 space-y-3">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {ws.breakdownTitle}
              </h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {activeReport.breakdowns.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Flame
                        className={`w-4 h-4 shrink-0 ${
                          item.type === "quit" ? "text-amber-500" : "text-[#14B8A6]"
                        }`}
                      />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="font-bold text-[#14B8A6]">
                        {formatStreakDays(item.streakDays, lang)} ({item.goalPct}%)
                      </span>
                      <span aria-hidden="true">·</span>
                      {item.latestCraving !== null ? (
                        <span>
                          {item.latestCraving} {ws.cravingUnit}
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          {item.latestMood} {ws.moodUnit}
                        </span>
                      ) : (
                        <span>{ws.noLogsYet}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#14B8A6]" />
            ) : (
              <Copy className="w-4 h-4 text-slate-400" />
            )}
            <span>{copied ? ws.copiedBtn : ws.copyBtn}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate(ScreenId.COACH);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-4 h-4" />
              <span>{ws.discussCoachBtn}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {ws.closeBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
