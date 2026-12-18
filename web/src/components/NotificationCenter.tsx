import React, { useEffect } from "react";
import {
  Bell,
  Bot,
  CheckCheck,
  Clock,
  Flame,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import {
  Habit,
  HabitReminder,
  Language,
  NotificationSettings,
  SmartNotification,
} from "../types";
import { TRANSLATIONS } from "../i18n";
import { formatTimeDisplay, getNextUpcomingReminder } from "../utils/notifications";

interface SmartReminderToastProps {
  lang: Language;
  notification: SmartNotification;
  placement?: "top" | "bottom";
  onLogNow: (habitId: string, notificationId: string) => void;
  onSnooze: (habitId: string, notificationId: string) => void;
  onAskCoach: (notificationId: string) => void;
  onDismiss: (notificationId: string) => void;
}

export const SmartReminderToast: React.FC<SmartReminderToastProps> = ({
  lang,
  notification,
  placement = "bottom",
  onLogNow,
  onSnooze,
  onAskCoach,
  onDismiss,
}) => {
  const t = TRANSLATIONS[lang];
  const isUrgent = Boolean(notification.isUrgent);
  const posClass =
    placement === "top" ? "top-4" : "bottom-20 lg:bottom-6";

  return (
    <aside
      role="alert"
      aria-live="assertive"
      className={`fixed ${posClass} inset-x-3 sm:inset-x-auto sm:end-6 z-50 sm:w-full sm:max-w-md bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_16px_44px_rgba(15,23,42,0.14)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.45)] p-4 sm:p-5 transition-all duration-200`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isUrgent
                ? "bg-amber-500/12 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300"
                : "bg-[#14B8A6]/12 text-[#14B8A6] dark:bg-[#14B8A6]/20 dark:text-teal-300"
            }`}
          >
            <Bell className="w-5 h-5" />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{t.notifications.peakBadgeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{formatTimeDisplay(notification.scheduledTime, lang)}</span>
            </div>

            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
              {lang === "ar" ? notification.titleAr : notification.titleEn}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === "ar" ? notification.bodyAr : notification.bodyEn}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(notification.id)}
          aria-label={t.notifications.dismiss}
          className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] -mt-1 -me-1 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onLogNow(notification.habitId, notification.id)}
          className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.notifications.logNow}
        </button>

        <button
          type="button"
          onClick={() => onSnooze(notification.habitId, notification.id)}
          className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#2A374C] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>{t.notifications.snooze15}</span>
        </button>

        <button
          type="button"
          onClick={() => onAskCoach(notification.id)}
          className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl text-[#3B82F6] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Bot className="w-3.5 h-3.5" />
          <span>{t.notifications.askCoach}</span>
        </button>
      </div>
    </aside>
  );
};

interface NotificationCenterModalProps {
  lang: Language;
  isOpen: boolean;
  bedtimeMutingActive?: boolean;
  habits: Habit[];
  settings: NotificationSettings;
  notifications: SmartNotification[];
  onClose: () => void;
  onLogHabit: (habitId: string, notificationId: string) => void;
  onAskCoach?: (notificationId: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onOpenSettings: () => void;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  lang,
  isOpen,
  bedtimeMutingActive = false,
  habits,
  settings,
  notifications,
  onClose,
  onLogHabit,
  onAskCoach,
  onMarkAllRead,
  onClearAll,
  onOpenSettings,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang];
  const unreadCount = notifications.filter((n) => !n.read).length;
  const nextUpcoming: {
    habit: Habit;
    reminder: HabitReminder;
    minutesUntil: number;
  } | null = getNextUpcomingReminder(habits, settings);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-center-title"
      data-testid="notification-center-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] flex flex-col bg-white dark:bg-[#182235] rounded-3xl border border-slate-200/80 dark:border-[#2A374C] shadow-2xl overflow-hidden mt-4 sm:mt-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-[#2A374C]/80 flex items-center justify-between gap-3 sm:gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#14B8A6]/12 dark:bg-[#14B8A6]/20 text-[#14B8A6] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="notif-center-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate"
                >
                  {t.notifications.centerTitle}
                </h2>
                {unreadCount > 0 && (
                  <span
                    data-testid="notification-center-unread-badge"
                    className="px-2.5 py-0.5 rounded-full bg-[#3B82F6]/12 text-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-blue-300 text-xs font-bold tabular-nums"
                  >
                    {unreadCount} {t.notifications.unreadCountLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate mt-0.5">
                {bedtimeMutingActive
                  ? t.notifications.bedtimeSilencedHeader
                  : nextUpcoming
                  ? `${t.notifications.nextPeak}: ${
                      lang === "ar" ? nextUpcoming.habit.nameAr : nextUpcoming.habit.nameEn
                    } · ${formatTimeDisplay(nextUpcoming.reminder.time, lang)}`
                  : t.notifications.noUpcoming}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.notifications.dismiss}
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notifications List */}
        <div className="ma3ak-scrollbar flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2A374C]/70">
          {notifications.length === 0 ? (
            <div className="px-4 sm:px-6 py-12 text-center space-y-2.5">
              <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                {t.notifications.emptyList}
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`px-4 sm:px-6 py-3.5 sm:py-4 transition-colors ${
                  item.read
                    ? "bg-transparent"
                    : "bg-teal-50/45 dark:bg-teal-950/20"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {!item.read && (
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-[#3B82F6] shrink-0"
                        />
                      )}
                      {item.isProactiveFriend ? (
                        <Bot className="w-3.5 h-3.5 shrink-0 text-[#3B82F6]" />
                      ) : (
                        <Flame
                          className={`w-3.5 h-3.5 shrink-0 ${
                            item.habitType === "quit" ? "text-amber-500" : "text-[#14B8A6]"
                          }`}
                        />
                      )}
                      <span>{item.triggeredAt}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.isProactiveFriend
                          ? t.coach.proactiveBadge
                          : t.notifications.periods[item.peakPeriod]}
                      </span>
                      {item.mutedInBedtime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-300 font-medium">
                            {t.notifications.mutedInBedtimeNote}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">
                      {lang === "ar" ? item.titleAr : item.titleEn}
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {lang === "ar" ? item.bodyAr : item.bodyEn}
                    </p>
                  </div>

                  {item.isProactiveFriend && onAskCoach ? (
                    <button
                      type="button"
                      onClick={() => onAskCoach(item.id)}
                      className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start cursor-pointer"
                    >
                      {t.notifications.askCoach}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onLogHabit(item.habitId, item.id)}
                      className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start cursor-pointer"
                    >
                      {t.notifications.logNow}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3 sm:py-3.5 bg-slate-50/85 dark:bg-[#111A2B]/65 border-t border-slate-100 dark:border-[#2A374C]/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {notifications.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="min-h-[40px] sm:min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCheck className="w-4 h-4 text-[#14B8A6]" />
                  <span>{t.notifications.markAllRead}</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="min-h-[40px] sm:min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.notifications.clearAll}</span>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[40px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#14B8A6] hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{t.notifications.configureTimes}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
