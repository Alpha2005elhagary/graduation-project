import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BedDouble,
  Bell,
  Bot,
  Camera,
  CheckSquare,
  Download,
  Flame,
  Globe,
  Home,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  User,
  X,
} from "lucide-react";
import {
  Habit,
  Language,
  ScreenId,
  ThemeMode,
  UserGenderPreference,
} from "../types";
import { TRANSLATIONS } from "../i18n";
import { calculateLevelProgress } from "../utils/leveling";
import { formatUserDisplayName } from "../utils/nameTitleModel";
import { Logo } from "./Logo";
import { ProfileLevelIcon, TIER_VISUALS } from "./ProfileLevelIcon";
import { usePwaInstall } from "../hooks/usePwaInstall";

interface SidebarLayoutProps {
  lang: Language;
  theme: ThemeMode;
  userName: string;
  userGender?: UserGenderPreference;
  userAvatar?: string | null;
  habits: Habit[];
  bedtimeActive: boolean;
  activeScreen: ScreenId;
  unreadNotificationsCount: number;
  onUpdateAvatar: (avatarDataUrl: string | null) => void;
  onOpenNotifications: () => void;
  onNavigate: (screen: ScreenId) => void;
  onToggleTheme: () => void;
  onToggleBedtime: () => void;
  onToggleLang: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("empty_result"));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxSize = 240;
          const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  lang,
  theme,
  userName,
  userGender,
  userAvatar,
  habits,
  bedtimeActive,
  activeScreen,
  unreadNotificationsCount,
  onUpdateAvatar,
  onOpenNotifications,
  onNavigate,
  onToggleTheme,
  onToggleBedtime,
  onToggleLang,
  onLogout,
  children,
}) => {
  const t = TRANSLATIONS[lang];
  const displayName = useMemo(
    () => formatUserDisplayName({ userName, lang, userGender }),
    [lang, userGender, userName]
  );
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const { canInstall, install } = usePwaInstall();

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileDrawerOpen]);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const levelProgress = useMemo(
    () => calculateLevelProgress(habits),
    [habits]
  );
  const tierName =
    lang === "ar"
      ? levelProgress.currentTier.nameAr
      : levelProgress.currentTier.nameEn;
  const tierStyle = TIER_VISUALS[levelProgress.currentTier.id];

  const handleAvatarFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      onUpdateAvatar(dataUrl);
    } catch {
      // Ignore failed file read
    }
  };

  const navItems: {
    id: ScreenId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    isAI?: boolean;
  }[] = [
    { id: ScreenId.DASHBOARD, label: t.nav.dashboard, icon: Home },
    { id: ScreenId.HABITS, label: t.nav.habits, icon: Flame },
    { id: ScreenId.TASKS, label: t.nav.tasks, icon: CheckSquare },
    { id: ScreenId.COACH, label: t.nav.coach, icon: Bot, isAI: true },
    { id: ScreenId.SETTINGS, label: t.nav.settings, icon: Settings },
  ];

  const activeNavItem = navItems.find((item) => item.id === activeScreen);
  const activeTitle =
    activeScreen === ScreenId.PROFILE
      ? t.nav.profile
      : activeNavItem?.label ?? t.brandName;

  const handleMobileNavigate = (screen: ScreenId) => {
    onNavigate(screen);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="min-h-screen w-full max-w-full flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[276px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-[#182235] border-e border-slate-200/80 dark:border-[#2A374C] px-5 py-6 justify-between">
        <div>
          {/* Clean Brand Header */}
          <div className="flex items-center gap-3 px-2 mb-6">
            <Logo size="md" />
            <div className="min-w-0">
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {t.brandName}
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.brandSub}
              </div>
            </div>
          </div>

          {/* Profile Card with Top Integrated Notification Trigger, Photo Upload, Full Name & XP Bar */}
          <div
            data-testid="sidebar-profile-card"
            className={`w-full mb-5 p-3.5 rounded-2xl border transition-all ${
              activeScreen === ScreenId.PROFILE
                ? "border-[#14B8A6]/70 bg-[#14B8A6]/10 dark:bg-[#14B8A6]/14"
                : "border-slate-200/80 dark:border-[#2A374C] bg-slate-50/75 dark:bg-[#111A2B]/65 hover:border-[#14B8A6]/50"
            }`}
          >
            {/* Dedicated Top Header Row of Profile Card: Clean Notification Trigger */}
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200/70 dark:border-[#2A374C]/80">
              <button
                type="button"
                onClick={() => onNavigate(ScreenId.PROFILE)}
                className="text-[11px] font-bold tracking-wide text-slate-500 dark:text-slate-400 hover:text-[#0F766E] dark:hover:text-teal-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[#14B8A6]" />
                <span>{t.nav.profile}</span>
              </button>

              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label={t.notifications.bellLabel}
                title={t.notifications.bellLabel}
                data-testid="sidebar-notifications-bell"
                className="relative min-h-[30px] px-2.5 py-1 rounded-xl border border-slate-200/80 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-slate-600 dark:text-slate-200 hover:border-[#14B8A6]/60 hover:text-[#0F766E] dark:hover:text-teal-300 inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
              >
                <Bell className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                {unreadNotificationsCount > 0 && (
                  <span
                    data-testid="sidebar-notifications-badge"
                    className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#3B82F6] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums leading-none"
                  >
                    {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-start gap-3">
              {/* Avatar with Camera Upload Overlay */}
              <div className="relative group/avatar shrink-0">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  aria-label={t.profile.changePhoto}
                  onChange={handleAvatarFileChange}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  title={t.profile.changePhoto}
                  aria-label={t.profile.changePhoto}
                  data-testid="sidebar-avatar-upload-btn"
                  className="relative block rounded-full focus-visible:outline-2 focus-visible:outline-[#14B8A6] focus-visible:outline-offset-2 cursor-pointer"
                >
                  <ProfileLevelIcon
                    lang={lang}
                    progress={levelProgress}
                    avatarUrl={userAvatar}
                    size="md"
                  />
                  <span className="absolute inset-0 rounded-full bg-slate-900/45 text-white flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 group-focus-within/avatar:opacity-100 transition-opacity">
                    <Camera className="w-4 h-4" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -start-1 w-5 h-5 rounded-full bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-[#2A374C] text-slate-600 dark:text-slate-200 ring-2 ring-white dark:ring-[#182235] shadow-xs flex items-center justify-center group-hover/avatar:border-[#14B8A6] group-hover/avatar:text-[#14B8A6] transition-colors pointer-events-none"
                  >
                    <Camera className="w-2.5 h-2.5" />
                  </span>
                </button>
              </div>

              {/* Full Name (no truncation) & Level Link */}
              <button
                type="button"
                onClick={() => onNavigate(ScreenId.PROFILE)}
                data-testid="sidebar-profile-btn"
                aria-label={t.nav.profile}
                className="min-w-0 flex-1 text-start rounded-xl px-1 py-0.5 cursor-pointer hover:bg-white/60 dark:hover:bg-[#182235]/60 transition-colors"
              >
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                  {displayName}
                </div>
                <div
                  className={`text-xs font-semibold mt-0.5 tabular-nums ${tierStyle.iconColor}`}
                >
                  {t.profile.levelLabel} {levelProgress.currentTier.level} ·{" "}
                  {tierName}
                </div>
              </button>
            </div>

            {/* Sleek Visual XP / Level Progress Bar */}
            <button
              type="button"
              onClick={() => onNavigate(ScreenId.PROFILE)}
              className="w-full mt-3 pt-2.5 border-t border-slate-200/70 dark:border-[#2A374C]/80 space-y-1.5 text-start rounded-lg cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{t.profile.xpProgress}</span>
                <span className="text-[#0F766E] dark:text-teal-300">
                  {levelProgress.progressPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/70 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${tierStyle.barColor}`}
                  style={{ width: `${Math.max(6, levelProgress.progressPercent)}%` }}
                />
              </div>
            </button>
          </div>

          {/* Nav Links */}
          <nav className="space-y-1.5" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? item.isAI
                        ? "bg-[#3B82F6]/12 text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-blue-300"
                        : "bg-[#14B8A6]/12 text-[#0F766E] dark:bg-[#14B8A6]/20 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive
                        ? item.isAI
                          ? "text-[#3B82F6] dark:text-blue-400"
                          : "text-[#14B8A6] dark:text-teal-400"
                        : "text-slate-400 dark:text-slate-400"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Compact Uncluttered Utility Bar Footer */}
        <div className="pt-4 border-t border-slate-100 dark:border-[#2A374C]/70 space-y-2.5">
          {bedtimeActive && (
            <button
              type="button"
              onClick={() => onNavigate(ScreenId.SETTINGS)}
              className="w-full px-3 py-1.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <BedDouble className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{t.notifications.statusSleepActive}</span>
            </button>
          )}

          <div
            data-testid="sidebar-utility-bar"
            className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-slate-50/90 dark:bg-[#111A2B]/75 border border-slate-200/80 dark:border-[#2A374C]"
          >
            {/* Sleep Mode */}
            <button
              type="button"
              onClick={onToggleBedtime}
              title={t.bedtime.sidebarLabel}
              aria-label={t.bedtime.sidebarLabel}
              aria-pressed={bedtimeActive}
              className={`min-h-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                bedtimeActive
                  ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                  : "text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-[#182235]"
              }`}
            >
              <BedDouble className="w-4 h-4" />
            </button>

            {/* Light / Dark Theme */}
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === "dark" ? t.lightMode : t.darkMode}
              aria-label={theme === "dark" ? t.lightMode : t.darkMode}
              aria-pressed={theme === "dark"}
              className="relative min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-[#182235] transition-colors cursor-pointer"
            >
              <Sun
                className={`w-4 h-4 text-amber-400 transition-all duration-300 ${
                  theme === "dark"
                    ? "opacity-100 scale-100 rotate-0"
                    : "opacity-0 scale-75 -rotate-45 absolute"
                }`}
              />
              <Moon
                className={`w-4 h-4 transition-all duration-300 ${
                  theme === "light"
                    ? "opacity-100 scale-100 rotate-0"
                    : "opacity-0 scale-75 rotate-45 absolute"
                }`}
              />
            </button>

            {/* Language Switcher */}
            <button
              type="button"
              onClick={onToggleLang}
              title={lang === "ar" ? "English" : "العربية"}
              aria-label={lang === "ar" ? "English" : "العربية"}
              className="min-h-[40px] rounded-xl flex items-center justify-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#182235] transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>{t.langToggle}</span>
            </button>

            {/* Install app */}
            {canInstall && (
              <button
                type="button"
                onClick={() => void install()}
                title={lang === "ar" ? "تثبيت التطبيق" : "Install app"}
                aria-label={lang === "ar" ? "تثبيت التطبيق" : "Install app"}
                className="min-h-[40px] rounded-xl flex items-center justify-center text-[#14B8A6] hover:bg-teal-50 dark:hover:bg-teal-950/30 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            {/* Download Android app (hosted on backend, not in web bundle) */}
            <a
              href="/ma3ak.apk"
              download
              title={lang === "ar" ? "تحميل تطبيق Android" : "Download Android app"}
              aria-label={lang === "ar" ? "تحميل تطبيق Android" : "Download Android app"}
              className="min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-[#14B8A6] dark:hover:text-[#2DD4BF] hover:bg-teal-50 dark:hover:bg-teal-950/30 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </a>

            {/* Logout */}
            <button
              type="button"
              onClick={onLogout}
              title={t.logout}
              aria-label={t.logout}
              className="min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-3 sm:px-4 bg-white/95 dark:bg-[#182235]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-[#2A374C] flex items-center justify-between gap-2 max-w-full">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label={lang === "ar" ? "فتح القائمة" : "Open menu"}
            aria-expanded={mobileDrawerOpen}
            data-testid="mobile-menu-toggle"
            className="min-h-[44px] min-w-[44px] -ms-1 inline-flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Logo size="sm" className="shrink-0" />
          <span className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
            {activeTitle}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Mobile Notification Trigger grouped cleanly beside Profile Icon */}
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={t.notifications.bellLabel}
            data-testid="mobile-notifications-bell"
            className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4 text-[#14B8A6]" />
            {unreadNotificationsCount > 0 && (
              <span
                data-testid="mobile-notifications-badge"
                className="absolute top-1.5 end-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#3B82F6] text-white text-[9px] font-bold inline-flex items-center justify-center tabular-nums leading-none"
              >
                {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate(ScreenId.PROFILE)}
            aria-label={t.nav.profile}
            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
              activeScreen === ScreenId.PROFILE
                ? "ring-2 ring-[#14B8A6] ring-offset-1 ring-offset-white dark:ring-offset-[#182235]"
                : ""
            }`}
          >
            <ProfileLevelIcon
              lang={lang}
              progress={levelProgress}
              avatarUrl={userAvatar}
              size="sm"
            />
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label={t.brandName}
          data-testid="mobile-sidebar-drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />

          <aside className="relative z-10 w-[min(86vw,300px)] max-w-full h-full bg-white dark:bg-[#182235] border-e border-slate-200/80 dark:border-[#2A374C] px-4 py-5 flex flex-col justify-between overflow-y-auto ma3ak-scrollbar shadow-2xl">
            <div className="min-w-0">
              {/* Brand Header + Close */}
              <div className="flex items-center justify-between gap-2 mb-5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Logo size="md" className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                      {t.brandName}
                    </div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      {t.brandSub}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label={lang === "ar" ? "إغلاق القائمة" : "Close menu"}
                  data-testid="mobile-drawer-close"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Profile Card */}
              <div
                className={`w-full mb-5 p-3.5 rounded-2xl border transition-all ${
                  activeScreen === ScreenId.PROFILE
                    ? "border-[#14B8A6]/70 bg-[#14B8A6]/10 dark:bg-[#14B8A6]/14"
                    : "border-slate-200/80 dark:border-[#2A374C] bg-slate-50/75 dark:bg-[#111A2B]/65"
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200/70 dark:border-[#2A374C]/80">
                  <button
                    type="button"
                    onClick={() => handleMobileNavigate(ScreenId.PROFILE)}
                    className="min-h-[36px] text-xs font-bold tracking-wide text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-teal-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-[#14B8A6]" />
                    <span>{t.nav.profile}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      onOpenNotifications();
                    }}
                    aria-label={t.notifications.bellLabel}
                    className="relative min-h-[36px] px-2.5 py-1 rounded-xl border border-slate-200/80 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-slate-600 dark:text-slate-200 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                    {unreadNotificationsCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#3B82F6] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums leading-none">
                        {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                      </span>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    title={t.profile.changePhoto}
                    aria-label={t.profile.changePhoto}
                    className="relative block rounded-full shrink-0 cursor-pointer"
                  >
                    <ProfileLevelIcon
                      lang={lang}
                      progress={levelProgress}
                      avatarUrl={userAvatar}
                      size="md"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMobileNavigate(ScreenId.PROFILE)}
                    className="min-w-0 flex-1 text-start rounded-xl px-1 py-1 cursor-pointer"
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                      {displayName}
                    </div>
                    <div
                      className={`text-xs font-semibold mt-0.5 tabular-nums ${tierStyle.iconColor}`}
                    >
                      {t.profile.levelLabel} {levelProgress.currentTier.level} ·{" "}
                      {tierName}
                    </div>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleMobileNavigate(ScreenId.PROFILE)}
                  className="w-full mt-3 pt-2.5 border-t border-slate-200/70 dark:border-[#2A374C]/80 space-y-1.5 text-start rounded-lg cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{t.profile.xpProgress}</span>
                    <span className="text-[#0F766E] dark:text-teal-300">
                      {levelProgress.progressPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/70 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${tierStyle.barColor}`}
                      style={{ width: `${Math.max(6, levelProgress.progressPercent)}%` }}
                    />
                  </div>
                </button>
              </div>

              {/* Drawer Nav Links */}
              <nav className="space-y-1.5" aria-label="Mobile drawer navigation">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeScreen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleMobileNavigate(item.id)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? item.isAI
                            ? "bg-[#3B82F6]/12 text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-blue-300"
                            : "bg-[#14B8A6]/12 text-[#0F766E] dark:bg-[#14B8A6]/20 dark:text-teal-300"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 shrink-0 ${
                          isActive
                            ? item.isAI
                              ? "text-[#3B82F6] dark:text-blue-400"
                              : "text-[#14B8A6] dark:text-teal-400"
                            : "text-slate-400 dark:text-slate-400"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Drawer Footer Utility Controls */}
            <div className="pt-4 mt-4 border-t border-slate-100 dark:border-[#2A374C]/70 space-y-2.5">
              {bedtimeActive && (
                <button
                  type="button"
                  onClick={() => handleMobileNavigate(ScreenId.SETTINGS)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <BedDouble className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{t.notifications.statusSleepActive}</span>
                </button>
              )}

              <div className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-slate-50/90 dark:bg-[#111A2B]/75 border border-slate-200/80 dark:border-[#2A374C]">
                <button
                  type="button"
                  onClick={onToggleBedtime}
                  title={t.bedtime.sidebarLabel}
                  aria-label={t.bedtime.sidebarLabel}
                  aria-pressed={bedtimeActive}
                  className={`min-h-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    bedtimeActive
                      ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                      : "text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-[#182235]"
                  }`}
                >
                  <BedDouble className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onToggleTheme}
                  title={theme === "dark" ? t.lightMode : t.darkMode}
                  aria-label={theme === "dark" ? t.lightMode : t.darkMode}
                  aria-pressed={theme === "dark"}
                  className="relative min-h-[44px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-[#182235] transition-colors cursor-pointer"
                >
                  {theme === "dark" ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleLang}
                  title={lang === "ar" ? "English" : "العربية"}
                  aria-label={lang === "ar" ? "English" : "العربية"}
                  className="min-h-[44px] rounded-xl flex items-center justify-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#182235] transition-colors cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-[#14B8A6]" />
                  <span>{t.langToggle}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onLogout();
                  }}
                  title={t.logout}
                  aria-label={t.logout}
                  className="min-h-[44px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area — Focus-First without redundant top chrome */}
      <main className="flex-1 min-w-0 max-w-full overflow-x-hidden pb-24 lg:pb-12">
        <div className="max-w-6xl w-full min-w-0 mx-auto px-3 sm:px-6 lg:px-10 py-4 sm:py-6 lg:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 dark:bg-[#182235]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-[#2A374C] grid grid-cols-5 items-center px-1"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`min-h-[44px] min-w-0 flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                isActive
                  ? item.isAI
                    ? "text-[#3B82F6] dark:text-blue-400"
                    : "text-[#14B8A6] dark:text-teal-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-semibold truncate max-w-full px-1">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
