import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  Check,
  Loader2,
  MessageSquareText,
  Mic,
  Pencil,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ChatMessage, Habit, Language } from "../types";
import { TRANSLATIONS } from "../i18n";
import { formatChatTimestamp } from "../utils/timezone";

// Message ids must be stable: a saved chat keeps them, and deleting one bubble
// must never remove another.
function makeMessageId(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

interface AICoachScreenProps {
  lang: Language;
  userName: string;
  userProfileText: string;
  habits: Habit[];
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onClearChat: () => void;
  onDeleteMessage: (id: string) => void;
  onEditMessage: (id: string, nextContent: string) => void;
}

type CoachMode = "text" | "voice";

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Audio read failed"));
    reader.readAsDataURL(blob);
  });
}

function pickBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  lang: Language
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const prefix = lang === "ar" ? "ar" : "en";
  const exact = voices.find(
    (v) => v.lang.toLowerCase().startsWith(prefix) && v.localService
  );
  if (exact) return exact;
  return voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ?? null;
}

export const AICoachScreen: React.FC<AICoachScreenProps> = ({
  lang,
  userName,
  userProfileText,
  habits,
  messages,
  onAddMessage,
  onClearChat,
  onDeleteMessage,
  onEditMessage,
}) => {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<CoachMode>("text");
  const [voiceToSpeech, setVoiceToSpeech] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const liveTranscriptRef = useRef<string>("");
  const recordingTimerRef = useRef<number | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const voiceToSpeechRef = useRef(voiceToSpeech);
  const modeRef = useRef(mode);

  useEffect(() => {
    voiceToSpeechRef.current = voiceToSpeech;
  }, [voiceToSpeech]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, isTranscribing]);

  // Preload browser SpeechSynthesis voices for smooth read-aloud replies
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  const stopPlayback = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.src = "";
      activeAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  }, []);

  const cleanupRecordingHandles = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      speechRecRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      cleanupRecordingHandles();
    };
  }, [stopPlayback, cleanupRecordingHandles]);

  const speakMessage = useCallback(
    async (msgId: string, text: string) => {
      if (!text.trim()) return;
      stopPlayback();
      setSpeakingMessageId(msgId);

      try {
        const res = await fetch("/api/coach/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, lang }),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            audioBase64?: string;
            mimeType?: string;
          };
          if (data.audioBase64) {
            const audio = new Audio(
              `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`
            );
            activeAudioRef.current = audio;
            audio.onended = () => {
              activeAudioRef.current = null;
              setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
            };
            audio.onerror = () => {
              activeAudioRef.current = null;
              setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
            };
            await audio.play();
            return;
          }
        }
      } catch {
        // Fall through to Web Speech API synthesis fallback
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang === "ar" ? "ar" : "en-US";
        const voiceList =
          voicesRef.current.length > 0
            ? voicesRef.current
            : window.speechSynthesis.getVoices();
        const chosenVoice = pickBestSpeechVoice(voiceList, lang);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }
        utterance.rate = 0.98;
        utterance.onend = () =>
          setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
        utterance.onerror = () =>
          setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utterance);
      } else {
        setSpeakingMessageId(null);
      }
    },
    [lang, stopPlayback]
  );

  const sendToCoach = useCallback(
    async (conversationHistory: ChatMessage[], speakReply = false) => {
      setIsLoading(true);
      setErrorMsg(null);

      try {
        const response = await fetch("/api/coach/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: conversationHistory.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            userProfileText,
            habits: habits.map((h) => ({
              name: lang === "ar" ? h.nameAr : h.nameEn,
              type: h.type,
              streakDays: h.streakDays,
              lastMood: h.checkIns[0]?.mood,
              lastCraving: h.checkIns[0]?.craving,
              lastStatus: h.checkIns[0]?.outcome,
            })),
            userName,
            lang,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Failed to reach AI Coach");
        }

        const aiMsg: ChatMessage = {
          id: makeMessageId(),
          role: "assistant",
          content: data.reply,
          timestamp: new Date().toISOString(),
        };
        onAddMessage(aiMsg);

        if (speakReply || voiceToSpeechRef.current) {
          void speakMessage(aiMsg.id, aiMsg.content);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Network error";
        setErrorMsg(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [habits, lang, onAddMessage, speakMessage, userName, userProfileText]
  );

  const sendUserText = useCallback(
    async (rawText: string, speakReply: boolean) => {
      const trimmed = rawText.trim();
      if (!trimmed || isLoading) return;

      const userMsg: ChatMessage = {
        id: makeMessageId(),
        role: "user",
        content: trimmed,
        timestamp: new Date().toISOString(),
      };

      const nextHistory = [...messages, userMsg];
      onAddMessage(userMsg);
      await sendToCoach(nextHistory, speakReply);
    },
    [isLoading, lang, messages, onAddMessage, sendToCoach]
  );

  const handleVoiceCommandText = useCallback(
    async (transcript: string) => {
      const normalized = transcript.trim().toLowerCase();
      if (!normalized) {
        setErrorMsg(t.coach.voiceEmptyTranscript);
        return;
      }

      // Support natural voice playback commands
      if (
        normalized === "stop speaking" ||
        normalized === "stop audio" ||
        normalized === "توقف عن القراءة" ||
        normalized === "اسكت" ||
        normalized === "وقف الصوت"
      ) {
        stopPlayback();
        return;
      }

      if (
        normalized === "repeat" ||
        normalized === "read last reply" ||
        normalized === "اقرأ آخر رد" ||
        normalized === "أعد آخر رد"
      ) {
        const latestAi = [...messages]
          .reverse()
          .find((m) => m.role === "assistant");
        if (latestAi) {
          void speakMessage(latestAi.id, latestAi.content);
        }
        return;
      }

      if (modeRef.current === "text" && !voiceToSpeechRef.current) {
        setInput(transcript.trim());
      } else {
        await sendUserText(
          transcript.trim(),
          voiceToSpeechRef.current || modeRef.current === "voice"
        );
      }
    },
    [messages, sendUserText, speakMessage, stopPlayback, t.coach.voiceEmptyTranscript]
  );

  const handleToggleVoiceToSpeech = () => {
    setVoiceToSpeech((prev) => {
      const next = !prev;
      if (!next) {
        stopPlayback();
      }
      return next;
    });
  };

  const handleSelectMode = (nextMode: CoachMode) => {
    setMode(nextMode);
    if (nextMode === "voice") {
      setVoiceToSpeech(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput("");
    await sendUserText(trimmed, voiceToSpeech || mode === "voice");
  };

  const handleQuickPrompt = async (promptText: string) => {
    if (isLoading) return;
    await sendUserText(promptText, voiceToSpeech || mode === "voice");
  };

  const handleStopAndSendRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else if (speechRecRef.current) {
      cleanupRecordingHandles();
      setIsRecording(false);
      const fallbackText = liveTranscriptRef.current.trim();
      setLiveTranscript("");
      void handleVoiceCommandText(fallbackText);
    }
  }, [cleanupRecordingHandles, handleVoiceCommandText]);

  const handleStartRecording = async () => {
    if (isLoading || isTranscribing) return;
    setErrorMsg(null);
    stopPlayback();
    setLiveTranscript("");
    liveTranscriptRef.current = "";

    const SpeechRec = getSpeechRecognitionCtor();
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = lang === "ar" ? "ar" : "en-US";
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (event) => {
          let combined = "";
          for (let i = 0; i < event.results.length; i++) {
            combined += `${event.results[i][0].transcript} `;
          }
          const cleaned = combined.trim();
          liveTranscriptRef.current = cleaned;
          setLiveTranscript(cleaned);
        };
        rec.onerror = () => {
          // Audio recorder path still proceeds
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        speechRecRef.current = null;
      }
    }

    if (
      typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;

        const mimeType = MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";

        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        audioChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          cleanupRecordingHandles();
          setIsRecording(false);
          setIsTranscribing(true);

          try {
            const actualMime = recorder.mimeType || mimeType || "audio/webm";
            const blob = new Blob(audioChunksRef.current, { type: actualMime });
            let finalText = "";

            if (blob.size > 0) {
              try {
                const audioBase64 = await blobToBase64(blob);
                const res = await fetch("/api/coach/transcribe", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    audioBase64,
                    mimeType: actualMime,
                    lang,
                  }),
                });
                if (res.ok) {
                  const data = (await res.json()) as { transcript?: string };
                  finalText = data.transcript?.trim() ?? "";
                }
              } catch {
                // Fall back to browser speech transcript if available
              }
            }

            if (!finalText) {
              finalText = liveTranscriptRef.current.trim();
            }

            setLiveTranscript("");
            await handleVoiceCommandText(finalText);
          } finally {
            setIsTranscribing(false);
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start();
        setIsRecording(true);
        setRecordingSeconds(0);
        recordingTimerRef.current = window.setInterval(() => {
          setRecordingSeconds((s) => s + 1);
        }, 1000);
        return;
      } catch {
        if (speechRecRef.current) {
          setIsRecording(true);
          setRecordingSeconds(0);
          recordingTimerRef.current = window.setInterval(() => {
            setRecordingSeconds((s) => s + 1);
          }, 1000);
          return;
        }
      }
    } else if (speechRecRef.current) {
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
      return;
    }

    cleanupRecordingHandles();
    setErrorMsg(t.coach.micNotSupported);
  };

  const lastMessageIsUser = messages[messages.length - 1]?.role === "user";

  return (
    <div className="flex flex-col min-h-[420px] h-[calc(100dvh-10.5rem)] lg:h-[calc(100vh-5rem)] min-w-0 max-w-full">
      {/* Header with Text | Voice Switcher and Voice-to-Speech Toggle */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#3B82F6] text-white flex items-center justify-center shadow-[0_6px_18px_rgba(59,130,246,0.28)] shrink-0">
            <Bot className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
              {t.coach.title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
          {/* Voice-to-Speech Toggle (works in both Text and Voice modes) */}
          <button
            type="button"
            role="switch"
            aria-checked={voiceToSpeech}
            onClick={handleToggleVoiceToSpeech}
            aria-label={t.coach.voiceToSpeechLabel}
            className={`min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-2xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 sm:gap-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              voiceToSpeech
                ? "border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300"
                : "border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6]"
            }`}
          >
            {voiceToSpeech ? (
              <Volume2 className="w-4 h-4 text-[#14B8A6] shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <span>{t.coach.voiceToSpeechShort}</span>
            <span
              aria-hidden="true"
              className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                voiceToSpeech
                  ? "bg-[#14B8A6] justify-end"
                  : "bg-slate-200 dark:bg-slate-700 justify-start"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
            </span>
          </button>

          {/* Text | Voice Mode Switcher */}
          <div
            role="group"
            aria-label={t.coach.title}
            className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl max-w-full"
          >
            <button
              type="button"
              onClick={() => handleSelectMode("text")}
              aria-pressed={mode === "text"}
              className={`min-h-[40px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                mode === "text"
                  ? "bg-white dark:bg-[#182235] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <MessageSquareText className="w-4 h-4 text-[#3B82F6]" />
              <span>{t.coach.modeText}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectMode("voice")}
              aria-pressed={mode === "voice"}
              className={`min-h-[40px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                mode === "voice"
                  ? "bg-white dark:bg-[#182235] text-[#0F766E] dark:text-teal-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Mic className="w-4 h-4 text-[#14B8A6]" />
              <span>{t.coach.modeVoice}</span>
            </button>
          </div>

          {/* Delete / Clear Entire Chat Button */}
          <button
            type="button"
            disabled={messages.length === 0 || isLoading}
            onClick={() => setConfirmClearOpen((prev) => !prev)}
            aria-label={t.coach.clearChatBtn}
            title={t.coach.clearChatBtn}
            className="min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-2xl border border-rose-200/90 dark:border-rose-900/70 bg-white dark:bg-[#182235] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{t.coach.clearChatBtn}</span>
          </button>

          <div className="hidden 2xl:flex items-center gap-1.5 text-xs font-medium text-[#3B82F6] dark:text-blue-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.coach.contextNotice}</span>
          </div>
        </div>
      </header>

      {/* Inline Clear Chat Confirmation Bar */}
      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-label={t.coach.clearChatConfirm}
          className="mt-3 rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-200">
            {t.coach.clearChatConfirm}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                setEditingId(null);
                setEditingText("");
                onClearChat();
                setConfirmClearOpen(false);
              }}
              className="min-h-[34px] px-3.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {t.coach.confirmClearYes}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="min-h-[34px] px-3.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {t.coach.confirmClearCancel}
            </button>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="ma3ak-scrollbar flex-1 overflow-y-auto py-4 sm:py-6 space-y-4 pe-0.5 sm:pe-2 min-w-0">
        {messages.length === 0 && !isLoading && (
          <div className="h-full min-h-[180px] flex items-center justify-center px-4">
            <div className="max-w-md text-center rounded-2xl border border-slate-200/80 dark:border-[#2A374C] bg-white dark:bg-[#182235] p-5 sm:p-6 space-y-2 shadow-xs">
              <Bot className="w-7 h-7 text-[#3B82F6] mx-auto" />
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.coach.emptyChatNotice}
              </p>
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isAI = msg.role === "assistant";
          const isSpeakingThis = speakingMessageId === msg.id;
          const isEditingThis = editingId === msg.id;

          return (
            <div
              key={msg.id}
              className={`flex items-end gap-2 sm:gap-3 min-w-0 ${isAI ? "justify-start" : "justify-end"}`}
            >
              {isAI && (
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[88%] sm:max-w-[72%] rounded-2xl px-3.5 sm:px-4.5 py-3 sm:py-3.5 text-sm sm:text-base leading-relaxed whitespace-pre-wrap break-words min-w-0 ${
                  isAI
                    ? "bg-white dark:bg-[#182235] border border-blue-200/80 dark:border-blue-800/50 text-slate-800 dark:text-slate-100 shadow-[0_4px_16px_rgba(59,130,246,0.06)]"
                    : "bg-[#3B82F6] text-white shadow-[0_6px_18px_rgba(59,130,246,0.22)]"
                }`}
              >
                {isEditingThis ? (
                  <div className="space-y-2.5 w-full min-w-0 sm:min-w-[280px]">
                    <textarea
                      rows={3}
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className={`w-full rounded-xl px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 ${
                        isAI
                          ? "bg-[#F8FAFC] dark:bg-slate-900/70 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 focus:ring-blue-500/30"
                          : "bg-white/15 text-white placeholder:text-blue-100 border border-white/30 focus:ring-white/40"
                      }`}
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditingText("");
                        }}
                        aria-label={t.coach.cancelEditLabel}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          isAI
                            ? "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            : "text-blue-100 hover:bg-white/15"
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{t.coach.cancelEditLabel}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!editingText.trim()}
                        onClick={() => {
                          const cleaned = editingText.trim();
                          if (!cleaned) return;
                          onEditMessage(msg.id, cleaned);
                          setEditingId(null);
                          setEditingText("");
                        }}
                        aria-label={t.coach.saveEditLabel}
                        className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer ${
                          isAI
                            ? "bg-[#3B82F6] text-white hover:bg-blue-600"
                            : "bg-white text-[#2563EB] hover:bg-blue-50"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.coach.saveEditLabel}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p>{msg.content}</p>
                )}

                <div
                  className={`mt-2 flex items-center justify-between gap-3 text-[11px] tabular-nums ${
                    isAI ? "text-slate-500 dark:text-slate-400" : "text-blue-100"
                  }`}
                >
                  <span>{formatChatTimestamp(msg.timestamp, lang)}</span>

                  <div className="flex items-center gap-1.5">
                    {isAI && !isEditingThis && (
                      <button
                        type="button"
                        onClick={() =>
                          isSpeakingThis
                            ? stopPlayback()
                            : void speakMessage(msg.id, msg.content)
                        }
                        className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          isSpeakingThis
                            ? "bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300"
                            : "hover:bg-slate-100 dark:hover:bg-slate-800 text-[#3B82F6] dark:text-blue-400"
                        }`}
                      >
                        {isSpeakingThis ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>{t.coach.stopAudioBtn}</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{t.coach.listenBtn}</span>
                          </>
                        )}
                      </button>
                    )}

                    {!isAI && !isEditingThis && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(msg.id);
                          setEditingText(msg.content);
                        }}
                        aria-label={t.coach.editMessageLabel}
                        title={t.coach.editMessageLabel}
                        className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer text-blue-100 hover:text-white hover:bg-white/15"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (isSpeakingThis) stopPlayback();
                        if (isEditingThis) {
                          setEditingId(null);
                          setEditingText("");
                        }
                        onDeleteMessage(msg.id);
                      }}
                      aria-label={t.coach.deleteMessageLabel}
                      title={t.coach.deleteMessageLabel}
                      className={`min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                        isAI
                          ? "text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          : "text-blue-100 hover:text-white hover:bg-white/15"
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {!isAI && (
                <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          );
        })}

        {/* One-tap Coach Reply trigger when pre-filled message ends with user message */}
        {lastMessageIsUser && !isLoading && (
          <div className="flex justify-start ps-2 sm:ps-11">
            <button
              type="button"
              onClick={() =>
                void sendToCoach(messages, voiceToSpeech || mode === "voice")
              }
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs sm:text-sm font-semibold text-[#3B82F6] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {lang === "ar"
                  ? "احصل على خطة فورية من المدرب الذكي الآن"
                  : "Get instant AI Coach guidance now"}
              </span>
            </button>
          </div>
        )}

        {isTranscribing && (
          <div className="flex items-center gap-3 justify-end">
            <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/60 px-4 py-3 text-sm text-[#0F766E] dark:text-teal-300 inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t.coach.transcribing}</span>
            </div>
          </div>
        )}

        {isLoading && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#182235] border border-blue-200/80 dark:border-blue-800/50 px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
              {t.coach.thinking}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Quick Prompts + Bottom Input (Text or Voice) */}
      <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
        {(isRecording || speakingMessageId) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60 text-xs">
            <div className="flex items-center gap-2 text-[#0F766E] dark:text-teal-300 font-semibold min-w-0">
              {isRecording ? (
                <>
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                  <span className="truncate tabular-nums">
                    {liveTranscript
                      ? liveTranscript
                      : `${t.coach.listeningNow} (${recordingSeconds}s)`}
                  </span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>{t.coach.speakingNow}</span>
                </>
              )}
            </div>

            {speakingMessageId && !isRecording && (
              <button
                type="button"
                onClick={stopPlayback}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{t.coach.stopAudioBtn}</span>
              </button>
            )}
          </div>
        )}

        <div className="ma3ak-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {[t.coach.quick1, t.coach.quick2, t.coach.quick3].map((q) => (
            <button
              key={q}
              type="button"
              disabled={isLoading || isRecording}
              onClick={() => void handleQuickPrompt(q)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#182235] border border-slate-200 dark:border-[#2A374C] text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#3B82F6] hover:text-[#3B82F6] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {mode === "voice" ? (
          <div className="rounded-2xl bg-white dark:bg-[#182235] border border-slate-200 dark:border-[#2A374C] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-w-0">
            <div className="space-y-1 min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {t.coach.voicePanelTitle}
              </div>
              {isRecording && liveTranscript && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {liveTranscript}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
              {isRecording ? (
                <button
                  type="button"
                  onClick={handleStopAndSendRecording}
                  className="min-h-[46px] w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>
                    {t.coach.stopRecording} ({recordingSeconds}s)
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isLoading || isTranscribing}
                  onClick={() => void handleStartRecording()}
                  className="min-h-[46px] w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>{t.coach.startRecording}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              disabled={isLoading || isTranscribing}
              onClick={() =>
                isRecording
                  ? handleStopAndSendRecording()
                  : void handleStartRecording()
              }
              aria-label={
                isRecording ? t.coach.stopRecording : t.coach.startRecording
              }
              title={
                isRecording ? t.coach.stopRecording : t.coach.startRecording
              }
              className={`min-h-[48px] min-w-[44px] sm:min-w-[48px] px-2.5 sm:px-3 rounded-2xl border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                isRecording
                  ? "bg-rose-500 border-rose-500 text-white"
                  : "bg-white dark:bg-[#182235] border-slate-200 dark:border-[#2A374C] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] hover:text-[#14B8A6]"
              }`}
            >
              {isRecording ? (
                <Square className="w-4 h-4 fill-current" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isRecording && liveTranscript
                  ? liveTranscript
                  : t.coach.inputPlaceholder
              }
              disabled={isLoading}
              className="min-w-0 flex-1 h-12 px-3 sm:px-4 rounded-2xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#3B82F6]"
            />

            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="min-h-[48px] px-3.5 sm:px-5 rounded-2xl bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{t.coach.send}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
