import React from "react";
import { MonitorSmartphone, Moon, Sun } from "lucide-react";
import { Language, ThemeMode } from "../types";

export type ThemePreference = ThemeMode | "system";

interface ThemeSetupDialogProps {
  lang: Language;
  onChoose: (preference: ThemePreference) => void;
}

/**
 * Shown once, before the user enters the app. The user picks the light mode,
 * the dark mode, or the setting of their device. After this the choice is kept
 * until the user changes it by hand.
 */
export const ThemeSetupDialog: React.FC<ThemeSetupDialogProps> = ({
  lang,
  onChoose,
}) => {
  const isAr = lang === "ar";

  const options: {
    preference: ThemePreference;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      preference: "system",
      label: isAr ? "إعداد الجهاز" : "Device setting",
      hint: isAr ? "يتبع وضع جهازك" : "Follows your device",
      icon: MonitorSmartphone,
    },
    {
      preference: "light",
      label: isAr ? "وضع نهاري" : "Light mode",
      hint: isAr ? "دايماً فاتح" : "Always light",
      icon: Sun,
    },
    {
      preference: "dark",
      label: isAr ? "وضع ليلي" : "Dark mode",
      hint: isAr ? "دايماً ليلي" : "Always dark",
      icon: Moon,
    },
  ];

  return (
    <div
      role="dialog"
      data-testid="theme-setup-dialog"
      aria-modal="true"
      aria-labelledby="theme-setup-title"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-sm"
    >
      <div className="ma3ak-enter w-full max-w-[440px] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] shadow-[0_16px_44px_rgba(15,23,42,0.22)] p-6 sm:p-7 space-y-5">
        <div className="space-y-2 text-center">
          <h2
            id="theme-setup-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {isAr ? "تحب التطبيق يفتح بإيه؟" : "How should the app open?"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {isAr
              ? "اختار وضع العرض. التطبيق يحفظ اختيارك ويغيروش لوحده، وتقدر تغيّره في أي وقت من زر الوضع الليلي."
              : "Pick how the app looks. It keeps your choice and does not change it by itself. You can change it any time with the theme button."}
          </p>
        </div>

        <div className="space-y-2.5">
          {options.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.preference}
                type="button"
                data-testid={`theme-setup-${option.preference}`}
                onClick={() => onChoose(option.preference)}
                className="w-full min-h-[56px] px-4 py-3 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 hover:border-[#14B8A6] hover:bg-teal-50/60 dark:hover:bg-teal-950/25 transition-colors flex items-center gap-3 text-start cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-white dark:bg-[#182235] border border-slate-200 dark:border-[#2E3D54] inline-flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#14B8A6]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                    {option.label}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {option.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
