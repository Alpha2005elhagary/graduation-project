import React from "react";
import {
  Award,
  Check,
  Crown,
  Flame,
  Gem,
  Lock,
  Medal,
  Shield,
  Sparkles,
} from "lucide-react";
import { BadgeTierId, Habit, Language } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";
import { calculateLevelProgress } from "../models/leveling";

interface LevelStatusCardProps {
  lang: Language;
  habits: Habit[];
}

export const TIER_VISUALS: Record<
  BadgeTierId,
  {
    icon: React.ComponentType<{ className?: string }>;
    ringBg: string;
    iconColor: string;
    barColor: string;
    badgeBg: string;
  }
> = {
  starter: {
    icon: Sparkles,
    ringBg: "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700",
    iconColor: "text-slate-600 dark:text-slate-300",
    barColor: "bg-[#14B8A6]",
    badgeBg: "bg-slate-600",
  },
  bronze: {
    icon: Shield,
    ringBg: "bg-amber-50 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-700/60",
    iconColor: "text-amber-700 dark:text-amber-400",
    barColor: "bg-amber-500",
    badgeBg: "bg-amber-600",
  },
  silver: {
    icon: Medal,
    ringBg: "bg-slate-100 dark:bg-slate-800/90 border-slate-300 dark:border-slate-600",
    iconColor: "text-slate-600 dark:text-slate-200",
    barColor: "bg-slate-500",
    badgeBg: "bg-slate-600",
  },
  gold: {
    icon: Award,
    ringBg: "bg-yellow-50 dark:bg-yellow-950/35 border-yellow-300/80 dark:border-yellow-700/60",
    iconColor: "text-yellow-600 dark:text-yellow-400",
    barColor: "bg-yellow-500",
    badgeBg: "bg-yellow-500",
  },
  platinum: {
    icon: Crown,
    ringBg: "bg-teal-50 dark:bg-teal-950/40 border-teal-300/80 dark:border-teal-700/60",
    iconColor: "text-[#0F766E] dark:text-teal-300",
    barColor: "bg-[#14B8A6]",
    badgeBg: "bg-[#14B8A6]",
  },
  diamond: {
    icon: Gem,
    ringBg: "bg-blue-50 dark:bg-blue-950/40 border-blue-300/80 dark:border-blue-700/60",
    iconColor: "text-[#3B82F6] dark:text-blue-400",
    barColor: "bg-[#3B82F6]",
    badgeBg: "bg-[#3B82F6]",
  },
};

export const ProfileLevelAvatar: React.FC<{
  tierId: BadgeTierId;
  level: number;
  size?: "sm" | "md" | "lg";
}> = ({ tierId, level, size = "md" }) => {
  const visual = TIER_VISUALS[tierId];
  const Icon = visual.icon;

  const boxClass =
    size === "lg"
      ? "w-16 h-16 rounded-2xl border-2"
      : size === "sm"
      ? "w-8 h-8 rounded-xl border"
      : "w-10 h-10 rounded-xl border";

  const iconClass =
    size === "lg"
      ? "w-8 h-8"
      : size === "sm"
      ? "w-4 h-4"
      : "w-5 h-5";

  const pillClass =
    size === "lg"
      ? "-bottom-1.5 -end-1.5 px-2 py-0.5 text-[11px]"
      : size === "sm"
      ? "-bottom-1 -end-1 px-1 text-[9px]"
      : "-bottom-1 -end-1 px-1.5 py-0.5 text-[10px]";

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${boxClass} ${visual.ringBg} flex items-center justify-center`}
      >
        <Icon className={`${iconClass} ${visual.iconColor}`} />
      </div>
      <span
        className={`absolute ${pillClass} rounded-md ${visual.badgeBg} text-white font-bold leading-none tabular-nums shadow-xs ring-2 ring-white dark:ring-[#182235]`}
      >
        {level}
      </span>
    </div>
  );
};

export const LevelStatusCard: React.FC<LevelStatusCardProps> = ({
  lang,
  habits,
}) => {
  const t = TRANSLATIONS[lang];
  const lv = t.dashboard.leveling;
  const progress = calculateLevelProgress(habits);
  const currentName =
    lang === "ar" ? progress.currentTier.nameAr : progress.currentTier.nameEn;
  const nextName = progress.nextTier
    ? lang === "ar"
      ? progress.nextTier.nameAr
      : progress.nextTier.nameEn
    : null;

  const visual = TIER_VISUALS[progress.currentTier.id];

  return (
    <section
      aria-label={lv.sectionTitle}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <ProfileLevelAvatar
            tierId={progress.currentTier.id}
            level={progress.currentTier.level}
            size="lg"
          />

          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#0F766E] dark:text-teal-300 tabular-nums">
              {lv.levelPrefix} {progress.currentTier.level} · {currentName}
            </div>
            <div className="flex items-center gap-1.5 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              <Flame className="w-5 h-5 text-[#14B8A6] shrink-0" />
              <span>{formatStreakDays(progress.totalStreakDays, lang)}</span>
            </div>
          </div>
        </div>

        <div className="sm:min-w-[230px] space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
            <span className="text-slate-600 dark:text-slate-300">
              {nextName
                ? `${formatStreakDays(progress.daysToNext, lang)} → ${nextName}`
                : lv.maxLevelReached}
            </span>
            <span className="text-[#14B8A6] font-bold">
              {progress.progressPercent}%
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${visual.barColor}`}
              style={{ width: `${Math.max(4, progress.progressPercent)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Milestone Tier Row */}
      <div className="pt-4 border-t border-slate-100 dark:border-[#2A374C]/80 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {progress.badges.map((badge) => {
          const bVis = TIER_VISUALS[badge.id];
          const BadgeIcon = bVis.icon;
          const badgeName = lang === "ar" ? badge.nameAr : badge.nameEn;

          return (
            <div
              key={badge.id}
              className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 ${
                badge.unlocked
                  ? "bg-slate-50/75 dark:bg-[#111A2B]/65 border-slate-200/80 dark:border-[#2A374C]"
                  : "bg-transparent border-slate-200/60 dark:border-[#2A374C]/60 opacity-55"
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                  badge.unlocked
                    ? bVis.ringBg
                    : "bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700"
                }`}
              >
                <BadgeIcon
                  className={`w-4 h-4 ${
                    badge.unlocked
                      ? bVis.iconColor
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {badgeName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatStreakDays(badge.minDays, lang)}
                </div>
              </div>

              {badge.unlocked ? (
                <Check className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
