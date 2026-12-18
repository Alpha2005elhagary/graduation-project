import React, { useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Award,
  Check,
  Flame,
  Lock,
  PartyPopper,
  Quote,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Habit, Language } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";

export const MILESTONE_THRESHOLDS = [25, 50, 75, 100] as const;

export interface HabitMilestoneItem {
  percent: number;
  targetDays: number;
  reached: boolean;
  daysRemaining: number;
}

export function computeHabitMilestones(habit: Habit): HabitMilestoneItem[] {
  const goal = Math.max(1, habit.goalDays);
  const progressPct = Math.min(100, Math.round((habit.streakDays / goal) * 100));

  return MILESTONE_THRESHOLDS.map((percent) => {
    const targetDays = Math.max(1, Math.ceil((percent / 100) * goal));
    const reached = habit.streakDays >= targetDays || progressPct >= percent;
    return {
      percent,
      targetDays,
      reached,
      daysRemaining: Math.max(0, targetDays - habit.streakDays),
    };
  });
}

interface HabitMilestonesStripProps {
  habit: Habit;
}

export const HabitMilestonesStrip: React.FC<HabitMilestonesStripProps> = ({
  habit,
}) => {
  const milestones = computeHabitMilestones(habit);

  return (
    <div className="flex items-center justify-between gap-3 pt-1.5 text-xs font-semibold tabular-nums">
      {milestones.map((ms) => (
        <span
          key={ms.percent}
          className={`inline-flex items-center gap-1.5 ${
            ms.reached
              ? "text-[#0F766E] dark:text-teal-300"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          {ms.reached ? (
            <Check className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
          ) : (
            <span
              className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0"
              aria-hidden="true"
            />
          )}
          <span>{ms.percent}%</span>
        </span>
      ))}
    </div>
  );
};

interface HabitDetailsModalProps {
  habit: Habit | null;
  lang: Language;
  celebratingPercent?: number | null;
  onReplayCelebration: () => void;
  onUpdateMotivation?: (habitId: string, why: string) => void;
  onArchiveHabit?: (habitId: string) => void;
  onRestoreHabit?: (habitId: string) => void;
  onDeleteHabit?: (habitId: string) => void;
  onLogNow: (habit: Habit) => void;
  onClose: () => void;
}

export const HabitDetailsModal: React.FC<HabitDetailsModalProps> = ({
  habit,
  lang,
  celebratingPercent,
  onReplayCelebration,
  onUpdateMotivation,
  onArchiveHabit,
  onRestoreHabit,
  onDeleteHabit,
  onLogNow,
  onClose,
}) => {
  const [whyDraft, setWhyDraft] = useState(habit?.motivationWhy ?? "");
  const [whySavedToast, setWhySavedToast] = useState(false);

  useEffect(() => {
    setWhyDraft(habit?.motivationWhy ?? "");
    setWhySavedToast(false);
  }, [habit?.id, habit?.motivationWhy]);

  if (!habit) return null;

  const t = TRANSLATIONS[lang];
  const milestones = computeHabitMilestones(habit);
  const progressPct = Math.min(
    100,
    Math.round((habit.streakDays / Math.max(1, habit.goalDays)) * 100)
  );
  const habitName = lang === "ar" ? habit.nameAr : habit.nameEn;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-details-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              <Flame
                className={`w-4 h-4 shrink-0 ${
                  habit.type === "quit" ? "text-amber-500" : "text-[#14B8A6]"
                }`}
              />
              <span>
                {habit.type === "quit" ? t.habits.quitTag : t.habits.buildTag}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0F766E] dark:text-teal-300 font-semibold">
                {t.habits.categories[habit.category]}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {formatStreakDays(habit.streakDays, lang)} /{" "}
                {formatStreakDays(habit.goalDays, lang)} ({progressPct}%)
              </span>
              {habit.archived && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                    <Archive className="w-3 h-3" />
                    <span>{t.habits.archive.archivedTag}</span>
                  </span>
                </>
              )}
            </div>

            <h2
              id="habit-details-title"
              className="text-xl font-bold text-slate-900 dark:text-white truncate"
            >
              {habitName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.dashboard.weeklySummary.closeBtn}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="ma3ak-scrollbar flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {/* Celebration Callout when newly reaching a milestone */}
          {celebratingPercent && (
            <div className="rounded-2xl bg-gradient-to-br from-teal-50 via-blue-50/70 to-white dark:from-teal-950/50 dark:via-blue-950/35 dark:to-slate-900 border border-teal-200/80 dark:border-teal-700/60 p-4 sm:p-5 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#14B8A6] text-white flex items-center justify-center shrink-0">
                  <PartyPopper className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t.habits.celebrationTitle}
                  </h3>
                  <div className="text-xs font-semibold text-[#0F766E] dark:text-teal-300 tabular-nums">
                    {celebratingPercent}% · {habitName}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onReplayCelebration}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-teal-200 dark:border-teal-700 text-xs font-semibold text-[#0F766E] dark:text-teal-300 hover:bg-teal-100/50 dark:hover:bg-teal-900/40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t.habits.celebrationReplay}</span>
              </button>
            </div>
          )}

          {/* Intrinsic Motivation ('Why') Section */}
          <section
            aria-label={t.habits.motivation.sectionTitle}
            className="rounded-2xl bg-slate-50/90 dark:bg-[#111A2B]/60 border border-slate-200/80 dark:border-[#2A374C] p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Quote className="w-4 h-4 text-[#14B8A6] shrink-0" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.habits.motivation.sectionTitle}
              </h3>
            </div>

            <textarea
              rows={2}
              value={whyDraft}
              onChange={(e) => {
                setWhyDraft(e.target.value);
                setWhySavedToast(false);
              }}
              placeholder={t.habits.motivation.placeholder}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />

            <div className="flex items-center justify-between gap-3">
              {whySavedToast ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14B8A6]">
                  <Check className="w-3.5 h-3.5" />
                  <span>{t.habits.motivation.savedToast}</span>
                </span>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => {
                  onUpdateMotivation?.(habit.id, whyDraft.trim());
                  setWhySavedToast(true);
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.habits.motivation.saveBtn}
              </button>
            </div>
          </section>

          {/* Milestones Section */}
          <section aria-label={t.habits.milestonesTitle} className="space-y-4">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#14B8A6] shrink-0" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t.habits.milestonesTitle}
              </h3>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800">
              {milestones.map((ms) => (
                <div
                  key={ms.percent}
                  className={`py-3.5 flex items-center justify-between gap-4 ${
                    ms.reached ? "opacity-100" : "opacity-65"
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        ms.reached
                          ? "bg-[#14B8A6]/12 dark:bg-[#14B8A6]/20 border-[#14B8A6]/40 text-[#0F766E] dark:text-teal-300"
                          : "bg-slate-50 dark:bg-[#111A2B]/60 border-slate-200 dark:border-[#2A374C] text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {ms.reached ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {ms.percent}%{" "}
                        <span className="text-slate-400 font-normal" aria-hidden="true">
                          ·
                        </span>{" "}
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {t.habits.milestoneAtDay} {ms.targetDays}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {ms.reached
                          ? t.habits.milestoneReached
                          : `${t.habits.milestoneRemainingPrefix} ${formatStreakDays(
                              ms.daysRemaining,
                              lang
                            )}`}
                      </div>
                    </div>
                  </div>

                  {ms.reached && (
                    <button
                      type="button"
                      onClick={onReplayCelebration}
                      className="min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold text-[#3B82F6] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <PartyPopper className="w-3.5 h-3.5" />
                      <span>{t.habits.milestoneReached}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Recent Check-ins Section */}
          <section aria-label={t.habits.recentLogs} className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {t.habits.recentLogs}
            </h3>

            {habit.checkIns.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.habits.noLogsDetails}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(habit.archived
                  ? habit.checkIns
                  : habit.checkIns.slice(0, 5)
                ).map((ci) => (
                  <div
                    key={ci.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {ci.outcome === "succeeded"
                          ? t.habits.succeeded
                          : ci.outcome === "overcame"
                          ? t.habits.overcame
                          : t.habits.relapsed}{" "}
                        <span className="text-slate-400 font-normal" aria-hidden="true">
                          ·
                        </span>{" "}
                        <span className="text-slate-500 dark:text-slate-400 font-normal tabular-nums">
                          {ci.timestamp}
                        </span>
                      </div>
                      {ci.note && (
                        <p className="text-slate-500 dark:text-slate-400">
                          {ci.note}
                        </p>
                      )}
                    </div>

                    <div className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {t.habits.lastMood}: {ci.mood}/10 · {t.habits.lastCraving}:{" "}
                      {ci.craving}/10
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {habit.archived ? (
              onRestoreHabit && (
                <button
                  type="button"
                  onClick={() => {
                    onRestoreHabit(habit.id);
                    onClose();
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ArchiveRestore className="w-4 h-4" />
                  <span>{t.habits.archive.restoreHabitAction}</span>
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogNow(habit);
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  {t.habits.logBtn}
                </button>

                {onArchiveHabit && (
                  <button
                    type="button"
                    onClick={() => {
                      onArchiveHabit(habit.id);
                      onClose();
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 dark:hover:bg-amber-950/30 dark:hover:text-amber-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Archive className="w-4 h-4" />
                    <span>{t.habits.archive.archiveHabitAction}</span>
                  </button>
                )}
              </>
            )}

            {onDeleteHabit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDeleteHabit(habit.id);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-200/80 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.habits.deleteHabitAction}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {t.dashboard.weeklySummary.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
