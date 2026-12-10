import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AIInsight,
  BedtimeSettings,
  ChatMessage,
  CheckInOutcome,
  DailyReflection,
  FocusSessionRecord,
  Habit,
  HabitCategory,
  HabitProofRecord,
  HabitType,
  Language,
  NotificationSettings,
  ScreenId,
  SmartNotification,
  SubTaskItem,
  TaskItem,
  ThemeMode,
  TrophyId,
} from "./types";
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
import { formatTime, getCurrentHour, getTodayDateKey as getTodayDateKeyTZ, useTimeZone } from "./utils/timezone";
import {
  consumeOAuthRedirect,
  getStoredProfile,
  refreshAccessToken,
  signOutSupabase,
} from "./supabaseAuth";

const STORAGE_KEY = "ma3ak_app_state_v1";
const GUIDE_SEEN_KEY = "ma3ak_feature_guide_seen_v1";
// Timestamp of the last change the server has not confirmed yet. While it is
// fresh, local data wins on load so a quick refresh never loses work.
const PENDING_SAVE_KEY = "ma3ak_pending_save_at_v1";
const PENDING_SAVE_MAX_AGE_MS = 10 * 60 * 1000;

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

// Two bubbles with the same id make React and delete-by-id hit both, so every
// message from storage or the server gets a unique id.
function withUniqueMessageIds(list: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  return list.map((msg) => {
    if (msg.id && !seen.has(msg.id)) {
      seen.add(msg.id);
      return msg;
    }
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `msg-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
    seen.add(id);
    return { ...msg, id };
  });
}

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

interface PersistedState {
  screen: ScreenId;
  lang: Language;
  theme: ThemeMode;
  userFirstName: string;
  userLastName: string;
  userName: string;
  userEmail: string;
  userAvatar?: string | null;
  userProfileText: string;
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

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const loadedHabits = (parsed.habits ?? INITIAL_HABITS).map((h) => ({
        ...h,
        category: h.category ?? (h.id === "reading" ? "mind" : "health"),
        archived: Boolean(h.archived),
        archivedAt: h.archived ? h.archivedAt : undefined,
      }));
      const loadedTasks = (parsed.tasks ?? INITIAL_TASKS).map((t) => ({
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

      return {
        screen: parsed.screen ?? ScreenId.WELCOME,
        lang: parsed.lang ?? "ar",
        theme: parsed.theme ?? "light",
        userFirstName,
        userLastName,
        userName: computedFullName,
        userEmail: parsed.userEmail ?? "omar@ma3ak.app",
        userAvatar: parsed.userAvatar ?? null,
        userProfileText: parsed.userProfileText ?? "",
        habits: loadedHabits,
        tasks: loadedTasks,
        habitProofs: normalizeHabitProofs(loadedHabits, parsed.habitProofs),
        insight: parsed.insight ?? INITIAL_INSIGHT,
        messages: withUniqueMessageIds(parsed.messages ?? INITIAL_MESSAGES),
        notificationSettings: loadedNotifSettings,
        bedtimeSettings: {
          ...INITIAL_BEDTIME_SETTINGS,
          ...(parsed.bedtimeSettings ?? {}),
        },
        notifications: parsed.notifications ?? [],
        triggeredKeys: parsed.triggeredKeys ?? [],
        snoozedUntil: parsed.snoozedUntil ?? {},
        joinedChallengeIds: parsed.joinedChallengeIds ?? ["ch-smoke-free"],
        reflections: parsed.reflections ?? createInitialReflections(),
        focusHistory: parsed.focusHistory ?? createInitialFocusHistory(),
      };
    }
  } catch {
    // Ignore storage parse issues
  }
  return {
    screen: ScreenId.WELCOME,
    lang: "ar",
    theme: "light",
    userFirstName: "عمر",
    userLastName: "",
    userName: "عمر",
    userEmail: "omar@ma3ak.app",
    userAvatar: null,
    userProfileText: "",
    habits: INITIAL_HABITS,
    tasks: INITIAL_TASKS,
    habitProofs: createInitialHabitProofs(INITIAL_HABITS),
    insight: INITIAL_INSIGHT,
    messages: INITIAL_MESSAGES,
    notificationSettings: INITIAL_NOTIFICATION_SETTINGS,
    bedtimeSettings: INITIAL_BEDTIME_SETTINGS,
    notifications: [],
    triggeredKeys: [],
    snoozedUntil: {},
    joinedChallengeIds: ["ch-smoke-free"],
    reflections: createInitialReflections(),
    focusHistory: createInitialFocusHistory(),
  };
}

export default function App() {
  const timeZone = useTimeZone();
  const [initial] = useState<PersistedState>(() => loadInitialState());

  const [screen, setScreen] = useState<ScreenId>(() => {
    // Restore screen from URL hash (survives refresh) or localStorage
    try {
      const hash = window.location.hash.replace(/^#/, "");
      const params = new URLSearchParams(hash);
      const hashScreen = params.get("screen");
      if (hashScreen && Object.values(ScreenId).includes(hashScreen as ScreenId)) {
        return hashScreen as ScreenId;
      }
    } catch { /* ignore */ }
    return initial.screen;
  });
  const [lang, setLang] = useState<Language>(initial.lang);
  const [theme, setTheme] = useState<ThemeMode>(initial.theme);
  const [userFirstName, setUserFirstName] = useState<string>(initial.userFirstName);
  const [userLastName, setUserLastName] = useState<string>(initial.userLastName);
  const userName = [userFirstName.trim(), userLastName.trim()].filter(Boolean).join(" ") || "عمر";
  const [userEmail, setUserEmail] = useState<string>(initial.userEmail);
  const [userAvatar, setUserAvatar] = useState<string | null>(
    initial.userAvatar ?? null
  );
  const [userProfileText, setUserProfileText] = useState<string>(initial.userProfileText);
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
  const [backendStatus, setBackendStatus] = useState<
    "off" | "connecting" | "on" | "error"
  >("off");
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);
  const backendHydratedRef = useRef(false);
  const backendTokenRef = useRef<string | null>(null);
  const backendSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPayloadRef = useRef<PersistedState | null>(null);

  // One save at a time. Sending several PUTs at once makes an older payload
  // finish after a newer one and wipe the newest change.
  const saveInFlightRef = useRef(false);
  const pendingSaveBodyRef = useRef<string | null>(null);

  const saveToBackendNow = useCallback(() => {
    if (!backendTokenRef.current || !backendHydratedRef.current) return;
    if (pendingSaveBodyRef.current === null) return;
    if (saveInFlightRef.current) return; // the running save picks up the newest body

    const body = pendingSaveBodyRef.current;
    pendingSaveBodyRef.current = null;
    saveInFlightRef.current = true;

    const finish = (ok: boolean) => {
      saveInFlightRef.current = false;
      if (!ok) setBackendStatus("error");
      if (pendingSaveBodyRef.current !== null) {
        saveToBackendNow();
        return;
      }
      // The change is on the server only when nothing newer is waiting.
      if (ok) {
        try {
          localStorage.removeItem(PENDING_SAVE_KEY);
        } catch {
          // Ignore storage errors
        }
      }
    };

    const put = (token: string, allowRefresh: boolean) => {
      fetch("/api/state", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body,
      })
        .then(async (res) => {
          // An old token must not throw the change away: get a new one and retry.
          if (res.status === 401 && allowRefresh) {
            const fresh = await refreshAccessToken();
            if (fresh) {
              backendTokenRef.current = fresh;
              put(fresh, false);
              return;
            }
          }
          finish(res.ok);
        })
        .catch(() => finish(false));
    };

    put(backendTokenRef.current, true);
  }, []);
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
  const [themeCrossFade, setThemeCrossFade] = useState<{
    key: number;
    fromTheme: ThemeMode;
  } | null>(null);
  const themeTransitionTimerRef = useRef<number | null>(null);
  const themeOverlayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
      }
      if (themeOverlayTimerRef.current !== null) {
        window.clearTimeout(themeOverlayTimerRef.current);
      }
    };
  }, []);

  // Show simple first-time user feature guide once upon entering the main app
  useEffect(() => {
    const isOnboarding =
      screen === ScreenId.WELCOME ||
      screen === ScreenId.AUTH ||
      screen === ScreenId.PROFILING;
    if (isOnboarding) return;
    try {
      if (localStorage.getItem(GUIDE_SEEN_KEY) !== "true") {
        setGuideOpen(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [screen]);

  const handleCompleteGuide = useCallback(() => {
    setGuideOpen(false);
    try {
      localStorage.setItem(GUIDE_SEEN_KEY, "true");
    } catch {
      // Ignore storage errors
    }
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

  // Hydrate from the Ma3ak backend when an API token is provided (?token=, the
  // auth test page, a previous session, or a fresh sign-in). Falls back to local demo data.
  const hydrateFromBackend = useCallback((token: string | null) => {
    if (!token) {
      setBackendStatus("off");
      return;
    }

    backendTokenRef.current = token;
    sessionStorage.setItem("ma3ak_api_token", token);
    setBackendStatus("connecting");

    const unsavedLocalChange = (() => {
      try {
        const stamp = Number(localStorage.getItem(PENDING_SAVE_KEY) ?? 0);
        return stamp > 0 && Date.now() - stamp < PENDING_SAVE_MAX_AGE_MS;
      } catch {
        return false;
      }
    })();

    const loadState = async (
      tokenValue: string,
      allowRefresh: boolean
    ): Promise<PersistedState> => {
      const res = await fetch("/api/state", {
        headers: { Authorization: `Bearer ${tokenValue}` },
      });
      if (res.status === 401 && allowRefresh) {
        const fresh = await refreshAccessToken();
        if (fresh) {
          backendTokenRef.current = fresh;
          return loadState(fresh, false);
        }
      }
      if (!res.ok) throw new Error(`http ${res.status}`);
      return (await res.json()) as PersistedState;
    };

    loadState(token, true)
      .then((state) => {
        const googleProfile = getStoredProfile();
        const remoteEmail = state.userEmail ?? "";
        const resumeScreen = state.screen ?? ScreenId.DASHBOARD;
        // A profile row only exists after the user saved once, so a signed-in
        // account without a server profile still gets its Google name/photo.
        // Google already supplies the name and photo, so it skips profiling.
        const googleNeedsNoProfiling =
          Boolean(googleProfile?.email) &&
          (!remoteEmail ||
            resumeScreen === ScreenId.PROFILING ||
            resumeScreen === ScreenId.WELCOME);
        if (googleNeedsNoProfiling) {
          setScreen(ScreenId.DASHBOARD);
        } else if (!remoteEmail) {
          setScreen(ScreenId.PROFILING);
        }
        // Otherwise: keep current screen (from localStorage) — don't reset to dashboard on refresh
        setLang(state.lang ?? "ar");
        setTheme(state.theme ?? "light");
        // Prefer local (localStorage) profile values over backend when they are
        // non-empty, so a refresh never wipes a name change that was saved locally.
        setUserFirstName((prev) => (prev && prev.trim() ? prev : state.userFirstName || googleProfile?.firstName || ""));
        setUserLastName((prev) => (prev && prev.trim() ? prev : state.userLastName || googleProfile?.lastName || ""));
        setUserEmail((prev) => (prev && prev.trim() ? prev : remoteEmail || googleProfile?.email || ""));
        setUserAvatar((prev) => (prev ? prev : state.userAvatar ?? googleProfile?.avatarUrl ?? null));
        setUserProfileText((prev) => (prev && prev.trim() ? prev : state.userProfileText || ""));
        // Merge backend habits with local (localStorage) habits: prefer the
        // version with more progress (higher streakDays / more check-ins) so a
        // refresh never wipes level progress that was saved locally.
        setHabits((prev) => {
          const remote = state.habits ?? [];
          if (prev.length === 0) return remote;
          return remote.map((rh) => {
            const local = prev.find((lh) => lh.id === rh.id);
            if (!local) return rh;
            const remoteStreak = rh.streakDays ?? 0;
            const localCheckIns = local.checkIns?.length ?? 0;
            const remoteCheckIns = rh.checkIns?.length ?? 0;
            // Backend recalculates streakDays from check-ins (source of truth).
            // Prefer backend's streakDays; only use local checkIns if backend has fewer.
            if (remoteCheckIns >= localCheckIns) {
              return rh;
            }
            // Local has more check-ins (save didn't complete) — keep local check-ins
            // but recalculate streak from them on next save. Use backend streak as baseline.
            return { ...rh, checkIns: local.checkIns, streakDays: Math.max(remoteStreak, local.streakDays ?? 0) };
          });
        });
        setTasks(state.tasks ?? []);
        setHabitProofs(state.habitProofs ?? []);
        setInsight(state.insight ?? INITIAL_INSIGHT);
        setMessages(withUniqueMessageIds(state.messages ?? []));
        setNotificationSettings(state.notificationSettings ?? INITIAL_NOTIFICATION_SETTINGS);
        setBedtimeSettings(state.bedtimeSettings ?? INITIAL_BEDTIME_SETTINGS);
        setNotifications(state.notifications ?? []);
        setTriggeredKeys(state.triggeredKeys ?? []);
        setSnoozedUntil(state.snoozedUntil ?? {});
        setJoinedChallengeIds(state.joinedChallengeIds ?? []);
        setReflections(state.reflections ?? []);
        setFocusHistory(state.focusHistory ?? []);
        backendHydratedRef.current = true;
        setBackendStatus("on");

        // A refresh right after a change can beat a slow save. In that case keep
        // the local copy and push it again instead of overwriting it.
        if (unsavedLocalChange) {
          try {
            const storedRaw = localStorage.getItem(STORAGE_KEY);
            const stored = storedRaw ? (JSON.parse(storedRaw) as Partial<PersistedState>) : null;
            if (stored) {
              setHabits((prev) => stored.habits ?? prev);
              setTasks(stored.tasks ?? []);
              setHabitProofs(stored.habitProofs ?? []);
              setInsight(stored.insight ?? INITIAL_INSIGHT);
              setMessages(withUniqueMessageIds(stored.messages ?? []));
              setNotificationSettings(
                stored.notificationSettings ?? INITIAL_NOTIFICATION_SETTINGS
              );
              setBedtimeSettings(stored.bedtimeSettings ?? INITIAL_BEDTIME_SETTINGS);
              setNotifications(stored.notifications ?? []);
              setTriggeredKeys(stored.triggeredKeys ?? []);
              setSnoozedUntil(stored.snoozedUntil ?? {});
              setJoinedChallengeIds(stored.joinedChallengeIds ?? []);
              setReflections(stored.reflections ?? []);
              setFocusHistory(stored.focusHistory ?? []);
              pendingSaveBodyRef.current = storedRaw;
              window.setTimeout(() => saveToBackendNow(), 0);
            }
          } catch {
            // A broken local copy is not worth failing hydration for.
          }
        }
      })
      .catch(() => setBackendStatus("error"));
  }, [saveToBackendNow]);

  useEffect(() => {
    // A Google redirect back from Supabase carries the session in the URL hash.
    const oauthSession = consumeOAuthRedirect();
    // Google already gave us the name and photo, so a fresh sign-in goes
    // straight to the app instead of an onboarding/profile form.
    if (oauthSession) {
      setScreen(ScreenId.DASHBOARD);
    }
    const fromQuery = new URLSearchParams(window.location.search).get("token");
    hydrateFromBackend(
      oauthSession?.token ||
        fromQuery ||
        localStorage.getItem("ma3ak_test_token") ||
        sessionStorage.getItem("ma3ak_api_token")
    );
  }, [hydrateFromBackend]);

  // Keep URL hash in sync with current screen (survives refresh)
  useEffect(() => {
    try {
      const hash = `#screen=${screen}`;
      if (window.location.hash !== hash) {
        window.history.replaceState(null, "", hash);
      }
    } catch { /* ignore */ }
  }, [screen]);

  // Persist app state
  useEffect(() => {
    let payload: PersistedState | null = null;
    try {
      payload = {
        screen,
        lang,
        theme,
        userFirstName,
        userLastName,
        userName,
        userEmail,
        userAvatar,
        userProfileText,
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
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      latestPayloadRef.current = payload;
    } catch {
      // Ignore quota errors
    }

    // When connected to the backend, push changes (debounced) so the server is
    // the source of truth. skips the initial render until hydration completes.
    if (payload && backendTokenRef.current && backendHydratedRef.current) {
      pendingSaveBodyRef.current = JSON.stringify(payload);
      try {
        localStorage.setItem(PENDING_SAVE_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      if (backendSaveTimerRef.current) clearTimeout(backendSaveTimerRef.current);
      backendSaveTimerRef.current = setTimeout(() => saveToBackendNow(), 250);
    }
  }, [
    screen,
    lang,
    theme,
    userFirstName,
    userLastName,
    userName,
    userEmail,
    userAvatar,
    userProfileText,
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

  // Flush a pending save when the tab is hidden or closed, so a quick refresh
  // right after a change still reaches the server.
  useEffect(() => {
    const flush = () => {
      const body = pendingSaveBodyRef.current;
      const token = backendTokenRef.current;
      if (!body || !token || saveInFlightRef.current) return;
      pendingSaveBodyRef.current = null;
      try {
        fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body,
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Ignore: the page is going away.
      }
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, []);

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

  // Peak-time & snooze reminder scheduler (checks every 10s when signed in)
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
      const currentHHMM = `${String(getCurrentHour(timeZone)).padStart(2, "0")}:${String(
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
    };

    checkSchedule();
    const intervalId = window.setInterval(checkSchedule, 10000);
    return () => window.clearInterval(intervalId);
  }, [
    screen,
    habits,
    notificationSettings,
    snoozedUntil,
    triggeredKeys,
    fireReminderForHabit,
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

  const handleToggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task))
    );
  };

  const handleAddTask = (title: string) => {
    setTasks((prev) => [
      {
        id: `t-${Date.now()}`,
        titleAr: title,
        titleEn: title,
        durationMinutes: 25,
        completed: false,
        category: "work",
        subTasks: [],
      },
      ...prev,
    ]);
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleUpdateTaskTime = (
    taskId: string,
    durationMinutes: number,
    scheduledTime?: string
  ) => {
    const clampedMinutes = Math.max(1, Math.min(240, Math.round(durationMinutes)));
    const cleanedTime = scheduledTime?.trim() || undefined;
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? {
              ...task,
              durationMinutes: clampedMinutes,
              scheduledTime: cleanedTime,
            }
          : task
      )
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
    note: string
  ) => {
    const targetHabit = habits.find((h) => h.id === habitId);
    if (targetHabit && outcome !== "relapsed") {
      const prevMilestones = computeHabitMilestones(targetHabit);
      const nextMilestones = computeHabitMilestones({
        ...targetHabit,
        streakDays: targetHabit.streakDays + 1,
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
          outcome === "relapsed" ? 0 : h.streakDays + 1;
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
              // Cairo date, not the device date, so a late-night check-in lands
              // on the right day.
              dateKey: getTodayDateKeyTZ(timeZone),
              loggedHour: getCurrentHour(timeZone),
              timestamp: formatTime(new Date(), lang === "ar" ? "ar" : "en", timeZone),
            },
            ...h.checkIns,
          ],
        };
      })
    );

    // Save immediately (not debounced) so level progress (streakDays) persists
    // even if the user refreshes right after checking in.
    setTimeout(() => saveToBackendNow(), 0);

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
    const todayKey = getTodayDateKeyTZ(timeZone);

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

    // Save immediately so level progress persists after refresh
    setTimeout(() => saveToBackendNow(), 0);
  };

  const handleAddHabit = (
    name: string,
    type: HabitType,
    goalDays: number,
    category: HabitCategory = "health"
  ) => {
    const newHabit: Habit = {
      id: `h-${Date.now()}`,
      nameAr: name,
      nameEn: name,
      type,
      category,
      streakDays: 0,
      goalDays,
      unitAr: "أيام",
      unitEn: "days",
      checkIns: [],
    };
    setHabits((prev) => [...prev, newHabit]);
    setHabitProofs((prev) => [
      ...prev,
      { habitId: newHabit.id, selected: false, status: "pending" },
    ]);
    setNotificationSettings((prev) => ({
      ...prev,
      reminders: prev.reminders.some((r) => r.habitId === newHabit.id)
        ? prev.reminders
        : [...prev.reminders, createDefaultReminderForHabit(newHabit)],
    }));
  };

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

  const handleDeleteHabit = (habitId: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== habitId));
    setHabitProofs((prev) => prev.filter((p) => p.habitId !== habitId));
    setNotificationSettings((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.habitId !== habitId),
    }));
    if (preselectedHabitId === habitId) {
      setPreselectedHabitId(null);
    }
  };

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

  const handleEditMessage = (id: string, nextContent: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === id && m.role === "user" ? { ...m, content: nextContent } : m
      )
    );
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
      timestamp: formatTime(new Date(), lang === "ar" ? "ar" : "en", timeZone),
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
    const todayKey = getTodayDateKeyTZ(timeZone);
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
    setUserAvatar(null);
    setUserProfileText("");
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
    localStorage.removeItem(STORAGE_KEY);
  };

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
  const activeHabits = habits.filter((h) => !h.archived);

  let screenView: React.ReactNode = null;

  // Unauthenticated onboarding flow: Screen 1 -> Screen 2 -> Screen 3
  if (screen === ScreenId.WELCOME) {
    screenView = (
      <WelcomeScreen
        lang={lang}
        theme={theme}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
        onStart={() => setScreen(ScreenId.AUTH)}
      />
    );
  } else if (screen === ScreenId.AUTH) {
    screenView = (
      <AuthScreen
        lang={lang}
        theme={theme}
        defaultFirstName={userFirstName}
        defaultLastName={userLastName}
        defaultEmail={userEmail}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
        onBack={() => setScreen(ScreenId.WELCOME)}
        onAuthenticated={(first, last, email, avatarUrl, accessToken) => {
          setUserFirstName(first);
          setUserLastName(last);
          setUserEmail(email);
          if (avatarUrl !== undefined) {
            setUserAvatar(avatarUrl);
          }
          if (accessToken) {
            hydrateFromBackend(accessToken);
          }
          setScreen(ScreenId.PROFILING);
        }}
      />
    );
  } else if (screen === ScreenId.PROFILING) {
    screenView = (
      <ProfilingScreen
        lang={lang}
        theme={theme}
        initialFirstName={userFirstName}
        initialLastName={userLastName}
        initialText={userProfileText}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
        onSaveAndContinue={(text, first, last) => {
          setUserProfileText(text);
          if (first.trim()) setUserFirstName(first.trim());
          setUserLastName(last.trim());
          setScreen(ScreenId.DASHBOARD);
          setGuideOpen(true);
          // Save immediately so profile changes persist after refresh
          setTimeout(() => saveToBackendNow(), 0);
        }}
        onSkip={() => {
          setScreen(ScreenId.DASHBOARD);
          setGuideOpen(true);
        }}
      />
    );
  } else {
    // Main Authenticated App Shell (Screens 4, 5, 6, 7 + Settings)
    screenView = (
      <>
        <SidebarLayout
        lang={lang}
        theme={theme}
        userName={userName}
        userAvatar={userAvatar}
        habits={habits}
        bedtimeActive={bedtimeActive}
        activeScreen={screen}
        unreadNotificationsCount={unreadNotificationsCount}
        onUpdateAvatar={(url) => { setUserAvatar(url); setTimeout(() => saveToBackendNow(), 0); }}
        onOpenNotifications={() => setNotifCenterOpen(true)}
        onNavigate={setScreen}
        onToggleTheme={toggleTheme}
        onToggleBedtime={handleToggleBedtimeQuick}
        onToggleLang={toggleLang}
        onLogout={() => {
          void signOutSupabase();
          try {
            localStorage.removeItem(PENDING_SAVE_KEY);
          } catch {
            // Ignore storage errors
          }
          backendTokenRef.current = null;
          backendHydratedRef.current = false;
          setBackendStatus("off");
          setScreen(ScreenId.WELCOME);
        }}
      >
        <div key={screen} className="min-w-0 max-w-full">
        {screen === ScreenId.DASHBOARD && (
          <DashboardScreen
            lang={lang}
            userName={userName}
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
            onAddHabit={handleAddHabit}
            onUpdateHabitMotivation={handleUpdateHabitMotivation}
            onArchiveHabit={handleArchiveHabit}
            onRestoreHabit={handleRestoreHabit}
            onDeleteHabit={handleDeleteHabit}
            onToggleHabitProofSelected={handleToggleHabitProofSelected}
            onSelectAllHabitProofs={handleSelectAllHabitProofs}
            onClearHabitProofSelection={handleClearHabitProofSelection}
            onUpdateHabitProof={handleUpdateHabitProof}
          />
        )}

        {screen === ScreenId.TASKS && (
          <TasksFocusScreen
            lang={lang}
            tasks={tasks}
            focusHistory={focusHistory}
            onRecordFocusMinutes={handleRecordFocusMinutes}
            onToggleTask={handleToggleTask}
            onAddTask={handleAddTask}
            onDeleteTask={handleDeleteTask}
            onAddSubTask={handleAddSubTask}
            onToggleSubTask={handleToggleSubTask}
            onDeleteSubTask={handleDeleteSubTask}
          />
        )}

        {screen === ScreenId.COACH && (
          <AICoachScreen
            lang={lang}
            userName={userName}
            userProfileText={userProfileText}
            habits={activeHabits}
            messages={messages}
            onAddMessage={(msg) => setMessages((prev) => [...prev, msg])}
            onEditMessage={handleEditMessage}
          />
        )}

        {screen === ScreenId.PROFILE && (
          <ProfileScreen
            lang={lang}
            firstName={userFirstName}
            lastName={userLastName}
            userName={userName}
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
            onUpdateProfile={(first, last, reflection) => {
              setUserFirstName(first);
              setUserLastName(last);
              setUserProfileText(reflection);
              // Save immediately so profile changes persist after refresh
              setTimeout(() => saveToBackendNow(), 0);
            }}
            onUpdateAvatar={(url) => { setUserAvatar(url); setTimeout(() => saveToBackendNow(), 0); }}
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

  return (
    <>
      {screenView}
      {!isOnline && (
        <div
          className="fixed top-0 left-0 right-0 z-[90] bg-red-600 text-white text-center py-2 px-4 text-sm font-semibold shadow-lg"
        >
          ⚠️ لا يوجد اتصال بالإنترنت — العمل في وضع عدم الاتصال
        </div>
      )}
      {backendStatus !== "off" && (
        <div
          data-testid="backend-status"
          className={`fixed bottom-3 left-3 z-[70] rounded-full px-3 py-1 text-xs font-semibold shadow ${
            backendStatus === "on"
              ? "bg-emerald-600 text-white"
              : backendStatus === "connecting"
              ? "bg-amber-500 text-white"
              : "bg-red-600 text-white"
          }`}
        >
          {backendStatus === "on"
            ? "متصل بالسيرفر"
            : backendStatus === "connecting"
            ? "جارٍ الاتصال…"
            : "فشل الاتصال — أعد تسجيل الدخول"}
        </div>
      )}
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
