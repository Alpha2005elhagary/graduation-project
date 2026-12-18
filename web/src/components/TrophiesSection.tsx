import React, { useMemo, useState } from "react";
import {
  Award,
  Check,
  Compass,
  Crown,
  Flame,
  Lock,
  ShieldCheck,
  Sparkles,
  Sunrise,
  Trophy,
  X,
} from "lucide-react";
import { Habit, Language, TrophyAccent, TrophyId, TrophyStatus } from "../types";
import { TRANSLATIONS } from "../i18n";
import { evaluateTrophies } from "../models/trophies";

interface TrophiesSectionProps {
  lang: Language;
  habits: Habit[];
  newlyUnlockedId?: TrophyId | null;
  onDismissNewUnlock?: () => void;
  onCelebrateTrophy?: (trophyId: TrophyId) => void;
}

type TrophyFilter = "all" | "unlocked" | "locked";

const TROPHY_ICONS: Record<
  TrophyId,
  React.ComponentType<{ className?: string }>
> = {
  early_bird: Sunrise,
  streak_7: Flame,
  streak_21: Award,
  urge_conqueror: ShieldCheck,
  all_rounder: Compass,
  streak_100: Crown,
};

const ACCENT_STYLES: Record<
  TrophyAccent,
  {
    medallionBg: string;
    iconColor: string;
    barBg: string;
    cardBorder: string;
  }
> = {
  amber: {
    medallionBg:
      "bg-gradient-to-br from-amber-100 to-orange-100 dark:from-amber-950/70 dark:to-orange-950/60 border-amber-300/90 dark:border-amber-700/70",
    iconColor: "text-amber-600 dark:text-amber-300",
    barBg: "bg-amber-500",
    cardBorder: "border-amber-200/80 dark:border-amber-800/50",
  },
  teal: {
    medallionBg:
      "bg-gradient-to-br from-teal-100 to-emerald-100 dark:from-teal-950/70 dark:to-emerald-950/60 border-teal-300/90 dark:border-teal-700/70",
    iconColor: "text-[#0F766E] dark:text-teal-300",
    barBg: "bg-[#14B8A6]",
    cardBorder: "border-teal-200/80 dark:border-teal-800/50",
  },
  blue: {
    medallionBg:
      "bg-gradient-to-br from-blue-100 to-sky-100 dark:from-blue-950/70 dark:to-sky-950/60 border-blue-300/90 dark:border-blue-700/70",
    iconColor: "text-[#2563EB] dark:text-blue-300",
    barBg: "bg-[#3B82F6]",
    cardBorder: "border-blue-200/80 dark:border-blue-800/50",
  },
  emerald: {
    medallionBg:
      "bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-950/70 dark:to-teal-950/60 border-emerald-300/90 dark:border-emerald-700/70",
    iconColor: "text-emerald-600 dark:text-emerald-300",
    barBg: "bg-emerald-500",
    cardBorder: "border-emerald-200/80 dark:border-emerald-800/50",
  },
  indigo: {
    medallionBg:
      "bg-gradient-to-br from-indigo-100 to-violet-100 dark:from-indigo-950/70 dark:to-violet-950/60 border-indigo-300/90 dark:border-indigo-700/70",
    iconColor: "text-indigo-600 dark:text-indigo-300",
    barBg: "bg-indigo-500",
    cardBorder: "border-indigo-200/80 dark:border-indigo-800/50",
  },
  gold: {
    medallionBg:
      "bg-gradient-to-br from-yellow-100 via-amber-100 to-orange-100 dark:from-yellow-950/70 dark:via-amber-950/60 dark:to-orange-950/60 border-yellow-400/90 dark:border-yellow-600/70",
    iconColor: "text-yellow-600 dark:text-yellow-300",
    barBg: "bg-yellow-500",
    cardBorder: "border-yellow-300/80 dark:border-yellow-700/60",
  },
};

