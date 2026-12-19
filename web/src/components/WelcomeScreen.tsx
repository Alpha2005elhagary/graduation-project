import React from "react";
import { ArrowLeft, ArrowRight, Download, Globe, Moon, Sun } from "lucide-react";
import { Language, ThemeMode } from "../types";
import { TRANSLATIONS } from "../i18n";
import { Logo } from "./Logo";

interface WelcomeScreenProps {
  lang: Language;
  theme: ThemeMode;
  initialGoalNote: string;
  onChangeInitialGoalNote: (value: string) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onStart: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  lang,
  theme,
  initialGoalNote,
  onChangeInitialGoalNote,
  onToggleLang,
  onToggleTheme,
  onStart,
}) => {
  const t = TRANSLATIONS[lang];
  const isRtl = lang === "ar";

  return (
    <div className="relative overflow-hidden min-h-screen w-full max-w-full flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)] px-4 py-5 sm:px-10 sm:py-8">
      {/* Calm Ambient Radial Backdrop & Soft Blurred Light Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Subtle centered radial atmosphere */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_42%,rgba(20,184,166,0.11),transparent_70%)] dark:bg-[radial-gradient(ellipse_75%_55%_at_50%_42%,rgba(20,184,166,0.16),transparent_72%)]" />
        {/* Soft upper-corner deep navy orb */}
        <div className="absolute -top-28 -start-24 w-80 h-80 sm:w-[440px] sm:h-[440px] rounded-full bg-[#1E293B]/[0.07] dark:bg-[#0F2A4A]/45 blur-3xl" />
        {/* Soft lower-corner teal orb */}
        <div className="absolute -bottom-32 -end-24 w-80 h-80 sm:w-[460px] sm:h-[460px] rounded-full bg-[#14B8A6]/[0.12] dark:bg-[#14B8A6]/[0.14] blur-3xl" />
        {/* Subtle top-right slate-navy wash */}
        <div className="absolute top-1/4 -end-20 w-64 h-64 sm:w-80 sm:h-80 rounded-full bg-[#102540]/[0.05] dark:bg-[#1E3A5F]/30 blur-3xl" />
      </div>

      {/* Top Bar: Language Toggle & Dark Mode Toggle */}
      <header className="relative z-10 w-full max-w-6xl mx-auto flex items-center justify-between gap-2 min-w-0">
        <div className="text-sm font-bold tracking-tight text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0">
          {t.brandName}
          <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.brandSub}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? t.lightMode : t.darkMode}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-teal-500" />
            <span>{lang === "ar" ? "AR / EN" : "EN / AR"}</span>
          </button>
        </div>
      </header>

      {/* Center Hero */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center max-w-xl w-full min-w-0 mx-auto py-8 sm:py-10">
        <div className="relative flex items-center justify-center mb-7 sm:mb-8">
          {/* Outer deep-navy & teal soft ambient halo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full bg-[radial-gradient(circle,rgba(20,184,166,0.22)_0%,rgba(16,37,64,0.14)_48%,transparent_74%)] dark:bg-[radial-gradient(circle,rgba(20,184,166,0.28)_0%,rgba(30,58,95,0.28)_50%,transparent_75%)] blur-2xl"
          />
          {/* Inner crisp teal aura directly behind floating card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-36 h-36 sm:w-40 sm:h-40 rounded-[36px] bg-gradient-to-br from-[#14B8A6]/30 via-[#0EA5E9]/10 to-[#102540]/25 dark:from-[#14B8A6]/35 dark:via-[#2DD4BF]/15 dark:to-[#1E3A5F]/40 blur-xl"
          />
          <Logo size="lg" floating className="relative" />
        </div>

        <h1 className="ma3ak-welcome-title text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight text-balance">
          {t.welcome.title}
        </h1>

        <p className="ma3ak-welcome-subtitle mt-3 sm:mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-md leading-relaxed text-balance">
          {t.welcome.subtitle}
        </p>

        {/* First-screen Initial Profiling / Goal Box */}
        <div className="mt-6 sm:mt-7 w-full max-w-md text-start bg-white/85 dark:bg-[#182235]/85 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-3.5 sm:p-4 space-y-2.5">
          <label
            htmlFor="welcome-initial-goal-box"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            {t.welcome.goalBoxLabel}
          </label>
          <textarea
            id="welcome-initial-goal-box"
            rows={2}
            value={initialGoalNote}
            onChange={(e) => onChangeInitialGoalNote(e.target.value)}
            placeholder={t.welcome.goalBoxPlaceholder}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC]/90 dark:bg-[#111A2B]/70 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#14B8A6]"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {t.welcome.goalChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  const trimmed = initialGoalNote.trim();
                  if (!trimmed) {
                    onChangeInitialGoalNote(chip);
                  } else if (!trimmed.includes(chip)) {
                    onChangeInitialGoalNote(`${trimmed} · ${chip}`);
                  }
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-xl border border-slate-200/90 dark:border-[#2A374C] bg-slate-50/80 dark:bg-[#111A2B]/60 hover:border-[#14B8A6] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-teal-300 transition-colors cursor-pointer"
              >
                + {chip}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 sm:mt-7 ma3ak-welcome-cta">
          <button
            type="button"
            onClick={onStart}
            className="group min-h-[48px] px-8 py-3.5 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] text-white font-semibold text-base shadow-[0_8px_24px_rgba(20,184,166,0.28)] hover:shadow-[0_12px_28px_rgba(20,184,166,0.34)] inline-flex items-center gap-2.5 transition-all duration-200 ease-out motion-reduce:transition-none motion-reduce:transform-none whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
          >
            <span>{t.welcome.cta}</span>
            {isRtl ? (
              <ArrowLeft className="w-4 h-4 transition-transform duration-200 ease-out group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" />
            ) : (
              <ArrowRight className="w-4 h-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" />
            )}
          </button>

          <a
            href="/ma3ak.apk"
            download
            className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-[#14B8A6] dark:hover:text-teal-400 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{lang === "ar" ? "تحميل تطبيق Android" : "Download Android app"}</span>
          </a>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto text-center text-xs text-slate-500 dark:text-slate-400 py-2">
        MA3AK · {lang === "ar" ? "عادات صحية · تركيز أعمق · دعم ذكي" : "Healthy Habits · Deep Focus · Smart Support"}
      </footer>
    </div>
  );
};
