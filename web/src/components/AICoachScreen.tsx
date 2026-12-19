import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BellRing,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageSquareText,
  Mic,
  Pencil,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  User,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from "lucide-react";
import {
  ChatMessage,
  CoachPersona,
  CoachProfile,
  CoachToolAction,
  CoachVoiceId,
  Habit,
  Language,
  PendingHabitProposal,
  TaskItem,
  UserGenderPreference,
} from "../types";
import { TRANSLATIONS } from "../i18n";
import {
  AI_MODEL_OPTIONS,
  COACH_VOICES,
  CoachAppStateSummary,
  CoachChatMode,
  CoachTimeOfDay,
  ExecuteCoachToolFn,
  buildOfflineCoachFallbackReply,
  detectReplyLanguage,
  fetchWithTimeout,
  getGroqApiKey,
  getPreferredAiModel,
  setPreferredAiModel,
  isGroqTemporarilyUnavailable,
  normalizeCoachVoiceId,
  resolveActiveCoachVoiceId,
  sanitizeCoachOutput,
  saveCoachProfileVoiceSnapshot,
  sendCoachMessage,
  sendCoachMessageViaServer,
  shouldPreferGroqTools,
  speakText,
  stopSpeaking,
  stopSpeechPlayback,
  transcribeAudioWithGroq,
  unlockBrowserAudio,
} from "../services/aiService";
import { applyMessageDelete, applyUserMessageEdit } from "../utils/coachPrompt";
import {
  checkAppHabitDuplicate,
  detectComplainedAddictionHabit,
  resolveHabitBilingualNamesSync,
} from "../utils/habitDuplicateModel";
import { analyzeUserNameAndTitle } from "../utils/nameTitleModel";

