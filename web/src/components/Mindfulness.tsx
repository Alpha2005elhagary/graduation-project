import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import { Language } from "../types";
import { TRANSLATIONS } from "../i18n";

interface MindfulnessProps {
  lang: Language;
  externalStartKey?: number;
}

const INHALE_MS = 4000;
const HOLD_MS = 7000;
const EXHALE_MS = 8000;
const CYCLE_MS = INHALE_MS + HOLD_MS + EXHALE_MS; // 19000ms

type BreathPhase = "idle" | "inhale" | "hold" | "exhale" | "completed";

function playSoftPhaseCue(phase: "inhale" | "hold" | "exhale" | "completed"): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freq =
      phase === "inhale"
        ? 440
        : phase === "hold"
        ? 523.25
        : phase === "exhale"
        ? 392
        : 659.25;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  } catch {
    // Ignore audio context restrictions
  }
}

export const Mindfulness: React.FC<MindfulnessProps> = ({
  lang,
  externalStartKey = 0,
}) => {
  const t = TRANSLATIONS[lang];
  const m = t.dashboard.mindfulness;

  const [targetCycles, setTargetCycles] = useState<3 | 4 | 6>(4);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [toneEnabled, setToneEnabled] = useState(false);

  const prevPhaseRef = useRef<BreathPhase>("idle");

  // Opened from "Start Exercise" in the AI Insight card: show the ready screen
  // and wait for the user to press "Start Session" instead of running immediately.
  useEffect(() => {
    if (externalStartKey > 0) {
      setElapsedMs(0);
      setIsRunning(false);
      prevPhaseRef.current = "idle";
    }
  }, [externalStartKey]);

  const totalSessionMs = targetCycles * CYCLE_MS;
  const isCompleted = elapsedMs >= totalSessionMs;

  useEffect(() => {
    if (!isRunning || isCompleted) return;
    const intervalId = window.setInterval(() => {
      setElapsedMs((prev) => {
        const next = prev + 100;
        if (next >= totalSessionMs) {
          setIsRunning(false);
          return totalSessionMs;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [isRunning, isCompleted, totalSessionMs]);

  const cycleIndex = Math.min(
    targetCycles - 1,
    Math.floor(elapsedMs / CYCLE_MS)
  );
  const inCycleMs = elapsedMs % CYCLE_MS;

  let phase: BreathPhase = "idle";
  let phaseLabel: string = m.ready;
  let phaseRemainingSec = 4;
  let phaseProgress = 0;

  if (isCompleted) {
    phase = "completed";
    phaseLabel = m.completedTitle;
    phaseRemainingSec = 0;
    phaseProgress = 1;
  } else if (elapsedMs > 0 || isRunning) {
    if (inCycleMs < INHALE_MS) {
      phase = "inhale";
      phaseLabel = m.inhale;
      phaseRemainingSec = Math.ceil((INHALE_MS - inCycleMs) / 1000);
      phaseProgress = inCycleMs / INHALE_MS;
    } else if (inCycleMs < INHALE_MS + HOLD_MS) {
      phase = "hold";
      phaseLabel = m.hold;
      const holdElapsed = inCycleMs - INHALE_MS;
      phaseRemainingSec = Math.ceil((HOLD_MS - holdElapsed) / 1000);
      phaseProgress = holdElapsed / HOLD_MS;
    } else {
      phase = "exhale";
      phaseLabel = m.exhale;
      const exhaleElapsed = inCycleMs - INHALE_MS - HOLD_MS;
      phaseRemainingSec = Math.ceil((EXHALE_MS - exhaleElapsed) / 1000);
      phaseProgress = exhaleElapsed / EXHALE_MS;
    }
  }

  useEffect(() => {
    if (toneEnabled && phase !== "idle" && phase !== prevPhaseRef.current) {
      playSoftPhaseCue(phase);
    }
    prevPhaseRef.current = phase;
  }, [phase, toneEnabled]);

  const handleReset = () => {
    setIsRunning(false);
    setElapsedMs(0);
    prevPhaseRef.current = "idle";
  };

  const handleToggleRun = () => {
    if (isCompleted) {
      setElapsedMs(0);
      setIsRunning(true);
      return;
    }
    setIsRunning((prev) => !prev);
  };

  // Ring geometry
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - phaseProgress);

  const ringStrokeColor =
    phase === "inhale"
      ? "#14B8A6"
      : phase === "hold"
      ? "#3B82F6"
      : phase === "exhale"
      ? "#6366F1"
      : "#14B8A6";

  const orbScaleClass =
    phase === "inhale" || phase === "hold"
      ? "scale-105"
      : phase === "exhale"
      ? "scale-95"
      : "scale-100";

  return (
    <section
      id="mindfulness-section"
      aria-label={m.title}
      className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-6 sm:p-7"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        {/* Left / Start Column: Guidance, Phase Steps & Controls */}
        <div className="space-y-5 flex-1 max-w-xl">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#14B8A6]">
              <Wind className="w-4 h-4 shrink-0" />
              <span>{m.title}</span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                {m.cycleLabel} {isCompleted ? targetCycles : cycleIndex + 1} {m.of}{" "}
                {targetCycles}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {isCompleted ? m.completedDesc : m.subtitle}
            </p>
          </div>

          {/* 3-Step Rhythm Guide (4s - 7s - 8s) */}
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-semibold">
            <span
              className={`pb-1 border-b-2 transition-colors ${
                phase === "inhale"
                  ? "border-[#14B8A6] text-[#0F766E] dark:text-teal-300"
                  : "border-transparent text-slate-500 dark:text-slate-400"
              }`}
            >
              {m.phaseInhaleShort}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span
              className={`pb-1 border-b-2 transition-colors ${
                phase === "hold"
                  ? "border-[#3B82F6] text-[#3B82F6] dark:text-blue-300"
                  : "border-transparent text-slate-500 dark:text-slate-400"
              }`}
            >
              {m.phaseHoldShort}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span
              className={`pb-1 border-b-2 transition-colors ${
                phase === "exhale"
                  ? "border-indigo-500 text-indigo-600 dark:text-indigo-300"
                  : "border-transparent text-slate-500 dark:text-slate-400"
              }`}
            >
              {m.phaseExhaleShort}
            </span>
          </div>

          {/* Controls Row */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleToggleRun}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>{m.pause}</span>
                </>
              ) : isCompleted ? (
                <>
                  <RotateCcw className="w-4 h-4" />
                  <span>{m.restart}</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>{elapsedMs > 0 ? m.resume : m.start}</span>
                </>
              )}
            </button>

            {(elapsedMs > 0 || isRunning) && !isCompleted && (
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{m.reset}</span>
              </button>
            )}

            {/* Target Cycles Segmented Control */}
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
              {([3, 4, 6] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => {
                    setTargetCycles(count);
                    setIsRunning(false);
                    setElapsedMs(0);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                    targetCycles === count
                      ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {count} {m.cyclesUnit}
                </button>
              ))}
            </div>

            {/* Optional Phase Tone Toggle */}
            <button
              type="button"
              onClick={() => setToneEnabled((prev) => !prev)}
              aria-pressed={toneEnabled}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                toneEnabled
                  ? "border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300"
                  : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {toneEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>{m.toneLabel}</span>
            </button>
          </div>
        </div>

        {/* Right / End Column: Guided Breathing Timer Orb */}
        <div className="flex flex-col items-center justify-center shrink-0 lg:px-4">
          <div
            className={`relative w-40 h-40 flex items-center justify-center transition-transform duration-1000 ease-out motion-reduce:transition-none ${orbScaleClass}`}
          >
            <svg className="w-40 h-40 -rotate-90" viewBox="0 0 148 148">
              <circle
                cx="74"
                cy="74"
                r={radius}
                stroke="currentColor"
                strokeWidth="7"
                fill="transparent"
                className="text-slate-100 dark:text-slate-800"
              />
              <circle
                cx="74"
                cy="74"
                r={radius}
                stroke={ringStrokeColor}
                strokeWidth="7"
                strokeLinecap="round"
                fill="transparent"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset,stroke] duration-150"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              {isCompleted ? (
                <CheckCircle2 className="w-9 h-9 text-[#14B8A6] mb-1" />
              ) : (
                <span className="text-3xl font-bold text-slate-900 dark:text-white font-mono-num">
                  {elapsedMs === 0 && !isRunning ? "4-7-8" : phaseRemainingSec}
                </span>
              )}
              <span className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300 leading-tight max-w-[104px]">
                {phaseLabel}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
