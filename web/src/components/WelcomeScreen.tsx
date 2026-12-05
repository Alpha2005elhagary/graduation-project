import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Globe, Moon, Sun, Volume2, VolumeX } from "lucide-react";
import { Language, ThemeMode } from "../types";
import { TRANSLATIONS } from "../i18n";
import { LogoIntro } from "./LogoIntro";

interface WelcomeScreenProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onStart: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onStart,
}) => {
  const t = TRANSLATIONS[lang];
  const isRtl = lang === "ar";

  // Sound is on by default. Turning it back on replays the intro so the
  // effects stay in sync with the animation.
  const [soundOn, setSoundOn] = useState(
    () => localStorage.getItem("ma3ak_sound_on_v1") !== "false"
  );
  const [introRun, setIntroRun] = useState(0);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localStorage.setItem("ma3ak_sound_on_v1", String(next));
    if (next) setIntroRun((run) => run + 1);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)] px-6 py-6 sm:px-10 sm:py-8">
      {/* Top Bar: Language Toggle & Dark Mode Toggle — revealed last, after the intro */}
      <header className="ma3ak-welcome-reveal ma3ak-welcome-reveal-1 w-full max-w-6xl mx-auto flex items-center justify-between">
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
            onClick={toggleSound}
            aria-label={soundOn ? t.soundOff : t.soundOn}
            title={soundOn ? t.soundOff : t.soundOn}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {soundOn ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? t.lightMode : t.darkMode}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-teal-500" />
            <span>{lang === "ar" ? "AR / EN" : "EN / AR"}</span>
          </button>
        </div>
      </header>

      {/* Center Hero: logo animation first, then title, then subtitle, then CTA */}
      <main className="flex-1 flex flex-col items-center justify-center text-center max-w-xl mx-auto py-10">
        <div className="relative flex items-center justify-center mb-8">
          <div
            aria-hidden="true"
            className="ma3ak-gentle-glow pointer-events-none absolute w-40 h-40 rounded-full bg-radial from-[#14B8A6]/22 via-[#3B82F6]/10 to-transparent blur-xl"
          />

          <LogoIntro key={introRun} size="lg" soundEnabled={soundOn} />
        </div>

        <h1 className="ma3ak-welcome-reveal ma3ak-welcome-reveal-2 text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight text-balance">
          {t.welcome.title}
        </h1>

        <p className="ma3ak-welcome-reveal ma3ak-welcome-reveal-3 mt-4 text-base sm:text-lg text-slate-500 dark:text-slate-400 text-balance">
          {t.welcome.subtitle}
        </p>

        <div className="ma3ak-welcome-reveal ma3ak-welcome-reveal-4 mt-10">
          <button
            type="button"
            onClick={onStart}
            className="min-h-[48px] px-8 py-3.5 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] active:scale-[0.98] text-white font-semibold text-base shadow-[0_8px_24px_rgba(20,184,166,0.28)] inline-flex items-center gap-2.5 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
          >
            <span>{t.welcome.cta}</span>
            {isRtl ? (
              <ArrowLeft className="w-4 h-4" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
          </button>
        </div>
      </main>

      <footer className="ma3ak-welcome-reveal ma3ak-welcome-reveal-5 w-full max-w-6xl mx-auto text-center text-xs text-slate-500 dark:text-slate-400 py-2">
        MA3AK · {lang === "ar" ? "عادات صحية · تركيز أعمق · دعم ذكي" : "Healthy Habits · Deep Focus · Smart Support"}
      </footer>
    </div>
  );
};
