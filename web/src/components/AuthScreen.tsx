import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Globe,
  Loader2,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { Language, ThemeMode } from "../types";
import { TRANSLATIONS } from "../i18n";
import { Logo } from "./Logo";
import { startGoogleSignIn, takeOAuthError } from "../supabaseAuth";

interface AuthScreenProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onBack: () => void;
}

const GoogleGlyph: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.7 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.1 24.5c0-1.6-.1-2.8-.4-4.1H24v7.8h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.6-10.3 6.6-16.9z"
    />
    <path
      fill="#FBBC05"
      d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.1z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.5 0 11.9-2.1 15.5-5.8l-7.6-5.9c-2 1.4-4.7 2.4-7.9 2.4-6.3 0-11.6-3.9-13.5-9.4l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
    />
  </svg>
);

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onBack,
}) => {
  const t = TRANSLATIONS[lang];
  const isRtl = lang === "ar";
  const oauthError = useMemo(() => takeOAuthError(), []);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (oauthError) {
      setErrorMsg(t.auth.googleError);
    }
  }, [oauthError, t.auth.googleError]);

  const handleGoogle = () => {
    setErrorMsg(null);
    setRedirecting(true);
    startGoogleSignIn();
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)] px-6 py-6 sm:px-10 sm:py-8">
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isRtl ? (
            <ArrowRight className="w-4 h-4" />
          ) : (
            <ArrowLeft className="w-4 h-4" />
          )}
          <span>{t.auth.back}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? t.lightMode : t.darkMode}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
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
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-teal-500" />
            <span>{t.langToggle}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center py-8">
        <div className="ma3ak-enter w-full max-w-[440px] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] shadow-[0_12px_40px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.3)] p-7 sm:p-9">
          <div className="flex flex-col items-center text-center mb-7">
            <Logo size="md" className="mb-4" />
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {isRtl ? "تسجيل الدخول" : "Sign In"}
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs">
              {isRtl
                ? "ادخل بحساب جوجل وابدأ من غير كلمة مرور. بياناتك محفوظة في Supabase."
                : "Continue with your Google account — no password needed. Your data is stored in Supabase."}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="auth-error-banner"
              className="mb-5 rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/30 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            data-testid="google-signin-button"
            onClick={handleGoogle}
            disabled={redirecting}
            className="w-full min-h-[52px] inline-flex items-center justify-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-[#0F172A] px-5 py-3 text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 shadow-sm hover:bg-slate-50 dark:hover:bg-[#16223A] disabled:opacity-70 transition-colors cursor-pointer"
          >
            {redirecting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-teal-500" />
                <span>{t.auth.googleSigningIn}</span>
              </>
            ) : (
              <>
                <GoogleGlyph />
                <span>{t.auth.googleBtn}</span>
              </>
            )}
          </button>

          <div className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 shrink-0 text-teal-500 mt-0.5" />
            <span>
              {isRtl
                ? "بنستخدم Supabase Auth لتوثيق حساب جوجل، ومش بنخزّن كلمات مرور."
                : "Sign-in is handled by Supabase Auth; we never store passwords."}
            </span>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-5xl mx-auto text-center text-[11px] text-slate-400 dark:text-slate-500">
        MA3AK · {isRtl ? "عادات صحية · تركيز أعمق · دعم ذكي" : "Healthier habits · deeper focus"}
      </footer>
    </div>
  );
};
