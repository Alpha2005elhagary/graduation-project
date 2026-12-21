import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AIInsight,
  BedtimeSettings,
  ChatMessage,
  CheckInOutcome,
  CoachMemoryCategory,
  CoachMemoryImportance,
  CoachProfile,
  CoachToolAction,
  CoachVoiceId,
  DailyReflection,
  FocusSessionRecord,
  Habit,
  HabitCategory,
  HabitProofRecord,
  HabitType,
  Language,
  NotificationSettings,
  PendingHabitProposal,
  ScreenId,
  SmartNotification,
  SubTaskItem,
  TaskItem,
  ThemeMode,
  TrophyId,
  UserGenderPreference,
} from "./types";
import {
  CoachTimeOfDay,
  CoachToolName,
  ToolExecutionResult,
  clearCoachRagMemories,
  clearShortTermSummary,
  generateProactiveFriendCheckIn,
  getGroqApiKey,
  isQuitHabitTitle,
  readCoachMemoryFacts,
  safeStorage,
  saveCoachMemoryFacts,
  saveCoachProfileVoiceSnapshot,
  saveCoachRagMemory,
  setStoredCoachVoiceId,
  translateHabitTitle,
} from "./services/aiService";
import {
  findBestNamedItemMatch,
  sanitizeHabitDisplayTitle,
} from "./utils/arabicTextModel";
import {
  SavedDuplicatePair,
  cleanHabitDisplayName,
  doesHabitNeedBilingualTranslation,
  doesTaskNeedBilingualTranslation,
  findSavedDuplicatePairs,
  findSemanticDuplicate,
  findSemanticDuplicateWithJudge,
  isIncompleteHabitTitle,
  mergeHabitWithBilingualNames,
  parseHabitConcept,
  reconcileInconsistentHabitNames,
  resolveHabitBilingualNamesSync,
  resolveHabitBilingualNamesWithRetry,
} from "./utils/habitDuplicateModel";
import { applyMessageDelete, applyUserMessageEdit } from "./utils/coachPrompt";
import { fetchState, fetchStateResult, scheduleStateSave, flushStateSave } from "./services/stateService";
import {
  consumeOAuthRedirect,
  getAccessToken,
  refreshAccessToken,
  setAccessToken,
  signOutSupabase,
} from "./supabaseAuth";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { AuthScreen } from "./components/AuthScreen";
import { ProfilingScreen } from "./components/ProfilingScreen";
import { SidebarLayout } from "./components/SidebarLayout";
import { DashboardScreen } from "./components/DashboardScreen";
import { HabitsScreen } from "./components/HabitsScreen";
import { TasksFocusScreen } from "./components/TasksFocusScreen";
import { AICoachScreen } from "./components/AICoachScreen";
import { ProfileScreen } from "./components/ProfileScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { ScreenErrorBoundary } from "./components/ScreenErrorBoundary";
import {
  NotificationCenterModal,
  SmartReminderToast,
} from "./components/NotificationCenter";
import {
  INITIAL_NOTIFICATION_SETTINGS,
  buildSmartNotification,
  createDefaultReminderForHabit,
  dispatchBrowserNotification,
  ensureHabitReminders,
  inferPeakPeriodFromTime,
  playGentleChime,
} from "./utils/notifications";
import { ConfettiBurst } from "./components/ConfettiBurst";
import { FirstTimeGuideModal } from "./components/FirstTimeGuideModal";
import { computeHabitMilestones } from "./components/HabitMilestones";
import {
  createInitialReflections,
  scoreReflectionLocally,
  toReflectionDateKey,
} from "./utils/reflectionSentiment";
import { evaluateTrophies } from "./utils/trophies";
import { INITIAL_BEDTIME_SETTINGS, isBedtimeModeActive } from "./utils/bedtime";
import {
  ConfirmDialog,
  ConfirmDialogRequest,
  ConfirmRequestOptions,
  ConfirmTaskTimeValues,
} from "./components/ConfirmDialog";
import {
  applyHabitRename,
  buildCoachConfirmCopy,
  isSameHabitTitleAfterNormalization,
  resolveCoachBilingualNames,
  resolvePopupDisplayName,
} from "./utils/coachConfirm";
import {
  applyTaskRename,
  clampTaskDurationMinutes,
  DEFAULT_TASK_DURATION_MINUTES,
  formatTaskTimeLabelForConfirm,
  normalizeTaskScheduledTime,
} from "./utils/taskTime";

const USER_DECLINED_TOOL_MESSAGE =
  "The user declined. Do not retry and do not insist. Acknowledge in one short sentence.";

const STORAGE_KEY = "ma3ak_app_state_v1";
const GUIDE_SEEN_KEY = "ma3ak_feature_guide_seen_v1";

// Remove legacy offline accounts that stored passwords in the browser.
try {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem("ma3ak_local_accounts_v1");
  }
} catch {
  // Ignore storage errors.
}

const INITIAL_HABITS: Habit[] = [
  {
    id: "smoking",
    nameAr: "التدخين",
    nameEn: "Smoking",
    type: "quit",
    category: "health",
    streakDays: 5,
    goalDays: 30,
    unitAr: "أيام",
    unitEn: "days",
    motivationWhy: "لأتنفس بحرية وأستعيد صحتي وطاقتي لعائلتي",
    checkIns: [
      {
        id: "ci-1",
        outcome: "overcame",
        mood: 6,
        craving: 7,
        note: "رغبة بعد القهوة مساءً وتم تجاوزها",
        timestamp: "اليوم · 08:30 م",
      },
    ],
  },
  {
    id: "exercise",
    nameAr: "الرياضة",
    nameEn: "Exercise",
    type: "build",
    category: "health",
    streakDays: 12,
    goalDays: 21,
    unitAr: "يوم",
    unitEn: "days",
    motivationWhy: "لأشعر بالنشاط وصفاء الذهن كل صباح",
    checkIns: [
      {
        id: "ci-2",
        outcome: "succeeded",
        mood: 8,
        craving: 2,
        timestamp: "اليوم · 07:15 ص",
      },
    ],
  },
  {
    id: "reading",
    nameAr: "القراءة قبل النوم",
    nameEn: "Evening Reading",
    type: "build",
    category: "mind",
    streakDays: 7,
    goalDays: 30,
    unitAr: "أيام",
    unitEn: "days",
    checkIns: [],
  },
  {
    id: "sugar",
    nameAr: "تجنب السكر المضاف",
    nameEn: "No Added Sugar",
    type: "quit",
    category: "health",
    streakDays: 4,
    goalDays: 14,
    unitAr: "أيام",
    unitEn: "days",
    checkIns: [],
  },
];

const INITIAL_TASKS: TaskItem[] = [
  {
    id: "t-1",
    titleAr: "إنهاء عرض التقرير الأسبوعي",
    titleEn: "Finish weekly progress report",
    durationMinutes: 25,
    completed: false,
    category: "work",
    subTasks: [
      {
        id: "st-1",
        title: "مراجعة أرقام الالتزام الأسبوعي",
        completed: true,
      },
      {
        id: "st-2",
        title: "تنسيق شريحة النتائج الرئيسية",
        completed: false,
      },
    ],
  },
  {
    id: "t-2",
    titleAr: "مشي سريع 20 دقيقة بعد العمل",
    titleEn: "20-minute brisk walk after work",
    durationMinutes: 20,
    completed: false,
    category: "health",
  },
  {
    id: "t-3",
    titleAr: "تجهيز كوب شاي أعشاب بدل القهوة المسائية",
    titleEn: "Prepare herbal tea instead of evening coffee",
    durationMinutes: 10,
    completed: true,
    category: "mind",
  },
  {
    id: "t-4",
    titleAr: "مراجعة أهداف الأسبوع القادم",
    titleEn: "Review next week's habit goals",
    durationMinutes: 15,
    completed: false,
    category: "work",
  },
];

const INITIAL_INSIGHT: AIInsight = {
  riskPercent: 78,
  headlineAr: "خطر الانتكاس مرتفع الليلة (78%)",
  headlineEn: "High relapse risk tonight (78%)",
  recommendationAr:
    "ساعات المساء غالباً ما ترتبط بالرغبة في التدخين بعد ضغط اليوم. خصص 3 دقائق لتمرين التنفس الآن لتخفيف التوتر.",
  recommendationEn:
    "Evening hours often trigger smoking cravings after a busy day. Take 3 minutes for a calming breathing reset now.",
};

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "m-1",
    role: "assistant",
    content: "إزاي أقدر أساعدك النهاردة؟",
    timestamp: "09:12 م",
  },
  {
    id: "m-2",
    role: "user",
    content: "حاسس إني عايز أدخن",
    timestamp: "09:13 م",
  },
];

function createInitialHabitProofs(habits: Habit[]): HabitProofRecord[] {
  return habits.map((h) => ({
    habitId: h.id,
    selected: false,
    status: "pending",
  }));
}

function normalizeHabitProofs(
  habits: Habit[],
  existing: HabitProofRecord[] | undefined
): HabitProofRecord[] {
  const map = new Map<string, HabitProofRecord>();
  for (const rec of existing ?? []) {
    map.set(rec.habitId, rec);
  }
  return habits.map(
    (h) =>
      map.get(h.id) ?? {
        habitId: h.id,
        selected: false,
        status: "pending",
      }
  );
}

const VALID_COACH_VOICE_IDS: CoachVoiceId[] = [
  "Puck",
  "Fenrir",
  "Charon",
  "Aoede",
  "Kore",
  "Zephyr",
];

const DEFAULT_COACH_PROFILE: CoachProfile = {
  name: "أطلس",
  persona: "funny_best_friend",
  voiceId: "Puck",
  customNote: "",
  onboardingCompleted: false,
  onboardingStep: 0,
};

interface PersistedState {
  screen: ScreenId;
  lang: Language;
  theme: ThemeMode;
  userFirstName: string;
  userLastName: string;
  userName: string;
  userGender?: UserGenderPreference;
  userEmail: string;
  userAvatar?: string | null;
  initialGoalNote: string;
  userProfileText: string;
  coachProfile: CoachProfile;
  learnedFacts: string[];
  habits: Habit[];
  tasks: TaskItem[];
  habitProofs: HabitProofRecord[];
  insight: AIInsight;
  messages: ChatMessage[];
  notificationSettings: NotificationSettings;
  bedtimeSettings: BedtimeSettings;
  notifications: SmartNotification[];
  triggeredKeys: string[];
  snoozedUntil: Record<string, number>;
  joinedChallengeIds: string[];
  reflections: DailyReflection[];
  focusHistory: FocusSessionRecord[];
}

function splitFullName(full: string): { first: string; last: string } {
  const cleaned = full.trim();
  if (!cleaned) return { first: "عمر", last: "" };
  const idx = cleaned.indexOf(" ");
  if (idx === -1) return { first: cleaned, last: "" };
  return {
    first: cleaned.slice(0, idx).trim(),
    last: cleaned.slice(idx + 1).trim(),
  };
}

function createInitialFocusHistory(): FocusSessionRecord[] {
  const daysAgoKey = (n: number) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  };
  return [
    { dateKey: daysAgoKey(6), minutes: 25, sessions: 1 },
    { dateKey: daysAgoKey(5), minutes: 50, sessions: 2 },
    { dateKey: daysAgoKey(4), minutes: 25, sessions: 1 },
    { dateKey: daysAgoKey(3), minutes: 50, sessions: 2 },
    { dateKey: daysAgoKey(2), minutes: 75, sessions: 3 },
    { dateKey: daysAgoKey(1), minutes: 75, sessions: 3 },
    { dateKey: daysAgoKey(0), minutes: 25, sessions: 1 },
  ];
}

const PURE_ARABIC_TEXT_RE = /[\u0600-\u06FF]/;
const PURE_LATIN_TEXT_RE = /[a-zA-Z]/;

function detectUntranslatedTargetLang(text: string): Language | null {
  const hasAr = PURE_ARABIC_TEXT_RE.test(text);
  const hasEn = PURE_LATIN_TEXT_RE.test(text);
  if (hasAr && !hasEn) return "en";
  if (hasEn && !hasAr) return "ar";
  return null;
}

function hydrateBilingualHabit(h: Habit): Habit {
  const baseHabit: Habit = {
    ...h,
    category: h.category ?? (h.id === "reading" ? "mind" : "health"),
    archived: Boolean(h.archived),
    archivedAt: h.archived ? h.archivedAt : undefined,
  };
  return reconcileInconsistentHabitNames(baseHabit).habit;
}

function loadInitialState(): PersistedState {
  const parsed = safeStorage.getJSON<Partial<PersistedState> | null>(
    STORAGE_KEY,
    null
  );
  if (parsed && typeof parsed === "object") {
      const loadedHabits = (parsed.habits ?? []).map(hydrateBilingualHabit);
      const loadedTasks = (parsed.tasks ?? []).map((t) => ({
        ...t,
        subTasks: Array.isArray(t.subTasks) ? t.subTasks : [],
      }));
      const loadedNotifSettings = parsed.notificationSettings
        ? {
            ...INITIAL_NOTIFICATION_SETTINGS,
            ...parsed.notificationSettings,
            reminders: ensureHabitReminders(
              loadedHabits,
              parsed.notificationSettings.reminders ?? INITIAL_NOTIFICATION_SETTINGS.reminders
            ),
          }
        : {
            ...INITIAL_NOTIFICATION_SETTINGS,
            reminders: ensureHabitReminders(
              loadedHabits,
              INITIAL_NOTIFICATION_SETTINGS.reminders
            ),
          };
      const legacyName = (parsed.userName ?? "عمر").trim();
      const split = splitFullName(legacyName);
      const userFirstName =
        typeof parsed.userFirstName === "string" && parsed.userFirstName.trim()
          ? parsed.userFirstName.trim()
          : split.first;
      const userLastName =
        typeof parsed.userLastName === "string"
          ? parsed.userLastName.trim()
          : typeof parsed.userFirstName === "string"
          ? ""
          : split.last;
      const computedFullName =
        [userFirstName, userLastName].filter(Boolean).join(" ") || "عمر";

      let storedProfileOverride: Partial<CoachProfile> | null = null;
      try {
        const rawCoach = safeStorage.getString("ma3ak_coach_profile");
        if (rawCoach) {
          storedProfileOverride = JSON.parse(rawCoach) as Partial<CoachProfile>;
        }
      } catch {
        storedProfileOverride = null;
      }

      const rawVoiceId =
        parsed.coachProfile?.voiceId ?? storedProfileOverride?.voiceId;
      const normalizedVoiceId: CoachVoiceId =
        rawVoiceId && VALID_COACH_VOICE_IDS.includes(rawVoiceId)
          ? rawVoiceId
          : DEFAULT_COACH_PROFILE.voiceId;

      const loadedCoachProfile: CoachProfile = {
        ...DEFAULT_COACH_PROFILE,
        ...(parsed.coachProfile ?? {}),
        voiceId: normalizedVoiceId,
      };
      const loadedLearnedFacts = Array.isArray(parsed.learnedFacts)
        ? parsed.learnedFacts
            .filter((f): f is string => typeof f === "string")
            .slice(-12)
        : readCoachMemoryFacts();

      return {
        screen: parsed.screen ?? ScreenId.WELCOME,
        lang: parsed.lang ?? "ar",
        theme: parsed.theme ?? "light",
        userFirstName,
        userLastName,
        userName: computedFullName,
        userGender: parsed.userGender ?? "auto",
        userEmail: parsed.userEmail ?? "omar@ma3ak.app",
        userAvatar: parsed.userAvatar ?? null,
        initialGoalNote: parsed.initialGoalNote ?? "",
        userProfileText: parsed.userProfileText ?? "",
        coachProfile: loadedCoachProfile,
        learnedFacts: loadedLearnedFacts,
        habits: loadedHabits,
        tasks: loadedTasks,
        habitProofs: normalizeHabitProofs(loadedHabits, parsed.habitProofs),
        insight: parsed.insight ?? { riskPercent: 0, headlineAr: "", headlineEn: "", recommendationAr: "", recommendationEn: "" },
        messages: parsed.messages ?? [],
        notificationSettings: loadedNotifSettings,
        bedtimeSettings: {
          ...INITIAL_BEDTIME_SETTINGS,
          ...(parsed.bedtimeSettings ?? {}),
        },
        notifications: parsed.notifications ?? [],
        triggeredKeys: parsed.triggeredKeys ?? [],
        snoozedUntil: parsed.snoozedUntil ?? {},
        joinedChallengeIds: parsed.joinedChallengeIds ?? [],
        reflections: parsed.reflections ?? [],
        focusHistory: parsed.focusHistory ?? [],
      };
  }
  return {
    screen: ScreenId.WELCOME,
    lang: "ar",
    theme: "light",
    userFirstName: "عمر",
    userLastName: "",
    userName: "عمر",
    userGender: "auto",
    userEmail: "omar@ma3ak.app",
    userAvatar: null,
    initialGoalNote: "",
    userProfileText: "",
    coachProfile: DEFAULT_COACH_PROFILE,
    learnedFacts: [],
            habits: [],
            tasks: [],
            habitProofs: [],
            insight: { riskPercent: 0, headlineAr: "", headlineEn: "", recommendationAr: "", recommendationEn: "" },
            messages: [],
    notificationSettings: INITIAL_NOTIFICATION_SETTINGS,
    bedtimeSettings: INITIAL_BEDTIME_SETTINGS,
    notifications: [],
    triggeredKeys: [],
    snoozedUntil: {},
            joinedChallengeIds: [],
            reflections: [],
            focusHistory: [],
  };
}

