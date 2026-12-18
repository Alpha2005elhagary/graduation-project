import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Compass,
  Edit3,
  Flame,
  ListPlus,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Undo2,
  Wind,
  X,
} from "lucide-react";
import {
  AIInsight,
  CheckInOutcome,
  Habit,
  Language,
  ScreenId,
  TaskItem,
} from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";
import { Mindfulness } from "./Mindfulness";
import { getCurrentHour, getTodayDateKey as getTodayDateKeyTZ, useTimeZone } from "../models/timezone";

interface DashboardScreenProps {
  lang: Language;
  userName: string;
  userProfileText: string;
  habits: Habit[];
  tasks: TaskItem[];
  insight: AIInsight;
  isRefreshingInsight: boolean;
  onRefreshInsight: () => void;
  onUpdateProfileText: (nextText: string) => void;
  onLogHabit: (
    habitId: string,
    outcome: CheckInOutcome,
    mood: number,
    craving: number,
    note: string
  ) => void;
  onUndoHabitToday: (habitId: string) => void;
  onToggleTask: (id: string) => void;
  onUpdateTaskTime: (
    taskId: string,
    durationMinutes: number,
    scheduledTime?: string
  ) => void;
  onAddSubTask: (taskId: string, title: string) => void;
  onToggleSubTask: (taskId: string, subTaskId: string) => void;
  onDeleteSubTask: (taskId: string, subTaskId: string) => void;
  onNavigate: (screen: ScreenId) => void;
}

function getTodayDateKey(timeZone?: string): string {
  return getTodayDateKeyTZ(timeZone);
}

