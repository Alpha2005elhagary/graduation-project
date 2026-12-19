import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BedDouble,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Eye,
  EyeOff,
  Flame,
  Globe,
  KeyRound,
  Loader2,
  Moon,
  Palette,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  SunMoon,
  Volume2,
  X,
} from "lucide-react";
import {
  BedtimeOverride,
  BedtimeSettings,
  Habit,
  HabitReminder,
  Language,
  NotificationSettings,
  PeakPeriod,
  ThemeMode,
} from "../types";
import { TRANSLATIONS } from "../i18n";
import { usePwaInstall } from "../hooks/usePwaInstall";
import {
  DEFAULT_TIME_FOR_PERIOD,
  inferPeakPeriodFromTime,
} from "../utils/notifications";
import {
  ApiKeysStatus,
  GeminiServerStatus,
  fetchServerGeminiStatus,
  getApiKeysStatus,
  getStoredApiKeys,
  saveStoredApiKeys,
  testGeminiVisionConnection,
  testGroqCoachConnection,
} from "../services/aiService";

interface SettingsScreenProps {
  lang: Language;
  theme: ThemeMode;
  habits: Habit[];
  notificationSettings: NotificationSettings;
  bedtimeSettings: BedtimeSettings;
  bedtimeActive: boolean;
  onUpdateNotificationSettings: (next: NotificationSettings) => void;
  onUpdateBedtimeSettings: (next: BedtimeSettings) => void;
  onTriggerTestReminder: (habitId: string) => boolean;
  onSetTheme?: (next: ThemeMode) => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onReplayGuide?: () => void;
  onResetData: () => void;
}

type SettingsTab = "appearance" | "sleep" | "notifications";

