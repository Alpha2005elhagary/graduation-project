import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Globe, Moon, Sun } from "lucide-react";
import { Language, ThemeMode } from "../types";
import { TRANSLATIONS } from "../i18n";
import { Logo } from "./Logo";

interface ProfilingScreenProps {
  lang: Language;
  theme: ThemeMode;
  initialFirstName: string;
  initialLastName: string;
  initialText: string;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onSaveAndContinue: (
    text: string,
    firstName: string,
    lastName: string
  ) => void;
  onSkip: () => void;
}

export const ProfilingScreen: React.FC<ProfilingScreenProps> = ({
  lang,
  theme,
  initialFirstName,
  initialLastName,
  initialText,
  onToggleLang,
  onToggleTheme,
  onSaveAndContinue,
  onSkip,
}) => {
  const t = TRANSLATIONS[lang];
  const isRtl = lang === "ar";
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [text, setText] = useState(initialText);

  const wordCount = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] px-6 py-6 sm:px-10 sm:py-8">
      {/* Top Bar */}
      <header className="w-full max-w-4xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="text-sm font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
            {t.brandName}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? t.lightMode : t.darkMode}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-teal-500" />
            <span>{t.langToggle}</span>
          </button>
        </div>
      </header>

      {/* Spacious Free Writing Canvas */}
      <main className="flex-1 flex flex-col justify-center w-full max-w-3xl mx-auto py-8 sm:py-12">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-snug text-balance">
            {t.profiling.title}
          </h1>
        </div>

        {/* Confirm / Edit First & Last Name during Onboarding */}
        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] p-4">
          <div>
            <label
              htmlFor="profiling-first-name"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {t.profiling.firstNameLabel}
            </label>
            <input
              id="profiling-first-name"
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder={t.auth.firstNamePlaceholder}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>

          <div>
            <label
              htmlFor="profiling-last-name"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {t.profiling.lastNameLabel}
            </label>
            <input
              id="profiling-last-name"
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder={t.auth.lastNamePlaceholder}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] shadow-[0_8px_32px_rgba(15,23,42,0.04)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.28)] p-2 sm:p-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.profiling.placeholder}
            rows={9}
            className="ma3ak-scrollbar w-full min-h-[240px] sm:min-h-[300px] p-4 sm:p-6 rounded-xl bg-transparent text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400/70 text-base sm:text-lg leading-loose resize-y focus:outline-none"
          />
          <div className="px-5 py-2.5 border-t border-slate-100 dark:border-[#2A374C] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {wordCount} {t.profiling.words}
            </span>
            <span>
              {lang === "ar" ? "خصوصيتك محفوظة" : "Private & personalized"}
            </span>
          </div>
        </div>

        {/* Action Row */}
        <div className="mt-8 flex flex-col-reverse sm:flex-row items-center justify-between gap-4">
          <button
            type="button"
            data-testid="profiling-skip-btn"
            onClick={onSkip}
            className="min-h-[44px] px-6 py-2.5 rounded-2xl text-sm font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            {t.profiling.skip}
          </button>

          <button
            type="button"
            data-testid="profiling-save-btn"
            onClick={() =>
              onSaveAndContinue(
                text,
                firstName.trim() || initialFirstName,
                lastName.trim()
              )
            }
            className="w-full sm:w-auto min-h-[48px] px-8 py-3 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] active:scale-[0.98] text-white font-semibold text-sm sm:text-base shadow-[0_8px_24px_rgba(20,184,166,0.25)] inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{t.profiling.saveContinue}</span>
            {isRtl ? (
              <ArrowLeft className="w-4 h-4" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
          </button>
        </div>
      </main>
    </div>
  );
};
