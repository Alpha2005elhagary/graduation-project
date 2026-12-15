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
import { startGoogleSignIn, storeRefreshToken, takeOAuthError } from "../supabaseAuth";

// Mirrors the API/Supabase policy: 8+ chars with lowercase, uppercase, a digit
// and a symbol.
const isStrongPassword = (value: string) =>
  value.length >= 8 &&
  /[a-z]/.test(value) &&
  /[A-Z]/.test(value) &&
  /\d/.test(value) &&
  /[^A-Za-z0-9\s]/.test(value);

/**
 * The API sends `error` as a code (e.g. `auth.invalid_credentials`) and
 * `message` as the readable text. Translate the known codes and prefer the
 * readable message so the user never sees a raw code.
 */
const apiErrorText = (
  data: { error?: string; message?: string },
  lang: Language,
  fallback: string
) => {
  const message = (data.message || "").trim();
  const code = (data.error || "").trim();
  const lower = message.toLowerCase();
  if (
    lower.includes("already") &&
    (lower.includes("registered") || lower.includes("exists"))
  ) {
    return lang === "ar"
      ? "يوجد حساب بهذا البريد الإلكتروني بالفعل. سجّل الدخول من فضلك."
      : "An account with this email already exists. Sign in instead.";
  }
  if (
    code === "auth.invalid_credentials" ||
    lower.includes("invalid login credentials")
  ) {
    return TRANSLATIONS[lang].auth.invalidCredentialsError;
  }
  if (message) return message;
  if (code && !code.startsWith("auth.")) return code;
  return fallback;
};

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
    avatarUrl?: string | null,
    accessToken?: string | null
  ) => void;
}

type AuthViewMode = "login" | "signup" | "forgot_request" | "forgot_reset";

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  theme,
  defaultFirstName,
  defaultLastName,
  defaultEmail = "",
  onToggleLang,
  onToggleTheme,
  onBack,
  onAuthenticated,
}) => {
  const t = TRANSLATIONS[lang];
  const isRtl = lang === "ar";

  const [mode, setMode] = useState<AuthViewMode>("login");
  // A new account starts with empty name fields. An old name from this
  // browser must not look like it already belongs to the new user.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Password reset state
  const [otp, setOtp] = useState("");
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    () => (takeOAuthError() ? TRANSLATIONS[lang].auth.googleError : null)
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resetFeedback = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleGoogleSignIn = () => {
    if (submitting || googleLoading) return;
    resetFeedback();
    setGoogleLoading(true);
    // Supabase sends the browser to Google and back to /app/ with a session.
    startGoogleSignIn();
  };

  const handleLoginOrSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    resetFeedback();

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg(
        lang === "ar" ? "يرجى إدخال البريد الإلكتروني." : "Please enter your email."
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
      if (!isStrongPassword(password)) {
        setErrorMsg(t.auth.passwordPolicyError);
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
          message?: string;
          accessToken?: string;
          refreshToken?: string;
          user?: { firstName: string; lastName: string; email: string };
        };
        if (!res.ok || !data.user) {
          setErrorMsg(apiErrorText(data, lang, t.auth.invalidCredentialsError));
          return;
        }
        // Keep the session alive after the 1-hour access token ends.
        storeRefreshToken(data.refreshToken);
        onAuthenticated(
          data.user.firstName,
          data.user.lastName,
          data.user.email,
          undefined,
          data.accessToken
        );
      } catch {
        setErrorMsg(
          lang === "ar"
            ? "تعذر الاتصال بالخادم حالياً."
            : "Could not reach server right now."
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Login flow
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
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        accessToken?: string;
        refreshToken?: string;
        user?: { firstName: string; lastName: string; email: string };
      };
      if (!res.ok || !data.user) {
        setErrorMsg(apiErrorText(data, lang, t.auth.invalidCredentialsError));
        return;
      }

      const resolvedFirst = data.user.firstName || defaultFirstName || "";
      const resolvedLast = data.user.lastName || defaultLastName || "";

      // Keep the session alive after the 1-hour access token ends.
      storeRefreshToken(data.refreshToken);
      onAuthenticated(
        resolvedFirst,
        resolvedLast,
        data.user.email,
        undefined,
        data.accessToken
      );
    } catch {
      setErrorMsg(
        lang === "ar"
          ? "تعذر الاتصال بالخادم حالياً."
          : "Could not reach server right now."
      );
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
      setErrorMsg(
        lang === "ar"
          ? "تعذر الاتصال بالخادم حالياً."
          : "Could not reach server right now."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    resetFeedback();

    if (!isStrongPassword(newPassword)) {
      setErrorMsg(t.auth.passwordPolicyError);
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
      setErrorMsg(
        lang === "ar"
          ? "تعذر الاتصال بالخادم حالياً."
          : "Could not reach server right now."
      );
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
                    minLength={8}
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
                <p className="mt-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                  {t.auth.passwordPolicyHint}
                </p>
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
                  minLength={8}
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
              <button
                type="button"
                data-testid="google-signin-btn"
                disabled={submitting || googleLoading}
                onClick={handleGoogleSignIn}
                className="gsi-material-button w-full h-12 px-4 rounded-2xl border border-[#747775]/45 dark:border-[#8E918F]/40 bg-white hover:bg-slate-50 dark:bg-[#131314] dark:hover:bg-[#1E222A] text-[#1F1F1F] dark:text-[#E3E3E3] font-medium text-sm shadow-xs inline-flex items-center justify-center gap-3 disabled:opacity-60 active:scale-[0.99] transition-all cursor-pointer"
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#4285F4]" />
                ) : (
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-5 h-5 shrink-0 block"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                )}
                <span>
                  {googleLoading ? t.auth.googleSigningIn : t.auth.googleBtn}
                </span>
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#2E3D54]" />
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                  {t.auth.orContinueWith}
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#2E3D54]" />
              </div>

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
                      minLength={8}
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

                  {mode === "signup" && (
                    <p className="mt-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                      {t.auth.passwordPolicyHint}
                    </p>
                  )}

                  {mode === "login" && (
                    <div className="mt-2.5 h-5 flex items-center">
                      <button
                        type="button"
                        data-testid="forgot-password-link"
                        onClick={() => {
                          resetFeedback();
                          setMode("forgot_request");
                        }}
                        className="text-xs font-semibold text-[#14B8A6] hover:text-teal-600 dark:hover:text-teal-300 transition-colors cursor-pointer"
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

              <div className="mt-6 text-center">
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
              </div>
            </>
          )}
        </div>
      </main>

      <div className="h-6" />
    </div>
  );
};
