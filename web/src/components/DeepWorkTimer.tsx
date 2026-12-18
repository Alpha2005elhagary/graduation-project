import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Language, TaskItem } from "../types";
import { TRANSLATIONS } from "../i18n";
import {
  clampFocusDurationMinutes,
  getDurationLimitHint,
} from "../utils/taskTime";

export type FocusEngineMode = "pomodoro" | "timer";
export type PomodoroPhase = "focus" | "break";

const FOCUS_PRESETS = [25, 50, 75] as const;

function computeScaledBreakMinutes(focusMinutes: number): number {
  return Math.max(1, Math.round((focusMinutes / 25) * 5));
}

interface DeepWorkTimerProps {
  lang: Language;
  activeTask: TaskItem | undefined;
  sessionRequest: { taskId: string; key: number } | null;
  todaySessions?: number;
  onFocusSessionComplete?: (minutes: number) => void;
  onCompleteTask?: (taskId: string) => void;
}

export const DeepWorkTimer: React.FC<DeepWorkTimerProps> = ({
  lang,
  activeTask,
  sessionRequest,
  todaySessions,
  onFocusSessionComplete,
  onCompleteTask,
}) => {
  const t = TRANSLATIONS[lang];

  const [engineMode, setEngineMode] = useState<FocusEngineMode>("pomodoro");
  const [pomodoroPhase, setPomodoroPhase] = useState<PomodoroPhase>("focus");
  const [pomodoroFocusMinutes, setPomodoroFocusMinutes] = useState<number>(25);
  const [continuousFocusMinutes, setContinuousFocusMinutes] =
    useState<number>(0);

  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [timerElapsedSeconds, setTimerElapsedSeconds] = useState<number>(0);
  const [isRunning, setIsRunning] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [completedSessions, setCompletedSessions] = useState(0);
  const [justFinishedPhase, setJustFinishedPhase] =
    useState<PomodoroPhase | null>(null);
  const [timerSavedToast, setTimerSavedToast] = useState(false);
  const [durationPopoverOpen, setDurationPopoverOpen] = useState(false);
  const [durationCapHint, setDurationCapHint] = useState(false);

  const wasRunningRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chimeEnabledRef = useRef(chimeEnabled);
  chimeEnabledRef.current = chimeEnabled;
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Every 25 minutes of Pomodoro focus earns 5 minutes of break; consecutive focus sessions add up
  const effectiveFocusForBreak =
    continuousFocusMinutes > 0 ? continuousFocusMinutes : pomodoroFocusMinutes;
  const scaledBreakMinutes = computeScaledBreakMinutes(effectiveFocusForBreak);

  const activePomodoroDurationSeconds =
    pomodoroPhase === "focus"
      ? pomodoroFocusMinutes * 60
      : scaledBreakMinutes * 60;

  useEffect(() => {
    if (!durationPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setDurationPopoverOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDurationPopoverOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [durationPopoverOpen]);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (
          window as unknown as {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const playSubtleChime = useCallback(() => {
    if (!chimeEnabledRef.current) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const startAt = now + idx * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, startAt);

        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.065, startAt + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.75);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startAt);
        osc.stop(startAt + 0.78);
      });
    } catch {
      // Ignore audio playback restrictions
    }
  }, [ensureAudioContext]);

  // Trigger a fresh Deep Work Pomodoro session whenever user clicks "Start Pomodoro" on a specific task
  useEffect(() => {
    if (!sessionRequest) return;
    ensureAudioContext();
    const targetMinutes = activeTask
      ? clampFocusDurationMinutes(
          activeTask.durationMinutes,
          pomodoroFocusMinutes
        ).minutes
      : pomodoroFocusMinutes;
    setEngineMode("pomodoro");
    setPomodoroPhase("focus");
    setPomodoroFocusMinutes(targetMinutes);
    setSecondsLeft(targetMinutes * 60);
    setJustFinishedPhase(null);
    setDurationPopoverOpen(false);
    wasRunningRef.current = true;
    setIsRunning(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionRequest, ensureAudioContext]);

  // Ticker for active Pomodoro or Stopwatch
  useEffect(() => {
    if (!isRunning) return;
    wasRunningRef.current = true;
    const interval = window.setInterval(() => {
      if (engineMode === "pomodoro") {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            setIsRunning(false);
            return 0;
          }
          return prev - 1;
        });
      } else {
        setTimerElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning, engineMode]);

  // Handle Pomodoro phase completion outside state updaters
  useEffect(() => {
    if (
      engineMode === "pomodoro" &&
      secondsLeft === 0 &&
      !isRunning &&
      wasRunningRef.current
    ) {
      wasRunningRef.current = false;
      setJustFinishedPhase(pomodoroPhase);
      playSubtleChime();

      if (pomodoroPhase === "focus") {
        setCompletedSessions((count) => count + 1);
        setContinuousFocusMinutes((prev) => prev + pomodoroFocusMinutes);
        onFocusSessionComplete?.(pomodoroFocusMinutes);
      } else {
        setContinuousFocusMinutes(0);
      }
    }
  }, [
    engineMode,
    secondsLeft,
    isRunning,
    pomodoroPhase,
    pomodoroFocusMinutes,
    playSubtleChime,
    onFocusSessionComplete,
  ]);

  const handleSelectEngine = (nextEngine: FocusEngineMode) => {
    if (nextEngine === engineMode) return;
    wasRunningRef.current = false;
    setIsRunning(false);
    setJustFinishedPhase(null);
    setTimerSavedToast(false);
    setDurationPopoverOpen(false);
    setEngineMode(nextEngine);
    if (nextEngine === "pomodoro") {
      setSecondsLeft(
        pomodoroPhase === "focus"
          ? pomodoroFocusMinutes * 60
          : scaledBreakMinutes * 60
      );
    }
  };

  const switchPomodoroPhase = (nextPhase: PomodoroPhase, autoRun = false) => {
    wasRunningRef.current = autoRun;
    setIsRunning(autoRun);
    setPomodoroPhase(nextPhase);
    const targetMinutes =
      nextPhase === "focus" ? pomodoroFocusMinutes : scaledBreakMinutes;
    setSecondsLeft(targetMinutes * 60);
    setJustFinishedPhase(null);
  };

  const updateFocusMinutes = (rawMinutes: number) => {
    const clamped = clampFocusDurationMinutes(rawMinutes, pomodoroFocusMinutes);
    setPomodoroFocusMinutes(clamped.minutes);
    setDurationCapHint(clamped.exceededMax);
    if (engineMode === "pomodoro" && pomodoroPhase === "focus" && !isRunning) {
      setSecondsLeft(clamped.minutes * 60);
      setJustFinishedPhase(null);
    }
  };

  const handleToggleRun = () => {
    ensureAudioContext();
    setTimerSavedToast(false);
    setDurationPopoverOpen(false);
    if (engineMode === "pomodoro" && secondsLeft === 0) {
      setSecondsLeft(activePomodoroDurationSeconds);
    }
    setJustFinishedPhase(null);
    setIsRunning((prev) => {
      const next = !prev;
      wasRunningRef.current = next;
      return next;
    });
  };

  const handleReset = () => {
    wasRunningRef.current = false;
    setIsRunning(false);
    setJustFinishedPhase(null);
    setTimerSavedToast(false);
    if (engineMode === "pomodoro") {
      setSecondsLeft(activePomodoroDurationSeconds);
    } else {
      setTimerElapsedSeconds(0);
    }
  };

  const handleSaveTimerSession = () => {
    const loggedMinutes = Math.max(1, Math.round(timerElapsedSeconds / 60));
    wasRunningRef.current = false;
    setIsRunning(false);
    setTimerElapsedSeconds(0);
    onFocusSessionComplete?.(loggedMinutes);
    playSubtleChime();
    setTimerSavedToast(true);
    window.setTimeout(() => setTimerSavedToast(false), 3500);
  };

  // Large glowing dial geometry
  const displaySeconds =
    engineMode === "pomodoro" ? secondsLeft : timerElapsedSeconds;
  const progress =
    engineMode === "pomodoro"
      ? (activePomodoroDurationSeconds - secondsLeft) /
        Math.max(1, activePomodoroDurationSeconds)
      : (timerElapsedSeconds % 60) / 60;

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const mins = String(Math.floor(displaySeconds / 60)).padStart(2, "0");
  const secs = String(displaySeconds % 60).padStart(2, "0");

  const ringStrokeColor =
    engineMode === "timer"
      ? "#6366F1"
      : pomodoroPhase === "focus"
      ? "#14B8A6"
      : "#3B82F6";

  const ringGlowStyle =
    engineMode === "timer"
      ? "drop-shadow(0 0 14px rgba(99,102,241,0.45))"
      : pomodoroPhase === "focus"
      ? "drop-shadow(0 0 16px rgba(20,184,166,0.48))"
      : "drop-shadow(0 0 14px rgba(59,130,246,0.45))";

  return (
    <section
      aria-label={t.tasks.deepWorkTitle}
      className={`lg:col-span-5 bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_8px_30px_rgba(15,23,42,0.04)] p-4 sm:p-8 flex flex-col items-center text-center min-w-0 max-w-full ${
        lang === "en" ? "lg:order-2" : ""
      }`}
    >
      {/* Calm Header: Title + Sound Controls */}
      <div className="w-full flex items-center justify-between gap-3 mb-4 sm:mb-5 text-start min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#14B8A6] shrink-0" />
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
            {t.tasks.deepWorkTitle}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              ensureAudioContext();
              setChimeEnabled((prev) => !prev);
            }}
            aria-label={chimeEnabled ? t.tasks.chimeOn : t.tasks.chimeOff}
            aria-pressed={chimeEnabled}
            title={chimeEnabled ? t.tasks.chimeOn : t.tasks.chimeOff}
            className={`min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center transition-colors cursor-pointer ${
              chimeEnabled
                ? "border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300"
                : "border-slate-200 dark:border-[#2A374C] text-slate-500 dark:text-slate-400"
            }`}
          >
            {chimeEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>

          {chimeEnabled && (
            <button
              type="button"
              onClick={playSubtleChime}
              aria-label={t.tasks.testChime}
              title={t.tasks.testChime}
              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-xl border border-slate-200 dark:border-[#2A374C] text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: Pomodoro vs Stopwatch */}
      <div
        role="group"
        aria-label={t.tasks.pomodoroTitle}
        className="w-full grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl mb-3.5 sm:mb-4"
      >
        <button
          type="button"
          onClick={() => handleSelectEngine("pomodoro")}
          aria-pressed={engineMode === "pomodoro"}
          className={`min-h-[44px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            engineMode === "pomodoro"
              ? "bg-white dark:bg-[#0F172A] text-[#0F766E] dark:text-teal-300 shadow-xs"
              : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Coffee className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t.tasks.enginePomodoro}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectEngine("timer")}
          aria-pressed={engineMode === "timer"}
          className={`min-h-[44px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            engineMode === "timer"
              ? "bg-white dark:bg-[#0F172A] text-indigo-600 dark:text-indigo-300 shadow-xs"
              : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Timer className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t.tasks.engineTimer}</span>
        </button>
      </div>

      {/* Active Task Live Badge (reads directly from prop, never copied) */}
      {activeTask && (
        <div
          data-testid="deep-work-active-task"
          className="w-full mb-3.5 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-[#2A374C] bg-slate-50/80 dark:bg-[#111A2B]/65 flex flex-wrap items-center justify-between gap-2 text-xs text-start"
        >
          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
            {lang === "ar"
              ? activeTask.titleAr || activeTask.titleEn
              : activeTask.titleEn || activeTask.titleAr}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] dark:text-teal-300 tabular-nums shrink-0">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {activeTask.durationMinutes} {t.tasks.minutes}
            </span>
            {activeTask.scheduledTime && (
              <>
                <span aria-hidden="true">·</span>
                <span>{activeTask.scheduledTime}</span>
              </>
            )}
          </span>
        </div>
      )}

      {/* Calm Phase Pill + Gear Popover for Duration Presets */}
      {engineMode === "pomodoro" && (
        <div
          ref={popoverRef}
          className="relative w-full flex flex-wrap items-center justify-center gap-2 mb-4 sm:mb-5"
        >
          <div className="inline-flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl sm:rounded-full max-w-full">
            <button
              type="button"
              onClick={() => switchPomodoroPhase("focus")}
              className={`min-h-[38px] sm:min-h-[34px] px-3 sm:px-4 py-1 rounded-xl sm:rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer tabular-nums ${
                pomodoroPhase === "focus"
                  ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {t.tasks.pomodoroFocusPhase} ({pomodoroFocusMinutes}
              {t.tasks.customMinutesUnit})
            </button>

            <button
              type="button"
              onClick={() => switchPomodoroPhase("break")}
              className={`min-h-[38px] sm:min-h-[34px] px-3 sm:px-4 py-1 rounded-xl sm:rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer tabular-nums ${
                pomodoroPhase === "break"
                  ? "bg-white dark:bg-[#0F172A] text-[#3B82F6] dark:text-blue-300 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {t.tasks.pomodoroBreakPhase} ({scaledBreakMinutes}
              {t.tasks.customMinutesUnit})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDurationPopoverOpen((prev) => !prev)}
            aria-label={t.tasks.durationSettings}
            aria-expanded={durationPopoverOpen}
            title={t.tasks.durationSettings}
            data-testid="timer-duration-gear-btn"
            className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] rounded-full border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              durationPopoverOpen
                ? "border-[#14B8A6] bg-[#14B8A6]/12 text-[#0F766E] dark:text-teal-300"
                : "border-slate-200 dark:border-[#2A374C] bg-slate-50 dark:bg-[#111A2B]/65 text-slate-500 dark:text-slate-300 hover:border-[#14B8A6]/60"
            }`}
          >
            <Settings2 className="w-4 h-4" />
          </button>

          {/* Collapsed Presets & Custom Minute Popover */}
          {durationPopoverOpen && (
            <div
              role="dialog"
              aria-label={t.tasks.focusDurationLabel}
              data-testid="timer-duration-popover"
              className="absolute top-12 inset-x-0 sm:inset-x-4 z-30 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-[#2A374C] shadow-2xl p-4 space-y-3.5 text-start max-w-full"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#14B8A6]" />
                  <span>{t.tasks.focusDurationLabel}</span>
                </span>
                <span className="text-[11px] font-bold text-[#0F766E] dark:text-teal-300 tabular-nums">
                  {pomodoroFocusMinutes}
                  {t.tasks.customMinutesUnit} / {scaledBreakMinutes}
                  {t.tasks.customMinutesUnit}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {FOCUS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isRunning}
                    onClick={() => updateFocusMinutes(preset)}
                    className={`min-h-[34px] rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                      pomodoroFocusMinutes === preset
                        ? "bg-[#14B8A6] text-white"
                        : "bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#14B8A6]"
                    }`}
                  >
                    {preset}
                    {t.tasks.customMinutesUnit}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isRunning || pomodoroFocusMinutes <= 5}
                    onClick={() => updateFocusMinutes(pomodoroFocusMinutes - 5)}
                    aria-label="-5m"
                    className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-200 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    disabled={isRunning}
                    value={pomodoroFocusMinutes}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val)) updateFocusMinutes(val);
                    }}
                    className="w-16 h-8 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => updateFocusMinutes(pomodoroFocusMinutes + 5)}
                    aria-label="+5m"
                    className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-200 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {t.tasks.scaledBreakHint}
                </span>
              </div>

              {durationCapHint && (
                <div
                  role="status"
                  data-testid="timer-duration-cap-hint"
                  className="text-[11px] font-medium text-amber-700 dark:text-amber-300"
                >
                  {getDurationLimitHint(lang)}
                </div>
              )}

              {continuousFocusMinutes > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                  <span className="text-slate-600 dark:text-slate-300">
                    {t.tasks.continuousFocusLabel}{" "}
                    <strong>
                      {continuousFocusMinutes} {t.tasks.minutes}
                    </strong>
                  </span>
                  <span className="font-bold text-[#3B82F6] dark:text-blue-300">
                    {t.tasks.earnedBreakLabel} {scaledBreakMinutes}{" "}
                    {t.tasks.minutes}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Large Glowing Circular Progress Ring */}
      <div
        data-testid="timer-glow-ring"
        className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center mt-1 mb-5 sm:mt-2 sm:mb-6"
      >
        <div
          aria-hidden="true"
          className={`absolute inset-3 sm:inset-4 rounded-full pointer-events-none transition-opacity duration-700 ${
            engineMode === "timer"
              ? "bg-indigo-500/8 dark:bg-indigo-400/12"
              : pomodoroPhase === "focus"
              ? "bg-[#14B8A6]/10 dark:bg-[#14B8A6]/14"
              : "bg-blue-500/10 dark:bg-blue-400/14"
          }`}
        />

        <svg className="relative w-full h-full -rotate-90 overflow-visible" viewBox="0 0 260 260">
          <circle
            cx="130"
            cy="130"
            r={radius}
            stroke="currentColor"
            strokeWidth="12"
            fill="transparent"
            className="text-slate-100 dark:text-slate-800/90"
          />
          <circle
            cx="130"
            cy="130"
            r={radius}
            stroke={ringStrokeColor}
            strokeWidth="12"
            strokeLinecap="round"
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ filter: ringGlowStyle }}
            className="transition-all duration-700"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center px-3">
          <span className="text-4xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono-num">
            {mins}:{secs}
          </span>
          <span className="mt-1.5 sm:mt-2.5 text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-300 tabular-nums">
            {engineMode === "timer"
              ? t.tasks.engineTimer
              : pomodoroPhase === "focus"
              ? `${t.tasks.pomodoroFocusPhase} · ${pomodoroFocusMinutes}${t.tasks.customMinutesUnit}`
              : `${t.tasks.pomodoroBreakPhase} · ${scaledBreakMinutes}${t.tasks.customMinutesUnit}`}
          </span>
        </div>
      </div>

      {/* Timer Saved Notice */}
      {timerSavedToast && (
        <div
          role="status"
          className="w-full mb-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 px-3.5 py-2 text-xs font-semibold text-[#0F766E] dark:text-teal-300 flex items-center justify-center gap-1.5"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{t.tasks.timerSavedNotice}</span>
        </div>
      )}

      {/* Pomodoro Completion Banner when focus or break ends */}
      {engineMode === "pomodoro" && justFinishedPhase && (
        <div className="w-full mb-5 rounded-2xl bg-teal-50/90 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 p-4 text-start space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              {t.tasks.sessionCompleteTitle}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTask && !activeTask.completed && onCompleteTask && (
              <button
                type="button"
                onClick={() => onCompleteTask(activeTask.id)}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {t.tasks.markTaskDone}
              </button>
            )}

            {justFinishedPhase === "focus" && (
              <>
                <button
                  type="button"
                  onClick={() => switchPomodoroPhase("break", true)}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer tabular-nums"
                >
                  {t.tasks.takeScaledBreakBtn} ({scaledBreakMinutes}{" "}
                  {t.tasks.customMinutesUnit})
                </button>

                <button
                  type="button"
                  onClick={() => switchPomodoroPhase("focus", true)}
                  className="min-h-[34px] px-3 py-1 rounded-xl border border-teal-200 dark:border-teal-700 text-xs font-semibold text-[#0F766E] dark:text-teal-300 hover:bg-teal-100/60 dark:hover:bg-teal-900/40 transition-colors cursor-pointer"
                >
                  {t.tasks.continuePomodoroBtn}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Timer Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
        <button
          type="button"
          onClick={handleToggleRun}
          className={`flex-1 min-w-[120px] max-w-[190px] min-h-[48px] px-4 sm:px-5 py-3 rounded-2xl active:scale-[0.98] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
            engineMode === "timer"
              ? "bg-indigo-600 hover:bg-indigo-700 shadow-[0_8px_22px_rgba(99,102,241,0.25)]"
              : "bg-[#14B8A6] hover:bg-[#0D9488] shadow-[0_8px_22px_rgba(20,184,166,0.25)]"
          }`}
        >
          {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          <span>{isRunning ? t.tasks.pause : t.tasks.start}</span>
        </button>

        {engineMode === "timer" && timerElapsedSeconds >= 60 && (
          <button
            type="button"
            onClick={handleSaveTimerSession}
            className="min-h-[48px] px-4 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>{t.tasks.timerSaveLogBtn}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleReset}
          aria-label={t.tasks.reset}
          title={t.tasks.reset}
          className="min-h-[48px] min-w-[48px] px-4 rounded-2xl border border-slate-200 dark:border-[#2A374C] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Session Counter Footer */}
      <div className="w-full pt-4 mt-6 border-t border-slate-100 dark:border-[#2A374C]/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <span>{t.tasks.sessionsCount}</span>
        <span className="font-bold text-slate-900 dark:text-white">
          {todaySessions ?? completedSessions}
        </span>
      </div>
    </section>
  );
};