const PEAK_PERIODS: PeakPeriod[] = ["morning", "afternoon", "evening", "night"];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  lang,
  theme,
  habits,
  notificationSettings,
  bedtimeSettings,
  bedtimeActive,
  onUpdateNotificationSettings,
  onUpdateBedtimeSettings,
  onTriggerTestReminder,
  onSetTheme,
  onToggleTheme,
  onToggleLang,
  onReplayGuide,
  onResetData,
}) => {
  const t = TRANSLATIONS[lang];
  const { canInstall, install } = usePwaInstall();
  const [activeTab, setActiveTab] = useState<SettingsTab>("appearance");
  const [testMutedFeedback, setTestMutedFeedback] = useState(false);

  // AI Services & Live Diagnostics Modal state
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [geminiServerStatus, setGeminiServerStatus] =
    useState<GeminiServerStatus>("server");
  const [apiStatus, setApiStatus] = useState<ApiKeysStatus>(() =>
    getApiKeysStatus("server")
  );
  const [groqKeyInput, setGroqKeyInput] = useState(
    () => getStoredApiKeys().groqApiKey ?? ""
  );
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [testingApis, setTestingApis] = useState(false);
  const [apiTestResults, setApiTestResults] = useState<{
    gemini?: { ok: boolean; message: string };
    groq?: { ok: boolean; message: string };
  } | null>(null);

  const refreshApiStatus = useCallback(async () => {
    const serverStatus = await fetchServerGeminiStatus();
    setGeminiServerStatus(serverStatus);
    setApiStatus(getApiKeysStatus(serverStatus));
  }, []);

  useEffect(() => {
    void refreshApiStatus();
  }, [refreshApiStatus]);

  const handleSaveApiKeys = (e: React.FormEvent) => {
    e.preventDefault();
    saveStoredApiKeys({
      groqApiKey: groqKeyInput.trim(),
    });
    setApiStatus(getApiKeysStatus(geminiServerStatus));
    setApiTestResults(null);
  };

  const handleClearLocalApiKeys = () => {
    setGroqKeyInput("");
    saveStoredApiKeys({});
    setApiStatus(getApiKeysStatus(geminiServerStatus));
    setApiTestResults(null);
  };

  const handleTestLiveApis = async () => {
    if (testingApis) return;
    // Save any pending Groq input before testing
    saveStoredApiKeys({
      groqApiKey: groqKeyInput.trim(),
    });
    setApiStatus(getApiKeysStatus(geminiServerStatus));
    setTestingApis(true);
    try {
      const [geminiRes, groqRes] = await Promise.all([
        testGeminiVisionConnection(lang),
        testGroqCoachConnection(lang),
      ]);
      const nextGeminiStatus: GeminiServerStatus = geminiRes.ok
        ? "server"
        : "missing";
      setGeminiServerStatus(nextGeminiStatus);
      setApiStatus(getApiKeysStatus(nextGeminiStatus));
      setApiTestResults({
        gemini: { ok: geminiRes.ok, message: geminiRes.message },
        groq: { ok: groqRes.ok, message: groqRes.message },
      });
    } finally {
      setTestingApis(false);
    }
  };

  const formatKeyStatusText = (
    src: ApiKeysStatus["gemini"] | ApiKeysStatus["groq"]
  ) => {
    if (src === "server") return t.settings.statusConfiguredServer;
    if (src === "env") return t.settings.statusConfiguredEnv;
    if (src === "local") return t.settings.statusConfiguredLocal;
    return t.settings.statusMissing;
  };

  const supportsBrowserNotifications =
    typeof window !== "undefined" && "Notification" in window;
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    supportsBrowserNotifications ? Notification.permission : "unsupported"
  );

  const handleRequestBrowserPermission = async () => {
    if (!supportsBrowserNotifications) return;
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
      if (result === "granted") {
        onUpdateNotificationSettings({
          ...notificationSettings,
          browserPushEnabled: true,
        });
      }
    } catch {
      // Ignore permission rejection
    }
  };

  const updateReminder = (
    habitId: string,
    patch: Partial<HabitReminder>
  ) => {
    const updated = notificationSettings.reminders.map((r) =>
      r.habitId === habitId ? { ...r, ...patch } : r
    );
    onUpdateNotificationSettings({
      ...notificationSettings,
      reminders: updated,
    });
  };

  const permissionStatusText =
    browserPermission === "granted"
      ? t.notifications.permissionGranted
      : browserPermission === "denied"
      ? t.notifications.permissionDenied
      : browserPermission === "unsupported"
      ? t.notifications.permissionUnsupported
      : t.notifications.permissionDefault;

  const tabs: {
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "appearance", label: t.settings.tabAppearance, icon: Palette },
    { id: "sleep", label: t.settings.tabSleep, icon: BedDouble },
    { id: "notifications", label: t.settings.tabNotifications, icon: Bell },
  ];

  return (
    <div className="space-y-5 sm:space-y-6 max-w-3xl w-full min-w-0">
      <header className="space-y-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          {t.settings.title}
        </h1>

        {/* Clean Horizontal Tabs */}
        <div
          role="tablist"
          aria-label={t.settings.title}
          className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-[#182235] border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_16px_rgba(15,23,42,0.03)] w-full sm:w-auto max-w-full"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`settings-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] sm:min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 flex-1 sm:flex-initial transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-[#14B8A6] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* TAB 1: Appearance & Language */}
      {activeTab === "appearance" && (
        <div
          role="tabpanel"
          data-testid="settings-panel-appearance"
          className="space-y-5 sm:space-y-6 min-w-0"
        >
          <section className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 space-y-6 min-w-0">
            <div className="flex items-center gap-2.5">
              <Palette className="w-5 h-5 text-[#14B8A6] shrink-0" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t.settings.appearanceSection}
              </h2>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {/* Theme Switcher */}
              <div className="pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 max-w-md min-w-0">
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {t.settings.themeLabel}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.themeHint}
                  </p>
                </div>

                <div
                  role="group"
                  aria-label={t.settings.themeLabel}
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl self-start sm:self-auto shrink-0 max-w-full"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (theme !== "light") {
                        if (onSetTheme) onSetTheme("light");
                        else onToggleTheme();
                      }
                    }}
                    aria-pressed={theme === "light"}
                    className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all duration-300 cursor-pointer ${
                      theme === "light"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Sun className="w-4 h-4 text-amber-500" />
                    <span>{t.settings.themeLightOption}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (theme !== "dark") {
                        if (onSetTheme) onSetTheme("dark");
                        else onToggleTheme();
                      }
                    }}
                    aria-pressed={theme === "dark"}
                    className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all duration-300 cursor-pointer ${
                      theme === "dark"
                        ? "bg-[#0F172A] text-white shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Moon className="w-4 h-4 text-teal-400" />
                    <span>{t.settings.themeDarkOption}</span>
                  </button>
                </div>
              </div>

              {/* Language Switcher */}
              <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 max-w-md">
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {t.settings.languageLabel}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.settings.languageDesc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onToggleLang}
                  className="min-h-[42px] px-4 rounded-2xl border border-slate-200 dark:border-[#2A374C] text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 self-start sm:self-auto shrink-0 cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-[#14B8A6]" />
                  <span>{lang === "ar" ? "العربية (RTL)" : "English (LTR)"}</span>
                </button>
              </div>
            </div>
          </section>

          {/* API & Keys Status Section */}
          <section
            data-testid="settings-api-status-card"
            className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 space-y-4 min-w-0"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-5 h-5 text-[#3B82F6] shrink-0" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t.settings.apiSectionTitle}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.settings.apiSectionDesc}
                </p>
              </div>

              <button
                type="button"
                data-testid="open-api-keys-modal-btn"
                onClick={() => {
                  void refreshApiStatus();
                  setApiModalOpen(true);
                }}
                className="min-h-[44px] sm:min-h-[42px] px-5 py-2 rounded-2xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/75 dark:bg-blue-950/30 text-[#2563EB] dark:text-blue-300 text-sm font-semibold inline-flex items-center gap-2 hover:bg-blue-100/80 dark:hover:bg-blue-900/40 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <Activity className="w-4 h-4" />
                <span>{t.settings.openApiModalBtn}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200/80 dark:border-[#2A374C] bg-[#F8FAFC] dark:bg-[#111A2B]/65 px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                  {t.settings.geminiVisionTitle}
                </span>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    apiStatus.gemini === "missing"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-[#0F766E] dark:text-teal-300"
                  }`}
                >
                  {formatKeyStatusText(apiStatus.gemini)}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-[#2A374C] bg-[#F8FAFC] dark:bg-[#111A2B]/65 px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                  {t.settings.groqCoachTitle}
                </span>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    apiStatus.groq === "missing"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-[#0F766E] dark:text-teal-300"
                  }`}
                >
                  {formatKeyStatusText(apiStatus.groq)}
                </span>
              </div>
            </div>
          </section>

          {/* Quick Feature Guide Replay */}
          {onReplayGuide && (
            <section className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
              <div className="space-y-1 min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.settings.guideSection}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.settings.guideDesc}
                </p>
              </div>

              <button
                type="button"
                data-testid="replay-guide-btn"
                onClick={onReplayGuide}
                className="min-h-[44px] sm:min-h-[42px] px-5 py-2 rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300 text-sm font-semibold inline-flex items-center gap-2 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>{t.settings.guideBtn}</span>
              </button>
            </section>
          )}

          {/* Reset Demo Data */}
          <section className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.settings.resetSection}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.settings.resetDesc}
              </p>
            </div>

            <button
              type="button"
              onClick={onResetData}
              className="min-h-[42px] px-5 py-2 rounded-2xl border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 text-sm font-semibold inline-flex items-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.settings.resetBtn}</span>
            </button>
          </section>
        </div>
      )}

      {/* TAB 2: Sleep Mode */}
      {activeTab === "sleep" && (
        <section
          role="tabpanel"
          data-testid="settings-panel-sleep"
          aria-label={t.bedtime.title}
          className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 space-y-6 min-w-0"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2.5">
                <BedDouble className="w-5 h-5 text-amber-500 shrink-0" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.bedtime.title}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
                {t.bedtime.subtitle}
              </p>
            </div>

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 self-start ${
                bedtimeActive
                  ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {bedtimeActive ? t.bedtime.sidebarActive : t.bedtime.sidebarAuto}
            </span>
          </div>

          {/* Active Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 border-y border-slate-100 dark:border-slate-800">
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {t.bedtime.modeLabel}
            </span>

            <div
              role="group"
              aria-label={t.bedtime.modeLabel}
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl w-full sm:w-auto max-w-full"
            >
              {(
                [
                  { value: "auto" as BedtimeOverride, label: t.bedtime.modeAuto },
                  { value: "force_on" as BedtimeOverride, label: t.bedtime.modeForceOn },
                  { value: "force_off" as BedtimeOverride, label: t.bedtime.modeForceOff },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    onUpdateBedtimeSettings({
                      ...bedtimeSettings,
                      manualOverride: opt.value,
                    })
                  }
                  aria-pressed={bedtimeSettings.manualOverride === opt.value}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    bedtimeSettings.manualOverride === opt.value
                      ? opt.value === "force_on"
                        ? "bg-amber-500 text-white shadow-xs"
                        : "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {/* Schedule Toggle + Clean Time-Picker Pills */}
            <div className="pb-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {t.bedtime.scheduleToggle}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.bedtime.scheduleDesc}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={bedtimeSettings.enabled}
                  onClick={() =>
                    onUpdateBedtimeSettings({
                      ...bedtimeSettings,
                      enabled: !bedtimeSettings.enabled,
                    })
                  }
                  className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                    bedtimeSettings.enabled
                      ? "bg-amber-500 justify-end"
                      : "bg-slate-200 dark:bg-slate-700 justify-start"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-2xl sm:rounded-full border border-slate-200/90 dark:border-[#2A374C] bg-slate-50/90 dark:bg-[#111A2B]/65 text-xs font-semibold text-slate-700 dark:text-slate-200 focus-within:ring-2 focus-within:ring-amber-500/30 max-w-full">
                  <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{t.bedtime.startTimeLabel}</span>
                  <input
                    type="time"
                    value={bedtimeSettings.startTime}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      onUpdateBedtimeSettings({
                        ...bedtimeSettings,
                        startTime: e.target.value,
                      });
                    }}
                    className="bg-transparent text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none cursor-pointer min-w-0"
                  />
                </label>

                <label className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-2xl sm:rounded-full border border-slate-200/90 dark:border-[#2A374C] bg-slate-50/90 dark:bg-[#111A2B]/65 text-xs font-semibold text-slate-700 dark:text-slate-200 focus-within:ring-2 focus-within:ring-amber-500/30 max-w-full">
                  <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{t.bedtime.endTimeLabel}</span>
                  <input
                    type="time"
                    value={bedtimeSettings.endTime}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      onUpdateBedtimeSettings({
                        ...bedtimeSettings,
                        endTime: e.target.value,
                      });
                    }}
                    className="bg-transparent text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none cursor-pointer min-w-0"
                  />
                </label>
              </div>
            </div>

            {/* Mute Non-Emergency Notifications */}
            <div className="py-6 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <BellOff className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {t.bedtime.muteToggle}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-lg">
                    {t.bedtime.muteDesc}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={bedtimeSettings.muteNonEmergency}
                onClick={() =>
                  onUpdateBedtimeSettings({
                    ...bedtimeSettings,
                    muteNonEmergency: !bedtimeSettings.muteNonEmergency,
                  })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                  bedtimeSettings.muteNonEmergency
                    ? "bg-amber-500 justify-end"
                    : "bg-slate-200 dark:bg-slate-700 justify-start"
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            {/* Warm Display Tint */}
            <div className="pt-6 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <SunMoon className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {t.bedtime.warmTintToggle}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-lg">
                    {t.bedtime.warmTintDesc}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={bedtimeSettings.warmTintEnabled}
                onClick={() =>
                  onUpdateBedtimeSettings({
                    ...bedtimeSettings,
                    warmTintEnabled: !bedtimeSettings.warmTintEnabled,
                  })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                  bedtimeSettings.warmTintEnabled
                    ? "bg-amber-500 justify-end"
                    : "bg-slate-200 dark:bg-slate-700 justify-start"
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            {canInstall && (
              <div className="pt-6">
                <button
                  type="button"
                  onClick={() => void install()}
                  className="min-h-[44px] w-full px-5 py-2 rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === "ar" ? "تثبيت التطبيق على الجهاز" : "Install app on device"}</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: Smart Notifications */}
      {activeTab === "notifications" && (
        <section
          role="tabpanel"
          data-testid="settings-panel-notifications"
          aria-label={t.notifications.sectionTitle}
          className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 space-y-6 min-w-0"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-[#14B8A6] shrink-0" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t.notifications.sectionTitle}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.notifications.sectionSubtitle}
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800">
            {/* Global Reminders Toggle */}
            <div className="py-4.5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {t.notifications.globalToggle}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t.notifications.globalDesc}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationSettings.globalEnabled}
                onClick={() =>
                  onUpdateNotificationSettings({
                    ...notificationSettings,
                    globalEnabled: !notificationSettings.globalEnabled,
                  })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                  notificationSettings.globalEnabled
                    ? "bg-[#14B8A6] justify-end"
                    : "bg-slate-200 dark:bg-slate-700 justify-start"
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            {/* Browser Push */}
            <div className="py-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                  <span>{t.notifications.browserPush}</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span
                    className={`text-xs font-semibold ${
                      browserPermission === "granted"
                        ? "text-[#14B8A6]"
                        : browserPermission === "denied"
                        ? "text-rose-500 dark:text-rose-400"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {permissionStatusText}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t.notifications.browserPushDesc}
                </p>
              </div>

              {browserPermission === "granted" ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationSettings.browserPushEnabled}
                  onClick={() =>
                    onUpdateNotificationSettings({
                      ...notificationSettings,
                      browserPushEnabled: !notificationSettings.browserPushEnabled,
                    })
                  }
                  className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                    notificationSettings.browserPushEnabled
                      ? "bg-[#14B8A6] justify-end"
                      : "bg-slate-200 dark:bg-slate-700 justify-start"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!supportsBrowserNotifications || browserPermission === "denied"}
                  onClick={handleRequestBrowserPermission}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  {t.notifications.enableBrowserBtn}
                </button>
              )}
            </div>

            {/* Gentle Alert Chime */}
            <div className="py-4.5 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <Volume2 className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {t.notifications.soundToggle}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.notifications.soundDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationSettings.soundEnabled}
                onClick={() =>
                  onUpdateNotificationSettings({
                    ...notificationSettings,
                    soundEnabled: !notificationSettings.soundEnabled,
                  })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                  notificationSettings.soundEnabled
                    ? "bg-[#14B8A6] justify-end"
                    : "bg-slate-200 dark:bg-slate-700 justify-start"
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>
          </div>

          {/* Per-Habit Peak Time Schedules */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {t.notifications.scheduleTitle}
            </h3>

            <div className="space-y-3">
              {habits
                .filter((h) => !h.archived)
                .map((habit) => {
                  const reminder = notificationSettings.reminders.find(
                    (r) => r.habitId === habit.id
                  ) ?? {
                    habitId: habit.id,
                    enabled: true,
                    peakPeriod: habit.type === "quit" ? "evening" : "morning",
                    time: habit.type === "quit" ? "20:00" : "08:00",
                    smartAdaptive: true,
                  };

                  const isDisabled = !notificationSettings.globalEnabled;

                  return (
                    <div
                      key={habit.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-[#2A374C] bg-slate-50/75 dark:bg-[#111A2B]/65 space-y-3.5 transition-opacity min-w-0 ${
                        isDisabled ? "opacity-55" : ""
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-w-0">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <Flame
                              className={`w-3.5 h-3.5 shrink-0 ${
                                habit.type === "quit"
                                  ? "text-amber-500"
                                  : "text-[#14B8A6]"
                              }`}
                            />
                            <span>
                              {habit.type === "quit"
                                ? t.habits.quitTag
                                : t.habits.buildTag}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {t.notifications.periodRanges[reminder.peakPeriod]}
                            </span>
                          </div>
                          <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5 break-words">
                            {lang === "ar" ? habit.nameAr : habit.nameEn}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <button
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              const wasMuted = onTriggerTestReminder(habit.id);
                              setTestMutedFeedback(wasMuted);
                              if (wasMuted) {
                                window.setTimeout(
                                  () => setTestMutedFeedback(false),
                                  5000
                                );
                              }
                            }}
                            className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-xs font-semibold text-[#3B82F6] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                            <span>{t.notifications.testBtn}</span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            disabled={isDisabled}
                            aria-checked={reminder.enabled}
                            onClick={() =>
                              updateReminder(habit.id, {
                                enabled: !reminder.enabled,
                              })
                            }
                            className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                              reminder.enabled
                                ? "bg-[#14B8A6] justify-end"
                                : "bg-slate-200 dark:bg-slate-700 justify-start"
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                          </button>
                        </div>
                      </div>

                      {reminder.enabled && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-[#182235] border border-slate-200/70 dark:border-[#2A374C] rounded-2xl sm:rounded-full w-full sm:w-auto max-w-full">
                            {PEAK_PERIODS.map((period) => (
                              <button
                                key={period}
                                type="button"
                                disabled={isDisabled}
                                onClick={() =>
                                  updateReminder(habit.id, {
                                    peakPeriod: period,
                                    time: DEFAULT_TIME_FOR_PERIOD[period],
                                  })
                                }
                                className={`min-h-[34px] sm:min-h-[32px] px-3 py-1 rounded-xl sm:rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                  reminder.peakPeriod === period
                                    ? "bg-[#14B8A6] text-white shadow-xs"
                                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                }`}
                              >
                                {t.notifications.periods[period]}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap max-w-full">
                            {/* Clean Time-Picker Pill */}
                            <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl sm:rounded-full border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-xs font-semibold text-slate-600 dark:text-slate-300 focus-within:ring-2 focus-within:ring-teal-500/30 max-w-full">
                              <Clock className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                              <span>{t.notifications.timeLabel}</span>
                              <input
                                type="time"
                                disabled={isDisabled}
                                value={reminder.time}
                                onChange={(e) => {
                                  const nextTime = e.target.value;
                                  if (!nextTime) return;
                                  updateReminder(habit.id, {
                                    time: nextTime,
                                    peakPeriod:
                                      inferPeakPeriodFromTime(nextTime),
                                  });
                                }}
                                className="bg-transparent text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none cursor-pointer min-w-0"
                              />
                            </label>

                            <button
                              type="button"
                              disabled={isDisabled}
                              onClick={() =>
                                updateReminder(habit.id, {
                                  smartAdaptive: !reminder.smartAdaptive,
                                })
                              }
                              className={`min-h-[34px] px-3.5 py-1 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                reminder.smartAdaptive
                                  ? "border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-[#3B82F6] dark:text-blue-300"
                                  : "border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>{t.notifications.smartAdaptive}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {testMutedFeedback && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-200 flex items-center gap-2"
            >
              <BellOff className="w-4 h-4 shrink-0" />
              <span>{t.bedtime.testMutedNotice}</span>
            </div>
          )}
        </section>
      )}

      {/* API Keys & Live Connection Test Modal */}
      {apiModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="api-keys-modal-title"
          data-testid="api-keys-modal"
          onClick={() => setApiModalOpen(false)}
        >
          <form
            onSubmit={handleSaveApiKeys}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h2
                  id="api-keys-modal-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  {t.settings.apiModalTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.settings.apiModalDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApiModalOpen(false)}
                aria-label={t.habits.cancelBtn}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="ma3ak-scrollbar flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Server-Managed Gemini Status */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {t.settings.geminiKeyLabel}
                </span>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    apiStatus.gemini === "missing"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-[#0F766E] dark:text-teal-300"
                  }`}
                >
                  {formatKeyStatusText(apiStatus.gemini)}
                </span>
              </div>

              {/* Groq Key Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="settings-groq-key-input"
                    className="text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {t.settings.groqKeyLabel}
                  </label>
                  <span className="text-xs font-semibold text-[#0F766E] dark:text-teal-300">
                    {formatKeyStatusText(apiStatus.groq)}
                    {apiStatus.groqPreview ? ` · ${apiStatus.groqPreview}` : ""}
                  </span>
                </div>
                <div className="relative" dir="ltr">
                  <input
                    id="settings-groq-key-input"
                    type={showGroqKey ? "text" : "password"}
                    dir="ltr"
                    value={groqKeyInput}
                    onChange={(e) => setGroqKeyInput(e.target.value)}
                    placeholder={t.settings.keyPlaceholder}
                    className="w-full h-11 pl-4 pr-11 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white text-left focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGroqKey((p) => !p)}
                    className="absolute inset-y-0 right-2 flex items-center justify-center w-9 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showGroqKey ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Live Test Results */}
              {apiTestResults && (
                <div className="space-y-2 pt-1">
                  {apiTestResults.gemini && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                        apiTestResults.gemini.ok
                          ? "bg-teal-50/75 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800/60 text-[#0F766E] dark:text-teal-300"
                          : "bg-rose-50/75 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {apiTestResults.gemini.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold">{t.settings.geminiVisionTitle}</div>
                        <div className="break-words">{apiTestResults.gemini.message}</div>
                      </div>
                    </div>
                  )}

                  {apiTestResults.groq && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                        apiTestResults.groq.ok
                          ? "bg-teal-50/75 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800/60 text-[#0F766E] dark:text-teal-300"
                          : "bg-rose-50/75 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {apiTestResults.groq.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold">{t.settings.groqCoachTitle}</div>
                        <div className="break-words">{apiTestResults.groq.message}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={testingApis}
                  onClick={() => void handleTestLiveApis()}
                  data-testid="test-live-apis-btn"
                  className="min-h-[42px] px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/35 text-[#2563EB] dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900/45 disabled:opacity-50 cursor-pointer"
                >
                  {testingApis ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {testingApis
                      ? t.settings.testingApisBtn
                      : t.settings.testApisBtn}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleClearLocalApiKeys}
                  className="min-h-[42px] px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  {t.settings.clearKeysBtn}
                </button>
              </div>

              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {t.settings.saveKeysBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
