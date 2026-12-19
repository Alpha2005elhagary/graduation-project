import React, { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  MailCheck,
  Moon,
  Sun,
} from "lucide-react";
import { Language, ThemeMode } from "../types";
import { TRANSLATIONS } from "../i18n";
import { Logo } from "./Logo";
import { startGoogleSignIn } from "../supabaseAuth";

interface AuthScreenProps {
  lang: Language;
  theme: ThemeMode;
  defaultFirstName: string;
  defaultLastName: string;
  defaultEmail?: string;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onBack: () => void;
  onAuthenticated: (
    firstName: string,
    lastName: string,
    email: string,
    avatarUrl?: string | null
  ) => void;
}

type AuthViewMode = "login" | "signup" | "forgot_request" | "forgot_reset";

interface LocalAccountRecord {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

const LOCAL_ACCOUNTS_KEY = "ma3ak_local_accounts_v1";

function loadLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: LocalAccountRecord[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage errors
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  theme,
  defaultFirstName,
  defaultLastName,
  defaultEmail = "omar@ma3ak.app",
  onToggleLang,
  onToggleTheme,
  onBack,
  onAuthenticated,
}) => {
  const t = TRANSLATIONS[lang];
  const isRtl = lang === "ar";

  const [mode, setMode] = useState<AuthViewMode>("login");
  const [firstName, setFirstName] = useState(defaultFirstName);
  const [lastName, setLastName] = useState(defaultLastName);
  const [email, setEmail] = useState(defaultEmail || "omar@ma3ak.app");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Password reset state
  const [otp, setOtp] = useState("");
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resetFeedback = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleLoginOrSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    resetFeedback();

    const cleanEmail = email.trim() || "omar@ma3ak.app";

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setErrorMsg(
        lang === "ar" ? "يرجى إدخال بريد إلكتروني صحيح." : "Please enter a valid email address."
      );
      return;
    }

    if (mode === "signup") {
      const cleanFirst = firstName.trim();
      const cleanLast = lastName.trim();
      if (!cleanFirst) {
        setErrorMsg(
          lang === "ar" ? "يرجى إدخال الاسم الأول." : "Please enter your first name."
        );
        return;
      }
      if (password.length < 6) {
        setErrorMsg(t.auth.passwordMinError);
        return;
      }

      setSubmitting(true);
      try {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: cleanFirst,
            lastName: cleanLast,
            email: cleanEmail,
            password,
            lang,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          user?: { firstName: string; lastName: string; email: string };
        };
        if (!res.ok) {
          if (res.status >= 500) throw new Error("SERVER_UNAVAILABLE");
          setErrorMsg(data.error || t.auth.invalidCredentialsError);
          return;
        }
        if (!data.user) {
          setErrorMsg(data.error || t.auth.invalidCredentialsError);
          return;
        }
        onAuthenticated(
          data.user.firstName,
          data.user.lastName,
          data.user.email
        );
      } catch {
        // Automatic local-first fallback when backend server is offline
        const accounts = loadLocalAccounts();
        const existingIdx = accounts.findIndex(
          (a) => a.email.toLowerCase() === cleanEmail.toLowerCase()
        );
        const record: LocalAccountRecord = {
          firstName: cleanFirst,
          lastName: cleanLast,
          email: cleanEmail,
          password,
        };
        if (existingIdx >= 0) {
          accounts[existingIdx] = record;
        } else {
          accounts.push(record);
        }
        saveLocalAccounts(accounts);
        onAuthenticated(cleanFirst, cleanLast, cleanEmail);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Login validation
    if (!password) {
      setErrorMsg(
        lang === "ar" ? "يرجى إدخال كلمة المرور." : "Please enter your password."
      );
      return;
    }

    // Login flow with automatic local-first fallback
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          lang,
        }),
      });
      if (res.status >= 500) {
        throw new Error("SERVER_UNAVAILABLE");
      }
      const data = (await res.json()) as {
        error?: string;
        user?: { firstName: string; lastName: string; email: string };
      };
      if (!res.ok || !data.user) {
        // Check local accounts before showing invalid credentials
        const localMatch = loadLocalAccounts().find(
          (a) =>
            a.email.toLowerCase() === cleanEmail.toLowerCase() &&
            a.password === password
        );
        if (localMatch) {
          onAuthenticated(
            localMatch.firstName,
            localMatch.lastName,
            localMatch.email
          );
          return;
        }
        setErrorMsg(data.error || t.auth.invalidCredentialsError);
        return;
      }

      const resolvedFirst =
        data.user.firstName &&
        !(
          data.user.email === "omar@ma3ak.app" &&
          data.user.firstName === "عمر" &&
          !data.user.lastName &&
          defaultFirstName
        )
          ? data.user.firstName
          : defaultFirstName || data.user.firstName || (lang === "ar" ? "عمر" : "Omar");

      const resolvedLast =
        data.user.lastName ||
        (data.user.email === "omar@ma3ak.app" ? defaultLastName : "");

      onAuthenticated(resolvedFirst, resolvedLast, data.user.email);
    } catch {
      const localAccounts = loadLocalAccounts();
      const matched = localAccounts.find(
        (a) => a.email.toLowerCase() === cleanEmail.toLowerCase()
      );
      if (matched) {
        if (matched.password && password && matched.password !== password) {
          setErrorMsg(t.auth.invalidCredentialsError);
          return;
        }
        onAuthenticated(matched.firstName, matched.lastName, matched.email);
        return;
      }
      const fallbackFirst =
        defaultFirstName.trim() ||
        cleanEmail.split("@")[0] ||
        (lang === "ar" ? "عمر" : "Omar");
      saveLocalAccounts([
        ...localAccounts,
        {
          firstName: fallbackFirst,
          lastName: defaultLastName.trim(),
          email: cleanEmail,
          password,
        },
      ]);
      onAuthenticated(fallbackFirst, defaultLastName.trim(), cleanEmail);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting) return;
    resetFeedback();

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          lang,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        previewOtp?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error ||
            (lang === "ar"
              ? "تعذر إرسال كود التحقق."
              : "Could not send verification code.")
        );
        return;
      }
      setPreviewOtp(data.previewOtp ?? null);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setMode("forgot_reset");
      setSuccessMsg(t.auth.otpSentNotice);
    } catch {
      // Local preview OTP fallback
      setPreviewOtp("482910");
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setMode("forgot_reset");
      setSuccessMsg(t.auth.otpSentNotice);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    resetFeedback();

    if (newPassword.length < 6) {
      setErrorMsg(t.auth.passwordMinError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg(t.auth.passwordMismatchError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
          newPassword,
          lang,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error ||
            (lang === "ar"
              ? "تعذر إعادة تعيين كلمة المرور."
              : "Could not reset password.")
        );
        return;
      }

      setPreviewOtp(null);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setPassword("");
      setMode("login");
      setSuccessMsg(t.auth.resetSuccessNotice);
    } catch {
      // Local password reset fallback
      const cleanEmail = email.trim() || "omar@ma3ak.app";
      const accounts = loadLocalAccounts();
      const idx = accounts.findIndex(
        (a) => a.email.toLowerCase() === cleanEmail.toLowerCase()
      );
      if (idx >= 0) {
        accounts[idx] = { ...accounts[idx], password: newPassword };
      } else {
        accounts.push({
          firstName: defaultFirstName || (lang === "ar" ? "عمر" : "Omar"),
          lastName: defaultLastName || "",
          email: cleanEmail,
          password: newPassword,
        });
      }
      saveLocalAccounts(accounts);
      setPreviewOtp(null);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setPassword("");
      setMode("login");
      setSuccessMsg(t.auth.resetSuccessNotice);
    } finally {
      setSubmitting(false);
    }
  };

  const isForgot = mode === "forgot_request" || mode === "forgot_reset";

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)] px-6 py-6 sm:px-10 sm:py-8">
      {/* Top utility bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={
            isForgot
              ? () => {
                  resetFeedback();
                  setMode("login");
                }
              : onBack
          }
          className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isRtl ? (
            <ArrowRight className="w-4 h-4" />
          ) : (
            <ArrowLeft className="w-4 h-4" />
          )}
          <span>{isForgot ? t.auth.backToLogin : t.auth.back}</span>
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

      {/* Centered Clean Card */}
      <main className="flex-1 flex items-center justify-center py-8">
        <div className="ma3ak-enter w-full max-w-[440px] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] shadow-[0_12px_40px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.3)] p-7 sm:p-9">
          <div className="flex flex-col items-center text-center mb-7">
            <Logo size="md" className="mb-4" />
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {mode === "signup"
                ? t.auth.signupTitle
                : isForgot
                ? t.auth.forgotTitle
                : t.auth.loginTitle}
            </h1>
            {isForgot && (
              <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs">
                {t.auth.forgotSubtitle}
              </p>
            )}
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

          {successMsg && (
            <div
              role="status"
              data-testid="auth-success-banner"
              className="mb-5 rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/85 dark:bg-teal-950/35 px-4 py-3 text-xs sm:text-sm text-[#0F766E] dark:text-teal-300 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === "forgot_request" && (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              <div>
                <label
                  htmlFor="forgot-email-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2"
                >
                  {t.auth.emailLabel}
                </label>
                <input
                  id="forgot-email-input"
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.auth.emailPlaceholder}
                  required
                  className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-sm text-left focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="send-otp-btn"
                className="w-full h-12 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-60 text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.auth.sendingOtpBtn}</span>
                  </>
                ) : (
                  <>
                    <MailCheck className="w-4 h-4" />
                    <span>{t.auth.sendOtpBtn}</span>
                  </>
                )}
              </button>
            </form>
          )}

          {mode === "forgot_reset" && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              {previewOtp && (
                <div className="rounded-2xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/75 dark:bg-blue-950/30 px-4 py-3 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {t.auth.previewOtpLabel}
                  </span>
                  <code
                    data-testid="preview-otp-code"
                    className="font-mono-num text-sm font-extrabold tracking-widest text-[#2563EB] dark:text-blue-300 bg-white dark:bg-[#111A2B] px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800"
                  >
                    {previewOtp}
                  </code>
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-otp-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  {t.auth.otpLabel}
                </label>
                <input
                  id="reset-otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  dir="ltr"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder={t.auth.otpPlaceholder}
                  required
                  className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-base font-mono-num tracking-[0.35em] text-center focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="reset-new-password-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  {t.auth.newPasswordLabel}
                </label>
                <div className="relative" dir="ltr">
                  <input
                    id="reset-new-password-input"
                    type={showNewPassword ? "text" : "password"}
                    dir="ltr"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t.auth.passwordPlaceholder}
                    required
                    minLength={6}
                    className="w-full h-12 pl-4 pr-12 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-sm text-left focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                  />
                  <button
                    type="button"
                    data-testid="toggle-new-password-visibility"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={
                      showNewPassword
                        ? lang === "ar"
                          ? "إخفاء كلمة المرور"
                          : "Hide password"
                        : lang === "ar"
                        ? "إظهار كلمة المرور"
                        : "Show password"
                    }
                    className="absolute inset-y-0 right-2 z-10 flex items-center justify-center w-9 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  {t.auth.confirmPasswordLabel}
                </label>
                <input
                  id="reset-confirm-password-input"
                  type={showNewPassword ? "text" : "password"}
                  dir="ltr"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t.auth.passwordPlaceholder}
                  required
                  minLength={6}
                  className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-sm text-left focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="reset-password-submit-btn"
                className="w-full h-12 rounded-2xl bg-[#1E293B] hover:bg-slate-800 dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] disabled:opacity-60 text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.auth.resettingBtn}</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>{t.auth.resetPasswordBtn}</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRequestOtp()}
                  className="font-semibold text-[#14B8A6] hover:text-teal-600 dark:hover:text-teal-300 cursor-pointer"
                >
                  {t.auth.resendOtpBtn}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetFeedback();
                    setMode("login");
                  }}
                  className="font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  {t.auth.backToLogin}
                </button>
              </div>
            </form>
          )}

          {(mode === "login" || mode === "signup") && (
            <>
              <form onSubmit={handleLoginOrSignup} className="space-y-5">
                {mode === "signup" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="signup-first-name"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2"
                      >
                        {t.auth.firstNameLabel}
                      </label>
                      <input
                        id="signup-first-name"
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder={t.auth.firstNamePlaceholder}
                        required
                        className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="signup-last-name"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2"
                      >
                        {t.auth.lastNameLabel}
                      </label>
                      <input
                        id="signup-last-name"
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder={t.auth.lastNamePlaceholder}
                        className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email-input"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2"
                  >
                    {t.auth.emailLabel}
                  </label>
                  <input
                    id="auth-email-input"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.auth.emailPlaceholder}
                    required
                    className="w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-sm text-left focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="auth-password-input"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      {t.auth.passwordLabel}
                    </label>
                  </div>
                  <div className="relative" dir="ltr">
                    <input
                      id="auth-password-input"
                      type={showPassword ? "text" : "password"}
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.auth.passwordPlaceholder}
                      required
                      className="w-full h-12 pl-4 pr-12 rounded-2xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-slate-900 dark:text-white text-sm text-left focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 transition-all"
                    />
                    <button
                      type="button"
                      data-testid="toggle-password-visibility"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? lang === "ar"
                            ? "إخفاء كلمة المرور"
                            : "Hide password"
                          : lang === "ar"
                          ? "إظهار كلمة المرور"
                          : "Show password"
                      }
                      className="absolute inset-y-0 right-2 z-10 flex items-center justify-center w-9 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {mode === "login" && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        data-testid="forgot-password-link"
                        onClick={() => {
                          resetFeedback();
                          setMode("forgot_request");
                        }}
                        className="min-h-[44px] sm:min-h-[36px] px-1.5 py-1 inline-flex items-center text-xs sm:text-[13px] font-semibold text-[#14B8A6] hover:text-teal-600 dark:hover:text-teal-300 transition-colors cursor-pointer"
                      >
                        {t.auth.forgotPasswordLink}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="auth-submit-btn"
                  className="w-full h-12 rounded-2xl bg-[#1E293B] hover:bg-slate-800 dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] disabled:opacity-60 text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-all cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {mode === "signup" ? t.auth.signupBtn : t.auth.loginBtn}
                  </span>
                </button>
              </form>

              <div className="mt-5 space-y-4 text-center">
                <button
                  type="button"
                  data-testid="auth-mode-switch"
                  onClick={() => {
                    resetFeedback();
                    setMode((prev) => (prev === "signup" ? "login" : "signup"));
                  }}
                  className="text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-[#14B8A6] dark:hover:text-teal-400 transition-colors cursor-pointer py-1"
                >
                  {mode === "signup" ? t.auth.hasAccount : t.auth.noAccount}
                </button>

                <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-[#2E3D54]" />
                  <span>{t.auth.guestDivider}</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-[#2E3D54]" />
                </div>

                <button
                  type="button"
                  data-testid="google-signin-btn"
                  onClick={startGoogleSignIn}
                  className="w-full min-h-[46px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                  </svg>
                  <span>{lang === "ar" ? "تسجيل الدخول بجوجل" : "Sign in with Google"}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </main>

      <div className="h-6" />
    </div>
  );
};