export const TrophiesSection: React.FC<TrophiesSectionProps> = ({
  lang,
  habits,
  newlyUnlockedId,
  onDismissNewUnlock,
  onCelebrateTrophy,
}) => {
  const t = TRANSLATIONS[lang];
  const tr = t.dashboard.trophies;
  const [filter, setFilter] = useState<TrophyFilter>("all");
  const [animatingId, setAnimatingId] = useState<TrophyId | null>(null);

  const trophies = useMemo(() => evaluateTrophies(habits), [habits]);
  const unlockedCount = trophies.filter((item) => item.unlocked).length;

  const visibleTrophies = useMemo(() => {
    if (filter === "unlocked") return trophies.filter((item) => item.unlocked);
    if (filter === "locked") return trophies.filter((item) => !item.unlocked);
    return trophies;
  }, [trophies, filter]);

  const newlyUnlockedTrophy = newlyUnlockedId
    ? trophies.find((item) => item.id === newlyUnlockedId && item.unlocked)
    : undefined;

  const handleCardActivate = (trophy: TrophyStatus) => {
    if (!trophy.unlocked) return;
    setAnimatingId(trophy.id);
    onCelebrateTrophy?.(trophy.id);
    window.setTimeout(() => {
      setAnimatingId((prev) => (prev === trophy.id ? null : prev));
    }, 900);
  };

  return (
    <section
      aria-label={tr.sectionTitle}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-6 space-y-5"
    >
      {/* Header + Minimal Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {tr.sectionTitle}
            </h2>
            <span className="text-xs font-bold text-[#0F766E] dark:text-teal-300 tabular-nums">
              {unlockedCount}/{trophies.length}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
            {tr.sectionSubtitle}
          </p>
        </div>

        <div
          role="group"
          aria-label={tr.sectionTitle}
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl self-start sm:self-auto shrink-0"
        >
          {(
            [
              { id: "all", label: tr.filterAll },
              { id: "unlocked", label: tr.filterUnlocked },
              { id: "locked", label: tr.filterLocked },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              aria-pressed={filter === tab.id}
              className={`min-h-[34px] px-3.5 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Newly Unlocked Banner */}
      {newlyUnlockedTrophy && (
        <div
          role="status"
          className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-700/60 px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {tr.newlyUnlockedBanner}{" "}
              {lang === "ar"
                ? newlyUnlockedTrophy.titleAr
                : newlyUnlockedTrophy.titleEn}
            </span>
          </div>

          {onDismissNewUnlock && (
            <button
              type="button"
              onClick={onDismissNewUnlock}
              aria-label={tr.dismissBanner}
              className="w-8 h-8 rounded-lg text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Trophy Grid — Icon + Title + Explanatory Details + Progress */}
      {visibleTrophies.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {filter === "unlocked" ? tr.emptyUnlocked : tr.emptyLocked}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleTrophies.map((trophy) => {
            const Icon = TROPHY_ICONS[trophy.id];
            const accent = ACCENT_STYLES[trophy.accent];
            const title = lang === "ar" ? trophy.titleAr : trophy.titleEn;
            const description =
              lang === "ar" ? trophy.descriptionAr : trophy.descriptionEn;
            const unlockContext =
              lang === "ar" ? trophy.unlockContextAr : trophy.unlockContextEn;
            const unit = tr.units[trophy.unitType];
            const isCelebrating =
              animatingId === trophy.id || newlyUnlockedId === trophy.id;

            return (
              <button
                key={trophy.id}
                type="button"
                disabled={!trophy.unlocked}
                onClick={() => handleCardActivate(trophy)}
                className={`text-start rounded-2xl border p-4.5 transition-colors flex flex-col justify-between gap-3.5 ${
                  trophy.unlocked
                    ? `bg-[#F8FAFC] dark:bg-[#111A2B]/65 ${accent.cardBorder} hover:bg-slate-50 dark:hover:bg-[#111A2B] cursor-pointer`
                    : "bg-slate-50/45 dark:bg-[#111A2B]/30 border-slate-200 dark:border-[#2E3D54]/80 opacity-85 cursor-default"
                }`}
              >
                <div className="flex items-start gap-3.5 w-full">
                  <div
                    className={`relative w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 overflow-hidden ${
                      trophy.unlocked
                        ? `${accent.medallionBg} animate-trophy-float ${
                            isCelebrating ? "animate-trophy-pop" : ""
                          }`
                        : "bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {trophy.unlocked && (
                      <span
                        aria-hidden="true"
                        className="animate-trophy-shine pointer-events-none absolute inset-y-0 w-6 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                      />
                    )}
                    <Icon
                      className={`relative w-5 h-5 ${
                        trophy.unlocked
                          ? accent.iconColor
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {title}
                      </h3>
                      {trophy.unlocked ? (
                        <Check className="w-4 h-4 text-[#14B8A6] shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {description}
                    </p>
                  </div>
                </div>

                {!trophy.unlocked ? (
                  <div className="w-full space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-[#2A374C]/70">
                    <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${accent.barBg}`}
                        style={{ width: `${trophy.progressPercent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>
                        {trophy.currentValue}/{trophy.targetValue} {unit}
                      </span>
                      <span>{tr.workTowardHint}</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full pt-2 border-t border-slate-200/70 dark:border-[#2A374C]/70 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <span className="font-semibold text-[#0F766E] dark:text-teal-300">
                      {unlockContext ? `${tr.statusUnlocked} · ${unlockContext}` : tr.statusUnlocked}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {tr.celebrateHint}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
