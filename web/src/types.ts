export type Language = "ar" | "en";

export type ThemeMode = "light" | "dark";

export type UserGender = "male" | "female";

export type UserGenderPreference = "auto" | UserGender;

export enum ScreenId {
  WELCOME = "welcome",
  AUTH = "auth",
  PROFILING = "profiling",
  DASHBOARD = "dashboard",
  HABITS = "habits",
  TASKS = "tasks",
  COACH = "coach",
  PROFILE = "profile",
  SETTINGS = "settings",
}

export type HabitType = "quit" | "build";

export type HabitCategory = "health" | "productivity" | "mind" | "social";

export type CheckInOutcome = "succeeded" | "overcame" | "relapsed";

export interface HabitCheckIn {
  id: string;
  outcome: CheckInOutcome;
  mood: number;
  craving: number;
  note?: string;
  timestamp: string;
  dateKey?: string;
  loggedHour?: number;
}

export interface Habit {
  id: string;
  nameAr: string;
  nameEn: string;
  type: HabitType;
  category: HabitCategory;
  streakDays: number;
  goalDays: number;
  unitAr: string;
  unitEn: string;
  motivationWhy?: string;
  frequency?: "daily" | "weekly";
  archived?: boolean;
  archivedAt?: string;
  translationPending?: boolean;
  checkIns: HabitCheckIn[];
}

export interface SubTaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskItem {
  id: string;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  scheduledTime?: string;
  priority?: "low" | "medium" | "high";
  completed: boolean;
  category: "health" | "work" | "mind";
  translationPending?: boolean;
  subTasks?: SubTaskItem[];
}

export type CoachPersona =
  | "funny_best_friend"
  | "supportive_friend"
  | "strict_sergeant"
  | "calm_mentor"
  | "hype_partner";

export type CoachVoiceId =
  | "Puck"
  | "Fenrir"
  | "Charon"
  | "Aoede"
  | "Kore"
  | "Zephyr";

export interface CoachProfile {
  name: string;
  persona: CoachPersona;
  voiceId: CoachVoiceId;
  customNote: string;
  onboardingCompleted: boolean;
  onboardingStep: number;
}

export interface PendingHabitProposal {
  title: string;
  type: HabitType;
  category: HabitCategory;
}

export interface CoachToolAction {
  id: string;
  type:
    | "create_task"
    | "complete_habit"
    | "create_habit"
    | "propose_habit"
    | "rename_habit"
    | "delete_habit"
    | "delete_task"
    | "update_task_time"
    | "save_user_preference";
  labelAr: string;
  labelEn: string;
  detailAr?: string;
  detailEn?: string;
  status: "success" | "not_found" | "error" | "cancelled";
}

export interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  content: string;
  timestamp: string;
  toolActions?: CoachToolAction[];
  pendingHabitProposal?: PendingHabitProposal;
  isProactive?: boolean;
}

export type CoachMemoryCategory =
  | "trigger"
  | "routine"
  | "motivation"
  | "preference"
  | "goal";

export type CoachMemoryImportance = "low" | "medium" | "high";

export interface CoachRagMemory {
  id: string;
  fact: string;
  category: CoachMemoryCategory;
  importance: CoachMemoryImportance;
  createdAt: string;
}

export interface AIInsight {
  riskPercent: number;
  headlineAr: string;
  headlineEn: string;
  recommendationAr: string;
  recommendationEn: string;
}

export type PeakPeriod = "morning" | "afternoon" | "evening" | "night";

export interface HabitReminder {
  habitId: string;
  enabled: boolean;
  peakPeriod: PeakPeriod;
  time: string; // HH:MM 24-hour format, e.g. "20:00"
  smartAdaptive: boolean;
}

export interface NotificationSettings {
  globalEnabled: boolean;
  browserPushEnabled: boolean;
  soundEnabled: boolean;
  reminders: HabitReminder[];
}

export interface SmartNotification {
  id: string;
  habitId: string;
  habitNameAr: string;
  habitNameEn: string;
  habitType: HabitType;
  peakPeriod: PeakPeriod;
  scheduledTime: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  triggeredAt: string;
  read: boolean;
  isUrgent?: boolean;
  mutedInBedtime?: boolean;
  isProactiveFriend?: boolean;
}

export type BadgeTierId =
  | "starter"
  | "bronze"
  | "silver"
  | "gold"
  | "platinum"
  | "diamond";

export interface BadgeTier {
  id: BadgeTierId;
  level: number;
  minDays: number;
  nameAr: string;
  nameEn: string;
}