export default function App() {
  const [initial] = useState<PersistedState>(() => loadInitialState());

  const [screen, setScreen] = useState<ScreenId>(initial.screen);
  const [lang, setLang] = useState<Language>(initial.lang);
  const [theme, setTheme] = useState<ThemeMode>(initial.theme);
  const [userFirstName, setUserFirstName] = useState<string>(initial.userFirstName);
  const [userLastName, setUserLastName] = useState<string>(initial.userLastName);
  const userName = [userFirstName.trim(), userLastName.trim()].filter(Boolean).join(" ") || "عمر";
  const [userGender, setUserGender] = useState<UserGenderPreference>(
    initial.userGender ?? "auto"
  );
  const [userEmail, setUserEmail] = useState<string>(initial.userEmail);
  const [userAvatar, setUserAvatar] = useState<string | null>(
    initial.userAvatar ?? null
  );
  const [initialGoalNote, setInitialGoalNote] = useState<string>(
    initial.initialGoalNote
  );
  const [userProfileText, setUserProfileText] = useState<string>(initial.userProfileText);
  const [coachProfile, setCoachProfile] = useState<CoachProfile>(
    initial.coachProfile
  );
  const [learnedFacts, setLearnedFacts] = useState<string[]>(
    initial.learnedFacts
  );
  const [habits, setHabits] = useState<Habit[]>(initial.habits);
  const [tasks, setTasks] = useState<TaskItem[]>(initial.tasks);
  const [habitProofs, setHabitProofs] = useState<HabitProofRecord[]>(
    initial.habitProofs
  );
  const [insight, setInsight] = useState<AIInsight>(initial.insight);
  const [messages, setMessages] = useState<ChatMessage[]>(initial.messages);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    initial.notificationSettings
  );
  const [bedtimeSettings, setBedtimeSettings] = useState<BedtimeSettings>(
    initial.bedtimeSettings
  );
  const [bedtimeNow, setBedtimeNow] = useState<Date>(() => new Date());
  const [notifications, setNotifications] = useState<SmartNotification[]>(
    initial.notifications
  );
  const [triggeredKeys, setTriggeredKeys] = useState<string[]>(initial.triggeredKeys);
  const [snoozedUntil, setSnoozedUntil] = useState<Record<string, number>>(
    initial.snoozedUntil
  );
  const [joinedChallengeIds, setJoinedChallengeIds] = useState<string[]>(
    initial.joinedChallengeIds
  );
  const [reflections, setReflections] = useState<DailyReflection[]>(
    initial.reflections
  );
  const [focusHistory, setFocusHistory] = useState<FocusSessionRecord[]>(
    initial.focusHistory
  );
  const [activeToast, setActiveToast] = useState<SmartNotification | null>(null);
  const [notifCenterOpen, setNotifCenterOpen] = useState(false);
  const [preselectedHabitId, setPreselectedHabitId] = useState<string | null>(null);
  const [celebrationEvent, setCelebrationEvent] = useState<{
    habitId: string;
    percent: number;
    key: number;
  } | null>(null);
  const [newlyUnlockedTrophyId, setNewlyUnlockedTrophyId] = useState<TrophyId | null>(null);
  const [trophyConfettiKey, setTrophyConfettiKey] = useState(0);
  const knownUnlockedTrophiesRef = useRef<Set<TrophyId>>(
    new Set(
      evaluateTrophies(initial.habits)
        .filter((tr) => tr.unlocked)
        .map((tr) => tr.id)
    )
  );
  const [isRefreshingInsight, setIsRefreshingInsight] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [recoveryNonce, setRecoveryNonce] = useState(0);
  const [remoteReady, setRemoteReady] = useState<boolean>(() => !getAccessToken());
  const [themeCrossFade, setThemeCrossFade] = useState<{
    key: number;
    fromTheme: ThemeMode;
  } | null>(null);
  const themeTransitionTimerRef = useRef<number | null>(null);
  const themeOverlayTimerRef = useRef<number | null>(null);
  // Guards the web->backend sync against the write-back loop that fires when
  // applyRemoteState pushes backend data into local state.
  const isApplyingRemoteRef = useRef<boolean>(false);
  // Backend saves wait until the signed-in account's remote state has loaded,
  // so one account can never push its data into another account.
  const remoteHydratedRef = useRef<boolean>(false);
  // Debounces backend saves so a burst of edits costs one PUT, not many.
  const saveTimerRef = useRef<number | null>(null);
  const latestPayloadRef = useRef<Record<string, unknown> | null>(null);

  // Apply a remote (backend) persisted state onto the local React state.
  const applyRemoteState = useCallback((remote: Record<string, unknown>) => {
    isApplyingRemoteRef.current = true;
    remoteHydratedRef.current = true;
    try {
      if (typeof remote.lang === "string") setLang(remote.lang as Language);
      if (typeof remote.theme === "string") setTheme(remote.theme as ThemeMode);
      if (typeof remote.userFirstName === "string") setUserFirstName(remote.userFirstName as string);
      if (typeof remote.userLastName === "string") setUserLastName(remote.userLastName as string);
      // userName is derived from userFirstName/userLastName; no setter.
      if (typeof remote.userGender === "string") setUserGender(remote.userGender as UserGenderPreference);
      if (typeof remote.userEmail === "string") setUserEmail(remote.userEmail as string);
      if (remote.userAvatar === null || typeof remote.userAvatar === "string")
        setUserAvatar(remote.userAvatar as string | null);
      if (typeof remote.initialGoalNote === "string") setInitialGoalNote(remote.initialGoalNote as string);
      if (typeof remote.userProfileText === "string") setUserProfileText(remote.userProfileText as string);
      if (typeof remote.coachProfileJson === "string") {
        try {
          setCoachProfile(JSON.parse(remote.coachProfileJson as string) as CoachProfile);
        } catch {
          // keep local profile
        }
      } else if (remote.coachProfile && typeof remote.coachProfile === "object") {
        setCoachProfile(remote.coachProfile as CoachProfile);
      }
      if (typeof remote.learnedFactsJson === "string") {
        try {
          const parsed = JSON.parse(remote.learnedFactsJson as string);
          if (Array.isArray(parsed)) setLearnedFacts(parsed as string[]);
        } catch {
          // keep local facts
        }
      } else if (Array.isArray(remote.learnedFacts)) {
        setLearnedFacts(remote.learnedFacts as string[]);
      }
      // Guide seen state from backend
      if (remote.guideSeen === true) {
        safeStorage.setString(GUIDE_SEEN_KEY, "true");
      }
      if (Array.isArray(remote.habits)) setHabits(remote.habits as Habit[]);
      if (Array.isArray(remote.tasks)) setTasks(remote.tasks as TaskItem[]);
      if (Array.isArray(remote.habitProofs)) setHabitProofs(remote.habitProofs as HabitProofRecord[]);
      if (remote.insight && typeof remote.insight === "object") setInsight(remote.insight as AIInsight);
      if (Array.isArray(remote.messages)) setMessages(remote.messages as ChatMessage[]);
      if (remote.notificationSettings && typeof remote.notificationSettings === "object")
        setNotificationSettings(remote.notificationSettings as NotificationSettings);
      if (remote.bedtimeSettings && typeof remote.bedtimeSettings === "object")
        setBedtimeSettings(remote.bedtimeSettings as BedtimeSettings);
      if (Array.isArray(remote.notifications)) setNotifications(remote.notifications as SmartNotification[]);
      if (Array.isArray(remote.triggeredKeys)) setTriggeredKeys(remote.triggeredKeys as string[]);
      if (remote.snoozedUntil && typeof remote.snoozedUntil === "object")
        setSnoozedUntil(remote.snoozedUntil as Record<string, number>);
      if (Array.isArray(remote.joinedChallengeIds)) setJoinedChallengeIds(remote.joinedChallengeIds as string[]);
      if (Array.isArray(remote.reflections)) setReflections(remote.reflections as DailyReflection[]);
      if (Array.isArray(remote.focusHistory)) setFocusHistory(remote.focusHistory as FocusSessionRecord[]);
    } catch {
      // Ignore malformed remote state; local cache stays.
    } finally {
      isApplyingRemoteRef.current = false;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
      }
      if (themeOverlayTimerRef.current !== null) {
        window.clearTimeout(themeOverlayTimerRef.current);
      }
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // Consume OAuth redirect (if any) and pull the latest state from the backend
  // so the web app shares one data store with mobile.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const oauth = consumeOAuthRedirect();
        if (oauth?.token) {
          setAccessToken(oauth.token);
          if (oauth.profile) {
            const p = oauth.profile;
            if (p.firstName) setUserFirstName(p.firstName);
            if (p.lastName) setUserLastName(p.lastName);
            if (p.email) setUserEmail(p.email);
            if (p.avatarUrl) setUserAvatar(p.avatarUrl);
            setScreen(ScreenId.PROFILING);
          }
        }
      } catch {
        // ignore
      }
      let token = getAccessToken();
      if (!token) token = await refreshAccessToken();
      if (!token) {
        remoteHydratedRef.current = true;
        setRemoteReady(true);
        return;
      }
      const result = await fetchStateResult();
      if (cancelled) return;
      remoteHydratedRef.current = true;
      if (result.status === 401) {
        // Real auth failure: token invalid/expired and refresh failed.
        await signOutSupabase();
        window.location.reload();
        return;
      }
      if (result.data) {
        applyRemoteState(result.data);
      } else {
        // Clean empty state: do not keep any cached account data.
        setHabits([]);
        setTasks([]);
        setHabitProofs([]);
        setInsight({ riskPercent: 0, headlineAr: "", headlineEn: "", recommendationAr: "", recommendationEn: "" });
        setMessages([]);
        setUserFirstName("");
        setUserLastName("");
        setUserEmail("");
        setUserGender("auto");
        setUserAvatar(null);
        setInitialGoalNote("");
        setUserProfileText("");
        setCoachProfile(DEFAULT_COACH_PROFILE);
        setLearnedFacts([]);
        setNotificationSettings(INITIAL_NOTIFICATION_SETTINGS);
        setBedtimeSettings(INITIAL_BEDTIME_SETTINGS);
        setNotifications([]);
        setTriggeredKeys([]);
        setSnoozedUntil({});
        setJoinedChallengeIds([]);
        setReflections([]);
        setFocusHistory([]);
        setNewlyUnlockedTrophyId(null);
      }
      setRemoteReady(true);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [applyRemoteState]);

  // Send the newest state before the tab is hidden or closed, so a save is not lost.
  useEffect(() => {
    const onHide = () => flushStateSave();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushStateSave();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Show simple first-time user feature guide once upon entering the main app
  useEffect(() => {
    const isOnboarding =
      screen === ScreenId.WELCOME ||
      screen === ScreenId.AUTH ||
      screen === ScreenId.PROFILING;
    if (isOnboarding) return;
    if (safeStorage.getString(GUIDE_SEEN_KEY, "") !== "true") {
      setGuideOpen(true);
    }
  }, [screen]);

  const handleCompleteGuide = useCallback(() => {
    setGuideOpen(false);
    safeStorage.setString(GUIDE_SEEN_KEY, "true");
  }, []);

  const handleReplayGuide = useCallback(() => {
    setGuideOpen(true);
  }, []);

  useEffect(() => {
    const currentUnlocked = evaluateTrophies(habits).filter((tr) => tr.unlocked);
    const newlyEarned = currentUnlocked.filter(
      (tr) => !knownUnlockedTrophiesRef.current.has(tr.id)
    );
    if (newlyEarned.length > 0) {
      for (const tr of newlyEarned) {
        knownUnlockedTrophiesRef.current.add(tr.id);
      }
      setNewlyUnlockedTrophyId(newlyEarned[newlyEarned.length - 1].id);
      setTrophyConfettiKey((prev) => prev + 1);
    }
  }, [habits]);

  const bedtimeActive = isBedtimeModeActive(bedtimeSettings, bedtimeNow);
  const bedtimeWarmActive = bedtimeActive && bedtimeSettings.warmTintEnabled;
  const bedtimeMutingActive = bedtimeActive && bedtimeSettings.muteNonEmergency;

  // Keep Bedtime window clock updated every 15 seconds
  useEffect(() => {
    setBedtimeNow(new Date());
    const id = window.setInterval(() => setBedtimeNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Sync HTML attributes (dir, lang, dark class, bedtime warm class)
  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    if (theme === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
    if (bedtimeWarmActive) {
      html.classList.add("bedtime-warm");
    } else {
      html.classList.remove("bedtime-warm");
    }
  }, [lang, theme, bedtimeWarmActive]);

  // Persist app state
  useEffect(() => {
    const payload: Record<string, unknown> = {
      screen,
      lang,
      theme,
      userFirstName,
      userLastName,
      userName,
      userGender,
      userEmail,
      userAvatar,
      initialGoalNote,
      userProfileText,
      coachProfile,
      learnedFacts,
      habits,
      tasks,
      habitProofs,
      insight,
      messages,
      notificationSettings,
      bedtimeSettings,
      notifications,
      triggeredKeys: triggeredKeys.slice(-50),
      snoozedUntil,
      joinedChallengeIds,
      reflections,
      focusHistory,
      guideSeen: safeStorage.getString(GUIDE_SEEN_KEY, "") === "true",
      coachProfileJson: JSON.stringify(coachProfile),
      learnedFactsJson: JSON.stringify(learnedFacts),
    };
    safeStorage.setJSON(STORAGE_KEY, payload);
    saveCoachProfileVoiceSnapshot(coachProfile);
    // Best-effort sync to the shared backend store (mobile uses the same).
    // coachProfile, userGender and learnedFacts are web-only fields: they are
    // kept in localStorage and are not part of the backend PersistedStateDto,
    // so the backend simply ignores them on PUT and never returns them on GET.
    if (!isApplyingRemoteRef.current && remoteHydratedRef.current && getAccessToken()) {
      // Send only the fields that the backend PersistedStateDto understands,
      // so web and mobile share one identical data shape.
      const backendKeys = new Set([
        'lang', 'theme', 'userFirstName', 'userLastName', 'userName',
        'userGender', 'userEmail', 'userAvatar', 'userProfileText', 'habits',
        'tasks', 'habitProofs', 'insight', 'messages', 'notificationSettings',
        'bedtimeSettings', 'notifications', 'triggeredKeys', 'snoozedUntil',
        'joinedChallengeIds', 'reflections', 'focusHistory', 'guideSeen',
        'coachProfileJson', 'learnedFactsJson',
      ]);
      const backendPayload = Object.fromEntries(
        Object.entries(payload).filter(([key]) => backendKeys.has(key))
      ) as Record<string, unknown>;
      latestPayloadRef.current = backendPayload;
      scheduleStateSave(backendPayload);
    }
  }, [
    screen,
    lang,
    theme,
    userFirstName,
    userLastName,
    userName,
    userGender,
    userEmail,
    userAvatar,
    initialGoalNote,
    userProfileText,
    coachProfile,
    learnedFacts,
    habits,
    tasks,
    habitProofs,
    insight,
    messages,
    notificationSettings,
    bedtimeSettings,
    notifications,
    triggeredKeys,
    snoozedUntil,
    joinedChallengeIds,
    reflections,
    focusHistory,
  ]);

  const fireReminderForHabit = useCallback(
    (habitId: string): boolean => {
      const habit = habits.find((h) => h.id === habitId && !h.archived);
      if (!habit) return false;
      const reminder =
        notificationSettings.reminders.find((r) => r.habitId === habitId) ??
        createDefaultReminderForHabit(habit);

      const notif = buildSmartNotification(habit, reminder, insight, lang);
      const mutedByBedtime = bedtimeMutingActive && !notif.isUrgent;

      if (mutedByBedtime) {
        setNotifications((prev) =>
          [{ ...notif, mutedInBedtime: true, read: true }, ...prev].slice(0, 30)
        );
        return true;
      }

      setNotifications((prev) => [notif, ...prev].slice(0, 30));
      setActiveToast(notif);

      if (notificationSettings.soundEnabled) {
        playGentleChime();
      }
      if (notificationSettings.browserPushEnabled) {
        dispatchBrowserNotification(notif, lang);
      }
      return false;
    },
    [habits, notificationSettings, insight, lang, bedtimeMutingActive]
  );

  const fireReminderForTask = useCallback(
    (task: TaskItem) => {
      if (!task.scheduledTime) return;
      const now = new Date();
      const triggeredAt = now.toLocaleTimeString(
        lang === "ar" ? "ar-EG" : "en-US",
        { hour: "2-digit", minute: "2-digit" }
      );
      const taskNameAr = task.titleAr || task.titleEn;
      const taskNameEn = task.titleEn || task.titleAr;
      const notif: SmartNotification = {
        id: `task-notif-${task.id}-${Date.now()}`,
        habitId: `task:${task.id}`,
        habitNameAr: taskNameAr,
        habitNameEn: taskNameEn,
        habitType: "build",
        peakPeriod: inferPeakPeriodFromTime(task.scheduledTime),
        scheduledTime: task.scheduledTime,
        titleAr: `موعد المهمة: ${taskNameAr}`,
        titleEn: `Task Reminder: ${taskNameEn}`,
        bodyAr: `حان موعد تنفيذ "${taskNameAr}" (${task.durationMinutes} دقيقة).`,
        bodyEn: `It's time for "${taskNameEn}" (${task.durationMinutes} min).`,
        triggeredAt,
        read: false,
      };
      if (bedtimeMutingActive) {
        setNotifications((prev) =>
          [{ ...notif, mutedInBedtime: true, read: true }, ...prev].slice(0, 30)
        );
        return;
      }
      setNotifications((prev) => [notif, ...prev].slice(0, 30));
      setActiveToast(notif);
      if (notificationSettings.soundEnabled) {
        playGentleChime();
      }
      if (notificationSettings.browserPushEnabled) {
        dispatchBrowserNotification(notif, lang);
      }
    },
    [notificationSettings, lang, bedtimeMutingActive]
  );

  // Peak-time, task schedule & snooze reminder scheduler (checks every 10s when signed in)
  useEffect(() => {
    const isOnboarding =
      screen === ScreenId.WELCOME ||
      screen === ScreenId.AUTH ||
      screen === ScreenId.PROFILING;
    if (isOnboarding || !notificationSettings.globalEnabled) return;

    const checkSchedule = () => {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;
      const currentHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      const nowMs = now.getTime();

      for (const reminder of notificationSettings.reminders) {
        if (!reminder.enabled) continue;
        const targetHabit = habits.find((h) => h.id === reminder.habitId);
        if (!targetHabit || targetHabit.archived) continue;

        const snoozeTime = snoozedUntil[reminder.habitId];
        if (snoozeTime && nowMs >= snoozeTime) {
          setSnoozedUntil((prev) => {
            const copy = { ...prev };
            delete copy[reminder.habitId];
            return copy;
          });
          fireReminderForHabit(reminder.habitId);
          return;
        }

        const key = `${reminder.habitId}_${dateStr}_${reminder.time}`;
        if (reminder.time === currentHHMM && !triggeredKeys.includes(key)) {
          setTriggeredKeys((prev) => [...prev.slice(-49), key]);
          fireReminderForHabit(reminder.habitId);
          return;
        }
      }

      for (const task of tasks) {
        if (task.completed || !task.scheduledTime) continue;
        const taskKey = `task_${task.id}_${dateStr}_${task.scheduledTime}`;
        if (
          task.scheduledTime === currentHHMM &&
          !triggeredKeys.includes(taskKey)
        ) {
          setTriggeredKeys((prev) => [...prev.slice(-49), taskKey]);
          fireReminderForTask(task);
          return;
        }
      }
    };

    checkSchedule();
    const intervalId = window.setInterval(checkSchedule, 10000);
    return () => window.clearInterval(intervalId);
  }, [
    screen,
    habits,
    tasks,
    notificationSettings,
    snoozedUntil,
    triggeredKeys,
    fireReminderForHabit,
    fireReminderForTask,
  ]);

  const toggleLang = () => setLang((prev) => (prev === "ar" ? "en" : "ar"));

  const setThemeWithFade = useCallback(
    (nextTheme: ThemeMode) => {
      if (nextTheme === theme) return;
      const html = document.documentElement;
      html.classList.add("theme-transition");
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
      }
      if (themeOverlayTimerRef.current !== null) {
        window.clearTimeout(themeOverlayTimerRef.current);
      }

      setThemeCrossFade({
        key: Date.now() + Math.random(),
        fromTheme: theme,
      });
      setTheme(nextTheme);

      themeTransitionTimerRef.current = window.setTimeout(() => {
        html.classList.remove("theme-transition");
        themeTransitionTimerRef.current = null;
      }, 450);

      themeOverlayTimerRef.current = window.setTimeout(() => {
        setThemeCrossFade(null);
        themeOverlayTimerRef.current = null;
      }, 480);
    },
    [theme]
  );

  const toggleTheme = useCallback(() => {
    setThemeWithFade(theme === "light" ? "dark" : "light");
  }, [theme, setThemeWithFade]);

  const handleToggleBedtimeQuick = useCallback(() => {
    setBedtimeSettings((prev) => {
      const currentlyActive = isBedtimeModeActive(prev, new Date());
      if (currentlyActive) {
        return {
          ...prev,
          manualOverride: prev.manualOverride === "force_on" ? "auto" : "force_off",
        };
      }
      return {
        ...prev,
        manualOverride: "force_on",
      };
    });
  }, []);

  const inFlightTranslationsRef = useRef<Set<string>>(new Set());

  const queueHabitTitleTranslation = useCallback(
    (habitId: string, originalTitle: string, habitType?: HabitType) => {
      const cleanedOriginal = originalTitle.trim();
      if (!cleanedOriginal) return;
      const flightKey = `habit:${habitId}:${cleanedOriginal}`;
      if (inFlightTranslationsRef.current.has(flightKey)) return;
      inFlightTranslationsRef.current.add(flightKey);

      void resolveHabitBilingualNamesWithRetry(cleanedOriginal, {
        type: habitType,
        kind: "habit",
        maxRetries: 3,
        retryDelaysMs: [1500, 4000, 10000],
      })
        .then((resolved) => {
          setHabits((prev) =>
            prev.map((h) => {
              if (h.id !== habitId) return h;
              const matchesOriginal =
                h.nameAr.trim() === cleanedOriginal ||
                h.nameEn.trim() === cleanedOriginal;
              if (!matchesOriginal && !h.translationPending) {
                return h;
              }
              if (resolved.translationPending) {
                return h.translationPending ? h : { ...h, translationPending: true };
              }
              return {
                ...h,
                nameAr: resolved.nameAr || h.nameAr,
                nameEn: resolved.nameEn || h.nameEn,
                translationPending: false,
              };
            })
          );
        })
        .catch(() => {
          // Keep original fallback title safely with translationPending: true
        })
        .finally(() => {
          inFlightTranslationsRef.current.delete(flightKey);
        });
    },
    []
  );

  const queueTaskTitleTranslation = useCallback(
    (taskId: string, originalTitle: string) => {
      const cleanedOriginal = originalTitle.trim();
      if (!cleanedOriginal) return;
      const flightKey = `task:${taskId}:${cleanedOriginal}`;
      if (inFlightTranslationsRef.current.has(flightKey)) return;
      inFlightTranslationsRef.current.add(flightKey);

      void resolveHabitBilingualNamesWithRetry(cleanedOriginal, {
        kind: "task",
        maxRetries: 3,
        retryDelaysMs: [1500, 4000, 10000],
      })
        .then((resolved) => {
          if (resolved.translationPending) {
            return translateHabitTitle(
              cleanedOriginal,
              detectUntranslatedTargetLang(cleanedOriginal) ?? "en",
              "task"
            ).then((fallbackText) => {
              if (!fallbackText) return;
              setTasks((prev) =>
                prev.map((t) => {
                  if (t.id !== taskId) return t;
                  if (
                    t.titleAr.trim() !== cleanedOriginal &&
                    t.titleEn.trim() !== cleanedOriginal &&
                    !t.translationPending
                  ) {
                    return t;
                  }
                  const targetLang = detectUntranslatedTargetLang(cleanedOriginal);
                  return targetLang === "en"
                    ? { ...t, titleEn: fallbackText, translationPending: false }
                    : { ...t, titleAr: fallbackText, translationPending: false };
                })
              );
            });
          }

          setTasks((prev) =>
            prev.map((t) => {
              if (t.id !== taskId) return t;
              if (
                t.titleAr.trim() !== cleanedOriginal &&
                t.titleEn.trim() !== cleanedOriginal &&
                !t.translationPending
              ) {
                return t;
              }
              return {
                ...t,
                titleAr: resolved.nameAr || t.titleAr,
                titleEn: resolved.nameEn || t.titleEn,
                translationPending: false,
              };
            })
          );
        })
        .catch(() => {
          // Keep original fallback title safely if translation fails
        })
        .finally(() => {
          inFlightTranslationsRef.current.delete(flightKey);
        });
    },
    []
  );

  const runBilingualSelfHealing = useCallback(
    (habitList: Habit[], taskList: TaskItem[]) => {
      for (const h of habitList) {
        const reconciled = reconcileInconsistentHabitNames(h);
        if (reconciled.changed && !reconciled.needsAsyncTranslation) {
          setHabits((prev) =>
            prev.map((cur) => (cur.id === h.id ? reconciled.habit : cur))
          );
        }
        if (reconciled.needsAsyncTranslation && reconciled.sourceTitle) {
          queueHabitTitleTranslation(h.id, reconciled.sourceTitle, h.type);
        } else if (doesHabitNeedBilingualTranslation(h)) {
          const source = (h.nameAr || h.nameEn).trim();
          if (source) {
            queueHabitTitleTranslation(h.id, source, h.type);
          }
        }
      }

      for (const t of taskList) {
        if (doesTaskNeedBilingualTranslation(t)) {
          const source = (t.titleAr || t.titleEn).trim();
          if (source) {
            queueTaskTitleTranslation(t.id, source);
          }
        }
      }
    },
    [queueHabitTitleTranslation, queueTaskTitleTranslation]
  );

  const migratedLegacyTitlesRef = useRef(false);
  useEffect(() => {
    if (migratedLegacyTitlesRef.current) return;
    migratedLegacyTitlesRef.current = true;
    runBilingualSelfHealing(habits, tasks);
  }, [habits, tasks, runBilingualSelfHealing]);

  // One-time Step A scan over already-saved habits and tasks (never auto-deletes)
  const [savedDuplicatePairs, setSavedDuplicatePairs] = useState<
    Array<SavedDuplicatePair<Habit | TaskItem>>
  >([]);
  const [savedDupBannerDismissed, setSavedDupBannerDismissed] = useState(false);
  const scannedSavedDuplicatesRef = useRef(false);

  useEffect(() => {
    if (scannedSavedDuplicatesRef.current) return;
    scannedSavedDuplicatesRef.current = true;
    const pairs = findSavedDuplicatePairs(habits, tasks);
    if (pairs.length > 0) {
      setSavedDuplicatePairs(pairs);
    }
  }, [habits, tasks]);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = () => {
      runBilingualSelfHealing(habitsRef.current, tasksRef.current);
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [runBilingualSelfHealing]);

  const handleToggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task))
    );
  };

  const handleAddTask = async (
    title: string,
    opts?: {
      bypassDuplicateCheck?: boolean;
      scheduledTime?: string;
      durationMinutes?: number;
    }
  ): Promise<boolean> => {
    const cleanTitle = cleanHabitDisplayName(title) || title.trim();
    if (!cleanTitle || isIncompleteHabitTitle(cleanTitle, "task")) {
      return false;
    }

    const liveTasks = tasksRef.current;

    if (!opts?.bypassDuplicateCheck) {
      const dup = await findSemanticDuplicateWithJudge(
        cleanTitle,
        liveTasks,
        "task",
        lang
      );
      if (dup.relation === "conflict") {
        return false;
      }
      if (dup.relation === "same" && dup.match) {
        const matchedTask = dup.match;
        const bilingual = await resolveCoachBilingualNames({
          fallbackTitle: cleanTitle,
          kind: "task",
          lang,
          timeoutMs: 4000,
        });
        const identicalAfterNorm = isSameHabitTitleAfterNormalization(
          {
            nameAr: bilingual.nameAr || cleanTitle,
            nameEn: bilingual.nameEn || cleanTitle,
          },
          {
            nameAr: matchedTask.titleAr,
            nameEn: matchedTask.titleEn,
          }
        );
        const oldTitle = await resolvePopupDisplayName({
          nameAr: matchedTask.titleAr,
          nameEn: matchedTask.titleEn,
          lang,
          kind: "task",
          timeoutMs: 4000,
        });
        if (identicalAfterNorm) {
          const existsCopy = buildCoachConfirmCopy({
            kind: "already_exists_task",
            lang,
            name: oldTitle || cleanTitle,
          });
          await requestConfirm({
            kind: "info",
            ...existsCopy,
          });
          return false;
        }

        const newTitle = bilingual.popupName || cleanTitle;
        const copy = buildCoachConfirmCopy({
          kind: "rename_task",
          lang,
          oldName: oldTitle,
          newName: newTitle,
        });
        const confirmed = await requestConfirm({
          kind: "rename_task",
          ...copy,
        });
        if (!confirmed) {
          return false;
        }

        const renamed = applyTaskRename(matchedTask, bilingual);
        setTasks((prev) =>
          prev.map((t) => (t.id === matchedTask.id ? renamed : t))
        );
        if (bilingual.translationPending) {
          queueTaskTitleTranslation(
            matchedTask.id,
            bilingual.nameAr || bilingual.nameEn || cleanTitle
          );
        }
        return true;
      }
    }

    const bilingual = await resolveCoachBilingualNames({
      fallbackTitle: cleanTitle,
      kind: "task",
      lang,
      timeoutMs: 4000,
    });

    // Hard final guard: never allow creating a same-meaning task duplicate regardless of caller flags
    const finalDup = findSemanticDuplicate(
      bilingual.nameAr || bilingual.nameEn || cleanTitle,
      tasksRef.current,
      "task"
    );
    if (finalDup.relation === "same" && finalDup.match) {
      const existingLabel = await resolvePopupDisplayName({
        nameAr: finalDup.match.titleAr,
        nameEn: finalDup.match.titleEn,
        lang,
        kind: "task",
        timeoutMs: 4000,
      });
      const existsCopy = buildCoachConfirmCopy({
        kind: "already_exists_task",
        lang,
        name: existingLabel || cleanTitle,
      });
      await requestConfirm({
        kind: "info",
        ...existsCopy,
      });
      return false;
    }

    const taskId = `t-${Date.now()}`;
    const finalDur = clampTaskDurationMinutes(
      opts?.durationMinutes,
      DEFAULT_TASK_DURATION_MINUTES
    ).minutes;
    const finalTime = normalizeTaskScheduledTime(opts?.scheduledTime);
    const newTask: TaskItem = {
      id: taskId,
      titleAr: bilingual.nameAr,
      titleEn: bilingual.nameEn,
      durationMinutes: finalDur,
      ...(finalTime ? { scheduledTime: finalTime } : {}),
      completed: false,
      category: "work",
      ...(bilingual.translationPending ? { translationPending: true } : {}),
    };

    tasksRef.current = [newTask, ...tasksRef.current];
    setTasks((prev) => {
      if (
        findSemanticDuplicate(
          newTask.titleAr || newTask.titleEn || cleanTitle,
          prev,
          "task"
        ).relation === "same"
      ) {
        return prev;
      }
      return [newTask, ...prev];
    });
    if (bilingual.translationPending) {
      queueTaskTitleTranslation(
        taskId,
        bilingual.nameAr || bilingual.nameEn || cleanTitle
      );
    }
    return true;
  };

  const handleMergeTask = useCallback(
    (keepTaskId: string, suggestedDisplayName: string) => {
      const cleaned =
        cleanHabitDisplayName(suggestedDisplayName) ||
        suggestedDisplayName.trim();
      if (!cleaned) return;
      const resolved = resolveHabitBilingualNamesSync(cleaned, { kind: "task" });
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== keepTaskId) return task;
          const nextAr =
            resolved.matchedCanonical || resolved.fromCache || !task.titleAr
              ? resolved.nameAr || task.titleAr
              : task.titleAr;
          const nextEn =
            resolved.matchedCanonical || resolved.fromCache || !task.titleEn
              ? resolved.nameEn || task.titleEn
              : task.titleEn;
          return {
            ...task,
            titleAr: nextAr,
            titleEn: nextEn,
          };
        })
      );
      if (resolved.translationPending) {
        queueTaskTitleTranslation(keepTaskId, cleaned);
      }
    },
    [queueTaskTitleTranslation]
  );

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setTriggeredKeys((prev) => prev.filter((k) => !k.startsWith(`task_${id}_`)));
    setNotifications((prev) => prev.filter((n) => n.habitId !== `task:${id}`));
  };

  const handleUpdateTaskTime = (
    taskId: string,
    durationMinutes: number,
    scheduledTime?: string
  ) => {
    const clamped = clampTaskDurationMinutes(
      durationMinutes,
      DEFAULT_TASK_DURATION_MINUTES
    );
    const normalizedTime = normalizeTaskScheduledTime(scheduledTime);
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? {
              ...task,
              durationMinutes: clamped.minutes,
              scheduledTime: normalizedTime,
            }
          : task
      )
    );
    // Reschedule task reminder cleanly: allow firing again at the new time and sync pending notifications
    setTriggeredKeys((prev) =>
      prev.filter((k) => !k.startsWith(`task_${taskId}_`))
    );
    setNotifications((prev) =>
      normalizedTime
        ? prev.map((n) =>
            n.habitId === `task:${taskId}`
              ? {
                  ...n,
                  scheduledTime: normalizedTime,
                  peakPeriod: inferPeakPeriodFromTime(normalizedTime),
                }
              : n
          )
        : prev.filter((n) => n.habitId !== `task:${taskId}`)
    );
  };

  const handleAddSubTask = (taskId: string, title: string) => {
    const newSub: SubTaskItem = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      completed: false,
    };
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? { ...task, subTasks: [...(task.subTasks ?? []), newSub] }
          : task
      )
    );
  };

  const handleToggleSubTask = (taskId: string, subTaskId: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? {
              ...task,
              subTasks: (task.subTasks ?? []).map((st) =>
                st.id === subTaskId ? { ...st, completed: !st.completed } : st
              ),
            }
          : task
      )
    );
  };

  const handleDeleteSubTask = (taskId: string, subTaskId: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? {
              ...task,
              subTasks: (task.subTasks ?? []).filter(
                (st) => st.id !== subTaskId
              ),
            }
          : task
      )
    );
  };

  const handleLogHabit = (
    habitId: string,
    outcome: CheckInOutcome,
    mood: number,
    craving: number,
    note: string,
    streakIncrement = 1
  ) => {
    const safeDelta = Math.max(1, Math.round(streakIncrement));
    const targetHabit = habits.find((h) => h.id === habitId);
    if (targetHabit && outcome !== "relapsed") {
      const prevMilestones = computeHabitMilestones(targetHabit);
      const nextMilestones = computeHabitMilestones({
        ...targetHabit,
        streakDays: targetHabit.streakDays + safeDelta,
      });
      const newlyReached = nextMilestones.filter((nextMs, idx) => {
        const prevMs = prevMilestones[idx];
        return nextMs.reached && !prevMs.reached;
      });
      if (newlyReached.length > 0) {
        const topReached = newlyReached[newlyReached.length - 1];
        setCelebrationEvent({
          habitId,
          percent: topReached.percent,
          key: Date.now(),
        });
        setTrophyConfettiKey((prev) => prev + 1);
      }
    }

    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const nextStreak =
          outcome === "relapsed" ? 0 : h.streakDays + safeDelta;
        return {
          ...h,
          streakDays: nextStreak,
          checkIns: [
            {
              id: `ci-${Date.now()}`,
              outcome,
              mood,
              craving,
              note: note || undefined,
              dateKey: (() => {
                const now = new Date();
                return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
                  2,
                  "0"
                )}-${String(now.getDate()).padStart(2, "0")}`;
              })(),
              loggedHour: new Date().getHours(),
              timestamp: new Date().toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-US", {
                hour: "2-digit",
                minute: "2-digit",
              }),
            },
            ...h.checkIns,
          ],
        };
      })
    );

    if (habitId === "smoking") {
      const computedRisk = Math.min(92, Math.max(22, Math.round(craving * 8 + (10 - mood) * 2)));
      setInsight({
        riskPercent: computedRisk,
        headlineAr:
          computedRisk >= 60
            ? `خطر الانتكاس مرتفع الليلة (${computedRisk}%)`
            : `وضعك مستقر الليلة — نسبة الخطر (${computedRisk}%)`,
        headlineEn:
          computedRisk >= 60
            ? `High relapse risk tonight (${computedRisk}%)`
            : `Steady tonight — relapse risk (${computedRisk}%)`,
        recommendationAr:
          outcome === "relapsed"
            ? "لا بأس بالتعثر — المهم العودة فوراً. خذ نفساً عميقاً وتحدث مع المدرب الذكي لتجاوز الشعور بالذنب."
            : craving >= 6
            ? "لاحظنا ارتفاع شدة الرغبة في آخر تسجيل لك. جرّب تمرين التنفس السريع 4-7-8 الآن."
            : "أداء رائع! استمر في روتينك الهادئ وحافظ على شرب الماء طوال المساء.",
        recommendationEn:
          outcome === "relapsed"
            ? "A slip doesn't erase your progress. Take a breath and check in with your AI Coach."
            : craving >= 6
            ? "Your latest craving score is elevated. Try the 4-7-8 breathing reset right now."
            : "Great consistency! Keep your evening calm and hydrated.",
      });
    }
  };

  const handleUndoHabitToday = (habitId: string) => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;

    let nextLatestForSmoking: Habit["checkIns"][number] | undefined;
    let didUndo = false;

    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const targetIndex = h.checkIns.findIndex((ci) => {
          const isToday =
            ci.dateKey === todayKey ||
            (!ci.dateKey &&
              (ci.timestamp.startsWith("اليوم") ||
                ci.timestamp.toLowerCase().startsWith("today")));
          return isToday && ci.outcome !== "relapsed";
        });
        if (targetIndex === -1) return h;
        didUndo = true;
        const nextCheckIns = [
          ...h.checkIns.slice(0, targetIndex),
          ...h.checkIns.slice(targetIndex + 1),
        ];
        if (habitId === "smoking") {
          nextLatestForSmoking = nextCheckIns[0];
        }
        return {
          ...h,
          streakDays: Math.max(0, h.streakDays - 1),
          checkIns: nextCheckIns,
        };
      })
    );

    if (habitId === "smoking" && didUndo) {
      if (nextLatestForSmoking) {
        const computedRisk = Math.min(
          92,
          Math.max(
            22,
            Math.round(
              nextLatestForSmoking.craving * 8 +
                (10 - nextLatestForSmoking.mood) * 2
            )
          )
        );
        setInsight({
          riskPercent: computedRisk,
          headlineAr:
            computedRisk >= 60
              ? `خطر الانتكاس مرتفع الليلة (${computedRisk}%)`
              : `وضعك مستقر الليلة — نسبة الخطر (${computedRisk}%)`,
          headlineEn:
            computedRisk >= 60
              ? `High relapse risk tonight (${computedRisk}%)`
              : `Steady tonight — relapse risk (${computedRisk}%)`,
          recommendationAr:
            nextLatestForSmoking.craving >= 6
              ? "لاحظنا ارتفاع شدة الرغبة في آخر تسجيل لك. جرّب تمرين التنفس السريع 4-7-8 الآن."
              : "أداء رائع! استمر في روتينك الهادئ وحافظ على شرب الماء طوال المساء.",
          recommendationEn:
            nextLatestForSmoking.craving >= 6
              ? "Your latest craving score is elevated. Try the 4-7-8 breathing reset right now."
              : "Great consistency! Keep your evening calm and hydrated.",
        });
      } else {
        setInsight(INITIAL_INSIGHT);
      }
    }
  };

  const handleAddHabit = (
    name: string,
    type: HabitType,
    goalDays: number,
    category: HabitCategory = "health",
    _opts?: { bypassDuplicateCheck?: boolean }
  ): boolean => {
    const cleanTitle = sanitizeHabitDisplayTitle(name) || name.trim();
    if (!cleanTitle || isIncompleteHabitTitle(cleanTitle, "habit")) {
      return false;
    }

    // Hard final guard: NEVER allow creating a same-meaning duplicate habit (even if caller passes bypassDuplicateCheck)
    const liveHabits = habitsRef.current;
    const dupCheck = findSemanticDuplicate(
      { name: cleanTitle, type },
      liveHabits,
      "habit"
    );
    if (dupCheck.relation === "same") {
      return false;
    }

    const bilingual = resolveHabitBilingualNamesSync(cleanTitle, type);
    const finalAr = bilingual.nameAr;
    const finalEn = bilingual.nameEn;
    const checkName = finalAr || finalEn || cleanTitle;
    if (
      checkName !== cleanTitle &&
      findSemanticDuplicate({ name: checkName, type }, liveHabits, "habit")
        .relation === "same"
    ) {
      return false;
    }

    const newHabit: Habit = {
      id: `h-${Date.now()}`,
      nameAr: finalAr || cleanTitle,
      nameEn: finalEn || cleanTitle,
      type,
      category,
      streakDays: 0,
      goalDays,
      unitAr: "أيام",
      unitEn: "days",
      ...(bilingual.translationPending ? { translationPending: true } : {}),
      checkIns: [],
    };
    habitsRef.current = [...liveHabits, newHabit];
    setHabits((prev) => {
      if (
        findSemanticDuplicate({ name: checkName, type }, prev, "habit")
          .relation === "same"
      ) {
        return prev;
      }
      return [...prev, newHabit];
    });
    setHabitProofs((prev) => [
      ...prev,
      { habitId: newHabit.id, selected: false, status: "pending" },
    ]);
    setNotificationSettings((prev) => ({
      ...prev,
      reminders: [...prev.reminders, createDefaultReminderForHabit(newHabit)],
    }));
    if (bilingual.translationPending) {
      queueHabitTitleTranslation(newHabit.id, cleanTitle, type);
    }
    return true;
  };

  const habitsRef = useRef(habits);
  habitsRef.current = habits;

  const handleMergeHabit = useCallback(
    (keepHabitId: string, suggestedDisplayName: string) => {
      const targetHabit = habitsRef.current.find((h) => h.id === keepHabitId);
      const preview = targetHabit
        ? mergeHabitWithBilingualNames(targetHabit, suggestedDisplayName)
        : null;
      const cleanedFallback =
        cleanHabitDisplayName(suggestedDisplayName) || suggestedDisplayName.trim();
      if (!cleanedFallback) return;

      setHabits((prev) =>
        prev.map((h) => {
          if (h.id !== keepHabitId) return h;
          return mergeHabitWithBilingualNames(h, suggestedDisplayName)?.habit ?? h;
        })
      );

      if (preview && preview.resolved.translationPending) {
        queueHabitTitleTranslation(
          keepHabitId,
          preview.cleanedInput,
          targetHabit?.type
        );
      }
    },
    [queueHabitTitleTranslation]
  );

  const handleAwardVisionStreakBonus = useCallback(
    (habitId: string, bonus = 1) => {
      const safeBonus = Math.max(1, Math.round(bonus));
      setHabits((prev) =>
        prev.map((h) =>
          h.id === habitId
            ? { ...h, streakDays: h.streakDays + safeBonus }
            : h
        )
      );
    },
    []
  );

  const handleUpdateHabitMotivation = (habitId: string, why: string) => {
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId ? { ...h, motivationWhy: why || undefined } : h
      )
    );
  };

  const handleArchiveHabit = (habitId: string) => {
    const archivedAt = new Date().toISOString();
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId ? { ...h, archived: true, archivedAt } : h
      )
    );
    setHabitProofs((prev) =>
      prev.map((p) => (p.habitId === habitId ? { ...p, selected: false } : p))
    );
    if (preselectedHabitId === habitId) {
      setPreselectedHabitId(null);
    }
  };

  const handleRestoreHabit = (habitId: string) => {
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId ? { ...h, archived: false, archivedAt: undefined } : h
      )
    );
  };

  const handleDeleteHabit = useCallback((habitId: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== habitId));
    setHabitProofs((prev) => prev.filter((p) => p.habitId !== habitId));
    setNotificationSettings((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.habitId !== habitId),
    }));
    setSnoozedUntil((prev) => {
      if (!(habitId in prev)) return prev;
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
    setPreselectedHabitId((curr) => (curr === habitId ? null : curr));
  }, []);

  const handleToggleHabitProofSelected = (habitId: string) => {
    setHabitProofs((prev) => {
      const exists = prev.some((p) => p.habitId === habitId);
      if (!exists) {
        return [
          ...prev,
          { habitId, selected: true, status: "pending" },
        ];
      }
      return prev.map((p) =>
        p.habitId === habitId ? { ...p, selected: !p.selected } : p
      );
    });
  };

  const handleSelectAllHabitProofs = () => {
    setHabitProofs((prev) => {
      const map = new Map(prev.map((p) => [p.habitId, p]));
      return habits.map((h) => ({
        ...(map.get(h.id) ?? { habitId: h.id, status: "pending" as const }),
        habitId: h.id,
        selected: true,
      }));
    });
  };

  const handleClearHabitProofSelection = () => {
    setHabitProofs((prev) => prev.map((p) => ({ ...p, selected: false })));
  };

  const handleUpdateHabitProof = (
    habitId: string,
    patch: Partial<HabitProofRecord>
  ) => {
    setHabitProofs((prev) => {
      const exists = prev.some((p) => p.habitId === habitId);
      if (!exists) {
        return [
          ...prev,
          { habitId, selected: true, status: "pending", ...patch },
        ];
      }
      return prev.map((p) =>
        p.habitId === habitId ? { ...p, ...patch } : p
      );
    });
  };

  const handleClearChat = () => {
    setMessages([]);
    clearShortTermSummary();
  };

  const handleDeleteMessage = (id: string) => {
    setMessages((prev) => applyMessageDelete(prev, id).updatedMessages);
  };

  const handleEditMessage = (id: string, nextContent: string) => {
    setMessages((prev) => applyUserMessageEdit(prev, id, nextContent).updatedMessages);
  };

  const handleRespondHabitProposal = (
    messageId: string,
    proposal: PendingHabitProposal,
    accepted: boolean
  ) => {
    if (accepted) {
      handleAddHabit(proposal.title, proposal.type, 21, proposal.category);
    }
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  };

  const handleRefreshInsight = async () => {
    if (isRefreshingInsight) return;
    setIsRefreshingInsight(true);
    try {
      const response = await fetch("/api/coach/insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userProfileText,
          habits: habits.map((h) => ({
            name: lang === "ar" ? h.nameAr : h.nameEn,
            type: h.type,
            streakDays: h.streakDays,
            lastMood: h.checkIns[0]?.mood,
            lastCraving: h.checkIns[0]?.craving,
          })),
          lang,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        if (typeof data.riskPercent === "number" && data.headline && data.recommendation) {
          setInsight((prev) => ({
            riskPercent: data.riskPercent,
            headlineAr: lang === "ar" ? data.headline : prev.headlineAr,
            headlineEn: lang === "en" ? data.headline : prev.headlineEn,
            recommendationAr: lang === "ar" ? data.recommendation : prev.recommendationAr,
            recommendationEn: lang === "en" ? data.recommendation : prev.recommendationEn,
          }));
        }
      }
    } catch {
      // Keep existing insight on transient network failure
    } finally {
      setIsRefreshingInsight(false);
    }
  };

  const handleToggleJoinChallenge = (challengeId: string) => {
    setJoinedChallengeIds((prev) =>
      prev.includes(challengeId)
        ? prev.filter((id) => id !== challengeId)
        : [...prev, challengeId]
    );
  };

  const handleSaveReflection = (content: string, bedtimeMood: number) => {
    const todayKey = toReflectionDateKey(new Date());
    const entry: DailyReflection = {
      id: `ref-${Date.now()}`,
      dateKey: todayKey,
      timestamp: new Date().toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      content,
      bedtimeMood,
      sentimentScore: scoreReflectionLocally(content, bedtimeMood),
    };
    setReflections((prev) => [
      entry,
      ...prev.filter((r) => r.dateKey !== todayKey),
    ]);
  };

  const handleDeleteReflection = (id: string) => {
    setReflections((prev) => prev.filter((r) => r.id !== id));
  };

  const handleRecordFocusMinutes = useCallback((minutes: number) => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
    setFocusHistory((prev) => {
      const existing = prev.find((r) => r.dateKey === todayKey);
      if (existing) {
        return prev.map((r) =>
          r.dateKey === todayKey
            ? {
                ...r,
                minutes: r.minutes + minutes,
                sessions: r.sessions + 1,
              }
            : r
        );
      }
      return [...prev, { dateKey: todayKey, minutes, sessions: 1 }];
    });
  }, []);

  const handleResetData = () => {
    setHabits(INITIAL_HABITS);
    setTasks(INITIAL_TASKS);
    setHabitProofs(createInitialHabitProofs(INITIAL_HABITS));
    setInsight(INITIAL_INSIGHT);
    setMessages(INITIAL_MESSAGES);
    setUserFirstName("عمر");
    setUserLastName("");
    setUserGender("auto");
    setUserAvatar(null);
    setInitialGoalNote("");
    setUserProfileText("");
    setCoachProfile(DEFAULT_COACH_PROFILE);
    setLearnedFacts([]);
    setNotificationSettings(INITIAL_NOTIFICATION_SETTINGS);
    setBedtimeSettings(INITIAL_BEDTIME_SETTINGS);
    setNotifications([]);
    setTriggeredKeys([]);
    setSnoozedUntil({});
    setJoinedChallengeIds(["ch-smoke-free"]);
    setReflections(createInitialReflections());
    setFocusHistory(createInitialFocusHistory());
    setNewlyUnlockedTrophyId(null);
    knownUnlockedTrophiesRef.current = new Set(
      evaluateTrophies(INITIAL_HABITS)
        .filter((tr) => tr.unlocked)
        .map((tr) => tr.id)
    );
    setActiveToast(null);
    saveCoachMemoryFacts([]);
    clearCoachRagMemories();
    clearShortTermSummary();
    safeStorage.removeItem(STORAGE_KEY);
  };

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const handleUpdateCoachProfile = useCallback((patch: Partial<CoachProfile>) => {
    setCoachProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  type ConfirmAnswerPayload = {
    confirmed: boolean;
    taskTime?: ConfirmTaskTimeValues;
  };
  type QueuedConfirmEntry = {
    request: ConfirmDialogRequest;
    resolve: (result: ConfirmAnswerPayload) => void;
  };
  const [activeConfirm, setActiveConfirm] = useState<ConfirmDialogRequest | null>(
    null
  );
  const activeConfirmEntryRef = useRef<QueuedConfirmEntry | null>(null);
  const confirmQueueRef = useRef<QueuedConfirmEntry[]>([]);

  const enqueueConfirm = useCallback(
    (options: ConfirmRequestOptions): Promise<ConfirmAnswerPayload> => {
      return new Promise<ConfirmAnswerPayload>((resolve) => {
        const entry: QueuedConfirmEntry = {
          request: {
            ...options,
            id: `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          },
          resolve,
        };
        if (!activeConfirmEntryRef.current) {
          activeConfirmEntryRef.current = entry;
          setActiveConfirm(entry.request);
        } else {
          confirmQueueRef.current.push(entry);
        }
      });
    },
    []
  );

  const requestConfirm = useCallback(
    async (options: ConfirmRequestOptions): Promise<boolean> => {
      const res = await enqueueConfirm(options);
      return res.confirmed;
    },
    [enqueueConfirm]
  );

  const requestTaskCreateConfirm = useCallback(
    (options: ConfirmRequestOptions): Promise<ConfirmAnswerPayload> => {
      return enqueueConfirm(options);
    },
    [enqueueConfirm]
  );

  const handleConfirmAnswer = useCallback(
    (confirmed: boolean, taskTime?: ConfirmTaskTimeValues) => {
      const current = activeConfirmEntryRef.current;
      if (current) {
        activeConfirmEntryRef.current = null;
        current.resolve({ confirmed, taskTime });
      }
      const next = confirmQueueRef.current.shift() ?? null;
      if (next) {
        activeConfirmEntryRef.current = next;
        setActiveConfirm(next.request);
      } else {
        setActiveConfirm(null);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (activeConfirmEntryRef.current) {
        activeConfirmEntryRef.current.resolve({ confirmed: false });
        activeConfirmEntryRef.current = null;
      }
      while (confirmQueueRef.current.length > 0) {
        const pending = confirmQueueRef.current.shift();
        pending?.resolve({ confirmed: false });
      }
    };
  }, []);

  const handleExecuteCoachTool = useCallback(
    async (
      name: CoachToolName,
      args: Record<string, unknown>
    ): Promise<ToolExecutionResult> => {
      const actionId = `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (name === "create_task") {
        const rawTitleAr = String(args.title_ar ?? "").trim();
        const rawTitleEn = String(args.title_en ?? "").trim();
        const legacyTitle = String(args.title ?? "").trim();
        const primaryTitle =
          (lang === "ar"
            ? rawTitleAr || rawTitleEn
            : rawTitleEn || rawTitleAr) || legacyTitle;
        const initialScheduledTime = normalizeTaskScheduledTime(
          args.scheduled_time ?? args.dueTime
        );
        const initialDurationMinutes = clampTaskDurationMinutes(
          args.duration_minutes,
          DEFAULT_TASK_DURATION_MINUTES
        ).minutes;
        const rawPriority = String(args.priority ?? "medium").toLowerCase();
        const priority: "low" | "medium" | "high" =
          rawPriority === "high" || rawPriority === "low"
            ? rawPriority
            : "medium";

        if (!primaryTitle || isIncompleteHabitTitle(primaryTitle, "task")) {
          const errAction: CoachToolAction = {
            id: actionId,
            type: "create_task",
            labelAr: "تعذر إنشاء المهمة (الاسم ناقص)",
            labelEn: "Could not create task (incomplete title)",
            status: "error",
          };
          return {
            action: errAction,
            toolOutput: {
              ok: false,
              error:
                "Incomplete task title. Do NOT retry. Ask the user what exactly.",
            },
          };
        }

        let taskDup = await findSemanticDuplicateWithJudge(
          primaryTitle,
          tasksRef.current,
          "task",
          lang
        );
        if (
          taskDup.relation !== "same" &&
          taskDup.relation !== "conflict" &&
          rawTitleAr &&
          rawTitleEn &&
          rawTitleAr !== rawTitleEn
        ) {
          const altTitle = primaryTitle === rawTitleAr ? rawTitleEn : rawTitleAr;
          const altDup = findSemanticDuplicate(altTitle, tasksRef.current, "task");
          if (altDup.relation === "same" || altDup.relation === "conflict") {
            taskDup = altDup;
          }
        }

        if (taskDup.relation === "conflict" && taskDup.match) {
          const matchedTask = taskDup.match;
          const existingName =
            lang === "ar"
              ? matchedTask.titleAr || matchedTask.titleEn
              : matchedTask.titleEn || matchedTask.titleAr;
          return {
            action: {
              id: actionId,
              type: "create_task",
              labelAr: `تعارض في المهمة مع: ${existingName}`,
              labelEn: `Task conflict with: ${existingName}`,
              status: "error",
            },
            toolOutput: {
              ok: false,
              conflict: true,
              relation: "conflict",
              existingTask: matchedTask,
            },
          };
        }

        if (taskDup.relation === "same" && taskDup.match) {
          const matchedTask = taskDup.match;
          const bilingualNew = await resolveCoachBilingualNames({
            titleAr: rawTitleAr,
            titleEn: rawTitleEn,
            fallbackTitle: legacyTitle || primaryTitle,
            kind: "task",
            lang,
            timeoutMs: 4000,
          });

          const identicalAfterNorm = isSameHabitTitleAfterNormalization(
            {
              nameAr: bilingualNew.nameAr || rawTitleAr || legacyTitle,
              nameEn: bilingualNew.nameEn || rawTitleEn || legacyTitle,
            },
            {
              nameAr: matchedTask.titleAr,
              nameEn: matchedTask.titleEn,
            }
          );

          const oldDisplayTitle = await resolvePopupDisplayName({
            nameAr: matchedTask.titleAr,
            nameEn: matchedTask.titleEn,
            lang,
            kind: "task",
            timeoutMs: 4000,
          });

          if (identicalAfterNorm) {
            const existingName =
              oldDisplayTitle ||
              (lang === "ar"
                ? matchedTask.titleAr || matchedTask.titleEn
                : matchedTask.titleEn || matchedTask.titleAr);
            const existsCopy = buildCoachConfirmCopy({
              kind: "already_exists_task",
              lang,
              name: existingName,
            });
            await requestConfirm({
              kind: "info",
              ...existsCopy,
            });
            return {
              action: {
                id: actionId,
                type: "create_task",
                labelAr: `المهمة موجودة بالفعل: ${matchedTask.titleAr || matchedTask.titleEn}`,
                labelEn: `Task already exists: ${matchedTask.titleEn || matchedTask.titleAr}`,
                status: "success",
              },
              toolOutput: {
                ok: true,
                alreadyExists: true,
                relation: "same",
                suggested_message_ar: taskDup.suggestedMessageAr,
                task: matchedTask,
                existingName,
              },
            };
          }

          const newDisplayTitle = bilingualNew.popupName || primaryTitle;
          const renameCopy = buildCoachConfirmCopy({
            kind: "rename_task",
            lang,
            oldName: oldDisplayTitle,
            newName: newDisplayTitle,
          });
          const confirmedRename = await requestConfirm({
            kind: "rename_task",
            ...renameCopy,
          });

          if (!confirmedRename) {
            return {
              action: {
                id: actionId,
                type: "create_task",
                labelAr: `تم الإبقاء على اسم المهمة: ${oldDisplayTitle}`,
                labelEn: `Kept existing task name: ${oldDisplayTitle}`,
                status: "cancelled",
              },
              toolOutput: {
                ok: true,
                alreadyExists: true,
                renamed: false,
                task: matchedTask,
              },
            };
          }

          const renamedTask = applyTaskRename(matchedTask, bilingualNew);
          setTasks((prev) =>
            prev.map((t) => (t.id === matchedTask.id ? renamedTask : t))
          );
          if (bilingualNew.translationPending) {
            queueTaskTitleTranslation(
              matchedTask.id,
              bilingualNew.nameAr || bilingualNew.nameEn || primaryTitle
            );
          }

          return {
            action: {
              id: actionId,
              type: "create_task",
              labelAr: "تم تعديل اسم المهمة",
              labelEn: "Task renamed",
              detailAr: `${matchedTask.titleAr || matchedTask.titleEn} ← ${renamedTask.titleAr || renamedTask.titleEn}`,
              detailEn: `${matchedTask.titleEn || matchedTask.titleAr} → ${renamedTask.titleEn || renamedTask.titleAr}`,
              status: "success",
            },
            toolOutput: {
              ok: true,
              renamed: true,
              task: renamedTask,
              title:
                lang === "ar"
                  ? renamedTask.titleAr || renamedTask.titleEn
                  : renamedTask.titleEn || renamedTask.titleAr,
            },
          };
        }

        const bilingual = await resolveCoachBilingualNames({
          titleAr: rawTitleAr,
          titleEn: rawTitleEn,
          fallbackTitle: legacyTitle || primaryTitle,
          kind: "task",
          lang,
          timeoutMs: 4000,
        });
        const popupName = bilingual.popupName || primaryTitle;
        const copy = buildCoachConfirmCopy({
          kind: "create_task",
          lang,
          name: popupName,
        });
        const confirmResult = await requestTaskCreateConfirm({
          kind: "create_task",
          ...copy,
          showTaskTimeInputs: true,
          initialTaskTime: {
            scheduledTime: initialScheduledTime,
            durationMinutes: initialDurationMinutes,
          },
        });
        if (!confirmResult.confirmed) {
          return {
            action: {
              id: actionId,
              type: "create_task",
              labelAr: `تم إلغاء إضافة المهمة: ${bilingual.nameAr || popupName}`,
              labelEn: `Cancelled adding task: ${bilingual.nameEn || popupName}`,
              status: "cancelled",
            },
            toolOutput: {
              ok: false,
              cancelledByUser: true,
              message: USER_DECLINED_TOOL_MESSAGE,
            },
          };
        }

        // Re-check duplicates right after user clicks Yes (state may have changed)
        const postConfirmTaskDup = findSemanticDuplicate(
          bilingual.nameAr || bilingual.nameEn || primaryTitle,
          tasksRef.current,
          "task"
        );
        if (postConfirmTaskDup.relation === "same" && postConfirmTaskDup.match) {
          const existingTask = postConfirmTaskDup.match;
          const existingName = await resolvePopupDisplayName({
            nameAr: existingTask.titleAr,
            nameEn: existingTask.titleEn,
            lang,
            kind: "task",
            timeoutMs: 4000,
          });
          const existsCopy = buildCoachConfirmCopy({
            kind: "already_exists_task",
            lang,
            name: existingName || popupName,
          });
          await requestConfirm({
            kind: "info",
            ...existsCopy,
          });
          return {
            action: {
              id: actionId,
              type: "create_task",
              labelAr: `المهمة موجودة بالفعل: ${existingTask.titleAr || existingTask.titleEn}`,
              labelEn: `Task already exists: ${existingTask.titleEn || existingTask.titleAr}`,
              status: "success",
            },
            toolOutput: {
              ok: true,
              alreadyExists: true,
              relation: "same",
              task: existingTask,
              existingName,
            },
          };
        }

        const confirmedDuration = clampTaskDurationMinutes(
          confirmResult.taskTime?.durationMinutes,
          initialDurationMinutes
        ).minutes;
        const confirmedScheduledTime =
          confirmResult.taskTime !== undefined
            ? normalizeTaskScheduledTime(confirmResult.taskTime.scheduledTime)
            : initialScheduledTime;

        const taskId = `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const finalAr = bilingual.nameAr;
        const finalEn = bilingual.nameEn;
        const needsAsyncTranslation = bilingual.translationPending;

        const newTask: TaskItem = {
          id: taskId,
          titleAr: finalAr,
          titleEn: finalEn,
          durationMinutes: confirmedDuration,
          ...(confirmedScheduledTime
            ? { scheduledTime: confirmedScheduledTime }
            : {}),
          priority,
          completed: false,
          category: "work",
          ...(needsAsyncTranslation ? { translationPending: true } : {}),
        };
        tasksRef.current = [newTask, ...tasksRef.current];
        setTasks((prev) => {
          if (
            findSemanticDuplicate(
              finalAr || finalEn || primaryTitle,
              prev,
              "task"
            ).relation === "same"
          ) {
            return prev;
          }
          return [newTask, ...prev];
        });
        if (needsAsyncTranslation) {
          queueTaskTitleTranslation(
            taskId,
            finalAr || finalEn || primaryTitle
          );
        }

        const displayTitle =
          lang === "ar" ? finalAr || finalEn : finalEn || finalAr;
        const detailParts = [
          confirmedScheduledTime,
          `${confirmedDuration} ${lang === "ar" ? "د" : "min"}`,
          priority,
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          action: {
            id: actionId,
            type: "create_task",
            labelAr: `تم إنشاء مهمة: ${finalAr || finalEn}`,
            labelEn: `Task Created: ${finalEn || finalAr}`,
            detailAr: detailParts || undefined,
            detailEn: detailParts || undefined,
            status: "success",
          },
          toolOutput: {
            ok: true,
            task: newTask,
            title: displayTitle,
            ...(taskDup.relation === "related" && taskDup.match
              ? {
                  relatedTask: {
                    id: taskDup.match.id,
                    title:
                      lang === "ar"
                        ? taskDup.match.titleAr || taskDup.match.titleEn
                        : taskDup.match.titleEn || taskDup.match.titleAr,
                  },
                  suggested_message_ar: taskDup.suggestedMessageAr,
                }
              : {}),
          },
        };
      }

      if (name === "update_task_time") {
        const query = String(args.taskName ?? args.taskTitle ?? "").trim();
        const taskMatch = findBestNamedItemMatch(query, tasks, (t) => [
          t.titleAr,
          t.titleEn,
        ]);
        if (taskMatch.ambiguous) {
          const candNames = taskMatch.candidates
            .map((t) =>
              lang === "ar" ? t.titleAr || t.titleEn : t.titleEn || t.titleAr
            )
            .join(" / ");
          return {
            action: {
              id: actionId,
              type: "update_task_time",
              labelAr: `يوجد أكثر من مهمة مطابقة — حدد الاسم الكامل`,
              labelEn: `Multiple matching tasks found — specify full title`,
              detailAr: candNames,
              detailEn: candNames,
              status: "not_found",
            },
            toolOutput: {
              ok: false,
              ambiguous: true,
              candidates: taskMatch.candidates.map((t) =>
                lang === "ar" ? t.titleAr || t.titleEn : t.titleEn || t.titleAr
              ),
            },
          };
        }

        let matched = taskMatch.match;
        if (!matched && query) {
          // Search across all tasks including completed/old ones
          const semanticMatch = findSemanticDuplicate(
            query,
            tasks.map((t) => ({ ...t, completed: false })),
            "task"
          );
          if (semanticMatch.relation === "same" && semanticMatch.match) {
            matched = tasks.find((t) => t.id === semanticMatch.match?.id) ?? null;
          }
        }

        if (!matched) {
          return {
            action: {
              id: actionId,
              type: "update_task_time",
              labelAr: `لم يُعثر على مهمة مطابقة: ${query}`,
              labelEn: `Task not found: ${query}`,
              status: "not_found",
            },
            toolOutput: { ok: false, error: "Task not found" },
          };
        }

        const hasTimeArg =
          args.scheduled_time !== undefined || args.dueTime !== undefined;
        const hasDurationArg =
          args.duration_minutes !== undefined &&
          args.duration_minutes !== null &&
          String(args.duration_minutes).trim() !== "";

        const nextScheduledTime = hasTimeArg
          ? normalizeTaskScheduledTime(args.scheduled_time ?? args.dueTime)
          : matched.scheduledTime;
        const nextDuration = hasDurationArg
          ? clampTaskDurationMinutes(
              args.duration_minutes,
              matched.durationMinutes
            ).minutes
          : matched.durationMinutes;

        const includeDuration =
          hasDurationArg ||
          (!matched.scheduledTime && !nextScheduledTime);
        const oldTimeLabel = formatTaskTimeLabelForConfirm(
          matched.scheduledTime,
          matched.durationMinutes,
          lang,
          includeDuration
        );
        const newTimeLabel = formatTaskTimeLabelForConfirm(
          nextScheduledTime,
          nextDuration,
          lang,
          includeDuration
        );

        const popupTitle = await resolvePopupDisplayName({
          nameAr: matched.titleAr,
          nameEn: matched.titleEn,
          lang,
          kind: "task",
          timeoutMs: 4000,
        });
        const copy = buildCoachConfirmCopy({
          kind: "update_task_time",
          lang,
          name: popupTitle,
          oldTime: oldTimeLabel,
          newTime: newTimeLabel,
        });
        const confirmed = await requestConfirm({
          kind: "update_task_time",
          ...copy,
        });

        if (!confirmed) {
          return {
            action: {
              id: actionId,
              type: "update_task_time",
              labelAr: `تم إلغاء تعديل وقت المهمة: ${popupTitle}`,
              labelEn: `Cancelled updating time for: ${popupTitle}`,
              status: "cancelled",
            },
            toolOutput: {
              ok: false,
              cancelledByUser: true,
              message: USER_DECLINED_TOOL_MESSAGE,
            },
          };
        }

        handleUpdateTaskTime(matched.id, nextDuration, nextScheduledTime);
        return {
          action: {
            id: actionId,
            type: "update_task_time",
            labelAr: `تم تعديل وقت المهمة: ${matched.titleAr || matched.titleEn}`,
            labelEn: `Task time updated: ${matched.titleEn || matched.titleAr}`,
            detailAr: `${oldTimeLabel} ← ${newTimeLabel}`,
            detailEn: `${oldTimeLabel} → ${newTimeLabel}`,
            status: "success",
          },
          toolOutput: {
            ok: true,
            updatedTime: true,
            taskId: matched.id,
            title:
              lang === "ar"
                ? matched.titleAr || matched.titleEn
                : matched.titleEn || matched.titleAr,
            scheduledTime: nextScheduledTime ?? null,
            durationMinutes: nextDuration,
          },
        };
      }

      if (name === "delete_task") {
        const query = String(args.taskTitle ?? "").trim();
        const taskMatch = findBestNamedItemMatch(query, tasks, (t) => [
          t.titleAr,
          t.titleEn,
        ]);
        if (taskMatch.ambiguous) {
          const candNames = taskMatch.candidates
            .map((t) => (lang === "ar" ? t.titleAr : t.titleEn))
            .join(" / ");
          return {
            action: {
              id: actionId,
              type: "delete_task",
              labelAr: `يوجد أكثر من مهمة مطابقة — حدد الاسم الكامل`,
              labelEn: `Multiple matching tasks found — specify full title`,
              detailAr: candNames,
              detailEn: candNames,
              status: "not_found",
            },
            toolOutput: {
              ok: false,
              ambiguous: true,
              candidates: taskMatch.candidates.map((t) =>
                lang === "ar" ? t.titleAr : t.titleEn
              ),
            },
          };
        }
        const matched = taskMatch.match;
        if (!matched) {
          return {
            action: {
              id: actionId,
              type: "delete_task",
              labelAr: `لم يُعثر على مهمة مطابقة: ${args.taskTitle ?? ""}`,
              labelEn: `Task not found: ${args.taskTitle ?? ""}`,
              status: "not_found",
            },
            toolOutput: { ok: false, error: "Task not found" },
          };
        }

        const popupTitle = await resolvePopupDisplayName({
          nameAr: matched.titleAr,
          nameEn: matched.titleEn,
          lang,
          kind: "task",
          timeoutMs: 4000,
        });
        const deleteCopy = buildCoachConfirmCopy({
          kind: "delete_task",
          lang,
          name: popupTitle,
        });
        const confirmed = await requestConfirm({
          kind: "delete_task",
          ...deleteCopy,
        });
        if (!confirmed) {
          return {
            action: {
              id: actionId,
              type: "delete_task",
              labelAr: `تم إلغاء حذف المهمة: ${popupTitle}`,
              labelEn: `Cancelled deleting task: ${popupTitle}`,
              status: "cancelled",
            },
            toolOutput: {
              ok: false,
              cancelledByUser: true,
              message: USER_DECLINED_TOOL_MESSAGE,
            },
          };
        }

        handleDeleteTask(matched.id);
        const deletedTitle =
          (lang === "ar" ? matched.titleAr : matched.titleEn) || popupTitle;
        return {
          action: {
            id: actionId,
            type: "delete_task",
            labelAr: `تم حذف المهمة: ${deletedTitle}`,
            labelEn: `Task Deleted: ${deletedTitle}`,
            status: "success",
          },
          toolOutput: { ok: true, deletedTaskId: matched.id, title: deletedTitle },
        };
      }

      if (name === "complete_habit") {
        const query = String(args.habitName ?? "").trim();
        const habitMatch = findBestNamedItemMatch(query, activeHabits, (h) => [
          h.nameAr,
          h.nameEn,
        ]);

        if (habitMatch.ambiguous) {
          const candNames = habitMatch.candidates
            .map((h) => (lang === "ar" ? h.nameAr : h.nameEn))
            .join(" / ");
          return {
            action: {
              id: actionId,
              type: "complete_habit",
              labelAr: `يوجد أكثر من عادة مطابقة — حدد الاسم الكامل`,
              labelEn: `Multiple matching habits found — specify full name`,
              detailAr: candNames,
              detailEn: candNames,
              status: "not_found",
            },
            toolOutput: {
              ok: false,
              ambiguous: true,
              candidates: habitMatch.candidates.map((h) =>
                lang === "ar" ? h.nameAr : h.nameEn
              ),
            },
          };
        }

        const matched = habitMatch.match;

        if (!matched) {
          return {
            action: {
              id: actionId,
              type: "complete_habit",
              labelAr: `لم يُعثر على العادة: ${args.habitName ?? ""}`,
              labelEn: `Habit not found: ${args.habitName ?? ""}`,
              status: "not_found",
            },
            toolOutput: { ok: false, error: "Habit not found" },
          };
        }

        const now = new Date();
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
          2,
          "0"
        )}-${String(now.getDate()).padStart(2, "0")}`;

        const alreadyDone = matched.checkIns.some(
          (ci) =>
            ci.outcome !== "relapsed" &&
            (ci.dateKey === todayKey ||
              (!ci.dateKey &&
                (ci.timestamp.startsWith("اليوم") ||
                  ci.timestamp.toLowerCase().startsWith("today"))))
        );

        if (!alreadyDone) {
          handleLogHabit(matched.id, "succeeded", 8, 2, "AI Coach check-in");
        }

        const habitTitle = lang === "ar" ? matched.nameAr : matched.nameEn;
        return {
          action: {
            id: actionId,
            type: "complete_habit",
            labelAr: `تم إنجاز العادة: ${habitTitle}`,
            labelEn: `Habit Completed: ${habitTitle}`,
            detailAr: alreadyDone ? "مكتملة بالفعل اليوم" : "تم تحديث السلسلة اليومية",
            detailEn: alreadyDone ? "Already completed today" : "Daily streak updated",
            status: "success",
          },
          toolOutput: {
            ok: true,
            habitId: matched.id,
            habitName: habitTitle,
            alreadyDone,
          },
        };
      }

      if (name === "create_habit") {
        const rawTitleAr = String(args.title_ar ?? "").trim();
        const rawTitleEn = String(args.title_en ?? "").trim();
        const legacyTitle = String(args.title ?? "").trim();
        const rawTitle =
          (lang === "ar"
            ? rawTitleAr || rawTitleEn
            : rawTitleEn || rawTitleAr) || legacyTitle;
        const title = sanitizeHabitDisplayTitle(rawTitle) || rawTitle;
        const frequency =
          String(args.frequency ?? "daily").toLowerCase() === "weekly"
            ? "weekly"
            : "daily";
        const rawType = String(args.type ?? "").toLowerCase();
        const explicitType: HabitType | null =
          rawType === "quit" ? "quit" : rawType === "build" ? "build" : null;
        const parsedInferred = parseHabitConcept(
          rawTitleAr || rawTitleEn || title,
          null
        );
        const habitType: HabitType =
          explicitType === "quit" ||
          parsedInferred.typeUsed === "quit" ||
          (parsedInferred.isViceSubject && !parsedInferred.hasExplicitBuildWrapper) ||
          isQuitHabitTitle(undefined, rawTitleAr || rawTitleEn || title)
            ? "quit"
            : explicitType ?? "build";
        const rawCategory = String(args.category ?? "health").toLowerCase();
        const category: HabitCategory =
          rawCategory === "productivity" ||
          rawCategory === "mind" ||
          rawCategory === "social"
            ? rawCategory
            : "health";

        if (!title || isIncompleteHabitTitle(title, "habit")) {
          return {
            action: {
              id: actionId,
              type: "create_habit",
              labelAr: "تعذر إنشاء العادة (الاسم ناقص)",
              labelEn: "Could not create habit (incomplete title)",
              status: "error",
            },
            toolOutput: {
              ok: false,
              error: "Incomplete habit title. Do NOT retry. Ask the user what exactly.",
            },
          };
        }

        const liveActiveHabits = habitsRef.current.filter((h) => !h.archived);
        let dupCheck = await findSemanticDuplicateWithJudge(
          { name: title, type: habitType },
          liveActiveHabits,
          "habit",
          lang
        );
        if (
          dupCheck.relation !== "same" &&
          dupCheck.relation !== "conflict" &&
          rawTitleAr &&
          rawTitleEn &&
          rawTitleAr !== rawTitleEn
        ) {
          const altTitle = title === rawTitleAr ? rawTitleEn : rawTitleAr;
          const altDup = findSemanticDuplicate(
            { name: altTitle, type: habitType },
            liveActiveHabits,
            "habit"
          );
          if (altDup.relation === "same" || altDup.relation === "conflict") {
            dupCheck = altDup;
          }
        }

        if (dupCheck.relation === "conflict" && dupCheck.match) {
          const existingHabit = dupCheck.match;
          const existingName =
            lang === "ar" ? existingHabit.nameAr : existingHabit.nameEn;
          return {
            action: {
              id: actionId,
              type: "create_habit",
              labelAr: `تعارض في نوع العادة مع: ${existingName}`,
              labelEn: `Habit type conflict with: ${existingName}`,
              status: "error",
            },
            toolOutput: {
              ok: false,
              conflict: true,
              relation: "conflict",
              reason: dupCheck.reason,
              existingHabit: {
                id: existingHabit.id,
                name: existingName,
                type: existingHabit.type,
              },
            },
          };
        }

        if (dupCheck.relation === "same" && dupCheck.match) {
          const existingHabit = dupCheck.match;
          const bilingualNew = await resolveCoachBilingualNames({
            titleAr: rawTitleAr,
            titleEn: rawTitleEn,
            fallbackTitle: legacyTitle || title,
            kind: "habit",
            type: existingHabit.type,
            lang,
            timeoutMs: 4000,
          });

          const identicalAfterNorm = isSameHabitTitleAfterNormalization(
            {
              nameAr: bilingualNew.nameAr || rawTitleAr || legacyTitle,
              nameEn: bilingualNew.nameEn || rawTitleEn || legacyTitle,
            },
            existingHabit
          );

          const oldDisplayName = await resolvePopupDisplayName({
            nameAr: existingHabit.nameAr,
            nameEn: existingHabit.nameEn,
            lang,
            kind: "habit",
            type: existingHabit.type,
            timeoutMs: 4000,
          });

          if (identicalAfterNorm) {
            const existingName =
              oldDisplayName ||
              (lang === "ar"
                ? existingHabit.nameAr || existingHabit.nameEn
                : existingHabit.nameEn || existingHabit.nameAr);
            const existsCopy = buildCoachConfirmCopy({
              kind: "already_exists_habit",
              lang,
              name: existingName,
            });
            await requestConfirm({
              kind: "info",
              ...existsCopy,
            });
            const rawSuggestedName =
              dupCheck.suggestedDisplayName || existingName;
            const resolvedSuggested = resolveHabitBilingualNamesSync(
              rawSuggestedName,
              {
                type: existingHabit.type,
                existing: {
                  nameAr: existingHabit.nameAr,
                  nameEn: existingHabit.nameEn,
                },
              }
            );
            const localizedSuggested =
              (lang === "ar"
                ? resolvedSuggested.nameAr
                : resolvedSuggested.nameEn) || rawSuggestedName;
            return {
              action: {
                id: actionId,
                type: "create_habit",
                labelAr: `العادة موجودة بالفعل: ${existingHabit.nameAr || existingHabit.nameEn}`,
                labelEn: `Habit already exists: ${existingHabit.nameEn || existingHabit.nameAr}`,
                detailAr:
                  resolvedSuggested.nameAr &&
                  resolvedSuggested.nameAr !== existingHabit.nameAr
                    ? `الاسم الموحّد المقترح: «${resolvedSuggested.nameAr}»`
                    : dupCheck.suggestedMessageAr ?? undefined,
                detailEn:
                  resolvedSuggested.nameEn &&
                  resolvedSuggested.nameEn !== existingHabit.nameEn
                    ? `Suggested unified name: "${resolvedSuggested.nameEn}"`
                    : `Matched existing habit "${existingHabit.nameEn || existingHabit.nameAr}"`,
                status: "success",
              },
              toolOutput: {
                ok: true,
                alreadyExists: true,
                relation: "same",
                keep_id: dupCheck.keepId || existingHabit.id,
                suggested_display_name: localizedSuggested,
                suggested_display_name_ar: resolvedSuggested.nameAr,
                suggested_display_name_en: resolvedSuggested.nameEn,
                suggested_message_ar: dupCheck.suggestedMessageAr,
                habit: {
                  id: existingHabit.id,
                  name: existingName,
                  type: existingHabit.type,
                  streakDays: existingHabit.streakDays,
                },
              },
            };
          }

          const newDisplayName = bilingualNew.popupName || title;
          const renameCopy = buildCoachConfirmCopy({
            kind: "rename_habit",
            lang,
            oldName: oldDisplayName,
            newName: newDisplayName,
          });
          const confirmedRename = await requestConfirm({
            kind: "rename_habit",
            ...renameCopy,
          });

          if (!confirmedRename) {
            return {
              action: {
                id: actionId,
                type: "rename_habit",
                labelAr: `تم الإبقاء على اسم العادة: ${oldDisplayName}`,
                labelEn: `Kept existing habit name: ${oldDisplayName}`,
                status: "cancelled",
              },
              toolOutput: {
                ok: true,
                alreadyExists: true,
                renamed: false,
                habit: {
                  id: existingHabit.id,
                  name: oldDisplayName,
                  nameAr: existingHabit.nameAr,
                  nameEn: existingHabit.nameEn,
                  type: existingHabit.type,
                  streakDays: existingHabit.streakDays,
                },
              },
            };
          }

          const renamedHabit = applyHabitRename(existingHabit, bilingualNew);
          setHabits((prev) =>
            prev.map((h) => (h.id === existingHabit.id ? renamedHabit : h))
          );
          if (bilingualNew.translationPending) {
            queueHabitTitleTranslation(
              existingHabit.id,
              bilingualNew.nameAr || bilingualNew.nameEn || title,
              existingHabit.type
            );
          }

          return {
            action: {
              id: actionId,
              type: "rename_habit",
              labelAr: "تم تغيير اسم العادة",
              labelEn: "Habit renamed",
              detailAr: `${existingHabit.nameAr || existingHabit.nameEn} ← ${renamedHabit.nameAr || renamedHabit.nameEn}`,
              detailEn: `${existingHabit.nameEn || existingHabit.nameAr} → ${renamedHabit.nameEn || renamedHabit.nameAr}`,
              status: "success",
            },
            toolOutput: {
              ok: true,
              renamed: true,
              habit: {
                id: renamedHabit.id,
                name:
                  lang === "ar"
                    ? renamedHabit.nameAr || renamedHabit.nameEn
                    : renamedHabit.nameEn || renamedHabit.nameAr,
                nameAr: renamedHabit.nameAr,
                nameEn: renamedHabit.nameEn,
                type: renamedHabit.type,
                streakDays: renamedHabit.streakDays,
              },
            },
          };
        }

        const goalDays = frequency === "weekly" ? 12 : 21;
        const bilingual = await resolveCoachBilingualNames({
          titleAr: rawTitleAr,
          titleEn: rawTitleEn,
          fallbackTitle: legacyTitle || title,
          kind: "habit",
          type: habitType,
          lang,
          timeoutMs: 4000,
        });
        const popupName = bilingual.popupName || title;
        const createCopy = buildCoachConfirmCopy({
          kind: "create_habit",
          lang,
          name: popupName,
        });
        const confirmedCreate = await requestConfirm({
          kind: "create_habit",
          ...createCopy,
        });
        if (!confirmedCreate) {
          return {
            action: {
              id: actionId,
              type: "create_habit",
              labelAr: `تم إلغاء إضافة العادة: ${bilingual.nameAr || popupName}`,
              labelEn: `Cancelled adding habit: ${bilingual.nameEn || popupName}`,
              status: "cancelled",
            },
            toolOutput: {
              ok: false,
              cancelledByUser: true,
              message: USER_DECLINED_TOOL_MESSAGE,
            },
          };
        }

        // Re-check duplicates right after user clicks Yes (state may have changed)
        const postConfirmHabitDup = findSemanticDuplicate(
          { name: bilingual.nameAr || bilingual.nameEn || title, type: habitType },
          habitsRef.current.filter((h) => !h.archived),
          "habit"
        );
        if (postConfirmHabitDup.relation === "same" && postConfirmHabitDup.match) {
          const existingHabit = postConfirmHabitDup.match;
          const existingName = await resolvePopupDisplayName({
            nameAr: existingHabit.nameAr,
            nameEn: existingHabit.nameEn,
            lang,
            kind: "habit",
            type: existingHabit.type,
            timeoutMs: 4000,
          });
          const existsCopy = buildCoachConfirmCopy({
            kind: "already_exists_habit",
            lang,
            name: existingName || popupName,
          });
          await requestConfirm({
            kind: "info",
            ...existsCopy,
          });
          return {
            action: {
              id: actionId,
              type: "create_habit",
              labelAr: `العادة موجودة بالفعل: ${existingHabit.nameAr || existingHabit.nameEn}`,
              labelEn: `Habit already exists: ${existingHabit.nameEn || existingHabit.nameAr}`,
              status: "success",
            },
            toolOutput: {
              ok: true,
              alreadyExists: true,
              relation: "same",
              habit: {
                id: existingHabit.id,
                name: existingName,
                type: existingHabit.type,
                streakDays: existingHabit.streakDays,
              },
            },
          };
        }

        const newHabit: Habit = {
          id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          nameAr: bilingual.nameAr,
          nameEn: bilingual.nameEn,
          type: habitType,
          category,
          frequency,
          streakDays: 0,
          goalDays,
          unitAr: "أيام",
          unitEn: "days",
          ...(bilingual.translationPending ? { translationPending: true } : {}),
          checkIns: [],
        };
        habitsRef.current = [...habitsRef.current, newHabit];
        setHabits((prev) => {
          if (
            findSemanticDuplicate(
              { name: newHabit.nameAr || newHabit.nameEn || title, type: habitType },
              prev,
              "habit"
            ).relation === "same"
          ) {
            return prev;
          }
          return [...prev, newHabit];
        });
        setHabitProofs((prev) => [
          ...prev,
          { habitId: newHabit.id, selected: false, status: "pending" },
        ]);
        setNotificationSettings((prev) => ({
          ...prev,
          reminders: [...prev.reminders, createDefaultReminderForHabit(newHabit)],
        }));
        if (bilingual.translationPending) {
          queueHabitTitleTranslation(
            newHabit.id,
            bilingual.nameAr || bilingual.nameEn || title,
            habitType
          );
        }

        return {
          action: {
            id: actionId,
            type: "create_habit",
            labelAr: `تمت إضافة عادة جديدة: ${newHabit.nameAr || newHabit.nameEn}`,
            labelEn: `Habit Created: ${newHabit.nameEn || newHabit.nameAr}`,
            detailAr: frequency === "weekly" ? "أسبوعية" : "يومية",
            detailEn: frequency === "weekly" ? "Weekly" : "Daily",
            status: "success",
          },
          toolOutput: {
            ok: true,
            created: true,
            habit: {
              id: newHabit.id,
              name:
                lang === "ar"
                  ? newHabit.nameAr || newHabit.nameEn
                  : newHabit.nameEn || newHabit.nameAr,
              type: habitType,
              frequency,
            },
            ...(dupCheck.relation === "related" && dupCheck.match
              ? {
                  relatedHabit: {
                    id: dupCheck.match.id,
                    name:
                      lang === "ar"
                        ? dupCheck.match.nameAr || dupCheck.match.nameEn
                        : dupCheck.match.nameEn || dupCheck.match.nameAr,
                    reason: dupCheck.reason,
                  },
                  suggested_message_ar: dupCheck.suggestedMessageAr,
                }
              : {}),
          },
        };
      }

      if (name === "rename_habit") {
        const query = String(args.habitName ?? args.oldName ?? "").trim();
        const rawNewAr = String(args.new_title_ar ?? "").trim();
        const rawNewEn = String(args.new_title_en ?? "").trim();
        const rawNewFallback = String(args.newTitle ?? args.title ?? "").trim();
        const newPrimary =
          (lang === "ar" ? rawNewAr || rawNewEn : rawNewEn || rawNewAr) ||
          rawNewFallback;
        const cleanedNewPrimary =
          sanitizeHabitDisplayTitle(newPrimary) || newPrimary;

        if (!cleanedNewPrimary || isIncompleteHabitTitle(cleanedNewPrimary, "habit")) {
          return {
            action: {
              id: actionId,
              type: "rename_habit",
              labelAr: "تعذر تغيير اسم العادة (الاسم الجديد ناقص)",
              labelEn: "Could not rename habit (incomplete new title)",
              status: "error",
            },
            toolOutput: {
              ok: false,
              error:
                "Incomplete new habit title. Do NOT retry. Ask the user what new name they want.",
            },
          };
        }

        const habitMatch = findBestNamedItemMatch(query, activeHabits, (h) => [
          h.nameAr,
          h.nameEn,
        ]);

        if (habitMatch.ambiguous) {
          const candNames = habitMatch.candidates
            .map((h) => (lang === "ar" ? h.nameAr : h.nameEn))
            .join(" / ");
          return {
            action: {
              id: actionId,
              type: "rename_habit",
              labelAr: `يوجد أكثر من عادة مطابقة — حدد الاسم الكامل`,
              labelEn: `Multiple matching habits found — specify full name`,
              detailAr: candNames,
              detailEn: candNames,
              status: "not_found",
            },
            toolOutput: {
              ok: false,
              ambiguous: true,
              candidates: habitMatch.candidates.map((h) =>
                lang === "ar" ? h.nameAr : h.nameEn
              ),
            },
          };
        }

        let matched = habitMatch.match;
        if (!matched && query) {
          const semanticFallback = findSemanticDuplicate(
            { name: query },
            activeHabits,
            "habit"
          );
          if (semanticFallback.relation === "same" && semanticFallback.match) {
            matched = semanticFallback.match;
          }
        }

        if (!matched) {
          return {
            action: {
              id: actionId,
              type: "rename_habit",
              labelAr: `لم يُعثر على عادة مطابقة: ${query}`,
              labelEn: `Habit not found: ${query}`,
              status: "not_found",
            },
            toolOutput: { ok: false, error: "Habit not found" },
          };
        }

        const bilingualNew = await resolveCoachBilingualNames({
          titleAr: rawNewAr,
          titleEn: rawNewEn,
          fallbackTitle: rawNewFallback || cleanedNewPrimary,
          kind: "habit",
          type: matched.type,
          lang,
          timeoutMs: 4000,
        });
        const oldDisplayName = await resolvePopupDisplayName({
          nameAr: matched.nameAr,
          nameEn: matched.nameEn,
          lang,
          kind: "habit",
          type: matched.type,
          timeoutMs: 4000,
        });
        const newDisplayName = bilingualNew.popupName || cleanedNewPrimary;
        const renameCopy = buildCoachConfirmCopy({
          kind: "rename_habit",
          lang,
          oldName: oldDisplayName,
          newName: newDisplayName,
        });
        const confirmed = await requestConfirm({
          kind: "rename_habit",
          ...renameCopy,
        });

        if (!confirmed) {
          return {
            action: {
              id: actionId,
              type: "rename_habit",
              labelAr: `تم إلغاء تغيير اسم العادة: ${oldDisplayName}`,
              labelEn: `Cancelled renaming habit: ${oldDisplayName}`,
              status: "cancelled",
            },
            toolOutput: {
              ok: false,
              cancelledByUser: true,
              message: USER_DECLINED_TOOL_MESSAGE,
            },
          };
        }

        const renamedHabit = applyHabitRename(matched, bilingualNew);
        setHabits((prev) =>
          prev.map((h) => (h.id === matched.id ? renamedHabit : h))
        );
        if (bilingualNew.translationPending) {
          queueHabitTitleTranslation(
            matched.id,
            bilingualNew.nameAr || bilingualNew.nameEn || cleanedNewPrimary,
            matched.type
          );
        }

        return {
          action: {
            id: actionId,
            type: "rename_habit",
            labelAr: "تم تغيير اسم العادة",
            labelEn: "Habit renamed",
            detailAr: `${matched.nameAr || matched.nameEn} ← ${renamedHabit.nameAr || renamedHabit.nameEn}`,
            detailEn: `${matched.nameEn || matched.nameAr} → ${renamedHabit.nameEn || renamedHabit.nameAr}`,
            status: "success",
          },
          toolOutput: {
            ok: true,
            renamed: true,
            habit: {
              id: renamedHabit.id,
              name:
                lang === "ar"
                  ? renamedHabit.nameAr || renamedHabit.nameEn
                  : renamedHabit.nameEn || renamedHabit.nameAr,
              nameAr: renamedHabit.nameAr,
              nameEn: renamedHabit.nameEn,
              type: renamedHabit.type,
              streakDays: renamedHabit.streakDays,
            },
          },
        };
      }

      if (name === "propose_habit") {
        const rawTitle = String(args.title ?? "").trim();
        const title = sanitizeHabitDisplayTitle(rawTitle) || rawTitle;
        const subject = String(args.subject ?? "").trim();
        const rawCategory = String(args.category ?? "health").toLowerCase();
        const category: HabitCategory =
          rawCategory === "productivity" ||
          rawCategory === "mind" ||
          rawCategory === "social"
            ? rawCategory
            : "health";

        if (!title) {
          return {
            action: {
              id: actionId,
              type: "propose_habit",
              labelAr: "تعذر اقتراح العادة",
              labelEn: "Could not propose habit",
              status: "error",
            },
            toolOutput: { ok: false, proposed: false, error: "Missing title" },
          };
        }

        const titleDup = findSemanticDuplicate(
          { name: title, type: "quit" },
          activeHabits,
          "habit"
        );
        const subjectDup = subject
          ? findSemanticDuplicate({ name: subject, type: "quit" }, activeHabits, "habit")
          : null;
        const existingMatch =
          (titleDup.relation === "same" ? titleDup.match : null) ??
          (subjectDup?.relation === "same" ? subjectDup.match : null);

        if (existingMatch) {
          const existingName =
            lang === "ar" ? existingMatch.nameAr : existingMatch.nameEn;
          return {
            action: {
              id: actionId,
              type: "propose_habit",
              labelAr: `العادة مسجلة بالفعل: ${existingMatch.nameAr}`,
              labelEn: `Habit already tracked: ${existingMatch.nameEn}`,
              status: "success",
            },
            toolOutput: {
              ok: false,
              proposed: false,
              alreadyExists: true,
              existingName,
            },
          };
        }

        const habitProposal: PendingHabitProposal = {
          title,
          type: "quit",
          category,
        };
        return {
          action: {
            id: actionId,
            type: "propose_habit",
            labelAr: `اقتراح إضافة عادة: ${title}`,
            labelEn: `Suggested habit: ${title}`,
            status: "success",
          },
          toolOutput: {
            ok: true,
            proposed: true,
            habitProposal,
          },
        };
      }

      if (name === "delete_habit") {
        const query = String(args.habitName ?? args.title ?? "").trim();
        const habitMatch = findBestNamedItemMatch(query, activeHabits, (h) => [
          h.nameAr,
          h.nameEn,
        ]);

        if (habitMatch.ambiguous) {
          const candNames = habitMatch.candidates
            .map((h) => (lang === "ar" ? h.nameAr : h.nameEn))
            .join(" / ");
          return {
            action: {
              id: actionId,
              type: "delete_habit",
              labelAr: `يوجد أكثر من عادة مطابقة — حدد الاسم الكامل`,
              labelEn: `Multiple matching habits found — specify full name`,
              detailAr: candNames,
              detailEn: candNames,
              status: "not_found",
            },
            toolOutput: {
              ok: false,
              ambiguous: true,
              candidates: habitMatch.candidates.map((h) =>
                lang === "ar" ? h.nameAr : h.nameEn
              ),
            },
          };
        }

        const matched = habitMatch.match;
        if (!matched) {
          return {
            action: {
              id: actionId,
              type: "delete_habit",
              labelAr: `لم يُعثر على عادة مطابقة: ${query}`,
              labelEn: `Habit not found: ${query}`,
              status: "not_found",
            },
            toolOutput: { ok: false, error: "Habit not found" },
          };
        }

        const popupName = await resolvePopupDisplayName({
          nameAr: matched.nameAr,
          nameEn: matched.nameEn,
          lang,
          kind: "habit",
          type: matched.type,
          timeoutMs: 4000,
        });
        const deleteCopy = buildCoachConfirmCopy({
          kind: "delete_habit",
          lang,
          name: popupName,
        });
        const confirmed = await requestConfirm({
          kind: "delete_habit",
          ...deleteCopy,
        });
        if (!confirmed) {
          return {
            action: {
              id: actionId,
              type: "delete_habit",
              labelAr: `تم إلغاء حذف العادة: ${popupName}`,
              labelEn: `Cancelled deleting habit: ${popupName}`,
              status: "cancelled",
            },
            toolOutput: {
              ok: false,
              cancelledByUser: true,
              message: USER_DECLINED_TOOL_MESSAGE,
            },
          };
        }

        handleDeleteHabit(matched.id);
        const deletedName =
          (lang === "ar" ? matched.nameAr : matched.nameEn) || popupName;
        return {
          action: {
            id: actionId,
            type: "delete_habit",
            labelAr: `تم حذف العادة: ${deletedName}`,
            labelEn: `Habit Removed: ${deletedName}`,
            status: "success",
          },
          toolOutput: {
            ok: true,
            deletedHabitId: matched.id,
            name: deletedName,
          },
        };
      }

      if (name === "save_user_preference") {
        const fact = String(args.fact ?? "").trim();
        const rawCat = String(args.category ?? "preference").toLowerCase();
        const category: CoachMemoryCategory =
          rawCat === "trigger" ||
          rawCat === "routine" ||
          rawCat === "motivation" ||
          rawCat === "goal"
            ? rawCat
            : "preference";
        const rawImp = String(args.importance ?? "medium").toLowerCase();
        const importance: CoachMemoryImportance =
          rawImp === "high" || rawImp === "low" ? rawImp : "medium";

        if (!fact) {
          return {
            action: {
              id: actionId,
              type: "save_user_preference",
              labelAr: "تعذر حفظ المعلومة",
              labelEn: "Could not save preference",
              status: "error",
            },
            toolOutput: { ok: false, error: "Empty fact" },
          };
        }
        saveCoachRagMemory(fact, category, importance);
        setLearnedFacts((prev) => {
          const next = prev.includes(fact) ? prev : [...prev, fact].slice(-12);
          saveCoachMemoryFacts(next);
          return next;
        });
        return {
          action: {
            id: actionId,
            type: "save_user_preference",
            labelAr: `تم حفظ تفضيلك في الذاكرة`,
            labelEn: `Saved to Coach Memory`,
            detailAr: fact,
            detailEn: fact,
            status: "success",
          },
          toolOutput: { ok: true, savedFact: fact, category, importance },
        };
      }

      return {
        action: {
          id: actionId,
          type: "save_user_preference",
          labelAr: "إجراء غير معروف",
          labelEn: "Unknown tool",
          status: "error",
        },
        toolOutput: { ok: false, error: "Unknown tool" },
      };
    },
    [
      activeHabits,
      habits,
      handleDeleteHabit,
      handleLogHabit,
      lang,
      queueHabitTitleTranslation,
      queueTaskTitleTranslation,
      requestConfirm,
      tasks,
    ]
  );

  const lastProactiveCheckInAtRef = useRef<number>(0);

  const triggerProactiveFriendCheckIn = useCallback(
    async (isManual = false) => {
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;

      const currentActiveHabits = habits.filter((h) => !h.archived);
      const pendingHabits = currentActiveHabits.filter(
        (h) =>
          !h.checkIns.some(
            (ci) =>
              ci.outcome !== "relapsed" &&
              (ci.dateKey === todayKey ||
                (!ci.dateKey &&
                  (ci.timestamp.startsWith("اليوم") ||
                    ci.timestamp.toLowerCase().startsWith("today"))))
          )
      );

      if (!isManual && pendingHabits.length === 0) return;

      const hour = now.getHours();
      const timeOfDay: CoachTimeOfDay =
        hour >= 5 && hour < 12
          ? "morning"
          : hour < 17
          ? "afternoon"
          : hour < 22
          ? "evening"
          : "late_night";

      const appSummary = {
        userName,
        userGender,
        lang,
        initialGoalNote,
        userProfileText,
        learnedFacts,
        currentTime: now.toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-US", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        dayOfWeek: now.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", {
          weekday: "long",
        }),
        timeOfDay,
        habits: currentActiveHabits.map((h) => ({
          id: h.id,
          name: lang === "ar" ? h.nameAr : h.nameEn,
          type: h.type,
          streakDays: h.streakDays,
          goalDays: h.goalDays,
          doneToday: !pendingHabits.some((p) => p.id === h.id),
        })),
        tasks: tasks.map((t) => ({
          id: t.id,
          title: lang === "ar" ? t.titleAr : t.titleEn,
          completed: t.completed,
          scheduledTime: t.scheduledTime,
          priority: t.priority,
        })),
      };

      const { reply } = await generateProactiveFriendCheckIn(
        messages,
        coachProfile,
        appSummary
      );

      const timeLabel = now.toLocaleTimeString(
        lang === "ar" ? "ar-EG" : "en-US",
        { hour: "2-digit", minute: "2-digit" }
      );

      const coachMsg: ChatMessage = {
        id: `proactive-${Date.now()}`,
        role: "assistant",
        content: reply,
        timestamp: timeLabel,
        isProactive: true,
      };
      setMessages((prev) => [...prev, coachMsg]);

      const targetHabit = pendingHabits[0] ?? currentActiveHabits[0];
      if (targetHabit) {
        const friendNotif: SmartNotification = {
          id: `friend-notif-${Date.now()}`,
          habitId: targetHabit.id,
          habitNameAr: targetHabit.nameAr,
          habitNameEn: targetHabit.nameEn,
          habitType: targetHabit.type,
          peakPeriod: "evening",
          scheduledTime: `${String(now.getHours()).padStart(2, "0")}:${String(
            now.getMinutes()
          ).padStart(2, "0")}`,
          titleAr: `${coachProfile.name} يطمئن عليك`,
          titleEn: `${coachProfile.name} checked in`,
          bodyAr: reply,
          bodyEn: reply,
          triggeredAt: timeLabel,
          read: false,
          isProactiveFriend: true,
          mutedInBedtime: bedtimeMutingActive,
        };

        setNotifications((prev) => [friendNotif, ...prev].slice(0, 30));
        if (!bedtimeMutingActive) {
          setActiveToast(friendNotif);
          if (notificationSettings.soundEnabled) {
            playGentleChime();
          }
        }
      }

      lastProactiveCheckInAtRef.current = Date.now();
    },
    [
      bedtimeMutingActive,
      coachProfile,
      habits,
      initialGoalNote,
      lang,
      learnedFacts,
      messages,
      notificationSettings.soundEnabled,
      tasks,
      userName,
      userProfileText,
    ]
  );

  // Automatic proactive check-in on main app entry + periodic idle check
  useEffect(() => {
    const isOnboarding =
      screen === ScreenId.WELCOME ||
      screen === ScreenId.AUTH ||
      screen === ScreenId.PROFILING;
    if (isOnboarding) return;

    const FOUR_HOURS = 4 * 60 * 60 * 1000;
    let entryTimer: number | undefined;
    if (
      lastProactiveCheckInAtRef.current === 0 &&
      screen !== ScreenId.COACH &&
      getGroqApiKey()
    ) {
      entryTimer = window.setTimeout(() => {
        if (Date.now() - lastProactiveCheckInAtRef.current > FOUR_HOURS) {
          void triggerProactiveFriendCheckIn(false).catch(() => {});
        }
      }, 2500);
    }

    const idleInterval = window.setInterval(() => {
      if (
        screen !== ScreenId.COACH &&
        getGroqApiKey() &&
        Date.now() - lastProactiveCheckInAtRef.current > FOUR_HOURS
      ) {
        void triggerProactiveFriendCheckIn(false).catch(() => {});
      }
    }, 10 * 60 * 1000);

    return () => {
      if (entryTimer !== undefined) window.clearTimeout(entryTimer);
      window.clearInterval(idleInterval);
    };
  }, [screen, triggerProactiveFriendCheckIn]);

  const markNotificationRead = (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
  };

  const handleNotificationLogNow = (habitId: string, notificationId: string) => {
    markNotificationRead(notificationId);
    setActiveToast(null);
    setNotifCenterOpen(false);
    setPreselectedHabitId(habitId);
    setScreen(ScreenId.HABITS);
  };

  const handleNotificationSnooze = (habitId: string, notificationId: string) => {
    markNotificationRead(notificationId);
    setActiveToast(null);
    setSnoozedUntil((prev) => ({
      ...prev,
      [habitId]: Date.now() + 15 * 60 * 1000,
    }));
  };

  const handleNotificationAskCoach = (notificationId: string) => {
    markNotificationRead(notificationId);
    setActiveToast(null);
    setNotifCenterOpen(false);
    setScreen(ScreenId.COACH);
  };

  const handleNotificationDismiss = (notificationId: string) => {
    markNotificationRead(notificationId);
    setActiveToast(null);
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  let screenView: React.ReactNode = null;

  // Unauthenticated onboarding flow: Screen 1 -> Screen 2 -> Screen 3
  if (screen === ScreenId.WELCOME) {
    screenView = (
      <WelcomeScreen
        lang={lang}
        theme={theme}
        initialGoalNote={initialGoalNote}
        onChangeInitialGoalNote={setInitialGoalNote}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
        onStart={() => setScreen(ScreenId.AUTH)}
      />
    );
  } else if (screen === ScreenId.AUTH) {
    screenView = (
      <div key="auth-entry" className="ma3ak-screen-enter min-w-0 max-w-full">
        <AuthScreen
          lang={lang}
          theme={theme}
          defaultFirstName={userFirstName}
          defaultLastName={userLastName}
          defaultEmail={userEmail}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onBack={() => setScreen(ScreenId.WELCOME)}
          onAuthenticated={(first, last, email, avatarUrl) => {
            // Start clean for the account that just signed in.
            handleResetData();
            remoteHydratedRef.current = false;
            setUserFirstName(first);
            setUserLastName(last);
            setUserEmail(email);
            if (avatarUrl !== undefined) {
              setUserAvatar(avatarUrl);
            }
            setScreen(ScreenId.PROFILING);
            // Pull the shared backend state so web and mobile see the same data.
            void fetchState().then((remote) => {
              remoteHydratedRef.current = true;
              if (!remote) return;
              const hasData =
                (Array.isArray(remote.habits) && remote.habits.length > 0) ||
                (Array.isArray(remote.tasks) && remote.tasks.length > 0) ||
                (typeof remote.userProfileText === "string" &&
                  remote.userProfileText.trim().length > 0);
              if (hasData) applyRemoteState(remote);
            });
          }}
        />
      </div>
    );
  } else if (screen === ScreenId.PROFILING) {
    screenView = (
      <div key="profiling-entry" className="ma3ak-screen-enter min-w-0 max-w-full">
        <ProfilingScreen
          lang={lang}
          theme={theme}
          initialFirstName={userFirstName}
          initialLastName={userLastName}
          initialText={userProfileText}
          initialGoalNote={initialGoalNote}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onSaveAndContinue={(text, first, last) => {
            setUserProfileText(text);
            if (text.trim() && !initialGoalNote.trim()) {
              setInitialGoalNote(text.trim());
            }
            if (first.trim()) setUserFirstName(first.trim());
            setUserLastName(last.trim());
            safeStorage.removeItem(GUIDE_SEEN_KEY);
            setScreen(ScreenId.DASHBOARD);
            setGuideOpen(true);
          }}
          onSkip={() => {
            safeStorage.removeItem(GUIDE_SEEN_KEY);
            setScreen(ScreenId.DASHBOARD);
            setGuideOpen(true);
          }}
        />
      </div>
    );
  } else {
    // Main Authenticated App Shell (Screens 4, 5, 6, 7 + Settings)
    screenView = (
      <>
        <SidebarLayout
        lang={lang}
        theme={theme}
        userName={userName}
        userGender={userGender}
        userAvatar={userAvatar}
        habits={habits}
        bedtimeActive={bedtimeActive}
        activeScreen={screen}
        unreadNotificationsCount={unreadNotificationsCount}
        onUpdateAvatar={setUserAvatar}
        onOpenNotifications={() => setNotifCenterOpen(true)}
        onNavigate={setScreen}
        onToggleTheme={toggleTheme}
        onToggleBedtime={handleToggleBedtimeQuick}
        onToggleLang={toggleLang}
        onLogout={() => {
          void flushStateSave();
          remoteHydratedRef.current = false;
          void signOutSupabase();
          handleResetData();
          setScreen(ScreenId.WELCOME);
        }}
      >
        <div key={screen} className="ma3ak-screen-enter min-w-0 max-w-full">
        {!savedDupBannerDismissed && savedDuplicatePairs.length > 0 && (() => {
          const activePair = savedDuplicatePairs[0];
          const getItemTitle = (item: Habit | TaskItem) =>
            "nameAr" in item
              ? lang === "ar"
                ? item.nameAr
                : item.nameEn
              : lang === "ar"
              ? item.titleAr
              : item.titleEn;
          const keepName = getItemTitle(activePair.keepItem);
          const dropName = getItemTitle(activePair.dropItem);
          const handleMergeSavedPair = () => {
            if (activePair.kind === "habit") {
              const keepId = activePair.keepItem.id;
              const dropId = activePair.dropItem.id;
              setHabits((prev) => {
                const keep = prev.find((h) => h.id === keepId);
                const drop = prev.find((h) => h.id === dropId);
                if (!keep || !drop) return prev.filter((h) => h.id !== dropId);
                const seenKeys = new Set(
                  keep.checkIns.map((ci) => `${ci.dateKey}:${ci.outcome}`)
                );
                const mergedCheckIns = [...keep.checkIns];
                for (const ci of drop.checkIns) {
                  const key = `${ci.dateKey}:${ci.outcome}`;
                  if (!seenKeys.has(key)) {
                    seenKeys.add(key);
                    mergedCheckIns.push(ci);
                  }
                }
                const mergedStreak = Math.max(keep.streakDays, drop.streakDays);
                const mergedHabit: Habit = {
                  ...keep,
                  streakDays: mergedStreak,
                  checkIns: mergedCheckIns,
                };
                const renamed =
                  mergeHabitWithBilingualNames(mergedHabit, keepName)?.habit ??
                  mergedHabit;
                return prev
                  .filter((h) => h.id !== dropId)
                  .map((h) => (h.id === keepId ? renamed : h));
              });
              setHabitProofs((prev) => prev.filter((p) => p.habitId !== dropId));
              setNotificationSettings((prev) => ({
                ...prev,
                reminders: prev.reminders.filter((r) => r.habitId !== dropId),
              }));
            } else {
              handleMergeTask(activePair.keepItem.id, keepName);
              handleDeleteTask(activePair.dropItem.id);
            }
            const remaining = savedDuplicatePairs.slice(1);
            setSavedDuplicatePairs(remaining);
            if (remaining.length === 0) {
              setSavedDupBannerDismissed(true);
            }
          };

          return (
            <div
              role="status"
              data-testid="saved-duplicates-banner"
              className="mb-4 rounded-2xl border border-amber-200/90 dark:border-amber-800/60 bg-amber-50/85 dark:bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="font-semibold text-amber-950 dark:text-amber-100 min-w-0">
                {lang === "ar"
                  ? `وجدنا عناصر بنفس المعنى: «${keepName}» و«${dropName}»`
                  : `We found items with the same meaning: "${keepName}" and "${dropName}"`}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="merge-saved-duplicate-btn"
                  onClick={handleMergeSavedPair}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {lang === "ar" ? "دمج" : "Merge"}
                </button>
                <button
                  type="button"
                  data-testid="dismiss-saved-duplicate-btn"
                  onClick={() => setSavedDupBannerDismissed(true)}
                  className="min-h-[34px] px-3 py-1.5 rounded-xl border border-amber-300/80 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {lang === "ar" ? "إغلاق" : "Dismiss"}
                </button>
              </div>
            </div>
          );
        })()}
        {screen === ScreenId.DASHBOARD && (
          <DashboardScreen
            lang={lang}
            userName={userName}
            userGender={userGender}
            userProfileText={userProfileText}
            habits={activeHabits}
            tasks={tasks}
            insight={insight}
            isRefreshingInsight={isRefreshingInsight}
            onRefreshInsight={handleRefreshInsight}
            onUpdateProfileText={setUserProfileText}
            onLogHabit={handleLogHabit}
            onUndoHabitToday={handleUndoHabitToday}
            onToggleTask={handleToggleTask}
            onUpdateTaskTime={handleUpdateTaskTime}
            onAddSubTask={handleAddSubTask}
            onToggleSubTask={handleToggleSubTask}
            onDeleteSubTask={handleDeleteSubTask}
            onNavigate={setScreen}
          />
        )}

        {screen === ScreenId.HABITS && (
          <ScreenErrorBoundary
            key={`habits-eb-${recoveryNonce}`}
            lang={lang}
            onRecover={() => setRecoveryNonce((n) => n + 1)}
          >
            <HabitsScreen
              lang={lang}
              habits={habits}
              habitProofs={habitProofs}
              reminders={notificationSettings.reminders}
              globalRemindersEnabled={notificationSettings.globalEnabled}
              preselectedHabitId={preselectedHabitId}
              celebrationEvent={celebrationEvent}
              onReplayCelebration={(habitId, percent) => {
                setCelebrationEvent({ habitId, percent, key: Date.now() });
                setTrophyConfettiKey((prev) => prev + 1);
              }}
              onClearCelebration={() => setCelebrationEvent(null)}
              onClearPreselectedHabit={() => setPreselectedHabitId(null)}
              onLogHabit={handleLogHabit}
              onAwardVisionStreakBonus={handleAwardVisionStreakBonus}
              onAddHabit={handleAddHabit}
              onMergeHabit={handleMergeHabit}
              onUpdateHabitMotivation={handleUpdateHabitMotivation}
              onArchiveHabit={handleArchiveHabit}
              onRestoreHabit={handleRestoreHabit}
              onDeleteHabit={handleDeleteHabit}
              onToggleHabitProofSelected={handleToggleHabitProofSelected}
              onSelectAllHabitProofs={handleSelectAllHabitProofs}
              onClearHabitProofSelection={handleClearHabitProofSelection}
              onUpdateHabitProof={handleUpdateHabitProof}
            />
          </ScreenErrorBoundary>
        )}

        {screen === ScreenId.TASKS && (
          <TasksFocusScreen
            lang={lang}
            tasks={tasks}
            focusHistory={focusHistory}
            onRecordFocusMinutes={handleRecordFocusMinutes}
            onToggleTask={handleToggleTask}
            onAddTask={handleAddTask}
            onMergeTask={handleMergeTask}
            onUpdateTaskTime={handleUpdateTaskTime}
            onDeleteTask={handleDeleteTask}
            onAddSubTask={handleAddSubTask}
            onToggleSubTask={handleToggleSubTask}
            onDeleteSubTask={handleDeleteSubTask}
          />
        )}

        {screen === ScreenId.COACH && (
          <ScreenErrorBoundary
            key={`coach-eb-${recoveryNonce}`}
            lang={lang}
            onRecover={() => setRecoveryNonce((n) => n + 1)}
          >
            <AICoachScreen
              lang={lang}
              userName={userName}
              userGender={userGender}
              initialGoalNote={initialGoalNote}
              userProfileText={userProfileText}
              habits={activeHabits}
              tasks={tasks}
              messages={messages}
              coachProfile={coachProfile}
              learnedFacts={learnedFacts}
              onUpdateCoachProfile={handleUpdateCoachProfile}
              onExecuteTool={handleExecuteCoachTool}
              onSimulateProactiveCheckIn={() =>
                triggerProactiveFriendCheckIn(true)
              }
              onAddMessage={(msg) => setMessages((prev) => [...prev, msg])}
              onRespondHabitProposal={handleRespondHabitProposal}
              onClearChat={handleClearChat}
              onDeleteMessage={handleDeleteMessage}
              onEditMessage={handleEditMessage}
            />
          </ScreenErrorBoundary>
        )}

        {screen === ScreenId.PROFILE && (
          <ProfileScreen
            lang={lang}
            firstName={userFirstName}
            lastName={userLastName}
            userName={userName}
            userGender={userGender}
            userAvatar={userAvatar}
            userProfileText={userProfileText}
            habits={habits}
            tasks={tasks}
            focusHistory={focusHistory}
            reflections={reflections}
            habitProofs={habitProofs}
            newlyUnlockedTrophyId={newlyUnlockedTrophyId}
            unreadNotificationsCount={unreadNotificationsCount}
            onOpenNotifications={() => setNotifCenterOpen(true)}
            onUpdateProfile={(first, last, reflection, nextGender) => {
              if (
                first.trim() !== userFirstName.trim() ||
                (nextGender && nextGender !== userGender)
              ) {
                clearShortTermSummary();
              }
              setUserFirstName(first);
              setUserLastName(last);
              setUserProfileText(reflection);
              if (nextGender) {
                setUserGender(nextGender);
              }
            }}
            onUpdateAvatar={setUserAvatar}
            onSaveReflection={handleSaveReflection}
            onDeleteReflection={handleDeleteReflection}
            onDismissNewTrophy={() => setNewlyUnlockedTrophyId(null)}
            onCelebrateTrophy={(_trophyId: TrophyId) =>
              setTrophyConfettiKey((prev) => prev + 1)
            }
            onNavigate={setScreen}
          />
        )}

        {screen === ScreenId.SETTINGS && (
          <SettingsScreen
            lang={lang}
            theme={theme}
            habits={habits}
            notificationSettings={notificationSettings}
            bedtimeSettings={bedtimeSettings}
            bedtimeActive={bedtimeActive}
            onUpdateNotificationSettings={setNotificationSettings}
            onUpdateBedtimeSettings={setBedtimeSettings}
            onTriggerTestReminder={fireReminderForHabit}
            onSetTheme={setThemeWithFade}
            onToggleTheme={toggleTheme}
            onToggleLang={toggleLang}
            onReplayGuide={handleReplayGuide}
            onResetData={handleResetData}
          />
        )}
        </div>
      </SidebarLayout>

      {activeToast && (
        <SmartReminderToast
          lang={lang}
          notification={activeToast}
          placement={screen === ScreenId.COACH ? "top" : "bottom"}
          onLogNow={handleNotificationLogNow}
          onSnooze={handleNotificationSnooze}
          onAskCoach={handleNotificationAskCoach}
          onDismiss={handleNotificationDismiss}
        />
      )}

      <NotificationCenterModal
        lang={lang}
        isOpen={notifCenterOpen}
        bedtimeMutingActive={bedtimeMutingActive}
        habits={activeHabits}
        settings={notificationSettings}
        notifications={notifications}
        onClose={() => setNotifCenterOpen(false)}
        onLogHabit={handleNotificationLogNow}
        onAskCoach={handleNotificationAskCoach}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearAll={() => setNotifications([])}
        onOpenSettings={() => {
          setNotifCenterOpen(false);
          setScreen(ScreenId.SETTINGS);
        }}
      />

      {/* Warm Color-Temperature Screen Overlay for Bedtime Mode */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-[60] pointer-events-none transition-opacity duration-500 motion-reduce:transition-none bg-amber-200/30 dark:bg-amber-500/12 mix-blend-multiply dark:mix-blend-soft-light ${
          bedtimeWarmActive ? "opacity-100" : "opacity-0"
        }`}
      />

      <FirstTimeGuideModal
        lang={lang}
        isOpen={guideOpen}
        onComplete={handleCompleteGuide}
      />

        <ConfettiBurst triggerKey={trophyConfettiKey} />
      </>
    );
  }

  if (getAccessToken() && !remoteReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <>
      {screenView}
      <ConfirmDialog
        open={Boolean(activeConfirm)}
        lang={lang}
        request={activeConfirm}
        onConfirm={(taskTime) => handleConfirmAnswer(true, taskTime)}
        onCancel={() => handleConfirmAnswer(false)}
      />
      {themeCrossFade && (
        <div
          key={themeCrossFade.key}
          aria-hidden="true"
          data-testid="theme-crossfade-overlay"
          data-from-theme={themeCrossFade.fromTheme}
          className={`ma3ak-theme-crossfade fixed inset-0 z-[80] pointer-events-none ${
            themeCrossFade.fromTheme === "dark"
              ? "ma3ak-theme-crossfade-dark"
              : "ma3ak-theme-crossfade-light"
          }`}
        />
      )}
    </>
  );
}