interface AICoachScreenProps {
  lang: Language;
  userName: string;
  userGender?: UserGenderPreference;
  initialGoalNote: string;
  userProfileText: string;
  habits: Habit[];
  tasks: TaskItem[];
  messages: ChatMessage[];
  coachProfile: CoachProfile;
  learnedFacts: string[];
  onUpdateCoachProfile: (patch: Partial<CoachProfile>) => void;
  onExecuteTool: ExecuteCoachToolFn;
  onSimulateProactiveCheckIn: () => Promise<void>;
  onAddMessage: (msg: ChatMessage) => void;
  onRespondHabitProposal: (
    messageId: string,
    proposal: PendingHabitProposal,
    accepted: boolean
  ) => void;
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

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

function isHabitDoneToday(habit: Habit, todayKey: string): boolean {
  return habit.checkIns.some(
    (ci) =>
      ci.outcome !== "relapsed" &&
      (ci.dateKey === todayKey ||
        (!ci.dateKey &&
          (ci.timestamp.startsWith("اليوم") ||
            ci.timestamp.toLowerCase().startsWith("today"))))
  );
}

const PERSONA_ORDER: CoachPersona[] = [
  "funny_best_friend",
  "supportive_friend",
  "strict_sergeant",
  "calm_mentor",
  "hype_partner",
];

export const AICoachScreen: React.FC<AICoachScreenProps> = ({
  lang,
  userName,
  userGender = "auto",
  initialGoalNote,
  userProfileText,
  habits,
  tasks,
  messages,
  coachProfile,
  learnedFacts,
  onUpdateCoachProfile,
  onExecuteTool,
  onSimulateProactiveCheckIn,
  onAddMessage,
  onRespondHabitProposal,
  onClearChat,
  onDeleteMessage,
  onEditMessage,
}) => {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<CoachMode>("text");
  const [voiceToSpeech, setVoiceToSpeech] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingReply, setStreamingReply] = useState("");
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isSimulatingCheckIn, setIsSimulatingCheckIn] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [touchActionsMsgId, setTouchActionsMsgId] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  // Coach Customization Drawer/Modal
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [draftName, setDraftName] = useState(coachProfile.name);
  const [draftPersona, setDraftPersona] = useState<CoachPersona>(
    coachProfile.persona
  );
  const [draftVoiceId, setDraftVoiceId] = useState<CoachVoiceId>(
    normalizeCoachVoiceId(coachProfile.voiceId)
  );
  const [draftCustomNote, setDraftCustomNote] = useState(
    coachProfile.customNote
  );
  const [draftAiModel, setDraftAiModel] = useState<string>(() => getPreferredAiModel());
  const [previewingVoiceId, setPreviewingVoiceId] =
    useState<CoachVoiceId | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const liveTranscriptRef = useRef<string>("");
  const recordingTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const voiceToSpeechRef = useRef(voiceToSpeech);
  const modeRef = useRef(mode);
  const autoOnboardingStartedRef = useRef(false);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartPosRef.current = null;
  }, []);

  const handleMessagePointerDown = useCallback(
    (msgId: string, e: React.PointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, textarea, input, a")) {
        return;
      }
      if (e.pointerType === "mouse" && e.button !== 0) {
        return;
      }
      clearHoldTimer();
      holdStartPosRef.current = { x: e.clientX, y: e.clientY };
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        holdStartPosRef.current = null;
        setTouchActionsMsgId(msgId);
      }, 420);
    },
    [clearHoldTimer]
  );

  const handleMessagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const start = holdStartPosRef.current;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (dx * dx + dy * dy > 144) {
        clearHoldTimer();
      }
    },
    [clearHoldTimer]
  );

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!touchActionsMsgId) return;
    const handleOutsidePointer = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-testid^="message-hover-actions-"]') ||
        target?.closest('[data-testid^="ai-message-actions-"]') ||
        target?.closest(`[data-testid="user-message-bubble-${touchActionsMsgId}"]`) ||
        target?.closest(`[data-testid="ai-message-bubble-${touchActionsMsgId}"]`)
      ) {
        return;
      }
      setTouchActionsMsgId(null);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTouchActionsMsgId(null);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointer);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [touchActionsMsgId]);

  useEffect(() => {
    if (customizerOpen) return;
    setDraftName(coachProfile.name);
    setDraftPersona(coachProfile.persona);
    setDraftVoiceId(normalizeCoachVoiceId(coachProfile.voiceId));
    setDraftCustomNote(coachProfile.customNote);
    setDraftAiModel(getPreferredAiModel());
  }, [coachProfile, customizerOpen]);

  useEffect(() => {
    voiceToSpeechRef.current = voiceToSpeech;
  }, [voiceToSpeech]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, isTranscribing, streamingReply]);

  const stopPlayback = useCallback(() => {
    stopSpeechPlayback();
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

  const buildLiveAppSummary = useCallback(
    (targetLang?: Language): CoachAppStateSummary => {
      const effectiveLang = targetLang ?? lang;
      const now = new Date();
      const hour = now.getHours();
      const timeOfDay: CoachTimeOfDay =
        hour >= 5 && hour < 12
          ? "morning"
          : hour < 17
          ? "afternoon"
          : hour < 22
          ? "evening"
          : "late_night";
      const todayKey = getTodayDateKey();

      return {
        userName,
        userGender,
        lang: effectiveLang,
        initialGoalNote,
        userProfileText,
        learnedFacts,
        currentTime: now.toLocaleTimeString(
          effectiveLang === "ar" ? "ar-EG" : "en-US",
          {
            hour: "2-digit",
            minute: "2-digit",
          }
        ),
        dayOfWeek: now.toLocaleDateString(
          effectiveLang === "ar" ? "ar-EG" : "en-US",
          {
            weekday: "long",
          }
        ),
        timeOfDay,
        habits: habits.map((h) => ({
          id: h.id,
          name: effectiveLang === "ar" ? h.nameAr : h.nameEn,
          type: h.type,
          streakDays: h.streakDays,
          goalDays: h.goalDays,
          doneToday: isHabitDoneToday(h, todayKey),
        })),
        tasks: tasks.map((task) => ({
          id: task.id,
          title: effectiveLang === "ar" ? task.titleAr : task.titleEn,
          completed: task.completed,
          scheduledTime: task.scheduledTime,
          priority: task.priority,
        })),
      };
    },
    [
      habits,
      initialGoalNote,
      lang,
      learnedFacts,
      tasks,
      userGender,
      userName,
      userProfileText,
    ]
  );

  const speakMessage = useCallback(
    async (msgId: string, text: string) => {
      if (!text.trim()) return;
      unlockBrowserAudio();
      setErrorMsg(null);
      setPreviewingVoiceId(null);
      setSpeakingMessageId(msgId);
      const resolvedTtsGender = analyzeUserNameAndTitle({
        userName,
        userGender,
        userProfileText,
        learnedFacts,
      }).gender;
      await speakText(
        text,
        () => {
          setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
        },
        {
          langHint: lang,
          voiceId: resolveActiveCoachVoiceId(coachProfile.voiceId),
          persona: coachProfile.persona,
          userGender: resolvedTtsGender,
          userName,
          onError: () => {
            setErrorMsg(
              lang === "ar"
                ? "تعذر تشغيل الصوت حالياً، جرّب مرة أخرى."
                : "Could not play audio right now, please try again."
            );
          },
        }
      );
    },
    [
      coachProfile.persona,
      coachProfile.voiceId,
      lang,
      learnedFacts,
      userGender,
      userName,
      userProfileText,
    ]
  );

  const handleSelectVoiceCard = useCallback(
    (voiceId: CoachVoiceId) => {
      const normalized = normalizeCoachVoiceId(voiceId);
      setDraftVoiceId(normalized);
      saveCoachProfileVoiceSnapshot({
        name: draftName.trim() || coachProfile.name,
        persona: draftPersona,
        voiceId: normalized,
        customNote: draftCustomNote.trim(),
      });
      onUpdateCoachProfile({ voiceId: normalized });
    },
    [
      coachProfile.name,
      draftCustomNote,
      draftName,
      draftPersona,
      onUpdateCoachProfile,
    ]
  );

  const handlePreviewVoice = useCallback(
    async (voiceId: CoachVoiceId) => {
      const wasPreviewingThis = previewingVoiceId === voiceId;
      stopSpeaking();
      if (wasPreviewingThis) {
        setPreviewingVoiceId(null);
        return;
      }
      unlockBrowserAudio();
      handleSelectVoiceCard(voiceId);
      setErrorMsg(null);
      setSpeakingMessageId(null);
      setPreviewingVoiceId(voiceId);
      const selectedVoiceOption = COACH_VOICES.find((v) => v.id === voiceId);
      const sampleText = selectedVoiceOption
        ? lang === "ar"
          ? selectedVoiceOption.sampleAr
          : selectedVoiceOption.sampleEn
        : t.coach.voicePreviewSample;
      await speakText(
        sampleText,
        () => {
          setPreviewingVoiceId((curr) => (curr === voiceId ? null : curr));
        },
        {
          langHint: lang,
          voiceId,
          persona: draftPersona,
          onError: () => {
            setPreviewingVoiceId((curr) => (curr === voiceId ? null : curr));
            setErrorMsg(
              lang === "ar"
                ? "تعذر تشغيل معاينة الصوت حالياً، جرّب مرة أخرى."
                : "Could not play voice preview right now, please try again."
            );
          },
        }
      );
    },
    [
      draftPersona,
      handleSelectVoiceCard,
      lang,
      previewingVoiceId,
      t.coach.voicePreviewSample,
    ]
  );

  const createProposalConfirmationMessage = useCallback(
    (
      proposal: PendingHabitProposal,
      subjectLabel: string | undefined,
      detectedLang: Language
    ): ChatMessage => {
      const resolvedTitle = resolveHabitBilingualNamesSync(
        proposal.title,
        proposal.type
      );
      const localizedTitle =
        (detectedLang === "ar" ? resolvedTitle.nameAr : resolvedTitle.nameEn) ||
        proposal.title;
      const resolvedSubject = subjectLabel?.trim()
        ? resolveHabitBilingualNamesSync(subjectLabel.trim(), proposal.type)
        : null;
      const cleanedSubject =
        (resolvedSubject
          ? detectedLang === "ar"
            ? resolvedSubject.nameAr
            : resolvedSubject.nameEn
          : undefined) ||
        localizedTitle
          .replace(/^(?:الإقلاع عن|الاقلاع عن|الابتعاد عن|ترك|وقف|تقليل|Quit|Stop|Reduce)\s+/i, "")
          .trim() ||
        localizedTitle;
      const content =
        detectedLang === "ar"
          ? `لاحظت وجود معاناة مع «${cleanedSubject}». هل تحب إضافة عادة «${localizedTitle}» إلى قائمة العادات؟`
          : `I noticed you're struggling with ${cleanedSubject}. Would you like to add "${localizedTitle}" to your habits?`;
      return {
        id: `ai-proposal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "assistant",
        content,
        timestamp: new Date().toLocaleTimeString(
          lang === "ar" ? "ar-EG" : "en-US",
          { hour: "2-digit", minute: "2-digit" }
        ),
        pendingHabitProposal: {
          ...proposal,
          title: localizedTitle,
        },
      };
    },
    [lang]
  );

  const sendToCoach = useCallback(
    async (
      conversationHistory: ChatMessage[],
      speakReply = false,
      forcedMode?: CoachChatMode,
      isUserTurn = true
    ) => {
      setIsLoading(true);
      setStreamingReply("");
      setErrorMsg(null);

      const chatMode: CoachChatMode =
        forcedMode ??
        (coachProfile.onboardingCompleted ? "daily" : "onboarding");

      const detectedLang = detectReplyLanguage(
        conversationHistory,
        lang,
        chatMode
      );
      const liveSummary = buildLiveAppSummary(detectedLang);
      const latestUserText =
        [...conversationHistory]
          .reverse()
          .find((m) => m.role === "user" && m.content.trim().length > 0)
          ?.content.trim() ?? "";

      const maybeBuildNewAddictionProposal = (
        toolProposal: PendingHabitProposal | undefined,
        actions: CoachToolAction[]
      ): { proposal: PendingHabitProposal; subjectLabel?: string } | null => {
        if (chatMode === "proactive_checkin") return null;
        if (
          actions.some(
            (act) =>
              (act.type === "create_habit" || act.type === "rename_habit") &&
              (act.status === "success" || act.status === "cancelled")
          )
        ) {
          return null;
        }
        const detectedFromText = latestUserText
          ? detectComplainedAddictionHabit(latestUserText, habits, detectedLang)
          : null;
        const candidate: PendingHabitProposal | null = toolProposal
          ? toolProposal
          : detectedFromText
          ? {
              title: detectedFromText.title,
              type: detectedFromText.type,
              category: detectedFromText.category,
            }
          : null;
        if (!candidate) return null;
        const dup = checkAppHabitDuplicate(
          { name: candidate.title, type: candidate.type },
          habits
        );
        if (dup.sameHabit) return null;
        return {
          proposal: candidate,
          subjectLabel: detectedFromText?.subjectLabel,
        };
      };

      try {
        const groqKey = getGroqApiKey();
        const preferGroq = shouldPreferGroqTools(conversationHistory, chatMode);
        let replyContent = "";
        let executedActions: CoachToolAction[] = [];
        let toolHabitProposal: PendingHabitProposal | undefined;

        if (preferGroq) {
          try {
            const result = await sendCoachMessage(
              conversationHistory,
              coachProfile,
              liveSummary,
              chatMode,
              onExecuteTool,
              (partialText) => {
                setStreamingReply(partialText);
              }
            );
            replyContent = result.reply;
            executedActions = result.executedActions.filter(
              (act) => act.type !== "save_user_preference"
            );
            toolHabitProposal = result.habitProposal;
          } catch {
            setStreamingReply("");
          }
        }

        if (!replyContent && !toolHabitProposal) {
          try {
            const serverResult = await sendCoachMessageViaServer(
              conversationHistory,
              coachProfile,
              liveSummary,
              chatMode,
              (partialText) => {
                setStreamingReply(partialText);
              },
              onExecuteTool
            );
            replyContent = serverResult.reply;
            executedActions = serverResult.executedActions.filter(
              (act) => act.type !== "save_user_preference"
            );
            toolHabitProposal = serverResult.habitProposal;
          } catch (serverErr) {
            if (!preferGroq && groqKey && !isGroqTemporarilyUnavailable()) {
              setStreamingReply("");
              const result = await sendCoachMessage(
                conversationHistory,
                coachProfile,
                liveSummary,
                chatMode,
                onExecuteTool,
                (partialText) => {
                  setStreamingReply(partialText);
                }
              );
              replyContent = result.reply;
              executedActions = result.executedActions.filter(
                (act) => act.type !== "save_user_preference"
              );
              toolHabitProposal = result.habitProposal;
            } else {
              throw serverErr;
            }
          }
        }

        setIsOfflineMode(false);
        const cleanedReply =
          sanitizeCoachOutput(replyContent) || replyContent.trim();
        let spokenId = "";
        let spokenText = "";
        if (cleanedReply) {
          const aiMsg: ChatMessage = {
            id: `ai-${Date.now()}`,
            role: "assistant",
            content: cleanedReply,
            timestamp: new Date().toLocaleTimeString(
              lang === "ar" ? "ar-EG" : "en-US",
              { hour: "2-digit", minute: "2-digit" }
            ),
            toolActions: executedActions.length > 0 ? executedActions : undefined,
          };
          onAddMessage(aiMsg);
          spokenId = aiMsg.id;
          spokenText = aiMsg.content;
        }

        const pendingProposal = maybeBuildNewAddictionProposal(
          toolHabitProposal,
          executedActions
        );
        if (pendingProposal) {
          const proposalMsg = createProposalConfirmationMessage(
            pendingProposal.proposal,
            pendingProposal.subjectLabel,
            detectedLang
          );
          onAddMessage(proposalMsg);
          if (!spokenId) {
            spokenId = proposalMsg.id;
            spokenText = proposalMsg.content;
          }
        }

        // Progress adaptive onboarding when user completes an onboarding reply
        if (chatMode === "onboarding" && isUserTurn) {
          const nextStep = coachProfile.onboardingStep + 1;
          if (nextStep >= 3) {
            onUpdateCoachProfile({
              onboardingStep: 3,
              onboardingCompleted: true,
            });
          } else {
            onUpdateCoachProfile({
              onboardingStep: nextStep,
            });
          }
        }

        if ((speakReply || voiceToSpeechRef.current) && spokenId && spokenText) {
          void speakMessage(spokenId, spokenText);
        }
      } catch {
        setIsOfflineMode(true);
        const fallbackText = buildOfflineCoachFallbackReply(
          coachProfile,
          liveSummary,
          detectedLang
        );
        const fallbackMsg: ChatMessage = {
          id: `ai-offline-${Date.now()}`,
          role: "assistant",
          content: fallbackText,
          timestamp: new Date().toLocaleTimeString(
            lang === "ar" ? "ar-EG" : "en-US",
            { hour: "2-digit", minute: "2-digit" }
          ),
        };
        onAddMessage(fallbackMsg);

        const pendingProposal = maybeBuildNewAddictionProposal(undefined, []);
        if (pendingProposal) {
          onAddMessage(
            createProposalConfirmationMessage(
              pendingProposal.proposal,
              pendingProposal.subjectLabel,
              detectedLang
            )
          );
        }

        if (speakReply || voiceToSpeechRef.current) {
          void speakMessage(fallbackMsg.id, fallbackMsg.content);
        }
      } finally {
        setStreamingReply("");
        setIsLoading(false);
      }
    },
    [
      buildLiveAppSummary,
      coachProfile,
      createProposalConfirmationMessage,
      habits,
      lang,
      onAddMessage,
      onExecuteTool,
      onUpdateCoachProfile,
      speakMessage,
    ]
  );

  // Adaptive Onboarding Initiation on first visit when onboarding is not yet completed
  useEffect(() => {
    if (
      coachProfile.onboardingCompleted ||
      coachProfile.onboardingStep > 0 ||
      autoOnboardingStartedRef.current ||
      isLoading
    ) {
      return;
    }

    autoOnboardingStartedRef.current = true;
    void sendToCoach([], false, "onboarding", false);
  }, [
    coachProfile.onboardingCompleted,
    coachProfile.onboardingStep,
    isLoading,
    sendToCoach,
  ]);

  const sendUserText = useCallback(
    async (rawText: string, speakReply: boolean) => {
      const trimmed = rawText.trim();
      if (!trimmed || isLoading) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: new Date().toLocaleTimeString(
          lang === "ar" ? "ar-EG" : "en-US",
          { hour: "2-digit", minute: "2-digit" }
        ),
      };

      const nextHistory = [...messages, userMsg];
      onAddMessage(userMsg);
      await sendToCoach(nextHistory, speakReply, undefined, true);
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

      await sendUserText(
        transcript.trim(),
        voiceToSpeechRef.current || modeRef.current === "voice"
      );
    },
    [messages, sendUserText, speakMessage, stopPlayback, t.coach.voiceEmptyTranscript]
  );

  const handleToggleVoiceToSpeech = () => {
    unlockBrowserAudio();
    setVoiceToSpeech((prev) => {
      const next = !prev;
      if (!next) {
        stopPlayback();
      }
      return next;
    });
  };

  const handleSelectMode = (nextMode: CoachMode) => {
    unlockBrowserAudio();
    setMode(nextMode);
    if (nextMode === "voice") {
      setVoiceToSpeech(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockBrowserAudio();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput("");
    await sendUserText(trimmed, voiceToSpeech || mode === "voice");
  };

  const handleQuickPrompt = async (promptText: string) => {
    unlockBrowserAudio();
    if (isLoading) return;
    const textToSend = promptText.trim();
    if (!textToSend) return;
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: textToSend,
      timestamp: new Date().toLocaleTimeString(
        lang === "ar" ? "ar-EG" : "en-US",
        { hour: "2-digit", minute: "2-digit" }
      ),
    };
    const nextHistory = [...messages, userMsg];
    onAddMessage(userMsg);
    await sendToCoach(
      nextHistory,
      voiceToSpeech || mode === "voice",
      "daily",
      false
    );
  };

  const handleSimulateCheckInClick = async () => {
    if (isSimulatingCheckIn || isLoading) return;
    setErrorMsg(null);
    setIsSimulatingCheckIn(true);
    try {
      await onSimulateProactiveCheckIn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === "ar"
          ? "تعذر إنشاء رسالة المتابعة."
          : "Could not simulate friend check-in."
      );
    } finally {
      setIsSimulatingCheckIn(false);
    }
  };

  const closeCustomizer = useCallback(() => {
    stopSpeechPlayback();
    setPreviewingVoiceId(null);
    setCustomizerOpen(false);
  }, []);

  const handleSaveCustomizer = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedVoice = normalizeCoachVoiceId(draftVoiceId);
    const nextPatch: CoachProfile = {
      ...coachProfile,
      name: draftName.trim() || (lang === "ar" ? "أطلس" : "Atlas"),
      persona: draftPersona,
      voiceId: normalizedVoice,
      customNote: draftCustomNote.trim(),
    };
    saveCoachProfileVoiceSnapshot(nextPatch);
    onUpdateCoachProfile({
      name: nextPatch.name,
      persona: nextPatch.persona,
      voiceId: nextPatch.voiceId,
      customNote: nextPatch.customNote,
    });
    closeCustomizer();
  };

  const handleStopAndSendRecording = useCallback(() => {
    unlockBrowserAudio();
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
        rec.lang = lang === "ar" ? "ar-EG" : "en-US";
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
              const groqKey = getGroqApiKey();
              if (groqKey) {
                try {
                  finalText = await transcribeAudioWithGroq(blob, lang);
                } catch {
                  // Fall back to server transcription or browser speech transcript
                }
              }

              if (!finalText) {
                try {
                  const audioBase64 = await blobToBase64(blob);
                  const res = await fetchWithTimeout(
                    "/api/coach/transcribe",
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        audioBase64,
                        mimeType: actualMime,
                        lang,
                      }),
                    },
                    12000
                  );
                  if (res.ok) {
                    const data = (await res.json()) as { transcript?: string };
                    finalText = data.transcript?.trim() ?? "";
                  }
                } catch {
                  // Fall back to browser speech transcript if available
                }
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
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("NotAllowed") || msg.includes("Permission")) {
          setErrorMsg(
            lang === "ar"
              ? "تم رفض الوصول للميكروفون. اسمح بالوصول من إعدادات المتصفح."
              : "Microphone access was denied. Allow access in browser settings."
          );
        } else if (speechRecRef.current) {
          setIsRecording(true);
          setRecordingSeconds(0);
          recordingTimerRef.current = window.setInterval(() => {
            setRecordingSeconds((s) => s + 1);
          }, 1000);
          return;
        } else {
          setErrorMsg(
            lang === "ar"
              ? "تعذر تشغيل الميكروفون. جرّب متصفح Chrome."
              : "Could not start the microphone. Try Chrome browser."
          );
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
  const currentPersonaLabel =
    (t.coach.personas[coachProfile.persona] ?? t.coach.personas.funny_best_friend)
      .name;

  return (
    <div
      onPointerDownCapture={unlockBrowserAudio}
      onKeyDownCapture={unlockBrowserAudio}
      className="flex flex-col min-h-[420px] h-[calc(100dvh-10.5rem)] lg:h-[calc(100vh-5rem)] min-w-0 max-w-full"
    >
      {/* Header with Persona Info, Customize, Simulate Friend Check-in, Voice & Mode Switcher */}
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#3B82F6] text-white flex items-center justify-center shadow-[0_6px_18px_rgba(59,130,246,0.28)] shrink-0">
            <Bot className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                {coachProfile.name || t.coach.title}
              </h1>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-semibold text-[#14B8A6] truncate">
                {currentPersonaLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          {/* Customize Coach Button */}
          <button
            type="button"
            data-testid="customize-coach-btn"
            onClick={() => setCustomizerOpen(true)}
            className="min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-2xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-slate-700 dark:text-slate-200 hover:border-[#3B82F6] hover:text-[#3B82F6] dark:hover:text-blue-400 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#3B82F6] shrink-0" />
            <span>{t.coach.customizeBtn}</span>
          </button>

          {/* Simulate Proactive Friend Check-in Button */}
          <button
            type="button"
            data-testid="simulate-checkin-btn"
            disabled={isSimulatingCheckIn || isLoading}
            onClick={() => void handleSimulateCheckInClick()}
            className="min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-2xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/75 dark:bg-teal-950/35 text-[#0F766E] dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-900/45 disabled:opacity-50 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSimulatingCheckIn ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <BellRing className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isSimulatingCheckIn
                ? t.coach.simulatingCheckIn
                : t.coach.simulateCheckInBtn}
            </span>
          </button>

          {/* Voice-to-Speech Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={voiceToSpeech}
            onClick={handleToggleVoiceToSpeech}
            aria-label={t.coach.voiceToSpeechLabel}
            className={`min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-2xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            <span className="hidden sm:inline">{t.coach.voiceToSpeechShort}</span>
            <span
              aria-hidden="true"
              className={`w-8 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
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
              className={`min-h-[40px] sm:min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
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
              className={`min-h-[40px] sm:min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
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
            <span className="hidden md:inline">{t.coach.clearChatBtn}</span>
          </button>
        </div>
      </header>

      {/* Adaptive Onboarding Progress Banner */}
      {!coachProfile.onboardingCompleted && (
        <div
          data-testid="coach-onboarding-banner"
          className="mt-3 rounded-2xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/75 dark:bg-blue-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 text-[#2563EB] dark:text-blue-300 font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {t.coach.onboardingBadge} · {t.coach.onboardingProgressPrefix}{" "}
              <span className="tabular-nums">
                {Math.min(3, coachProfile.onboardingStep + 1)} / 3
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateCoachProfile({ onboardingCompleted: true, onboardingStep: 3 })
            }
            className="min-h-[30px] px-2.5 py-1 rounded-xl bg-white dark:bg-[#182235] border border-blue-200 dark:border-blue-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {t.coach.skipOnboardingBtn}
          </button>
        </div>
      )}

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
          const isCopiedThis = copiedMessageId === msg.id;
          const isActionsPinned =
            !isEditingThis &&
            (touchActionsMsgId === msg.id ||
              isCopiedThis ||
              (isAI && isSpeakingThis));

          const handleCopyThisMessage = async () => {
            try {
              if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(msg.content);
              } else {
                const ta = document.createElement("textarea");
                ta.value = msg.content;
                ta.setAttribute("readonly", "");
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
              }
            } catch {
              // Ignore clipboard restrictions
            }
            setCopiedMessageId(msg.id);
            if (copiedTimerRef.current !== null) {
              window.clearTimeout(copiedTimerRef.current);
            }
            copiedTimerRef.current = window.setTimeout(() => {
              setCopiedMessageId((curr) => (curr === msg.id ? null : curr));
              setTouchActionsMsgId((curr) => (curr === msg.id ? null : curr));
            }, 900);
          };

          const handleSaveEditedThisMessage = async () => {
            const cleaned = editingText.trim();
            if (!cleaned || isLoading) return;
            unlockBrowserAudio();
            stopPlayback();
            const { updatedMessages, edited } = applyUserMessageEdit(
              messages,
              msg.id,
              cleaned
            );
            onEditMessage(msg.id, cleaned);
            setEditingId(null);
            setEditingText("");
            setTouchActionsMsgId(null);
            if (edited) {
              await sendToCoach(
                updatedMessages,
                voiceToSpeechRef.current || modeRef.current === "voice",
                undefined,
                true
              );
            }
          };

          return (
            <div
              key={msg.id}
              data-testid={isAI ? `ai-message-row-${msg.id}` : `user-message-row-${msg.id}`}
              className={`group/msg flex flex-col min-w-0 ${
                isAI ? "items-start" : "items-end"
              }`}
            >
              <div
                className={`flex items-end gap-2 sm:gap-3 w-full min-w-0 ${
                  isAI ? "justify-start" : "justify-end"
                }`}
              >
                {isAI && (
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div className="max-w-[88%] sm:max-w-[74%] space-y-2 min-w-0">
                  <div
                    data-testid={
                      isAI ? `ai-message-bubble-${msg.id}` : `user-message-bubble-${msg.id}`
                    }
                    onPointerDown={
                      !isEditingThis
                        ? (e) => handleMessagePointerDown(msg.id, e)
                        : undefined
                    }
                    onPointerMove={
                      !isEditingThis ? handleMessagePointerMove : undefined
                    }
                    onPointerUp={clearHoldTimer}
                    onPointerCancel={clearHoldTimer}
                    onPointerLeave={clearHoldTimer}
                    className={`rounded-2xl px-3.5 sm:px-4.5 py-3 sm:py-3.5 text-sm sm:text-base leading-relaxed whitespace-pre-wrap break-words min-w-0 transition-all ${
                      isAI
                        ? msg.isProactive
                          ? "bg-teal-50/75 dark:bg-[#132939] border border-teal-200/90 dark:border-teal-800/60 text-slate-800 dark:text-slate-100 shadow-[0_4px_16px_rgba(20,184,166,0.08)]"
                          : "bg-white dark:bg-[#182235] border border-blue-200/80 dark:border-blue-800/50 text-slate-800 dark:text-slate-100 shadow-[0_4px_16px_rgba(59,130,246,0.06)]"
                        : "bg-[#3B82F6] text-white shadow-[0_6px_18px_rgba(59,130,246,0.22)]"
                    }`}
                  >
                  {isAI && msg.isProactive && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#0F766E] dark:text-teal-300">
                      <BellRing className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {coachProfile.name} · {t.coach.proactiveBadge}
                      </span>
                    </div>
                  )}

                  {isEditingThis ? (
                    <div className="space-y-2.5 w-full min-w-0 sm:min-w-[280px] select-text">
                      <textarea
                        rows={3}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void handleSaveEditedThisMessage();
                          } else if (e.key === "Escape") {
                            setEditingId(null);
                            setEditingText("");
                          }
                        }}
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
                          disabled={!editingText.trim() || isLoading}
                          onClick={() => void handleSaveEditedThisMessage()}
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
                    <p dir="auto" className="text-start">
                      {isAI ? sanitizeCoachOutput(msg.content) || msg.content : msg.content}
                    </p>
                  )}

                  {isAI && msg.pendingHabitProposal && !isEditingThis && (
                    <div
                      data-testid="habit-proposal-prompt"
                      className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center gap-2"
                    >
                      <button
                        type="button"
                        data-testid="confirm-add-habit-yes"
                        onClick={() => {
                          setTouchActionsMsgId(null);
                          if (isSpeakingThis) stopPlayback();
                          onRespondHabitProposal(
                            msg.id,
                            msg.pendingHabitProposal!,
                            true
                          );
                        }}
                        className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[#14B8A6] hover:bg-teal-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.coach.confirmHabitYes}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="confirm-add-habit-no"
                        onClick={() => {
                          setTouchActionsMsgId(null);
                          if (isSpeakingThis) stopPlayback();
                          onRespondHabitProposal(
                            msg.id,
                            msg.pendingHabitProposal!,
                            false
                          );
                        }}
                        className="min-h-[36px] px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{t.coach.confirmHabitNo}</span>
                      </button>
                    </div>
                  )}

                  <div
                    className={`mt-2 flex items-center justify-between gap-3 text-[11px] tabular-nums ${
                      isAI ? "text-slate-500 dark:text-slate-400" : "text-blue-100"
                    }`}
                  >
                    <span>{msg.timestamp}</span>

                    <div
                      data-testid={isAI ? `ai-message-actions-${msg.id}` : undefined}
                      className={`flex items-center gap-1.5 transition-opacity duration-150 ${
                        isAI
                          ? isActionsPinned
                            ? "opacity-100 pointer-events-auto"
                            : "opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto group-focus-within/msg:opacity-100 group-focus-within/msg:pointer-events-auto"
                          : ""
                      }`}
                    >
                      {isAI && !isEditingThis && (
                        <>
                          <button
                            type="button"
                            aria-pressed={isSpeakingThis}
                            onClick={() => {
                              setTouchActionsMsgId(null);
                              if (isSpeakingThis) {
                                stopPlayback();
                              } else {
                                void speakMessage(msg.id, msg.content);
                              }
                            }}
                            className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                              isSpeakingThis
                                ? "bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60"
                                : "hover:bg-slate-100 dark:hover:bg-slate-800 text-[#3B82F6] dark:text-blue-400"
                            }`}
                          >
                            {isSpeakingThis ? (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="inline-flex items-end gap-0.5 h-3"
                                >
                                  <span className="w-0.5 h-2 bg-current rounded-full animate-pulse" />
                                  <span className="w-0.5 h-3 bg-current rounded-full animate-pulse" />
                                  <span className="w-0.5 h-1.5 bg-current rounded-full animate-pulse" />
                                </span>
                                <span>{t.coach.speakingBtn}</span>
                                <Square className="w-2.5 h-2.5 fill-current ms-0.5" />
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>{t.coach.listenBtn}</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setTouchActionsMsgId(null);
                              if (isSpeakingThis) stopPlayback();
                              onDeleteMessage(msg.id);
                            }}
                            aria-label={t.coach.deleteMessageLabel}
                            title={t.coach.deleteMessageLabel}
                            className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Inline Action Confirmation Cards rendered for executed tool_calls */}
                {msg.toolActions && msg.toolActions.length > 0 && (
                  <div className="space-y-1.5">
                    {msg.toolActions.map((act) => {
                      const isSuccess = act.status === "success";
                      const isCancelled = act.status === "cancelled";
                      return (
                        <div
                          key={act.id}
                          data-testid={`coach-action-card-${act.type}`}
                          data-status={act.status}
                          className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
                            isSuccess
                              ? "bg-teal-50/85 dark:bg-teal-950/35 border-teal-200/90 dark:border-teal-800/60 text-slate-800 dark:text-slate-100"
                              : isCancelled
                              ? "bg-slate-50/90 dark:bg-slate-800/60 border-slate-200/90 dark:border-slate-700/70 text-slate-700 dark:text-slate-200"
                              : "bg-amber-50/85 dark:bg-amber-950/30 border-amber-200/90 dark:border-amber-800/60 text-slate-800 dark:text-slate-100"
                          }`}
                        >
                          {isCancelled ? (
                            <X className="w-4 h-4 shrink-0 mt-0.5 text-slate-400 dark:text-slate-400" />
                          ) : (
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                isSuccess ? "text-[#14B8A6]" : "text-amber-500"
                              }`}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold break-words">
                                {lang === "ar" ? act.labelAr : act.labelEn}
                              </span>
                              {isCancelled && (
                                <span
                                  data-testid={`coach-action-cancelled-chip-${act.type}`}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                                >
                                  {lang === "ar" ? "تم الإلغاء" : "Cancelled"}
                                </span>
                              )}
                            </div>
                            {(act.detailAr || act.detailEn) && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                                {lang === "ar" ? act.detailAr : act.detailEn}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                </div>

                {!isAI && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>

              {/* Hover-to-Reveal Subtle Icon Actions directly underneath User Bubble */}
              {!isAI && !isEditingThis && (
                <div
                  role="toolbar"
                  aria-label={
                    lang === "ar" ? "خيارات الرسالة" : "Message actions"
                  }
                  data-testid={`message-hover-actions-${msg.id}`}
                  className={`mt-1 pe-10 sm:pe-11 flex items-center justify-end gap-1 transition-opacity duration-150 ${
                    isActionsPinned
                      ? "opacity-100 pointer-events-auto"
                      : "opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto group-focus-within/msg:opacity-100 group-focus-within/msg:pointer-events-auto"
                  }`}
                >
                  <button
                    type="button"
                    data-testid="hover-edit-btn"
                    onClick={() => {
                      setTouchActionsMsgId(null);
                      setEditingId(msg.id);
                      setEditingText(msg.content);
                    }}
                    aria-label={t.coach.editMessageLabel}
                    title={t.coach.editActionShort}
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    data-testid="hover-copy-btn"
                    onClick={() => void handleCopyThisMessage()}
                    aria-label={
                      isCopiedThis
                        ? t.coach.copiedLabel
                        : t.coach.copyMessageLabel
                    }
                    title={
                      isCopiedThis
                        ? t.coach.copiedLabel
                        : t.coach.copyActionShort
                    }
                    className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                      isCopiedThis
                        ? "text-[#14B8A6] bg-teal-50/70 dark:bg-teal-950/40"
                        : "text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    {isCopiedThis ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="hover-delete-btn"
                    onClick={() => {
                      setTouchActionsMsgId(null);
                      const { deletedIds } = applyMessageDelete(messages, msg.id);
                      if (speakingMessageId && deletedIds.includes(speakingMessageId)) {
                        stopPlayback();
                      }
                      onDeleteMessage(msg.id);
                    }}
                    aria-label={t.coach.deleteMessageLabel}
                    title={t.coach.deleteActionShort}
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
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
              disabled={isLoading || isRecording || isTranscribing}
              onClick={() => {
                if (isLoading || isRecording || isTranscribing) return;
                void sendToCoach(
                  messages,
                  voiceToSpeech || mode === "voice",
                  "daily",
                  false
                );
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs sm:text-sm font-semibold text-[#3B82F6] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 disabled:opacity-50 inline-flex items-center gap-2 transition-colors cursor-pointer"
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

        {isLoading && streamingReply && (
          <div className="flex items-end gap-2 sm:gap-3 min-w-0 justify-start">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] dark:text-blue-400 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="max-w-[88%] sm:max-w-[74%] rounded-2xl px-3.5 sm:px-4.5 py-3 sm:py-3.5 text-sm sm:text-base leading-relaxed whitespace-pre-wrap break-words min-w-0 bg-white dark:bg-[#182235] border border-blue-200/80 dark:border-blue-800/50 text-slate-800 dark:text-slate-100 shadow-[0_4px_16px_rgba(59,130,246,0.06)]">
              <p dir="auto" className="text-start">
                {sanitizeCoachOutput(streamingReply)}
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-4 ms-1 align-middle rounded-full bg-[#3B82F6]/70 animate-pulse"
                />
              </p>
            </div>
          </div>
        )}

        {isLoading && !streamingReply && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#182235] border border-blue-200/80 dark:border-blue-800/50 px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
              {t.coach.thinking}
            </div>
          </div>
        )}

        {isOfflineMode && (
          <div className="flex justify-start ps-9 sm:ps-11">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <WifiOff className="w-3 h-3 shrink-0" />
              <span>{t.coach.offlinePill}</span>
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="flex justify-start ps-9 sm:ps-11">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span>{errorMsg}</span>
            </span>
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
          {(lang === "ar"
            ? [
                "اديني خطة سريعة لـ 5 دقايق",
                "فكّرني بدافعي الأساسي",
                "ليه الرغبة بتزيد بالليل؟",
              ]
            : [t.coach.quick1, t.coach.quick2, t.coach.quick3]
          ).map((q) => (
            <button
              key={q}
              type="button"
              disabled={isLoading || isRecording || isTranscribing}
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
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isRecording && liveTranscript
                  ? liveTranscript
                  : t.coach.inputPlaceholder
              }
              disabled={isLoading || isTranscribing}
              className="min-w-0 flex-1 h-12 px-3 sm:px-4 rounded-2xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-[#3B82F6]"
            />

            <button
              type="submit"
              disabled={isLoading || isTranscribing || !input.trim()}
              className="min-h-[48px] px-3.5 sm:px-5 rounded-2xl bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{t.coach.send}</span>
            </button>
          </form>
        )}
      </div>

      {/* Coach Customization Modal / Drawer */}
      {customizerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="coach-customizer-title"
          data-testid="coach-customizer-modal"
          onClick={closeCustomizer}
        >
          <form
            onSubmit={handleSaveCustomizer}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h2
                  id="coach-customizer-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  {t.coach.customizerTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.coach.customizerSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={closeCustomizer}
                aria-label={t.coach.confirmClearCancel}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="ma3ak-scrollbar flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div>
                <label
                  htmlFor="coach-name-input"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2"
                >
                  {t.coach.coachNameLabel}
                </label>
                <input
                  id="coach-name-input"
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={t.coach.coachNamePlaceholder}
                  className="w-full h-11 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>

              <div>
                <div className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
                  {t.coach.personaLabel}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PERSONA_ORDER.map((personaId) => {
                    const info = t.coach.personas[personaId];
                    const selected = draftPersona === personaId;
                    return (
                      <button
                        key={personaId}
                        type="button"
                        onClick={() => setDraftPersona(personaId)}
                        aria-pressed={selected}
                        className={`p-3.5 rounded-2xl border text-start transition-all cursor-pointer ${
                          personaId === "funny_best_friend" ? "sm:col-span-2" : ""
                        } ${
                          selected
                            ? "border-[#14B8A6] bg-teal-50/75 dark:bg-teal-950/35 shadow-xs"
                            : "border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/45 hover:border-slate-300 dark:hover:border-slate-600"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {info.name}
                          </span>
                          <span className="text-[11px] font-semibold text-[#14B8A6]">
                            {info.tagline}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {info.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {t.coach.voiceSectionLabel}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t.coach.voiceSectionHint}
                  </div>
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  data-testid="coach-voice-selector"
                >
                  {COACH_VOICES.map((voice) => {
                    const selected = draftVoiceId === voice.id;
                    const isPreviewing = previewingVoiceId === voice.id;
                    const voiceTitle =
                      lang === "ar" ? voice.nameAr : voice.nameEn;
                    const genderLabel =
                      voice.gender === "male"
                        ? t.coach.voiceMaleLabel
                        : t.coach.voiceFemaleLabel;
                    const vibeLabel =
                      lang === "ar" ? voice.vibeAr : voice.vibeEn;
                    const voiceDesc =
                      lang === "ar" ? voice.descriptionAr : voice.descriptionEn;

                    return (
                      <div
                        key={voice.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        data-testid={`voice-card-${voice.id}`}
                        onClick={() => handleSelectVoiceCard(voice.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelectVoiceCard(voice.id);
                          }
                        }}
                        className={`p-3.5 rounded-2xl border text-start transition-all cursor-pointer flex flex-col justify-between gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                          selected
                            ? "border-[#14B8A6] bg-teal-50/75 dark:bg-teal-950/35 shadow-xs"
                            : "border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/45 hover:border-slate-300 dark:hover:border-slate-600"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                                {voiceTitle}
                              </span>
                              {selected && (
                                <Check className="w-4 h-4 text-[#14B8A6] shrink-0" />
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              <span>{genderLabel}</span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-[#0D9488] dark:text-[#2DD4BF] font-semibold">
                                {vibeLabel}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            data-testid={`voice-preview-${voice.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handlePreviewVoice(voice.id);
                            }}
                            className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                              isPreviewing
                                ? "bg-teal-500 border-teal-500 text-white"
                                : "bg-white dark:bg-[#182235] border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-[#14B8A6] hover:text-[#14B8A6]"
                            }`}
                          >
                            {isPreviewing ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                <span>{t.coach.voicePreviewPlayingBtn}</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>{t.coach.voicePreviewBtn}</span>
                              </>
                            )}
                          </button>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {voiceDesc}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>


              <div>
                <label
                  htmlFor="coach-custom-note-input"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2"
                >
                  {t.coach.customNoteLabel}
                </label>
                <textarea
                  id="coach-custom-note-input"
                  rows={3}
                  value={draftCustomNote}
                  onChange={(e) => setDraftCustomNote(e.target.value)}
                  placeholder={t.coach.customNotePlaceholder}
                  className="w-full px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={closeCustomizer}
                className="min-h-[44px] px-5 rounded-2xl text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t.coach.confirmClearCancel}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-6 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-sm font-semibold cursor-pointer"
              >
                {t.coach.saveCustomizerBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
