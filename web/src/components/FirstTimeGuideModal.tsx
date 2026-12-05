import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CheckSquare,
  Flame,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { Language } from "../types";
import { TRANSLATIONS } from "../i18n";

interface FirstTimeGuideModalProps {
  lang: Language;
  isOpen: boolean;
  onComplete: () => void;
}

const STEP_VISUALS = [
  {
    icon: Flame,
    iconBg: "bg-[#14B8A6]/12 dark:bg-[#14B8A6]/20 text-[#14B8A6]",
    accentBar: "bg-[#14B8A6]",
  },
  {
    icon: CheckSquare,
    iconBg: "bg-[#3B82F6]/12 dark:bg-[#3B82F6]/20 text-[#3B82F6] dark:text-blue-400",
    accentBar: "bg-[#3B82F6]",
  },
  {
    icon: Bot,
    iconBg: "bg-indigo-500/12 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300",
    accentBar: "bg-indigo-500",
  },
  {
    icon: User,
    iconBg: "bg-amber-500/12 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300",
    accentBar: "bg-amber-500",
  },
];

export const FirstTimeGuideModal: React.FC<FirstTimeGuideModalProps> = ({
  lang,
  isOpen,
  onComplete,
}) => {
  const t = TRANSLATIONS[lang];
  const g = t.guide;
  const isRtl = lang === "ar";
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onComplete();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onComplete]);

  if (!isOpen) return null;

  const steps = g.steps;
  const currentStep = steps[stepIndex] ?? steps[0];
  const visual = STEP_VISUALS[stepIndex] ?? STEP_VISUALS[0];
  const StepIcon = visual.icon;
  const isLastStep = stepIndex >= steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-time-guide-title"
      data-testid="first-time-guide-modal"
      onClick={onComplete}
    >
      <div
        className="ma3ak-enter w-full max-w-md bg-white dark:bg-[#182235] rounded-3xl border border-slate-200/80 dark:border-[#2A374C] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 dark:border-[#2A374C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <span className="text-xs font-bold text-[#0F766E] dark:text-teal-300 truncate">
              {g.badge}
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {stepIndex + 1} / {steps.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onComplete}
            aria-label={g.skipBtn}
            data-testid="guide-close-btn"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Body */}
        <div
          key={stepIndex}
          className="ma3ak-screen-enter px-6 py-7 text-center space-y-5"
        >
          <div
            className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${visual.iconBg}`}
          >
            <StepIcon className="w-8 h-8" />
          </div>

          <div className="space-y-2.5 max-w-sm mx-auto">
            <h2
              id="first-time-guide-title"
              className="text-xl font-bold text-slate-900 dark:text-slate-100 text-balance"
            >
              {currentStep.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {currentStep.description}
            </p>
          </div>

          {/* Step Dots */}
          <div
            className="flex items-center justify-center gap-2 pt-1"
            role="tablist"
            aria-label={g.badge}
          >
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={idx === stepIndex}
                aria-label={`${idx + 1}: ${s.title}`}
                onClick={() => setStepIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === stepIndex
                    ? `w-7 ${visual.accentBar}`
                    : "w-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-4 bg-slate-50/80 dark:bg-[#111A2B]/60 border-t border-slate-100 dark:border-[#2A374C] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onComplete}
            data-testid="guide-skip-btn"
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap cursor-pointer"
          >
            {g.skipBtn}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                data-testid="guide-back-btn"
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                {g.backBtn}
              </button>
            )}

            {isLastStep ? (
              <button
                type="button"
                onClick={onComplete}
                data-testid="guide-done-btn"
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{g.doneBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((prev) => Math.min(steps.length - 1, prev + 1))
                }
                data-testid="guide-next-btn"
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{g.nextBtn}</span>
                {isRtl ? (
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                ) : (
                  <ArrowRight className="w-4 h-4 shrink-0" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
