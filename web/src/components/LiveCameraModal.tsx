import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, RefreshCw, SwitchCamera, X } from "lucide-react";
import { Language } from "../types";

interface LiveCameraModalProps {
  open: boolean;
  lang: Language;
  title?: string;
  onClose: () => void;
  onCapture: (file: File) => void | Promise<void>;
}

/** Live rear-camera capture modal. Falls back to file input only when the browser blocks camera access. */
export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  open,
  lang,
  title,
  onClose,
  onCapture,
}) => {
  const isAr = lang === "ar";
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      setError(null);
      setStarting(true);
      stopStream();
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("unsupported");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        setError(
          isAr
            ? "تعذر فتح الكاميرا. اسمح للمتصفح باستخدام الكاميرا أو اختر صورة كبديل."
            : "Could not open the camera. Allow camera access or choose a photo instead."
        );
      } finally {
        setStarting(false);
      }
    },
    [isAr, stopStream]
  );

  useEffect(() => {
    if (open) {
      setFacing("environment");
      void startCamera("environment");
    } else {
      stopStream();
      setError(null);
    }
    return () => {
      if (!open) return;
      stopStream();
    };
  }, [open, startCamera, stopStream]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9)
    );
    if (!blob) return;
    const file = new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" });
    stopStream();
    onClose();
    await onCapture(file);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      dir={isAr ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-xl rounded-3xl bg-slate-950 border border-slate-700 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-900 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-5 h-5 text-amber-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold truncate">
              {title || (isAr ? "التقط صورة بالكاميرا الحية" : "Take a live camera photo")}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = facing === "environment" ? "user" : "environment";
                setFacing(next);
                void startCamera(next);
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title={isAr ? "تبديل الكاميرا" : "Switch camera"}
              aria-label={isAr ? "تبديل الكاميرا" : "Switch camera"}
            >
              <SwitchCamera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopStream();
                onClose();
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              aria-label={isAr ? "إغلاق" : "Close"}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative bg-black aspect-[4/3] sm:aspect-video flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${starting || error ? "opacity-0" : "opacity-100"}`}
          />
          {starting && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white text-sm">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span>{isAr ? "جاري تشغيل الكاميرا..." : "Starting camera..."}</span>
            </div>
          )}
          {error && !starting && (
            <div className="absolute inset-0 p-5 flex flex-col items-center justify-center gap-3 text-center text-sm text-rose-200 bg-slate-950/80">
              <p>{error}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startCamera(facing)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {isAr ? "إعادة المحاولة" : "Retry"}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                  {isAr ? "اختيار صورة بديلة" : "Choose a photo instead"}
                </button>
              </div>
            </div>
          )}
          {!error && !starting && (
            <div className="pointer-events-none absolute inset-4 sm:inset-6 rounded-2xl border-2 border-white/40" />
          )}
        </div>

        <div className="p-4 bg-slate-900 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void capture()}
            disabled={starting || Boolean(error)}
            className="min-h-[48px] px-8 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Camera className="w-5 h-5" />
            {isAr ? "التقاط الصورة والتحقق" : "Capture & verify"}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            stopStream();
            onClose();
            void onCapture(file);
          }}
        />
      </div>
    </div>
  );
};
