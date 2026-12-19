import React, { useEffect } from "react";
import { Logo } from "./Logo";

interface LogoIntroProps {
  size?: "sm" | "md" | "lg";
  soundEnabled?: boolean;
}

const AUDIO_BASE = `${import.meta.env.BASE_URL}audio/`;
const SWISH_SRC = `${AUDIO_BASE}ma3ak-swish.mp3`;
const DROP_SRC = `${AUDIO_BASE}ma3ak-water-drop.mp3`;
// The two icons collide at 3480ms, which is when the droplet lands.
const DROP_DELAY_MS = 3480;
// Deliberately quiet: the intro is a welcome, not a trailer.
const SWISH_GAIN = 0.3;
const DROP_GAIN = 0.42;

/* currentColor lets the badge class pick a readable tone per theme */
const PersonGlyph: React.FC = () => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-full h-full"
    aria-hidden="true"
  >
    <circle cx="24" cy="16.5" r="7.5" fill="currentColor" />
    <path
      d="M11.5 40.5c0-7.1 5.6-12.4 12.5-12.4s12.5 5.3 12.5 12.4"
      stroke="currentColor"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Intro animation: two people orbit around each other as two separate icons,
 * the orbit gets tighter after every full turn, until they collide in the
 * middle and become the single MA3AK mark.
 */
export const LogoIntro: React.FC<LogoIntroProps> = ({
  size = "lg",
  soundEnabled = true,
}) => {
  // Sound follows the animation: a swish over the orbit, a droplet on the
  // merge. Everything is scheduled on one AudioContext, which is resumed by
  // the first gesture when the browser blocks autoplay.
  useEffect(() => {
    if (!soundEnabled) return;

    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;

    const ctx = new AudioCtor();
    const startedAt = performance.now();
    let cancelled = false;
    let buffers: [AudioBuffer, AudioBuffer] | null = null;
    let played = false;
    const sources: AudioBufferSourceNode[] = [];

    const playBuffer = (
      buffer: AudioBuffer,
      gainValue: number,
      when: number,
      offset = 0
    ) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      source.connect(gain).connect(ctx.destination);
      source.start(when, Math.min(offset, buffer.duration));
      sources.push(source);
    };

    const start = () => {
      if (cancelled || played || !buffers || ctx.state !== "running") return;
      played = true;
      const [swishBuffer, dropBuffer] = buffers;
      const elapsed = performance.now() - startedAt;
      const t0 = ctx.currentTime + 0.03;

      if (elapsed < DROP_DELAY_MS) {
        playBuffer(swishBuffer, SWISH_GAIN, t0, elapsed / 1000);
        playBuffer(
          dropBuffer,
          DROP_GAIN,
          t0 + (DROP_DELAY_MS - elapsed) / 1000
        );
      } else if (elapsed < DROP_DELAY_MS + 700) {
        // The merge just happened while the context was unlocking.
        playBuffer(dropBuffer, DROP_GAIN, t0);
      }
    };

    const onGesture = () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
      if (cancelled) return;
      void ctx.resume().then(start).catch(() => {});
    };

    window.addEventListener("pointerdown", onGesture, { once: true });
    window.addEventListener("keydown", onGesture, { once: true });
    void ctx.resume().then(start).catch(() => {});

    void Promise.all([
      fetch(SWISH_SRC)
        .then((res) => res.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data)),
      fetch(DROP_SRC)
        .then((res) => res.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data)),
    ])
      .then(([swishBuffer, dropBuffer]) => {
        if (cancelled) return;
        buffers = [swishBuffer, dropBuffer];
        start();
      })
      .catch(() => {
        // A missing or undecodable file just means a silent intro.
      });

    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
      sources.forEach((source) => {
        try {
          source.stop();
        } catch {
          // already finished
        }
      });
      void ctx.close().catch(() => {});
    };
  }, [soundEnabled]);

  return (
    <div className="ma3ak-logo-intro">
      <span aria-hidden="true" className="ma3ak-logo-intro-flash" />
      <span aria-hidden="true" className="ma3ak-intro-ring" />

      <div aria-hidden="true" className="ma3ak-orbit ma3ak-orbit-teal">
        <div className="ma3ak-orbit-spin">
          <div className="ma3ak-orbit-arm">
            <div className="ma3ak-orbit-upright">
              <span className="ma3ak-orbit-badge ma3ak-orbit-badge-teal">
                <PersonGlyph />
              </span>
            </div>
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="ma3ak-orbit ma3ak-orbit-navy">
        <div className="ma3ak-orbit-spin">
          <div className="ma3ak-orbit-arm">
            <div className="ma3ak-orbit-upright">
              <span className="ma3ak-orbit-badge ma3ak-orbit-badge-navy">
                <PersonGlyph />
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="ma3ak-logo-intro-final">
        <Logo size={size} />
        <span aria-hidden="true" className="ma3ak-intro-shine" />
      </div>
    </div>
  );
};