export interface LevelProgress {
  totalStreakDays: number;
  currentTier: BadgeTier;
  nextTier: BadgeTier | null;
  progressPercent: number;
  daysToNext: number;
  badges: Array<BadgeTier & { unlocked: boolean }>;
}

export interface CommunityChallenge {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  type: HabitType;
  linkedHabitId: string;
  individualGoalDays: number;
  sharedGoalDays: number;
  communityBaseDays: number;
  participantsCount: number;
}

export interface DailyReflection {
  id: string;
  dateKey: string;
  timestamp: string;
  content: string;
  bedtimeMood: number; // 1..10
  sentimentScore?: number; // 0..100
}

export interface WeeklySentimentDay {
  dateKey: string;
  dayLabel: string;
  sentimentScore: number;
  moodLabel: string;
  hasEntry: boolean;
  snippet?: string;
}

export interface WeeklySentimentAnalysis {
  trendDirection: "upward" | "steady" | "recovering";
  headline: string;
  summaryParagraph: string;
  themes: string[];
  coachNote: string;
  dailyScores: WeeklySentimentDay[];
  aiGenerated: boolean;
}

export interface FocusSessionRecord {
  dateKey: string;
  minutes: number;
  sessions: number;
}

export type TrophyId =
  | "early_bird"
  | "streak_7"
  | "streak_21"
  | "urge_conqueror"
  | "all_rounder"
  | "streak_100";

export type TrophyAccent =
  | "amber"
  | "teal"
  | "blue"
  | "emerald"
  | "indigo"
  | "gold";

export interface TrophyStatus {
  id: TrophyId;
  accent: TrophyAccent;
  unlocked: boolean;
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  unitType: "days" | "checkins" | "urges" | "categories";
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  unlockContextAr?: string;
  unlockContextEn?: string;
}

export type BedtimeOverride = "auto" | "force_on" | "force_off";

export interface BedtimeSettings {
  enabled: boolean;
  startTime: string; // HH:MM 24-hour format, e.g. "22:30"
  endTime: string; // HH:MM 24-hour format, e.g. "06:30"
  muteNonEmergency: boolean;
  warmTintEnabled: boolean;
  manualOverride: BedtimeOverride;
}

export type ProofStatus = "pending" | "verified" | "rejected";

export interface HabitProofRecord {
  habitId: string;
  selected: boolean;
  status: ProofStatus;
  imageDataUrl?: string;
  imageHash?: string;
  matchScore?: number;
  aiConfidence?: number;
  aiFeedback?: string;
  detectedItems?: string[];
  verifiedAt?: string;
  visionVerifiedBadge?: boolean;
  bonusAwardedDateKey?: string;
}

export interface ProofTask {
  id: string;
  title: string;
  requirementNote?: string;
  createdAt: string;
  status: ProofStatus;
  imageDataUrl?: string;
  aiConfidence?: number;
  aiFeedback?: string;
  detectedItems?: string[];
  verifiedAt?: string;
}

export interface ProgressHabitBreakdown {
  id: string;
  name: string;
  type: HabitType;
  category: HabitCategory;
  streakDays: number;
  goalDays: number;
  goalPercent: number;
  consistencyPercent: number;
  avgMood: number | null;
  avgCraving: number | null;
}

export interface ProgressTrendPoint {
  dateKey: string;
  label: string;
  consistencyPercent: number;
  avgMood: number;
  avgCraving: number;
}

export interface ProgressCategoryStat {
  category: HabitCategory;
  habitCount: number;
  avgConsistency: number;
}

export interface ProgressAnalysisReport {
  generatedAt: string;
  rangeDays: 7 | 30 | 60 | 90;
  headline: string;
  overallSummary: string;
  strengths: string[];
  watchouts: string[];
  actionPlan: string[];
  metrics: {
    avgConsistency: number;
    bestStreak: number;
    totalStreakDays: number;
    avgMood: number | null;
    avgCraving: number | null;
    overcameCount: number;
    totalFocusMinutes: number;
    totalFocusSessions: number;
    completedTasksCount: number;
    totalTasksCount: number;
    verifiedProofCount: number;
    reflectionsCount: number;
  };
  habitBreakdowns: ProgressHabitBreakdown[];
  dailyTrend: ProgressTrendPoint[];
  categoryBreakdown: ProgressCategoryStat[];
  aiGenerated: boolean;
}

export interface ProofVerificationResult {
  verified: boolean;
  matchScore?: number;
  confidence: number;
  reason: string;
  modelUsed?: string;
  visionVerified?: boolean;
  bonusPoints?: number;
  imageHash?: string;
}

export interface ApiKeysConfig {
  groqApiKey?: string;
}


