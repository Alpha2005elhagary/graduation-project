import { useCallback, useEffect, useRef, useState } from "react";
import { useLang } from "../../i18n/LanguageContext";
import { Music2, Pause, Volume2 } from "lucide-react";

const VIDEO_ID = "MV_3Dpw-BRY";
const TRACK = { title: "Nightcall", artist: "Kavinsky" };
const VOLUME = 55;
const PAUSED_KEY = "nightcall:paused";

type Status = "idle" | "playing" | "paused";

export function MusicPlayer() {
  const { lang } = useLang();
  const hostRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const mutedRef = useRef(true);
  const detachGesturesRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [muted, setMuted] = useState(true);
  const [hint, setHint] = useState(false);

  const command = useCallback((func: string, args: unknown[] = []) => {
    frameRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args }),
      "https://www.youtube.com",
    );
  }, []);

  const createPlayer = useCallback(
    (mute: boolean) => {
      const host = hostRef.current;
      if (!host) return;
      if (frameRef.current) {
        frameRef.current.remove();
        frameRef.current = null;
      }

      const params = new URLSearchParams({
        autoplay: "1",
        mute: mute ? "1" : "0",
        loop: "1",
        playlist: VIDEO_ID,
        controls: "0",
        disablekb: "1",
        modestbranding: "1",
        playsinline: "1",
        rel: "0",
        enablejsapi: "1",
        origin: window.location.origin,
      });

      const frame = document.createElement("iframe");
      frame.src = `https://www.youtube.com/embed/${VIDEO_ID}?${params.toString()}`;
      frame.title = `Background music: ${TRACK.artist} — ${TRACK.title}`;
      frame.allow = "autoplay; encrypted-media";
      frame.setAttribute("frameborder", "0");
      frame.style.cssText =
        "position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;border:0;z-index:-1;";
      frame.addEventListener("load", () => {
        command("setVolume", [VOLUME]);
        if (mutedRef.current) command("mute");
        else command("unMute");
      });
      host.appendChild(frame);
      frameRef.current = frame;
      mutedRef.current = mute;
    },
    [command],
  );

  const detachGestures = useCallback(() => {
    detachGesturesRef.current?.();
    detachGesturesRef.current = null;
  }, []);

  const unmute = useCallback(() => {
    detachGestures();
    command("unMute");
    command("setVolume", [VOLUME]);
    mutedRef.current = false;
    setMuted(false);
    setHint(false);
  }, [command, detachGestures]);

  // Autoplay on load. Browsers block sound without a gesture, so the track
  // starts muted and the earliest user gesture (including mouse move) unmutes it.
  useEffect(() => {
    if (sessionStorage.getItem(PAUSED_KEY) === "on") return;

    createPlayer(true);
    setStatus("playing");
    setHint(true);

    const events = ["pointerdown", "keydown", "touchstart", "wheel", "mousemove"] as const;
    const handler = () => unmute();
    events.forEach((name) =>
      window.addEventListener(name, handler, { once: true, capture: true, passive: true }),
    );
    detachGesturesRef.current = () => {
      events.forEach((name) => window.removeEventListener(name, handler, { capture: true }));
    };

    const timer = window.setTimeout(() => setHint(false), 9000);

    return () => {
      detachGestures();
      window.clearTimeout(timer);
    };
  }, [createPlayer, detachGestures, unmute]);

  const toggle = useCallback(() => {
    setHint(false);
    detachGestures();

    if (status === "playing") {
      command("pauseVideo");
      setStatus("paused");
      try {
        sessionStorage.setItem(PAUSED_KEY, "on");
      } catch {
        /* storage can be unavailable in private mode */
      }
      return;
    }

    try {
      sessionStorage.removeItem(PAUSED_KEY);
    } catch {
      /* ignore */
    }

    if (!frameRef.current) {
      createPlayer(false);
      mutedRef.current = false;
      setMuted(false);
    } else {
      if (mutedRef.current) unmute();
      command("playVideo");
    }
    setStatus("playing");
  }, [command, createPlayer, detachGestures, status, unmute]);

  const playing = status === "playing";
  const needsUnmute = playing && muted;

  return (
    <div className="fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6 rtl:left-4 rtl:right-auto rtl:sm:left-6 rtl:sm:right-auto">
      <div ref={hostRef} aria-hidden className="pointer-events-none" />

      {hint && needsUnmute ? (
        <p className="absolute bottom-full right-0 mb-2 w-[190px] rounded-lg border border-white/[0.09] bg-surface/95 px-3 py-2 text-[11px] leading-snug text-muted shadow-[0_18px_40px_-24px_rgba(0,0,0,0.95)] backdrop-blur">
          <span className="text-ink">Nightcall</span> {lang === "ar" ? "يشتغل — حرك الماوس أو انقر للصوت." : "is playing — move mouse or click for sound."}
        </p>
      ) : null}

      <button
        type="button"
        onClick={needsUnmute ? unmute : toggle}
        aria-pressed={playing}
        aria-label={
          needsUnmute
            ? `Unmute background music — ${TRACK.artist}, ${TRACK.title}`
            : playing
              ? `Pause background music — ${TRACK.artist}, ${TRACK.title}`
              : `Play background music — ${TRACK.artist}, ${TRACK.title}`
        }
        className="flex items-center gap-2.5 rounded-full border border-white/[0.1] bg-surface/80 p-1.5 text-muted shadow-[0_18px_44px_-22px_rgba(0,0,0,0.95)] backdrop-blur-md transition-colors duration-200 hover:border-accent/50 hover:text-ink sm:pr-3.5"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-mint">
          {needsUnmute ? (
            <Volume2 className="h-4 w-4" aria-hidden />
          ) : playing ? (
            <Pause className="h-4 w-4" aria-hidden />
          ) : (
            <Music2 className="h-4 w-4" aria-hidden />
          )}
        </span>

        <span className="hidden text-left leading-tight sm:block">
          <span className="block font-mono text-[9px] uppercase tracking-[0.18em] text-muted/60">
            {needsUnmute ? (lang === "ar" ? "حرك للصوت" : "Move for sound") : playing ? (lang === "ar" ? "يشتغل الآن" : "Now playing") : (lang === "ar" ? "الموسيقى التصويرية" : "Soundtrack")}
          </span>
          <span className="block text-[12px] font-medium text-ink/90">
            {TRACK.title} · {TRACK.artist}
          </span>
        </span>

        <span aria-hidden className="mr-1 hidden items-end gap-[3px] sm:flex">
          {[0, 1, 2].map((bar) => (
            <span
              key={bar}
              className={`w-[2px] rounded-full bg-mint/80 ${playing ? "eq-bar h-3.5" : "h-2 opacity-40"}`}
              style={playing ? { animationDelay: `${bar * 140}ms` } : undefined}
            />
          ))}
        </span>
      </button>
    </div>
  );
}
