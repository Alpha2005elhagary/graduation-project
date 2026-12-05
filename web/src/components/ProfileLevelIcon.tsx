import React from "react";
import { Award, Crown, Gem, Medal, Shield, User } from "lucide-react";
import { BadgeTierId, Language, LevelProgress } from "../types";

export const TIER_VISUALS: Record<
  BadgeTierId,
  {
    icon: React.ComponentType<{ className?: string }>;
    ringBg: string;
    ringBorder: string;
    iconColor: string;
    barColor: string;
    accentText: string;
    badgeBg: string;
  }
> = {
  starter: {
    icon: Shield,
    ringBg: "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600",
    ringBorder: "border-slate-300 dark:border-slate-600",
    iconColor: "text-slate-600 dark:text-slate-300",
    barColor: "bg-slate-500",
    accentText: "text-slate-700 dark:text-slate-300",
    badgeBg: "bg-slate-700 dark:bg-slate-600",
  },
  bronze: {
    icon: Medal,
    ringBg: "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700",
    ringBorder: "border-amber-400 dark:border-amber-600",
    iconColor: "text-amber-700 dark:text-amber-300",
    barColor: "bg-amber-600",
    accentText: "text-amber-700 dark:text-amber-400",
    badgeBg: "bg-amber-600",
  },
  silver: {
    icon: Award,
    ringBg: "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-500",
    ringBorder: "border-slate-400 dark:border-slate-500",
    iconColor: "text-slate-700 dark:text-slate-200",
    barColor: "bg-slate-500 dark:bg-slate-300",
    accentText: "text-slate-700 dark:text-slate-200",
    badgeBg: "bg-slate-600",
  },
  gold: {
    icon: Crown,
    ringBg: "bg-yellow-50 dark:bg-yellow-950/40 border-yellow-400 dark:border-yellow-600",
    ringBorder: "border-yellow-400 dark:border-yellow-500",
    iconColor: "text-yellow-600 dark:text-yellow-300",
    barColor: "bg-yellow-500",
    accentText: "text-yellow-700 dark:text-yellow-400",
    badgeBg: "bg-yellow-500 text-slate-950",
  },
  platinum: {
    icon: Shield,
    ringBg: "bg-teal-50 dark:bg-teal-950/50 border-teal-400 dark:border-teal-600",
    ringBorder: "border-[#14B8A6] dark:border-teal-500",
    iconColor: "text-[#0F766E] dark:text-teal-300",
    barColor: "bg-[#14B8A6]",
    accentText: "text-[#0F766E] dark:text-teal-300",
    badgeBg: "bg-[#14B8A6]",
  },
  diamond: {
    icon: Gem,
    ringBg: "bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600",
    ringBorder: "border-[#3B82F6] dark:border-blue-500",
    iconColor: "text-[#2563EB] dark:text-blue-300",
    barColor: "bg-[#3B82F6]",
    accentText: "text-[#3B82F6] dark:text-blue-300",
    badgeBg: "bg-[#3B82F6]",
  },
};

interface ProfileLevelIconProps {
  lang: Language;
  progress: LevelProgress;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
}

export const ProfileLevelIcon: React.FC<ProfileLevelIconProps> = ({
  lang,
  progress,
  avatarUrl,
  size = "md",
}) => {
  const style = TIER_VISUALS[progress.currentTier.id];
  const level = progress.currentTier.level;

  const containerCls =
    size === "sm"
      ? "w-9 h-9 rounded-full"
      : size === "lg"
      ? "w-[72px] h-[72px] rounded-full"
      : "w-12 h-12 rounded-full";

  const iconCls =
    size === "sm"
      ? "w-4 h-4"
      : size === "lg"
      ? "w-8 h-8"
      : "w-5 h-5";

  const badgeCls =
    size === "sm"
      ? "min-w-[18px] h-[16px] px-1 text-[9px] -bottom-1 -end-1"
      : size === "lg"
      ? "min-w-[26px] h-[22px] px-1.5 text-[11px] -bottom-0.5 -end-0.5"
      : "min-w-[22px] h-[18px] px-1 text-[10px] -bottom-0.5 -end-0.5";

  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      <span
        className={`${containerCls} border-2 flex items-center justify-center overflow-hidden shadow-xs ${style.ringBg} ${style.ringBorder}`}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt=""
            className="w-full h-full object-cover rounded-full"
          />
        ) : (
          <User className={`${iconCls} ${style.iconColor}`} />
        )}
      </span>
      <span
        className={`absolute ${badgeCls} rounded-full ${style.badgeBg} text-white font-extrabold flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-[#182235] tabular-nums leading-none pointer-events-none`}
      >
        {lang === "ar" ? "م" : "Lv"}
        {level}
      </span>
    </span>
  );
};