function isHabitCompletedToday(habit: Habit, todayKey: string): boolean {
  return habit.checkIns.some(
    (ci) =>
      ci.outcome !== "relapsed" &&
      (ci.dateKey === todayKey ||
        (!ci.dateKey &&
          (ci.timestamp.startsWith("اليوم") ||
            ci.timestamp.toLowerCase().startsWith("today"))))
  );
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  lang,
  userName,
  userProfileText,
  habits,
  tasks,
  insight,
  isRefreshingInsight,
  onRefreshInsight,
  onUpdateProfileText,
  onLogHabit,
  onUndoHabitToday,
  onToggleTask,
  onUpdateTaskTime,
  onAddSubTask,
  onToggleSubTask,
  onDeleteSubTask,
  onNavigate,
}) => {
  const t = TRANSLATIONS[lang];
  const isRtl = lang === "ar";
  const timeZone = useTimeZone();

  const [openSubTaskFormId, setOpenSubTaskFormId] = useState<string | null>(
    null
  );
  const [editingTimeTaskId, setEditingTimeTaskId] = useState<string | null>(
    null
  );
  const [subTaskInputs, setSubTaskInputs] = useState<Record<string, string>>(
    {}
  );
  const [breathingModalOpen, setBreathingModalOpen] = useState(false);
  const [breathingStartKey, setBreathingStartKey] = useState(0);
  const [editingWhyStarted, setEditingWhyStarted] = useState(false);
  const [whyStartedDraft, setWhyStartedDraft] = useState(userProfileText);

  const fallbackHabitWhy = useMemo(
    () => habits.find((h) => h.motivationWhy?.trim())?.motivationWhy?.trim() ?? "",
    [habits]
  );
  const displayedWhyStarted = userProfileText.trim() || fallbackHabitWhy;

  const todayKey = getTodayDateKey(timeZone);

  const completedHabitsToday = useMemo(
    () => habits.filter((h) => isHabitCompletedToday(h, todayKey)).length,
    [habits, todayKey]
  );

  const habitCompletionRatio =
    habits.length > 0 ? completedHabitsToday / habits.length : 0;

  // Dynamic time-of-day warm greeting. The clock ticks every minute so a page
  // left open in the morning greets the evening correctly.
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const currentHour = getCurrentHour(timeZone, clock);
  const dynamicGreeting =
    currentHour >= 5 && currentHour < 12
      ? t.dashboard.greetingMorning
      : currentHour >= 12 && currentHour < 17
      ? t.dashboard.greetingAfternoon
      : t.dashboard.greetingEvening;

  // Keep tasks in their original order
  const orderedTasks = tasks;

  const incompleteCount = useMemo(
    () => tasks.filter((item) => !item.completed).length,
    [tasks]
  );

  const todayFormatted = new Intl.DateTimeFormat(
    lang === "ar" ? "ar" : "en-US",
    {
      weekday: "long",
      month: "long",
      day: "numeric",
    }
  ).format(new Date());

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - habitCompletionRatio);

  const handleQuickDone = (habit: Habit) => {
    if (isHabitCompletedToday(habit, todayKey)) return;
    onLogHabit(habit.id, "succeeded", 8, 2, "");
  };

  const isHighRisk = insight.riskPercent >= 60;

  return (
    <div className="space-y-6 sm:space-y-8 max-w-4xl w-full min-w-0">
      {/* Clean Editorial Greeting + Daily Completion Ring */}
      <header className="pb-5 sm:pb-6 border-b border-slate-200/80 dark:border-[#2A374C] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {todayFormatted}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight text-balance break-words">
            {dynamicGreeting} {userName} 👋
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t.dashboard.todaySummary}
          </p>
        </div>

        {/* Clean Unboxed Daily Completion Progress */}
        <div
          data-testid="daily-completion-ring"
          className="inline-flex items-center gap-3 self-start sm:self-end shrink-0 max-w-full min-w-0"
        >
          <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
            <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                stroke="currentColor"
                strokeWidth="3.5"
                fill="transparent"
                className="text-slate-200 dark:text-slate-700/80"
              />
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                stroke="#14B8A6"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute text-[11px] font-bold text-slate-800 dark:text-slate-100 tabular-nums">
              {completedHabitsToday}/{habits.length}
            </span>
          </div>

          <div className="text-start min-w-0">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 tabular-nums whitespace-normal sm:whitespace-nowrap">
              {completedHabitsToday}/{habits.length} {t.dashboard.habitsCompletedToday}
            </div>
          </div>
        </div>
      </header>

      {/* First Content Block: Why You Started (لماذا بدأت؟) */}
      <section
        aria-label={t.dashboard.whyStartedTitle}
        data-testid="why-you-started-block"
        className="bg-white dark:bg-[#182235] rounded-2xl border border-teal-200/85 dark:border-[#2E3D54] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-6 space-y-3 transition-colors min-w-0"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50 dark:bg-teal-950/45 text-[#14B8A6] flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </span>

            <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                {t.dashboard.whyStartedTitle}
              </h2>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="text-xs font-medium text-[#0F766E] dark:text-teal-300">
                {t.dashboard.whyStartedSubtitle}
              </span>
            </div>
          </div>

          {!editingWhyStarted && (
            <button
              type="button"
              onClick={() => {
                setWhyStartedDraft(userProfileText || fallbackHabitWhy);
                setEditingWhyStarted(true);
              }}
              data-testid="why-started-edit-btn"
              className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-slate-50/80 dark:bg-[#111A2B]/65 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-teal-300 inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>{t.dashboard.whyStartedEditBtn}</span>
            </button>
          )}
        </div>

        <div className="sm:ps-14 min-w-0">
          {!editingWhyStarted ? (
            displayedWhyStarted ? (
              <p
                data-testid="why-you-started-text"
                className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line break-words"
              >
                “{displayedWhyStarted}”
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.dashboard.whyStartedEmptyHint}
              </p>
            )
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateProfileText(whyStartedDraft.trim());
                setEditingWhyStarted(false);
              }}
              className="pt-1 space-y-3"
            >
              <textarea
                rows={3}
                value={whyStartedDraft}
                onChange={(e) => setWhyStartedDraft(e.target.value)}
                placeholder={t.dashboard.whyStartedPlaceholder}
                data-testid="why-started-textarea"
                autoFocus
                className="ma3ak-scrollbar w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWhyStartedDraft(userProfileText);
                    setEditingWhyStarted(false);
                  }}
                  className="min-h-[44px] sm:min-h-[36px] px-3.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {t.dashboard.whyStartedCancelBtn}
                </button>
                <button
                  type="submit"
                  data-testid="why-started-save-btn"
                  className="min-h-[44px] sm:min-h-[36px] px-4 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{t.dashboard.whyStartedSaveBtn}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Smart Alert (التنبيه الواعي) Card */}
      <section
        aria-label={t.dashboard.smartAlertTitle}
        data-testid="smart-alert-card"
        className={`rounded-2xl border p-4 sm:p-6 shadow-[0_4px_20px_rgba(15,23,42,0.03)] transition-colors min-w-0 ${
          isHighRisk
            ? "bg-white dark:bg-[#182235] border-amber-300/90 dark:border-amber-700/60"
            : "bg-white dark:bg-[#182235] border-teal-200 dark:border-teal-800/60"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
            <div
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                isHighRisk
                  ? "bg-amber-50 dark:bg-amber-950/45 border-amber-200 dark:border-amber-800/60 text-amber-600 dark:text-amber-300"
                  : "bg-teal-50 dark:bg-teal-950/45 border-teal-200 dark:border-teal-800/60 text-[#14B8A6]"
              }`}
            >
              <ShieldAlert className="w-5 h-5" />
            </div>

            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#0F766E] dark:text-teal-300">
                  {t.dashboard.smartAlertTitle}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span
                  className={`text-xs font-bold tabular-nums px-2.5 py-0.5 rounded-lg border ${
                    isHighRisk
                      ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300"
                      : "bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800/60 text-[#0F766E] dark:text-teal-300"
                  }`}
                >
                  {insight.riskPercent}%
                </span>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                {lang === "ar" ? insight.headlineAr : insight.headlineEn}
              </h2>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === "ar"
                  ? insight.recommendationAr
                  : insight.recommendationEn}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshInsight}
            disabled={isRefreshingInsight}
            aria-label={t.dashboard.refreshInsight}
            title={t.dashboard.refreshInsight}
            className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-slate-50/80 dark:bg-[#111A2B]/65 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-teal-300 inline-flex items-center gap-1.5 self-start shrink-0 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                isRefreshingInsight ? "animate-spin" : ""
              }`}
            />
            <span>{t.dashboard.refreshInsight}</span>
          </button>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#2E3D54]/80 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setBreathingStartKey((k) => k + 1);
              setBreathingModalOpen(true);
            }}
            data-testid="smart-alert-breathing-btn"
            className="min-h-[44px] sm:min-h-[40px] flex-1 sm:flex-initial justify-center px-4 py-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Wind className="w-4 h-4 shrink-0" />
            <span>{t.dashboard.startExercise}</span>
          </button>

        </div>
      </section>

      {/* Daily Habits List (Name, Streak, Quick Done + Undo/Revert Icons) */}
      <section aria-label={t.dashboard.dailyHabitsTitle} className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/50 text-[#14B8A6] flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.dashboard.dailyHabitsTitle}
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {habits.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(ScreenId.HABITS)}
            className="text-sm font-semibold text-[#14B8A6] hover:text-teal-600 dark:hover:text-teal-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t.nav.habits}</span>
            {isRtl ? (
              <ArrowLeft className="w-4 h-4" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
          </button>
        </div>

        {habits.length === 0 ? (
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {t.habits.archive.noActiveHabitsEmpty}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(ScreenId.HABITS)}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.habits}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {habits.map((habit) => {
              const doneToday = isHabitCompletedToday(habit, todayKey);
              const HabitIcon =
                habit.type === "quit"
                  ? ShieldCheck
                  : habit.category === "mind"
                  ? Sparkles
                  : Flame;

              return (
                <div
                  key={habit.id}
                  data-testid={`dashboard-habit-row-${habit.id}`}
                  className={`bg-white dark:bg-[#182235] rounded-2xl border shadow-[0_4px_20px_rgba(15,23,42,0.03)] px-4 sm:px-5 py-4 sm:py-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-4 transition-colors min-w-0 ${
                    doneToday
                      ? "border-teal-200/90 dark:border-teal-800/60 bg-teal-50/35 dark:bg-[#182235]/90"
                      : "border-slate-200 dark:border-[#2E3D54] hover:bg-slate-50/80 dark:hover:bg-[#1D2A40] hover:border-slate-300 dark:hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1 basis-full sm:basis-auto">
                    <span
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                        habit.type === "quit"
                          ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/50 text-amber-500"
                          : "bg-teal-50 dark:bg-teal-950/40 border-teal-200/80 dark:border-teal-800/50 text-[#14B8A6]"
                      }`}
                    >
                      <HabitIcon className="w-5 h-5" />
                    </span>

                    <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 break-words min-w-0">
                        {lang === "ar" ? habit.nameAr : habit.nameEn}
                      </h3>

                      <span
                        data-testid={`habit-streak-${habit.id}`}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#0F766E] dark:text-teal-300 tabular-nums whitespace-nowrap shrink-0"
                      >
                        <Flame className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>{formatStreakDays(habit.streakDays, lang)}</span>
                      </span>
                    </div>
                  </div>

                  {/* Done + Undo/Revert Action Pair */}
                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      disabled={doneToday}
                      onClick={() => handleQuickDone(habit)}
                      data-testid={`habit-done-btn-${habit.id}`}
                      aria-label={
                        doneToday ? t.dashboard.doneTodayBtn : t.dashboard.doneBtn
                      }
                      className={`min-h-[44px] flex-1 sm:flex-initial min-w-[88px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                        doneToday
                          ? "bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-300 border border-[#14B8A6]/45 cursor-default"
                          : "bg-[#14B8A6] hover:bg-[#0D9488] text-white shadow-[0_6px_16px_rgba(20,184,166,0.22)] active:scale-[0.97] cursor-pointer"
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[2.25]" />
                      <span>
                        {doneToday ? t.dashboard.doneTodayBtn : t.dashboard.doneBtn}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!doneToday}
                      onClick={() => onUndoHabitToday(habit.id)}
                      data-testid={`habit-undo-btn-${habit.id}`}
                      aria-label={`${t.dashboard.undoBtn} · ${
                        lang === "ar" ? habit.nameAr : habit.nameEn
                      }`}
                      title={t.dashboard.undoTooltip}
                      className={`min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                        doneToday
                          ? "border-amber-200 dark:border-amber-800/60 bg-amber-50/75 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-900/45 cursor-pointer"
                          : "border-slate-200 dark:border-[#2E3D54] bg-slate-50/50 dark:bg-[#111A2B]/40 text-slate-400 dark:text-slate-500 opacity-50 cursor-not-allowed"
                      }`}
                    >
                      <Undo2 className="w-4 h-4" />
                      <span>{t.dashboard.undoBtn}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Urgent Tasks List with Time Adjustment */}
      <section aria-label={t.dashboard.urgentTasksTitle} className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800/50 text-[#3B82F6] flex items-center justify-center shrink-0">
              <Check className="w-4 h-4 stroke-[2.25]" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.dashboard.urgentTasksTitle}
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {incompleteCount} / {tasks.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(ScreenId.TASKS)}
            className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#14B8A6] dark:hover:text-teal-400 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t.dashboard.viewAllTasks}</span>
            {isRtl ? (
              <ArrowLeft className="w-4 h-4" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
          </button>
        </div>

        {orderedTasks.length === 0 ? (
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.tasks.emptyTasks}
          </div>
        ) : (
          <div className="space-y-3">
            {orderedTasks.map((task) => {
              const subTasks = task.subTasks ?? [];
              const completedSubCount = subTasks.filter(
                (s) => s.completed
              ).length;
              const isAddingSub = openSubTaskFormId === task.id;
              const isEditingTime = editingTimeTaskId === task.id;

              return (
                <div
                  key={task.id}
                  data-testid={`dashboard-task-card-${task.id}`}
                  className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2E3D54] shadow-[0_4px_20px_rgba(15,23,42,0.03)] px-4 sm:px-5 py-4 space-y-3 hover:bg-slate-50/75 dark:hover:bg-[#1D2A40] hover:border-slate-300 dark:hover:border-slate-600 transition-colors min-w-0"
                >
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex items-center gap-3 sm:gap-3.5 flex-1 min-w-0 basis-full sm:basis-auto text-start cursor-pointer min-h-[44px]"
                    >
                      <span
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          task.completed
                            ? "bg-[#14B8A6] border-[#14B8A6] text-white"
                            : "border-slate-300 dark:border-slate-600 bg-transparent"
                        }`}
                      >
                        {task.completed && (
                          <Check className="w-4 h-4 stroke-[2.25]" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <span
                          className={`block text-sm sm:text-base font-semibold break-words ${
                            task.completed
                              ? "line-through decoration-slate-400/80 dark:decoration-slate-400/70 text-slate-500 dark:text-slate-300/80"
                              : "text-slate-800 dark:text-slate-100"
                          }`}
                        >
                          {lang === "ar" ? task.titleAr : task.titleEn}
                        </span>
                        {subTasks.length > 0 && (
                          <span className="block text-[11px] font-semibold text-[#0F766E] dark:text-teal-300 tabular-nums mt-0.5">
                            {completedSubCount}/{subTasks.length}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap w-full sm:w-auto justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSubTaskFormId(isAddingSub ? null : task.id)
                        }
                        title={t.tasks.addSubTaskBtn}
                        className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                          isAddingSub
                            ? "border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-[#3B82F6] dark:text-blue-300"
                            : "border-slate-200 dark:border-[#2E3D54] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <ListPlus className="w-4 h-4" />
                        <span>{t.tasks.addSubTaskBtn}</span>
                      </button>

                      {/* Time Adjuster Trigger */}
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTimeTaskId(isEditingTime ? null : task.id)
                        }
                        data-testid={`task-time-btn-${task.id}`}
                        aria-expanded={isEditingTime}
                        title={t.tasks.adjustTimeBtn}
                        className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold tabular-nums inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isEditingTime
                            ? "border-[#14B8A6] bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300"
                            : "border-slate-200 dark:border-[#2E3D54] bg-slate-50/80 dark:bg-[#111A2B]/65 text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-teal-300"
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                        <span>
                          {task.durationMinutes} {t.tasks.minutes}
                        </span>
                        {task.scheduledTime && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span className="text-[#3B82F6] dark:text-blue-300">
                              {task.scheduledTime}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Inline Time & Duration Adjuster */}
                  {isEditingTime && (
                    <div
                      data-testid={`task-time-editor-${task.id}`}
                      className="rounded-xl border border-teal-200/80 dark:border-teal-800/60 bg-slate-50/90 dark:bg-[#111A2B]/75 px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-3 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {t.tasks.durationLabel}:
                        </span>

                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTaskTime(
                                task.id,
                                Math.max(5, task.durationMinutes - 5),
                                task.scheduledTime
                              )
                            }
                            data-testid={`task-time-minus-${task.id}`}
                            aria-label="-5"
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#2E3D54] bg-white dark:bg-[#182235] text-slate-700 dark:text-slate-200 hover:border-[#14B8A6] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <input
                            type="number"
                            min={1}
                            max={240}
                            value={task.durationMinutes}
                            onChange={(e) => {
                              const val = Math.max(
                                1,
                                Math.min(240, Number(e.target.value) || 1)
                              );
                              onUpdateTaskTime(
                                task.id,
                                val,
                                task.scheduledTime
                              );
                            }}
                            data-testid={`task-duration-input-${task.id}`}
                            className="w-16 h-8 px-2 rounded-lg border border-slate-200 dark:border-[#2E3D54] bg-white dark:bg-[#182235] text-center text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTaskTime(
                                task.id,
                                Math.min(240, task.durationMinutes + 5),
                                task.scheduledTime
                              )
                            }
                            data-testid={`task-time-plus-${task.id}`}
                            aria-label="+5"
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#2E3D54] bg-white dark:bg-[#182235] text-slate-700 dark:text-slate-200 hover:border-[#14B8A6] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1">
                          {[10, 15, 25, 45].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                onUpdateTaskTime(
                                  task.id,
                                  preset,
                                  task.scheduledTime
                                )
                              }
                              className={`h-8 px-2.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                                task.durationMinutes === preset
                                  ? "bg-[#14B8A6] text-white"
                                  : "bg-white dark:bg-[#182235] border border-slate-200 dark:border-[#2E3D54] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6]"
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 max-w-full">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2E3D54] bg-white dark:bg-[#182235] text-xs font-semibold text-slate-600 dark:text-slate-300 max-w-full">
                          <span>{t.tasks.scheduledTimeLabel}:</span>
                          <input
                            type="time"
                            value={task.scheduledTime ?? ""}
                            onChange={(e) =>
                              onUpdateTaskTime(
                                task.id,
                                task.durationMinutes,
                                e.target.value || undefined
                              )
                            }
                            data-testid={`task-clock-input-${task.id}`}
                            className="bg-transparent text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none cursor-pointer min-w-0"
                          />
                        </label>

                        {task.scheduledTime && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTaskTime(
                                task.id,
                                task.durationMinutes,
                                undefined
                              )
                            }
                            aria-label={t.tasks.clearTimeBtn}
                            title={t.tasks.clearTimeBtn}
                            className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Indented Sub-Tasks List */}
                  {subTasks.length > 0 && (
                    <ul className="ps-3 sm:ps-9 space-y-1.5">
                      {subTasks.map((sub) => (
                        <li
                          key={sub.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/90 dark:bg-[#111A2B]/65 px-3 sm:px-3.5 py-2 border border-slate-200 dark:border-[#2E3D54] min-w-0"
                        >
                          <button
                            type="button"
                            onClick={() => onToggleSubTask(task.id, sub.id)}
                            className="flex items-center gap-2.5 flex-1 min-w-0 text-start cursor-pointer min-h-[36px] sm:min-h-[28px]"
                          >
                            <span
                              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                sub.completed
                                  ? "bg-[#14B8A6] border-[#14B8A6] text-white"
                                  : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                              }`}
                            >
                              {sub.completed && (
                                <Check className="w-3 h-3 stroke-[2.25]" />
                              )}
                            </span>
                            <span
                              className={`text-xs sm:text-sm truncate ${
                                sub.completed
                                  ? "line-through decoration-slate-400/80 dark:decoration-slate-400/70 text-slate-500 dark:text-slate-300/80"
                                  : "text-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {sub.title}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteSubTask(task.id, sub.id)}
                            aria-label={t.tasks.deleteSubTaskLabel}
                            title={t.tasks.deleteSubTaskLabel}
                            className="min-h-[36px] min-w-[36px] sm:min-h-[30px] sm:min-w-[30px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Inline Add Sub-Task Form */}
                  {isAddingSub && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = (subTaskInputs[task.id] ?? "").trim();
                        if (!text) return;
                        onAddSubTask(task.id, text);
                        setSubTaskInputs((prev) => ({
                          ...prev,
                          [task.id]: "",
                        }));
                      }}
                      className="ps-3 sm:ps-9 flex items-center gap-2 min-w-0"
                    >
                      <input
                        type="text"
                        value={subTaskInputs[task.id] ?? ""}
                        onChange={(e) =>
                          setSubTaskInputs((prev) => ({
                            ...prev,
                            [task.id]: e.target.value,
                          }))
                        }
                        placeholder={t.tasks.subTaskPlaceholder}
                        autoFocus
                        className="min-w-0 flex-1 h-11 sm:h-10 px-3 sm:px-3.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] sm:min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t.tasks.addBtn}</span>
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Guided 4-7-8 Breathing Reset Modal */}
      {breathingModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={t.dashboard.breathingTitle}
          onClick={() => setBreathingModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto ma3ak-scrollbar relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setBreathingModalOpen(false)}
              aria-label={t.dashboard.breathingClose}
              className="absolute top-3 end-3 sm:top-4 sm:end-4 z-10 min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-white/90 dark:bg-[#182235]/90 text-slate-500 hover:text-slate-800 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <Mindfulness lang={lang} externalStartKey={breathingStartKey} />
          </div>
        </div>
      )}
    </div>
  );
};
