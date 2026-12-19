import {
  ApiKeysConfig,
  ChatMessage,
  CoachPersona,
  CoachProfile,
  CoachToolAction,
  CoachVoiceId,
  Language,
  PendingHabitProposal,
  ProofVerificationResult,
  UserGenderPreference,
} from "../types";
import {
  clearCachedVerifiedProofForToday,
  clearCoachRagMemories,
  clearShortTermSummary,
  computeImageHash,
  getCachedVerifiedProofForToday,
  getTodayProofDateKey,
  hasSubmittedProofImageForHabit,
  normalizeProofCacheKey,
  readCoachMemoryFacts,
  readCoachRagMemories,
  readShortTermSummary,
  recordSubmittedProofImageForHabit,
  retrieveRelevantRagMemories,
  safeStorage,
  saveCachedVerifiedProofForToday,
  saveCoachMemoryFacts,
  saveCoachRagMemory,
  updateShortTermSummary,
} from "./memoryService";
import {
  prepareArabicTextForEgyptianSpeech,
  selectPreferredSpeechVoice,
} from "../utils/egyptianTts";
import {
  buildUnifiedCoachSystemPrompt,
  buildUserNickname,
  classifyCoachQuery,
  detectEffectiveCoachLang,
  isReadOnlyStatusQuestion as isReadOnlyQuestionShared,
  sanitizeCoachReplyText,
} from "../utils/coachPrompt";
import {
  analyzeUserNameAndTitle,
  prepareTtsTextForGender,
  type DetectedGender,
} from "../utils/nameTitleModel";
import { parseHabitConcept } from "../utils/habitDuplicateModel";

export {
  clearCachedVerifiedProofForToday,
  clearCoachRagMemories,
  clearShortTermSummary,
  computeImageHash,
  getCachedVerifiedProofForToday,
  hasSubmittedProofImageForHabit,
  readCoachMemoryFacts,
  readCoachRagMemories,
  readShortTermSummary,
  recordSubmittedProofImageForHabit,
  retrieveRelevantRagMemories,
  safeStorage,
  saveCachedVerifiedProofForToday,
  saveCoachMemoryFacts,
  saveCoachRagMemory,
  updateShortTermSummary,
};

const API_KEYS_STORAGE_KEY = "ma3ak_api_keys_v1";
const WORKING_GROQ_MODEL_KEY = "ma3ak_working_groq_model";
const DEFAULT_FETCH_TIMEOUT_MS = 12000;
const MAX_PROOF_IMAGE_BYTES = 15 * 1024 * 1024;

const GROQ_CHAT_MODELS = [
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
] as const;

const AI_MODEL_STORAGE_KEY = "ma3ak_ai_model";

export const AI_MODEL_OPTIONS = [
  { id: "auto", provider: "auto", nameAr: "تلقائي (أفضل موديل متاح)", nameEn: "Auto (best available)" },
  { id: "gemini:gemini-3.5-flash-lite", provider: "gemini", nameAr: "Gemini 3.5 Flash Lite", nameEn: "Gemini 3.5 Flash Lite" },
  { id: "groq:openai/gpt-oss-20b", provider: "groq", nameAr: "GPT-OSS 20B (سريع)", nameEn: "GPT-OSS 20B (Fast)" },
  { id: "groq:openai/gpt-oss-120b", provider: "groq", nameAr: "GPT-OSS 120B (أذكى)", nameEn: "GPT-OSS 120B (Smart)" },
  { id: "groq:qwen/qwen3.8-27b", provider: "groq", nameAr: "Qwen 3.8 27B (متوازن)", nameEn: "Qwen 3.8 27B (Balanced)" },
] as const;

export function getPreferredAiModel(): string {
  const saved = safeStorage.getString(AI_MODEL_STORAGE_KEY, "auto").trim();
  return AI_MODEL_OPTIONS.some((m) => m.id === saved) ? saved : "auto";
}

export function setPreferredAiModel(modelId: string): void {
  const valid = AI_MODEL_OPTIONS.some((m) => m.id === modelId) ? modelId : "auto";
  safeStorage.setString(AI_MODEL_STORAGE_KEY, valid);
}

export type CoachChatMode = "onboarding" | "daily" | "proactive_checkin";
export type CoachTimeOfDay = "morning" | "afternoon" | "evening" | "late_night";

export interface CoachAppStateSummary {
  userName: string;
  userGender?: UserGenderPreference;
  lang: Language;
  initialGoalNote: string;
  userProfileText: string;
  learnedFacts: string[];
  currentTime?: string;
  dayOfWeek?: string;
  timeOfDay?: CoachTimeOfDay;
  habits: Array<{
    id: string;
    name: string;
    type: "quit" | "build";
    streakDays: number;
    goalDays: number;
    doneToday: boolean;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    completed: boolean;
    scheduledTime?: string;
    priority?: "low" | "medium" | "high";
  }>;
}

export type CoachToolName =
  | "create_task"
  | "complete_habit"
  | "create_habit"
  | "propose_habit"
  | "rename_habit"
  | "delete_habit"
  | "delete_task"
  | "update_task_time"
  | "save_user_preference";

export interface ToolExecutionResult {
  action: CoachToolAction;
  toolOutput: Record<string, unknown>;
}

export type ExecuteCoachToolFn = (
  name: CoachToolName,
  args: Record<string, unknown>
) => Promise<ToolExecutionResult> | ToolExecutionResult;

export interface SendCoachMessageResult {
  reply: string;
  executedActions: CoachToolAction[];
  habitProposal?: PendingHabitProposal;
  modelUsed: string;
}

export type KeySourceStatus = "env" | "local" | "missing";
export type GeminiServerStatus = "server" | "missing";

export interface ApiKeysStatus {
  gemini: GeminiServerStatus;
  groq: KeySourceStatus;
  groqPreview: string;
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timerId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timerId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

function cleanEnvKey(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed === "MY_GROQ_API_KEY" ||
    trimmed === "undefined"
  ) {
    return "";
  }
  return trimmed;
}

export function getStoredApiKeys(): ApiKeysConfig {
  const parsed = safeStorage.getJSON<ApiKeysConfig>(API_KEYS_STORAGE_KEY, {});
  return {
    groqApiKey:
      typeof parsed?.groqApiKey === "string" ? parsed.groqApiKey.trim() : "",
  };
}

let groqUnavailableUntil = 0;
const GROQ_COOLDOWN_MS = 5 * 60 * 1000;

export function isGroqTemporarilyUnavailable(): boolean {
  return Date.now() < groqUnavailableUntil;
}

export function markGroqTemporarilyUnavailable(): void {
  groqUnavailableUntil = Date.now() + GROQ_COOLDOWN_MS;
}

export function clearGroqCooldown(): void {
  groqUnavailableUntil = 0;
}

export function saveStoredApiKeys(keys: ApiKeysConfig): void {
  clearGroqCooldown();
  const payload: ApiKeysConfig = {
    groqApiKey: keys.groqApiKey?.trim() || undefined,
  };
  if (!payload.groqApiKey) {
    safeStorage.removeItem(API_KEYS_STORAGE_KEY);
  } else {
    safeStorage.setJSON(API_KEYS_STORAGE_KEY, payload);
  }
}

export function getGroqApiKey(): string {
  const stored = getStoredApiKeys().groqApiKey?.trim();
  if (stored) return stored;
  return cleanEnvKey(import.meta.env.VITE_GROQ_API_KEY);
}

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

export function getApiKeysStatus(
  geminiServerStatus: GeminiServerStatus = "server"
): ApiKeysStatus {
  const stored = getStoredApiKeys();
  const envGroq = cleanEnvKey(import.meta.env.VITE_GROQ_API_KEY);
  const groqLocal = stored.groqApiKey?.trim() || "";

  const groq: KeySourceStatus = groqLocal
    ? "local"
    : envGroq
    ? "env"
    : "missing";

  return {
    gemini: geminiServerStatus,
    groq,
    groqPreview: maskKey(groqLocal || envGroq),
  };
}

export async function fetchServerGeminiStatus(): Promise<GeminiServerStatus> {
  try {
    const res = await fetchWithTimeout("/api/gemini/status", {}, 6000);
    if (!res.ok) return "missing";
    const data = (await res.json()) as { configured?: boolean };
    return data.configured ? "server" : "missing";
  } catch {
    return "missing";
  }
}

export function isQuitHabitTitle(
  habitType: "quit" | "build" | undefined,
  habitTitle: string
): boolean {
  if (habitType === "quit") return true;
  const cleaned = habitTitle.trim();
  if (!cleaned) return false;
  if (parseHabitConcept(cleaned, habitType ?? null).typeUsed === "quit") {
    return true;
  }
  return (
    /\b(quit|stop|no)\b/i.test(cleaned) ||
    /(ترك|إقلاع|الاقلاع|بدون)/.test(cleaned)
  );
}

const TITLE_TRANSLATION_CACHE = new Map<string, string>();

export async function translateHabitTitle(
  text: string,
  targetLang: Language,
  kind: "habit" | "task" = "habit"
): Promise<string | null> {
  const cleaned = text.trim();
  if (!cleaned) return null;

  const cacheKey = `${kind}:${targetLang}:${cleaned.toLowerCase()}`;
  const cached = TITLE_TRANSLATION_CACHE.get(cacheKey);
  if (cached) return cached;

  const cleanResult = (raw: string | null | undefined): string | null => {
    if (!raw || typeof raw !== "string") return null;
    const stripped = raw
      .trim()
      .replace(/^["'«“]|["'»”]$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!stripped || stripped.toLowerCase() === cleaned.toLowerCase()) {
      return null;
    }
    TITLE_TRANSLATION_CACHE.set(cacheKey, stripped);
    return stripped;
  };

  try {
    const res = await fetchWithTimeout(
      "/api/habits/translate-name",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: cleaned,
          from: targetLang === "en" ? "ar" : "en",
          kind,
        }),
      },
      8000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        nameAr?: string;
        nameEn?: string;
        fallback?: boolean;
      };
      if (!data?.fallback) {
        const candidate = targetLang === "en" ? data?.nameEn : data?.nameAr;
        const parsed = cleanResult(candidate);
        if (parsed) return parsed;
      }
    }
  } catch {
    // Fall back silently to /api/translate or null
  }

  try {
    const res = await fetchWithTimeout(
      "/api/translate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleaned, targetLang, kind }),
      },
      7000
    );
    if (res.ok) {
      const data = (await res.json()) as { translatedText?: string | null };
      const parsed = cleanResult(data?.translatedText);
      if (parsed) return parsed;
    }
  } catch {
    // Never throw on network failure
  }

  return null;
}

export function stripMarkdownJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

export function validateProofImageFile(
  file: File,
  lang: Language = "ar"
): string | null {
  const isImageMime = file.type.toLowerCase().startsWith("image/");
  const isImageExt = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(
    file.name
  );
  if (!isImageMime && !isImageExt) {
    return lang === "ar"
      ? "يرجى اختيار ملف صورة صالح (JPG أو PNG أو WEBP)."
      : "Please select a valid image file (JPG, PNG, or WEBP).";
  }
  if (file.size > MAX_PROOF_IMAGE_BYTES) {
    return lang === "ar"
      ? "حجم الصورة يتجاوز الحد الأقصى (15 ميجابايت). يرجى اختيار صورة أصغر."
      : "Image exceeds the 15MB limit. Please choose a smaller photo.";
  }
  return null;
}

const inFlightProofRequests = new Map<string, Promise<ProofVerificationResult>>();

export async function compressImageToBase64(
  file: File,
  lang: Language = "ar"
): Promise<{
  base64: string;
  mimeType: string;
  dataUrl: string;
}> {
  const validationError = validateProofImageFile(file, lang);
  if (validationError) {
    throw new Error(validationError);
  }

  return new Promise((resolve, reject) => {
    const canUseObjectUrl =
      typeof URL !== "undefined" && typeof URL.createObjectURL === "function";

    const processImageElement = (img: HTMLImageElement, fallbackDataUrl?: string) => {
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        if (fallbackDataUrl) {
          const commaIdx = fallbackDataUrl.indexOf(",");
          resolve({
            dataUrl: fallbackDataUrl,
            base64:
              commaIdx >= 0
                ? fallbackDataUrl.slice(commaIdx + 1)
                : fallbackDataUrl,
            mimeType: file.type || "image/jpeg",
          });
          return;
        }
        reject(
          new Error(
            lang === "ar"
              ? "تعذر تجهيز الصورة في المتصفح."
              : "Could not process image in browser."
          )
        );
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const outUrl = canvas.toDataURL("image/jpeg", 0.72);
      const commaIdx = outUrl.indexOf(",");
      resolve({
        dataUrl: outUrl,
        base64: commaIdx >= 0 ? outUrl.slice(commaIdx + 1) : outUrl,
        mimeType: "image/jpeg",
      });
    };

    if (canUseObjectUrl) {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          processImageElement(img);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(
          new Error(
            lang === "ar"
              ? "ملف الصورة غير صالح أو تالف."
              : "Invalid or corrupted image file."
          )
        );
      };
      img.src = objectUrl;
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result ?? "");
      const img = new Image();
      img.onload = () => processImageElement(img, rawUrl);
      img.onerror = () =>
        reject(
          new Error(
            lang === "ar"
              ? "ملف الصورة غير صالح."
              : "Invalid image file."
          )
        );
      img.src = rawUrl;
    };
    reader.onerror = () =>
      reject(
        new Error(
          lang === "ar" ? "فشل قراءة ملف الصورة." : "Failed to read image file."
        )
      );
    reader.readAsDataURL(file);
  });
}

export async function verifyHabitProof(
  base64Image: string,
  mimeType: string,
  habitTitle: string,
  lang: Language = "ar",
  habitType?: "quit" | "build",
  habitId?: string
): Promise<ProofVerificationResult> {
  const cacheKey = habitId || habitTitle;
  const imageHash = computeImageHash(base64Image);

  if (hasSubmittedProofImageForHabit(cacheKey, imageHash)) {
    throw new Error(
      lang === "ar"
        ? "تم إرسال هذه الصورة بالفعل لهذه العادة. يرجى رفع صورة جديدة."
        : "This exact image was already submitted for this habit. Please upload a new photo."
    );
  }

  const cached = getCachedVerifiedProofForToday(cacheKey);
  if (cached) {
    return cached;
  }

  const dedupKey = `${getTodayProofDateKey()}:${normalizeProofCacheKey(cacheKey)}:${imageHash}`;
  const existingRequest = inFlightProofRequests.get(dedupKey);
  if (existingRequest) {
    return existingRequest;
  }

  const resolvedType: "quit" | "build" = isQuitHabitTitle(habitType, habitTitle)
    ? "quit"
    : "build";

  const requestPromise = (async (): Promise<ProofVerificationResult> => {
    const response = await fetchWithTimeout(
      "/api/habits/verify-proof",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskTitle: habitTitle,
          habitTitle,
          habitType: resolvedType,
          imageBase64: base64Image,
          mimeType: mimeType || "image/jpeg",
          lang,
        }),
      },
      DEFAULT_FETCH_TIMEOUT_MS
    );

    const rawBody = await response.text().catch(() => "");
    let data: {
      verified?: unknown;
      matchScore?: unknown;
      confidence?: unknown;
      reason?: unknown;
      feedback?: unknown;
      modelUsed?: unknown;
      error?: unknown;
    } = {};
    if (rawBody.trim()) {
      try {
        data = JSON.parse(stripMarkdownJsonFences(rawBody)) as typeof data;
      } catch {
        data = {};
      }
    }

    if (!response.ok) {
      throw new Error(
        typeof data.error === "string" && data.error.trim()
          ? data.error.trim()
          : lang === "ar"
          ? "تعذر التحقق من الصورة عبر الخادم."
          : "Failed to verify proof image on server."
      );
    }

    const rawScore = Number(data.matchScore ?? data.confidence);
    const matchScore = Number.isFinite(rawScore)
      ? rawScore > 0 && rawScore <= 1
        ? Math.max(0, Math.min(100, Math.round(rawScore * 100)))
        : Math.max(0, Math.min(100, Math.round(rawScore)))
      : 0;

    // Hard TypeScript gate: never trust boolean alone; require verified === true && matchScore >= 80
    const isTrulyVerified = data.verified === true && matchScore >= 80;

    const rawReason =
      typeof data.reason === "string" && data.reason.trim()
        ? data.reason.trim()
        : typeof data.feedback === "string" && data.feedback.trim()
        ? data.feedback.trim()
        : "";

    const reason =
      rawReason ||
      (isTrulyVerified
        ? lang === "ar"
          ? "الصورة مطابقة بوضوح لإتمام العادة اليوم."
          : "The photo clearly supports completing this habit today."
        : lang === "ar"
        ? "الصورة لا تُظهر دليلاً مباشراً ومطابقاً لهذه العادة."
        : "The photo does not match or show clear visual evidence of this habit.");

    const visionVerified = isTrulyVerified;
    const bonusPoints = isTrulyVerified ? 1 : 0;

    const result: ProofVerificationResult = {
      verified: isTrulyVerified,
      matchScore,
      confidence: matchScore,
      reason,
      modelUsed:
        typeof data.modelUsed === "string" && data.modelUsed.trim()
          ? data.modelUsed.trim()
          : "gemini-3.5-flash-lite",
      visionVerified,
      bonusPoints,
      imageHash,
    };

    recordSubmittedProofImageForHabit(cacheKey, imageHash);
    if (isTrulyVerified) {
      saveCachedVerifiedProofForToday(cacheKey, result);
    }

    return result;
  })();

  inFlightProofRequests.set(dedupKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightProofRequests.delete(dedupKey);
  }
}

const GROQ_COACH_TOOLS = [
  {
    type: "function",
    function: {
      name: "create_task",
      description:
        "ALWAYS call this tool right away when the user asks to add, create, or schedule a task—even if a similar task appears in [CURRENT APP STATE] (the app runs meaning-based duplicate detection and shows the already-exists, rename, or add popup automatically). Always provide both title_ar and title_en. Only pass scheduled_time or duration_minutes if the user explicitly said them; NEVER invent a time. NEVER call for read-only status checks.",
      parameters: {
        type: "object",
        properties: {
          title_ar: {
            type: "string",
            description: "Natural concise Arabic title of the task to create",
          },
          title_en: {
            type: "string",
            description: "Natural concise English title of the task to create",
          },
          title: {
            type: "string",
            description: "Optional legacy concise title of the task to create",
          },
          scheduled_time: {
            type: "string",
            description:
              "Optional 24-hour time 'HH:MM' ONLY if the user explicitly stated a time (e.g. '20:30'). NEVER invent a time.",
          },
          duration_minutes: {
            type: "number",
            description:
              "Optional duration in minutes ONLY if the user explicitly stated a duration (e.g. 90).",
          },
          dueTime: {
            type: "string",
            description: "Optional legacy time alias if explicitly stated",
          },
          priority: {
            type: "string",
            enum: ["low", "medium", "high"],
            description: "Task priority level",
          },
        },
        required: ["title_ar", "title_en"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "complete_habit",
      description:
        "ONLY call this tool when the user explicitly reports completing a specific habit today or commands you to mark it done. NEVER call this tool for questions, status checks, or counting existing habits/tasks.",
      parameters: {
        type: "object",
        properties: {
          habitName: {
            type: "string",
            description: "Name (or partial match) of the habit completed today",
          },
        },
        required: ["habitName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_habit",
      description:
        "ALWAYS call this tool right away when the user asks OR agrees to add a habit—even if a similar habit appears in [CURRENT APP STATE] (the app runs meaning-based duplicate detection and shows the already-exists, rename, or add popup automatically). Always provide both title_ar and title_en. NEVER call for read-only questions.",
      parameters: {
        type: "object",
        properties: {
          title_ar: {
            type: "string",
            description: "Natural concise Arabic name of the new habit",
          },
          title_en: {
            type: "string",
            description: "Natural concise English name of the new habit",
          },
          title: {
            type: "string",
            description: "Clear name of the new habit",
          },
          type: {
            type: "string",
            enum: ["build", "quit"],
            description: "build to form a good habit, quit to break a bad habit",
          },
          category: {
            type: "string",
            enum: ["health", "productivity", "mind", "social"],
            description: "Habit category",
          },
          frequency: {
            type: "string",
            enum: ["daily", "weekly"],
            description: "How often the habit should be tracked",
          },
        },
        required: ["title_ar", "title_en"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_habit",
      description:
        "Call ONLY when the user complains about or struggles with a NEW addiction or compulsive bad habit NOT already in [CURRENT APP STATE] (e.g., addicted to coffee, social media, vape, sugar, shisha, gaming). Asks the user via Yes/No buttons before adding—NEVER call create_habit directly for complaints unless explicitly requested.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Clear quit habit name e.g. 'الإقلاع عن القهوة' or 'Quit Social Media'",
          },
          subject: {
            type: "string",
            description: "Short addiction subject e.g. 'القهوة' or 'Social Media'",
          },
          category: {
            type: "string",
            enum: ["health", "productivity", "mind", "social"],
            description: "Habit category",
          },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "rename_habit",
      description:
        "Rename an existing habit when the user asks to change its name (e.g., 'غيّر اسم عادة الماء إلى شرب كوب ماء', 'rename Water to Drink a glass of water'). Always provide both new_title_ar and new_title_en. The UI confirmation popup asks the user before applying.",
      parameters: {
        type: "object",
        properties: {
          habitName: {
            type: "string",
            description: "Current name of the existing habit to rename",
          },
          new_title_ar: {
            type: "string",
            description: "New natural Arabic name for the habit",
          },
          new_title_en: {
            type: "string",
            description: "New natural English name for the habit",
          },
        },
        required: ["habitName", "new_title_ar", "new_title_en"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_habit",
      description:
        "Call this tool to remove or delete an existing habit when the user asks OR agrees to a coach recommendation (e.g., 'شيلها', 'امسح العادة', 'yes remove it'). Pass the exact full habit name to avoid ambiguity. NEVER call for read-only questions.",
      parameters: {
        type: "object",
        properties: {
          habitName: {
            type: "string",
            description: "Full exact or clear name of the habit to remove",
          },
        },
        required: ["habitName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_task",
      description:
        "ONLY call this tool when the user explicitly commands or asks to delete or remove an existing task by title. NEVER call this tool for questions or status checks.",
      parameters: {
        type: "object",
        properties: {
          taskTitle: {
            type: "string",
            description: "Title (or partial match) of the task to delete",
          },
        },
        required: ["taskTitle"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task_time",
      description:
        "Change the scheduled time and/or duration in minutes of an existing task (including old or completed tasks) when the user asks to reschedule or adjust its time/duration.",
      parameters: {
        type: "object",
        properties: {
          taskName: {
            type: "string",
            description: "Title (or partial match) of the task to update",
          },
          scheduled_time: {
            type: "string",
            description:
              "New 24-hour time 'HH:MM' (e.g. '09:15', '20:30'), or empty string '' to clear the scheduled time",
          },
          duration_minutes: {
            type: "number",
            description: "Optional new duration in minutes",
          },
        },
        required: ["taskName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "save_user_preference",
      description:
        "Persist an important learned fact, trigger, routine preference, motivation, or onboarding answer about the user for long-term coaching memory.",
      parameters: {
        type: "object",
        properties: {
          fact: {
            type: "string",
            description: "A concise factual memory about the user",
          },
          category: {
            type: "string",
            enum: ["trigger", "routine", "motivation", "preference", "goal"],
            description: "Memory category for long-term retrieval",
          },
          importance: {
            type: "string",
            enum: ["low", "medium", "high"],
            description: "Importance level for future coaching priority",
          },
        },
        required: ["fact"],
      },
    },
  },
] as const;

interface GroqMessagePayload {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

interface GroqCompletionResponse {
  choices?: Array<{
    message?: {
      role?: string;
      content?: string | null;
      tool_calls?: Array<{
        id: string;
        type: "function";
        function: {
          name: string;
          arguments: string;
        };
      }>;
    };
  }>;
}

function isDisallowedGroqModel(modelId: string): boolean {
  const lower = modelId.trim().toLowerCase();
  return (
    !lower ||
    lower.includes("whisper") ||
    lower.includes("guard") ||
    lower.includes("tts") ||
    lower.includes("orpheus") ||
    lower.includes("playai") ||
    lower.includes("llama-3.1-8b-instant") ||
    lower.includes("allam") ||
    lower.includes("compound") ||
    lower.includes("distil") ||
    lower.includes("batched")
  );
}

async function fetchDynamicGroqChatModels(
  apiKey: string,
  excludeModels: ReadonlySet<string>
): Promise<string[]> {
  try {
    const res = await fetchWithTimeout(
      "https://api.groq.com/openai/v1/models",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      },
      DEFAULT_FETCH_TIMEOUT_MS
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{ id?: string; active?: boolean }>;
    };
    const list = Array.isArray(json.data) ? json.data : [];
    return list
      .filter((item) => {
        if (!item?.id || item.active === false) return false;
        if (isDisallowedGroqModel(item.id)) return false;
        return !excludeModels.has(item.id);
      })
      .slice(0, 2)
      .map((item) => item.id as string);
  } catch {
    return [];
  }
}

function getCachedWorkingGroqModel(): string | null {
  const cached = safeStorage.getString(WORKING_GROQ_MODEL_KEY, "").trim();
  if (!cached || isDisallowedGroqModel(cached)) return null;
  return cached;
}

function setCachedWorkingGroqModel(modelId: string): void {
  if (!isDisallowedGroqModel(modelId)) {
    safeStorage.setString(WORKING_GROQ_MODEL_KEY, modelId);
  }
}

function clearCachedWorkingGroqModel(modelId?: string): void {
  const current = safeStorage.getString(WORKING_GROQ_MODEL_KEY, "");
  if (!modelId || current === modelId) {
    safeStorage.removeItem(WORKING_GROQ_MODEL_KEY);
  }
}

type StreamedToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export function sanitizeCoachOutput(raw: string): string {
  return sanitizeCoachReplyText(raw);
}

export const sanitizeCoachText = sanitizeCoachOutput;

async function readGroqResponse(
  response: Response,
  onStreamDelta?: (partialText: string) => void
): Promise<GroqCompletionResponse> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    return (await response.json()) as GroqCompletionResponse;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullContent = "";
  const toolCallsByIndex = new Map<number, StreamedToolCall>();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newlineIdx: number;
    while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newlineIdx).trim();
      buffer = buffer.slice(newlineIdx + 1);
      if (!line || !line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;

      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{
            delta?: {
              content?: string | null;
              tool_calls?: Array<{
                index?: number;
                id?: string;
                function?: { name?: string; arguments?: string };
              }>;
            };
          }>;
        };

        const delta = parsed.choices?.[0]?.delta;
        if (!delta) continue;

        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = typeof tc.index === "number" ? tc.index : 0;
            const existing = toolCallsByIndex.get(idx) ?? {
              id: tc.id || `call_${idx}_${Date.now()}`,
              type: "function" as const,
              function: { name: "", arguments: "" },
            };
            if (tc.id) existing.id = tc.id;
            if (tc.function?.name) existing.function.name += tc.function.name;
            if (tc.function?.arguments) {
              existing.function.arguments += tc.function.arguments;
            }
            toolCallsByIndex.set(idx, existing);
          }
        }

        if (typeof delta.content === "string" && delta.content.length > 0) {
          fullContent += delta.content;
          if (
            onStreamDelta &&
            toolCallsByIndex.size === 0 &&
            !/<(?:function|tool_call)/i.test(fullContent)
          ) {
            const cleaned = sanitizeCoachOutput(fullContent);
            if (cleaned) {
              onStreamDelta(cleaned);
            }
          }
        }
      } catch {
        // Ignore partial/malformed SSE chunk
      }
    }
  }

  const assembledTools = Array.from(toolCallsByIndex.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, tc]) => tc)
    .filter((tc) => Boolean(tc.function.name));

  return {
    choices: [
      {
        message: {
          role: "assistant",
          content: fullContent || null,
          ...(assembledTools.length > 0 ? { tool_calls: assembledTools } : {}),
        },
      },
    ],
  };
}

async function callGroqWithFallback(
  apiKey: string,
  payloadBuilder: (model: string) => Record<string, unknown>,
  onStreamDelta?: (partialText: string) => void
): Promise<{ data: GroqCompletionResponse; modelUsed: string }> {
  let lastError: Error | null = null;
  let shouldTryDynamicDiscovery = false;

  const cachedModel = getCachedWorkingGroqModel();
  const prioritizedModels: string[] = [];
  if (cachedModel) prioritizedModels.push(cachedModel);
  for (const m of GROQ_CHAT_MODELS) {
    if (!prioritizedModels.includes(m)) prioritizedModels.push(m);
  }

  const trySingleModel = async (
    model: string
  ): Promise<
    | { ok: true; data: GroqCompletionResponse }
    | { ok: false; retryable: boolean; error: Error }
  > => {
    try {
      const response = await fetchWithTimeout(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payloadBuilder(model)),
        },
        DEFAULT_FETCH_TIMEOUT_MS
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        const error = new Error(
          errText
            ? `Groq HTTP ${response.status}: ${errText.slice(0, 200)}`
            : `Groq HTTP ${response.status}`
        );
        if (
          response.status === 404 ||
          response.status === 429 ||
          response.status === 503
        ) {
          return { ok: false, retryable: true, error };
        }
        return { ok: false, retryable: false, error };
      }

      const data = await readGroqResponse(response, onStreamDelta);
      return { ok: true, data };
    } catch (err) {
      return {
        ok: false,
        retryable: true,
        error: err instanceof Error ? err : new Error("Groq request failed"),
      };
    }
  };

  for (const model of prioritizedModels) {
    const attempt = await trySingleModel(model);
    if (attempt.ok) {
      setCachedWorkingGroqModel(model);
      return { data: attempt.data, modelUsed: model };
    }
    if (model === cachedModel) {
      clearCachedWorkingGroqModel(model);
    }
    lastError = attempt.error;
    if (!attempt.retryable) {
      throw attempt.error;
    }
    shouldTryDynamicDiscovery = true;
  }

  if (shouldTryDynamicDiscovery) {
    const tried = new Set<string>(prioritizedModels);
    const dynamicModels = await fetchDynamicGroqChatModels(apiKey, tried);
    for (const dynamicModel of dynamicModels) {
      const attempt = await trySingleModel(dynamicModel);
      if (attempt.ok) {
        setCachedWorkingGroqModel(dynamicModel);
        return { data: attempt.data, modelUsed: dynamicModel };
      }
      lastError = attempt.error;
      if (!attempt.retryable) {
        markGroqTemporarilyUnavailable();
        throw attempt.error;
      }
    }
  }

  markGroqTemporarilyUnavailable();
  throw lastError ?? new Error("Groq chat completion failed");
}

export async function transcribeAudioWithGroq(
  audioBlob: Blob,
  lang: Language = "ar"
): Promise<string> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error(
      lang === "ar"
        ? "مفتاح Groq API غير مضاف."
        : "Groq API key is missing."
    );
  }

  const mime = (audioBlob.type || "audio/webm").toLowerCase();
  const ext =
    mime.includes("mp4") || mime.includes("m4a")
      ? "m4a"
      : mime.includes("ogg")
      ? "ogg"
      : mime.includes("wav")
      ? "wav"
      : mime.includes("mpeg") || mime.includes("mp3")
      ? "mp3"
      : "webm";

  const formData = new FormData();
  formData.append(
    "file",
    new File([audioBlob], `voice-note.${ext}`, {
      type: audioBlob.type || "audio/webm",
    })
  );
  formData.append("model", "whisper-large-v3-turbo");
  formData.append("response_format", "json");
  formData.append(
    "prompt",
    lang === "ar"
      ? "محادثة صوتية باللهجة المصرية أو العربية الفصحى أو الإنجليزية عن العادات اليومية."
      : "Voice message in English or Arabic about daily habits."
  );

  const response = await fetchWithTimeout(
    "https://api.groq.com/openai/v1/audio/transcriptions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    },
    DEFAULT_FETCH_TIMEOUT_MS
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      errText
        ? `Groq Whisper HTTP ${response.status}: ${errText.slice(0, 160)}`
        : `Groq Whisper HTTP ${response.status}`
    );
  }

  const data = (await response.json()) as { text?: string };
  return data.text?.trim() ?? "";
}

export function cleanTextForSpeech(
  rawText: string,
  gender: DetectedGender = "unknown"
): string {
  const prepared = prepareArabicTextForEgyptianSpeech(sanitizeCoachOutput(rawText));
  return prepareTtsTextForGender(prepared, gender);
}

export function detectSpeechLanguage(
  text: string,
  fallbackLang: Language = "ar"
): "ar" | "en" {
  const hasArabic = /[\u0600-\u06FF]/.test(text);
  if (hasArabic) {
    const arCount = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
    const enCount = (text.match(/[A-Za-z]/g) ?? []).length;
    return arCount >= enCount || enCount === 0 ? "ar" : "en";
  }
  if (/[A-Za-z]/.test(text)) {
    return "en";
  }
  return fallbackLang;
}

let unlockedAudioCtx: AudioContext | null = null;
let activeAudioBufferSource: AudioBufferSourceNode | null = null;
const activeScheduledSources = new Set<AudioBufferSourceNode>();
let activeSpeechSessionId = 0;
let activeSpeechUtterance: SpeechSynthesisUtterance | null = null;
let activeSpeechAudio: HTMLAudioElement | null = null;
let activeSpeechBlobUrl: string | null = null;
let activeSpeechEndCb: (() => void) | null = null;
let activeSpeechFetchController: AbortController | null = null;
let isPageUnloading = false;

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    isPageUnloading = true;
    activeSpeechFetchController?.abort();
  });
  window.addEventListener("beforeunload", () => {
    isPageUnloading = true;
    activeSpeechFetchController?.abort();
  });
}

export function unlockBrowserAudio(): void {
  if (typeof window === "undefined") return;
  try {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    }
  } catch {
    // Ignore speechSynthesis priming errors
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      if (!unlockedAudioCtx) {
        unlockedAudioCtx = new AudioCtx();
      }
      if (unlockedAudioCtx.state === "suspended") {
        void unlockedAudioCtx.resume().catch(() => undefined);
      }
      const buffer = unlockedAudioCtx.createBuffer(1, 1, 22050);
      const source = unlockedAudioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(unlockedAudioCtx.destination);
      source.start(0);
    }
  } catch {
    // Ignore Web Audio unlock errors in restricted environments
  }
}

export function stopSpeechPlayback(): void {
  activeSpeechSessionId += 1;

  if (activeSpeechFetchController) {
    try {
      activeSpeechFetchController.abort();
    } catch {
      // Ignore abort errors
    }
    activeSpeechFetchController = null;
  }

  if (activeAudioBufferSource) {
    try {
      activeAudioBufferSource.onended = null;
      activeAudioBufferSource.stop();
      activeAudioBufferSource.disconnect();
    } catch {
      // Ignore AudioBufferSource stop errors
    }
    activeAudioBufferSource = null;
  }

  if (activeScheduledSources.size > 0) {
    for (const source of Array.from(activeScheduledSources)) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore scheduled source stop errors
      }
    }
    activeScheduledSources.clear();
  }

  if (activeSpeechAudio) {
    try {
      activeSpeechAudio.onended = null;
      activeSpeechAudio.onerror = null;
      activeSpeechAudio.pause();
      activeSpeechAudio.removeAttribute("src");
      activeSpeechAudio.load();
    } catch {
      // Ignore audio pause errors
    }
    activeSpeechAudio = null;
  }

  if (activeSpeechBlobUrl) {
    try {
      URL.revokeObjectURL(activeSpeechBlobUrl);
    } catch {
      // Ignore revoke errors
    }
    activeSpeechBlobUrl = null;
  }

  activeSpeechUtterance = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel errors
    }
  }

  const endCb = activeSpeechEndCb;
  activeSpeechEndCb = null;
  endCb?.();
}

export const stopSpeaking = stopSpeechPlayback;

async function loadSpeechVoices(
  timeoutMs = 300
): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return [];
  }
  const initial = window.speechSynthesis.getVoices();
  if (initial.length > 0) return initial;

  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.("voiceschanged", onVoices);
      resolve(window.speechSynthesis.getVoices());
    };
    const onVoices = () => finish();
    const timer = window.setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener?.("voiceschanged", onVoices);
  });
}

export function pickBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  speechLang: "ar" | "en",
  voiceId: CoachVoiceId = "Puck"
): SpeechSynthesisVoice | null {
  return selectPreferredSpeechVoice(voices, speechLang, voiceId);
}

function base64AudioToPlayableBlobUrl(
  base64Audio: string,
  mimeType = "audio/wav"
): string {
  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const hasRiffHeader =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;

  const lowerMime = mimeType.toLowerCase();
  if (
    !hasRiffHeader &&
    (lowerMime.includes("pcm") ||
      lowerMime.includes("l16") ||
      lowerMime === "audio/wav")
  ) {
    const rateMatch = lowerMime.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
    const wavBytes = new Uint8Array(44 + bytes.length);
    const view = new DataView(wavBytes.buffer);
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        wavBytes[offset + i] = str.charCodeAt(i);
      }
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + bytes.length, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, bytes.length, true);
    wavBytes.set(bytes, 44);
    return URL.createObjectURL(new Blob([wavBytes], { type: "audio/wav" }));
  }

  return URL.createObjectURL(
    new Blob([bytes], { type: hasRiffHeader ? "audio/wav" : mimeType })
  );
}

export const DEFAULT_COACH_VOICE_ID: CoachVoiceId = "Puck";
const COACH_VOICE_STORAGE_KEY = "ma3ak_coach_voice_id";

export interface CoachVoiceOption {
  id: CoachVoiceId;
  gender: "male" | "female";
  nameAr: string;
  nameEn: string;
  vibeAr: string;
  vibeEn: string;
  descriptionAr: string;
  descriptionEn: string;
  sampleAr: string;
  sampleEn: string;
}

export const COACH_VOICES: readonly CoachVoiceOption[] = [
  {
    id: "Puck",
    gender: "male",
    nameAr: "أطلس — مصري ومرح",
    nameEn: "Puck (Atlas · Upbeat)",
    vibeAr: "شبابي · صاحبك الهزار",
    vibeEn: "Upbeat & Witty",
    descriptionAr:
      "صوت مصري قاهري طبيعي ودمه خفيف بأسلوب صاحبك الهزار، صافي في كل الشخصيات.",
    descriptionEn: "Natural, witty best-friend male voice across every persona.",
    sampleAr:
      "إزيك يا صاحبي! يلا بينا نخلص مهام النهاردة من غير كسل، أنا معاك خطوة بخطوة!",
    sampleEn: "Hey! Ready to crush your goals today? Let's get moving together!",
  },
  {
    id: "Fenrir",
    gender: "male",
    nameAr: "طارق — حماسي وقوي",
    nameEn: "Fenrir (Tarek · Bold)",
    vibeAr: "حماسي وقوي",
    vibeEn: "Energetic & Deep",
    descriptionAr:
      "صوت رجالي مصري قوي ومليان طاقة، يديك دفعة حقيقية وقت التسويف.",
    descriptionEn: "Energetic, deep male coach voice.",
    sampleAr:
      "يلا يا نجم! مفيش وقت للتأجيل، ركّز عشرين دقيقة دلوقتي وهتشوف الفرق بنفسك!",
    sampleEn: "Let's go champ! Zero excuses, give me twenty focused minutes right now!",
  },
  {
    id: "Charon",
    gender: "male",
    nameAr: "حكيم — مصري رايق",
    nameEn: "Charon (Hakeem · Calm)",
    vibeAr: "هادي · صاحبك الهزار",
    vibeEn: "Calm & Grounded",
    descriptionAr:
      "صوت مصري قاهري دافي ورايق بلكنة مصرية طبيعية وأسلوب مريح ومشجع.",
    descriptionEn: "Warm, grounded Cairo male mentor voice with clear delivery.",
    sampleAr:
      "اهدا وخد نفس عميق يا صاحبي، خطوة صغيرة النهاردة بهدوء أهم من أي استعجال.",
    sampleEn: "Take a calm breath, friend. One steady step today beats rushing.",
  },
  {
    id: "Aoede",
    gender: "female",
    nameAr: "سلمى — مصرية دافية",
    nameEn: "Aoede (Salma · Warm)",
    vibeAr: "ودودة · صاحبك الهزار",
    vibeEn: "Warm & Expressive",
    descriptionAr:
      "صوت مصري نسائي قاهري دافي ودمه خفيف بأسلوب صاحبك الهزار، مريح في كل الشخصيات.",
    descriptionEn: "Warm, natural Cairo female best-friend voice across every persona.",
    sampleAr:
      "أهلاً بيك يا فنان! مبسوطة إني معاك النهاردة، يلا نبدأ بخطوة بسيطة وتفرح بإنجازك!",
    sampleEn: "Hey there! So happy to cheer you on today—let's start with one easy win!",
  },
  {
    id: "Kore",
    gender: "female",
    nameAr: "نور — مصرية واضحة",
    nameEn: "Kore (Nour · Crisp)",
    vibeAr: "واضحة · صاحبك الهزار",
    vibeEn: "Crisp & Bright",
    descriptionAr:
      "صوت مصري نسائي صافي وواضح بلهجة قاهرية طبيعية وتشجيع قريب من القلب.",
    descriptionEn: "Crisp, clear Cairo female voice with friendly best-friend warmth.",
    sampleAr:
      "صباح النشاط! أنا جاهزة نرتب مهامك سوا ونخلي يومك النهاردة ماشي على المسطرة!",
    sampleEn: "Good energy! I'm ready to organize your tasks and lock in your streak!",
  },
  {
    id: "Zephyr",
    gender: "female",
    nameAr: "ليلى — مصرية هادية",
    nameEn: "Zephyr (Layla · Soft)",
    vibeAr: "مريحة · صاحبك الهزار",
    vibeEn: "Soft & Relaxed",
    descriptionAr:
      "صوت مصري نسائي ناعم ومريح للأذن بلهجة مصرية طبيعية هادية وودودة.",
    descriptionEn: "Soft, soothing Cairo female voice with warm relaxed pacing.",
    sampleAr:
      "روّق بالك وخد لحظة لنفسك، كل خطوة هادية بتعملها النهاردة بتقربك من هدفك.",
    sampleEn: "Take a gentle pause for yourself. Every quiet step brings you closer.",
  },
] as const;

const VALID_VOICE_ID_SET = new Set<CoachVoiceId>(
  COACH_VOICES.map((v) => v.id)
);

export function normalizeCoachVoiceId(raw?: string | null): CoachVoiceId {
  if (raw && VALID_VOICE_ID_SET.has(raw as CoachVoiceId)) {
    return raw as CoachVoiceId;
  }
  return DEFAULT_COACH_VOICE_ID;
}

export function getStoredCoachVoiceId(): CoachVoiceId {
  const raw = safeStorage.getString(COACH_VOICE_STORAGE_KEY);
  return normalizeCoachVoiceId(raw);
}

export function setStoredCoachVoiceId(voiceId: CoachVoiceId): void {
  safeStorage.setString(COACH_VOICE_STORAGE_KEY, normalizeCoachVoiceId(voiceId));
}

const ttsAudioCache = new Map<
  string,
  { audioBase64: string; mimeType: string; engine: string }
>();

export interface SpeakTextOptions {
  langHint?: Language;
  voiceId?: CoachVoiceId;
  persona?: CoachPersona;
  preferGeminiVoice?: boolean;
  userGender?: DetectedGender | UserGenderPreference;
  userName?: string;
  onError?: (errMsg: string) => void;
}

export const FALLBACK_VOICE_PROFILES: Record<
  CoachVoiceId,
  { seVoiceAr: string; seVoiceEn: string; pitch: number; rate: number }
> = {
  Puck: { seVoiceAr: "Zeina", seVoiceEn: "Russell", pitch: 1.0, rate: 1.0 },
  Fenrir: { seVoiceAr: "Zeina", seVoiceEn: "Matthew", pitch: 0.96, rate: 1.01 },
  Charon: { seVoiceAr: "Zeina", seVoiceEn: "Brian", pitch: 1.0, rate: 1.0 },
  Aoede: { seVoiceAr: "Zeina", seVoiceEn: "Joanna", pitch: 1.0, rate: 1.0 },
  Kore: { seVoiceAr: "Zeina", seVoiceEn: "Salli", pitch: 1.0, rate: 1.0 },
  Zephyr: { seVoiceAr: "Zeina", seVoiceEn: "Amy", pitch: 1.0, rate: 1.0 },
};

export function resolveActiveCoachVoiceId(
  overrideVoiceId?: CoachVoiceId
): CoachVoiceId {
  if (overrideVoiceId) {
    return normalizeCoachVoiceId(overrideVoiceId);
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const rawProfile = window.localStorage.getItem("ma3ak_coach_profile");
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile) as { voiceId?: string };
        if (parsed?.voiceId) {
          return normalizeCoachVoiceId(parsed.voiceId);
        }
      }
    }
  } catch {
    // Ignore malformed JSON in localStorage
  }
  return getStoredCoachVoiceId();
}

export function saveCoachProfileVoiceSnapshot(
  patch: Partial<CoachProfile> & { voiceId: CoachVoiceId }
): void {
  const normalizedVoice = normalizeCoachVoiceId(patch.voiceId);
  setStoredCoachVoiceId(normalizedVoice);
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const existingRaw = window.localStorage.getItem("ma3ak_coach_profile");
      const existing = existingRaw
        ? (JSON.parse(existingRaw) as Record<string, unknown>)
        : {};
      window.localStorage.setItem(
        "ma3ak_coach_profile",
        JSON.stringify({
          ...existing,
          ...patch,
          voiceId: normalizedVoice,
        })
      );
    }
  } catch {
    // Ignore storage quota/access errors
  }
}

function base64ToUint8Array(base64Audio: string): Uint8Array {
  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodePcmChunksToWavBase64(
  chunks: Uint8Array[],
  totalPcmBytes: number,
  sampleRate = 24000
): string {
  const wavBytes = new Uint8Array(44 + totalPcmBytes);
  const view = new DataView(wavBytes.buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      wavBytes[offset + i] = str.charCodeAt(i);
    }
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalPcmBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, totalPcmBytes, true);

  let offset = 44;
  for (const chunk of chunks) {
    wavBytes.set(chunk, offset);
    offset += chunk.length;
  }

  let binary = "";
  const blockSize = 0x8000;
  for (let i = 0; i < wavBytes.length; i += blockSize) {
    binary += String.fromCharCode(...wavBytes.subarray(i, i + blockSize));
  }
  return btoa(binary);
}

async function ensureRunningAudioContext(): Promise<AudioContext | null> {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!unlockedAudioCtx) {
      unlockedAudioCtx = new AudioCtx();
    }
    if (unlockedAudioCtx.state === "suspended") {
      await Promise.race([
        unlockedAudioCtx.resume().catch(() => undefined),
        new Promise<void>((resolve) => setTimeout(resolve, 160)),
      ]);
    }
    return unlockedAudioCtx.state === "running" ? unlockedAudioCtx : null;
  } catch {
    return null;
  }
}

async function playAudioPayloadWithFallback(
  audioBase64: string,
  mimeType: string,
  sessionId: number,
  finishOnce: () => void
): Promise<void> {
  const blobUrl = base64AudioToPlayableBlobUrl(audioBase64, mimeType);
  if (sessionId !== activeSpeechSessionId) {
    URL.revokeObjectURL(blobUrl);
    return;
  }

  activeSpeechBlobUrl = blobUrl;
  const audio = new Audio();
  activeSpeechAudio = audio;

  const cleanupAudio = () => {
    if (activeSpeechAudio === audio) {
      audio.onended = null;
      audio.onerror = null;
      activeSpeechAudio = null;
    }
    if (activeSpeechBlobUrl === blobUrl) {
      URL.revokeObjectURL(blobUrl);
      activeSpeechBlobUrl = null;
    }
    finishOnce();
  };

  try {
    audio.onended = null;
    audio.onerror = null;
    audio.muted = false;
    audio.playbackRate = 1.0;
    const extAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    extAudio.preservesPitch = true;
    extAudio.mozPreservesPitch = true;
    extAudio.webkitPreservesPitch = true;
    audio.src = blobUrl;
    audio.onended = cleanupAudio;
    audio.onerror = cleanupAudio;
    await audio.play();
    return;
  } catch (htmlPlayErr) {
    // If HTMLAudioElement.play() was blocked after async fetch, decode & play on unlocked AudioContext
    if (unlockedAudioCtx && typeof unlockedAudioCtx.decodeAudioData === "function") {
      try {
        if (unlockedAudioCtx.state === "suspended") {
          await unlockedAudioCtx.resume();
        }
        const rawBytes = base64ToUint8Array(audioBase64);
        const arrayBuf = rawBytes.buffer.slice(
          rawBytes.byteOffset,
          rawBytes.byteOffset + rawBytes.byteLength
        ) as ArrayBuffer;
        const decoded = await unlockedAudioCtx.decodeAudioData(arrayBuf);
        if (sessionId !== activeSpeechSessionId) {
          cleanupAudio();
          return;
        }
        const source = unlockedAudioCtx.createBufferSource();
        source.buffer = decoded;
        source.playbackRate.value = 1.0;
        source.connect(unlockedAudioCtx.destination);
        activeAudioBufferSource = source;
        source.onended = () => {
          if (activeAudioBufferSource === source) {
            activeAudioBufferSource = null;
          }
          cleanupAudio();
        };
        source.start(0);
        return;
      } catch {
        // Fall through to rethrow original error
      }
    }
    if (activeSpeechAudio === audio) {
      activeSpeechAudio = null;
    }
    if (activeSpeechBlobUrl === blobUrl) {
      URL.revokeObjectURL(blobUrl);
      activeSpeechBlobUrl = null;
    }
    throw htmlPlayErr;
  }
}

export async function playGeminiArabicTTS(
  text: string,
  onEnd?: () => void,
  options?: {
    langHint?: Language;
    voiceId?: CoachVoiceId;
    persona?: CoachPersona;
    userGender?: DetectedGender;
    onError?: (errMsg: string) => void;
    sessionId?: number;
    finishOnce?: () => void;
    deferFinishOnError?: boolean;
  }
): Promise<{ ok: boolean; error?: string; aborted?: boolean }> {
  const resolvedGender: DetectedGender = options?.userGender ?? "unknown";
  const cleanedText = cleanTextForSpeech(text, resolvedGender);
  let sessionId = options?.sessionId;
  let finishOnce = options?.finishOnce;

  if (sessionId === undefined || !finishOnce) {
    stopSpeechPlayback();
    if (!cleanedText) {
      onEnd?.();
      return { ok: true };
    }
    unlockBrowserAudio();
    sessionId = ++activeSpeechSessionId;
    let localFinished = false;
    finishOnce = () => {
      if (localFinished) return;
      localFinished = true;
      if (activeSpeechEndCb === finishOnce) {
        activeSpeechEndCb = null;
      }
      onEnd?.();
    };
    activeSpeechEndCb = finishOnce;
  } else if (!cleanedText) {
    finishOnce();
    return { ok: true };
  }

  const speechLang = detectSpeechLanguage(
    cleanedText,
    options?.langHint ?? "ar"
  );
  const selectedVoiceId = resolveActiveCoachVoiceId(options?.voiceId);
  const activePersona: CoachPersona = options?.persona ?? "funny_best_friend";
  const cacheKey = `eg-v5|${selectedVoiceId}|${speechLang}|${resolvedGender}|${cleanedText}`;

  if (sessionId !== activeSpeechSessionId || isPageUnloading) {
    return { ok: false, aborted: true };
  }

  const tryStreamingPcmPlayback = async (): Promise<
    "played" | "fallback" | "aborted"
  > => {
    const ctx = await ensureRunningAudioContext();
    if (!ctx || sessionId !== activeSpeechSessionId || isPageUnloading) {
      return sessionId !== activeSpeechSessionId || isPageUnloading
        ? "aborted"
        : "fallback";
    }

    const controller = new AbortController();
    activeSpeechFetchController = controller;

    let startedAudio = false;
    let firstByteTimeoutId: number | null = window.setTimeout(() => {
      if (!startedAudio) {
        controller.abort();
      }
    }, 16000);
    const overallTimeoutId = window.setTimeout(() => {
      controller.abort();
    }, 150000);

    try {
      const res = await fetch("/api/coach/tts-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanedText,
          lang: speechLang,
          voiceId: selectedVoiceId,
          persona: activePersona,
          userGender: resolvedGender,
        }),
      });

      if (!res.ok || !res.body) {
        return "fallback";
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let lineBuffer = "";
      let streamDone = false;
      let streamEngine = "gemini-live-stream";
      let streamSampleRate = 24000;
      let pendingOddByte: number | null = null;
      const recordedPcmChunks: Uint8Array[] = [];
      let totalPcmBytes = 0;
      let nextPlayTime = ctx.currentTime + 0.08;
      let inlineFallbackPayload: {
        audioBase64: string;
        mimeType: string;
        engine: string;
      } | null = null;

      let resolvePlaybackDone: (() => void) | null = null;
      const playbackDonePromise = new Promise<void>((resolve) => {
        resolvePlaybackDone = resolve;
      });
      let playbackSafetyTimer: number | null = null;

      const maybeResolvePlayback = () => {
        if (sessionId !== activeSpeechSessionId || isPageUnloading) {
          if (playbackSafetyTimer !== null) {
            window.clearTimeout(playbackSafetyTimer);
            playbackSafetyTimer = null;
          }
          resolvePlaybackDone?.();
          return;
        }
        if (streamDone && activeScheduledSources.size === 0) {
          if (playbackSafetyTimer !== null) {
            window.clearTimeout(playbackSafetyTimer);
            playbackSafetyTimer = null;
          }
          resolvePlaybackDone?.();
        }
      };

      const schedulePcmChunk = (rawChunk: Uint8Array, sampleRate: number) => {
        if (sessionId !== activeSpeechSessionId || isPageUnloading) return;
        let working = rawChunk;
        if (pendingOddByte !== null) {
          const combined = new Uint8Array(1 + rawChunk.length);
          combined[0] = pendingOddByte;
          combined.set(rawChunk, 1);
          working = combined;
          pendingOddByte = null;
        }
        if (working.length % 2 === 1) {
          pendingOddByte = working[working.length - 1];
          working = working.subarray(0, working.length - 1);
        }
        if (working.length < 2) return;

        recordedPcmChunks.push(working);
        totalPcmBytes += working.length;

        const sampleCount = working.length >> 1;
        const floatSamples = new Float32Array(sampleCount);
        for (let i = 0; i < sampleCount; i++) {
          const lo = working[i * 2];
          const hi = working[i * 2 + 1];
          const signed = ((hi << 24) | (lo << 16)) >> 16;
          floatSamples[i] = signed / 32768;
        }

        if (!startedAudio) {
          // Gentle 3ms fade-in only on the very first chunk to prevent initial pop
          const fadeSamples = Math.min(
            sampleCount,
            Math.max(1, Math.floor(sampleRate * 0.003))
          );
          for (let i = 0; i < fadeSamples; i++) {
            floatSamples[i] *= i / fadeSamples;
          }
        }

        const audioBuf = ctx.createBuffer(1, sampleCount, sampleRate);
        audioBuf.copyToChannel(floatSamples, 0);

        const source = ctx.createBufferSource();
        source.buffer = audioBuf;
        source.connect(ctx.destination);

        const startAt = Math.max(ctx.currentTime + 0.02, nextPlayTime);
        nextPlayTime = startAt + audioBuf.duration;

        activeScheduledSources.add(source);
        source.onended = () => {
          activeScheduledSources.delete(source);
          maybeResolvePlayback();
        };
        source.start(startAt);

        if (!startedAudio) {
          startedAudio = true;
          if (firstByteTimeoutId !== null) {
            window.clearTimeout(firstByteTimeoutId);
            firstByteTimeoutId = null;
          }
        }
      };

      const processLine = (trimmed: string) => {
        if (!trimmed) return;
        let evt: {
          chunk?: string;
          sampleRate?: number;
          audioBase64?: string;
          mimeType?: string;
          engine?: string;
          done?: boolean;
          error?: string;
        };
        try {
          evt = JSON.parse(trimmed) as typeof evt;
        } catch {
          return;
        }

        if (typeof evt.sampleRate === "number" && evt.sampleRate > 0) {
          streamSampleRate = evt.sampleRate;
        }
        if (evt.engine) {
          streamEngine = evt.engine;
        }
        if (evt.chunk) {
          schedulePcmChunk(base64ToUint8Array(evt.chunk), streamSampleRate);
        } else if (evt.audioBase64 && !startedAudio) {
          inlineFallbackPayload = {
            audioBase64: evt.audioBase64,
            mimeType: evt.mimeType || "audio/wav",
            engine: evt.engine || "gemini-fallback",
          };
        }
        if (evt.done) {
          streamDone = true;
          if (evt.error && !startedAudio && !inlineFallbackPayload) {
            throw new Error(evt.error);
          }
        }
      };

      while (true) {
        if (sessionId !== activeSpeechSessionId || isPageUnloading) {
          try {
            await reader.cancel();
          } catch {
            // Ignore cancel errors
          }
          maybeResolvePlayback();
          return "aborted";
        }

        const { value, done } = await reader.read();
        if (done) break;
        lineBuffer += decoder.decode(value, { stream: true });
        let nlIdx = lineBuffer.indexOf("\n");
        while (nlIdx !== -1) {
          const line = lineBuffer.slice(0, nlIdx).trim();
          lineBuffer = lineBuffer.slice(nlIdx + 1);
          processLine(line);
          nlIdx = lineBuffer.indexOf("\n");
        }
      }

      lineBuffer += decoder.decode();
      if (lineBuffer.trim()) {
        processLine(lineBuffer.trim());
      }
      streamDone = true;

      if (sessionId !== activeSpeechSessionId || isPageUnloading) {
        return "aborted";
      }

      if (inlineFallbackPayload && !startedAudio) {
        const payload = inlineFallbackPayload as {
          audioBase64: string;
          mimeType: string;
          engine: string;
        };
        if (ttsAudioCache.size >= 24) {
          const oldestKey = ttsAudioCache.keys().next().value;
          if (oldestKey) ttsAudioCache.delete(oldestKey);
        }
        ttsAudioCache.set(cacheKey, payload);
        await playAudioPayloadWithFallback(
          payload.audioBase64,
          payload.mimeType,
          sessionId,
          finishOnce
        );
        return "played";
      }

      if (!startedAudio || totalPcmBytes === 0) {
        return "fallback";
      }

      // Cache full assembled WAV for instant zero-network replays
      try {
        const fullWavBase64 = encodePcmChunksToWavBase64(
          recordedPcmChunks,
          totalPcmBytes,
          streamSampleRate
        );
        if (ttsAudioCache.size >= 24) {
          const oldestKey = ttsAudioCache.keys().next().value;
          if (oldestKey) ttsAudioCache.delete(oldestKey);
        }
        ttsAudioCache.set(cacheKey, {
          audioBase64: fullWavBase64,
          mimeType: "audio/wav",
          engine: streamEngine,
        });
      } catch {
        // Ignore WAV cache encoding errors; streaming audio is already playing
      }

      if (activeScheduledSources.size > 0) {
        const remainingMs = Math.max(
          1500,
          Math.ceil((nextPlayTime - ctx.currentTime + 2.5) * 1000)
        );
        playbackSafetyTimer = window.setTimeout(() => {
          resolvePlaybackDone?.();
        }, remainingMs);
        maybeResolvePlayback();
        await playbackDonePromise;
      }

      if (sessionId !== activeSpeechSessionId || isPageUnloading) {
        return "aborted";
      }

      finishOnce();
      return "played";
    } catch (streamErr) {
      if (sessionId !== activeSpeechSessionId || isPageUnloading) {
        return "aborted";
      }
      if (startedAudio) {
        // Part of speech already played via Web Audio; finish cleanly instead of replaying from scratch
        finishOnce();
        return "played";
      }
      void streamErr;
      return "fallback";
    } finally {
      if (firstByteTimeoutId !== null) {
        window.clearTimeout(firstByteTimeoutId);
        firstByteTimeoutId = null;
      }
      window.clearTimeout(overallTimeoutId);
      if (activeSpeechFetchController === controller) {
        activeSpeechFetchController = null;
      }
    }
  };

  const requestTtsPayload = async (
    preferFastFallback: boolean,
    timeoutMs: number
  ): Promise<{ audioBase64: string; mimeType: string; engine: string }> => {
    const controller = new AbortController();
    activeSpeechFetchController = controller;
    try {
      const res = await fetchWithTimeout(
        "/api/coach/tts",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            text: cleanedText,
            lang: speechLang,
            voiceId: selectedVoiceId,
            persona: activePersona,
            userGender: resolvedGender,
            preferFastFallback,
          }),
        },
        timeoutMs
      );

      if (!res.ok) {
        let errDetail = `Cloud TTS HTTP ${res.status}`;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson?.error) errDetail = errJson.error;
        } catch {
          // Ignore parse failure
        }
        const httpErr = new Error(errDetail) as Error & { status?: number };
        httpErr.status = res.status;
        throw httpErr;
      }

      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        engine?: string;
      };
      if (!data.audioBase64) {
        throw new Error("Cloud TTS returned empty audio");
      }

      return {
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
        engine: data.engine || "gemini",
      };
    } finally {
      if (activeSpeechFetchController === controller) {
        activeSpeechFetchController = null;
      }
    }
  };

  try {
    let cached = ttsAudioCache.get(cacheKey);
    if (!cached) {
      const streamOutcome = await tryStreamingPcmPlayback();
      if (streamOutcome === "aborted") {
        return { ok: false, aborted: true };
      }
      if (streamOutcome === "played") {
        return { ok: true };
      }

      try {
        cached = await requestTtsPayload(false, 90000);
      } catch (firstErr) {
        if (sessionId !== activeSpeechSessionId || isPageUnloading) {
          return { ok: false, aborted: true };
        }
        const firstMsg =
          firstErr instanceof Error ? firstErr.message : String(firstErr ?? "");
        const firstStatus = (firstErr as { status?: number })?.status;
        const isTransient =
          firstMsg.includes("Failed to fetch") ||
          firstMsg.includes("Load failed") ||
          firstMsg.includes("NetworkError") ||
          firstMsg.includes("timed out") ||
          (typeof firstStatus === "number" && firstStatus >= 500);

        if (!isTransient) {
          throw firstErr;
        }

        await new Promise((resolve) => setTimeout(resolve, 350));
        if (sessionId !== activeSpeechSessionId || isPageUnloading) {
          return { ok: false, aborted: true };
        }
        cached = await requestTtsPayload(true, 15000);
      }

      if (sessionId !== activeSpeechSessionId || isPageUnloading) {
        return { ok: false, aborted: true };
      }

      if (ttsAudioCache.size >= 24) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, cached);
    }

    await playAudioPayloadWithFallback(
      cached.audioBase64,
      cached.mimeType,
      sessionId,
      finishOnce
    );
    return { ok: true };
  } catch (err) {
    if (
      sessionId !== activeSpeechSessionId ||
      isPageUnloading ||
      (err instanceof Error && err.name === "AbortError")
    ) {
      return { ok: false, aborted: true };
    }
    const errMsg = err instanceof Error ? err.message : "Speech playback failed";
    if (!options?.deferFinishOnError) {
      options?.onError?.(errMsg);
      finishOnce();
    }
    return { ok: false, error: errMsg };
  }
}

async function playDirectZeroAuthCloudFallback(
  cleanedText: string,
  speechLang: "ar" | "en",
  _voiceId: CoachVoiceId,
  sessionId: number,
  finishOnce: () => void
): Promise<boolean> {
  if (typeof Audio === "undefined" || sessionId !== activeSpeechSessionId) {
    return false;
  }
  const tl = speechLang === "ar" ? "ar-EG" : "en";
  const candidateUrls = [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${encodeURIComponent(
      cleanedText.slice(0, 180)
    )}`,
  ];

  for (const url of candidateUrls) {
    if (sessionId !== activeSpeechSessionId) return false;
    try {
      await new Promise<void>((resolve, reject) => {
        const audio = new Audio();
        activeSpeechAudio = audio;
        let settled = false;

        const doneOk = () => {
          if (settled) return;
          settled = true;
          if (activeSpeechAudio === audio) {
            audio.onended = null;
            audio.onerror = null;
            activeSpeechAudio = null;
          }
          finishOnce();
          resolve();
        };

        const doneErr = (reason: unknown) => {
          if (settled) return;
          settled = true;
          if (activeSpeechAudio === audio) {
            audio.onended = null;
            audio.onerror = null;
            activeSpeechAudio = null;
          }
          reject(reason);
        };

        audio.onended = doneOk;
        audio.onerror = () => doneErr(new Error(`Audio failed: ${url}`));
        audio.muted = false;
        audio.playbackRate = 1.0;
        const extAudio = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        extAudio.preservesPitch = true;
        extAudio.mozPreservesPitch = true;
        extAudio.webkitPreservesPitch = true;
        audio.src = url;

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(doneErr);
        }
      });
      return true;
    } catch {
      // Try next zero-auth URL
    }
  }
  return false;
}

export async function speakText(
  text: string,
  onEnd?: () => void,
  overrideVoiceOrOptions?: CoachVoiceId | SpeakTextOptions
): Promise<void> {
  const options: SpeakTextOptions =
    typeof overrideVoiceOrOptions === "string"
      ? { voiceId: overrideVoiceOrOptions, preferGeminiVoice: true }
      : overrideVoiceOrOptions ?? {};

  const resolvedGender: DetectedGender =
    options.userGender === "male" ||
    options.userGender === "female" ||
    options.userGender === "unknown"
      ? options.userGender
      : options.userName
      ? analyzeUserNameAndTitle({
          userName: options.userName,
          userGender: options.userGender,
        }).gender
      : "unknown";

  const cleanedText = cleanTextForSpeech(text, resolvedGender);
  stopSpeechPlayback();

  if (!cleanedText) {
    onEnd?.();
    return;
  }

  unlockBrowserAudio();

  const sessionId = ++activeSpeechSessionId;
  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    if (activeSpeechEndCb === finishOnce) {
      activeSpeechEndCb = null;
    }
    onEnd?.();
  };
  activeSpeechEndCb = finishOnce;

  const speechLang = detectSpeechLanguage(
    cleanedText,
    options.langHint ?? "ar"
  );
  const hasArabic = /[\u0600-\u06FF]/.test(cleanedText);
  const activeVoice = resolveActiveCoachVoiceId(options.voiceId);
  const activePersona: CoachPersona = options.persona ?? "funny_best_friend";
  const voiceProfile = FALLBACK_VOICE_PROFILES[activeVoice];

  console.log("[TTS] Speaking with voice:", activeVoice);

  const runGeminiVoiceTTS = (deferFinishOnError = false) =>
    playGeminiArabicTTS(cleanedText, onEnd, {
      langHint: speechLang,
      voiceId: activeVoice,
      persona: activePersona,
      userGender: resolvedGender,
      onError: deferFinishOnError ? undefined : options.onError,
      sessionId,
      finishOnce,
      deferFinishOnError,
    });

  let lastEngineError: string | undefined;

  // Engine 1 (via server /api/coach/tts: Gemini Native Audio first, Google Translate TTS second)
  const useGeminiAsPrimary = options.preferGeminiVoice !== false;
  if (useGeminiAsPrimary) {
    const res = await runGeminiVoiceTTS(true);
    if (res.ok || res.aborted || sessionId !== activeSpeechSessionId || isPageUnloading) {
      return;
    }
    lastEngineError = res.error;
  }

  // Engine 2: Direct zero-auth Cloud TTS URL fallback (Google Translate TTS)
  if (sessionId !== activeSpeechSessionId || isPageUnloading) return;
  const directOk = await playDirectZeroAuthCloudFallback(
    cleanedText,
    speechLang,
    activeVoice,
    sessionId,
    finishOnce
  );
  if (directOk || sessionId !== activeSpeechSessionId || isPageUnloading) {
    return;
  }

  const reportSpeechFailure = (errText: string) => {
    if (sessionId !== activeSpeechSessionId || isPageUnloading) {
      return;
    }
    console.warn("[TTS] Speech engines unavailable:", errText);
    options.onError?.(errText);
    finishOnce();
  };

  // Engine 3: Browser window.speechSynthesis fallback (cancelling first, applying voice pitch/rate)
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    reportSpeechFailure(lastEngineError ?? "Speech playback failed across all engines");
    return;
  }

  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
  } catch (err) {
    reportSpeechFailure(
      lastEngineError ?? (err instanceof Error ? err.message : "speechSynthesis failed")
    );
    return;
  }

  const voices = await loadSpeechVoices(300);
  if (sessionId !== activeSpeechSessionId || isPageUnloading) return;

  const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith("ar"));

  if (voices.length === 0 || (hasArabic && !arVoice)) {
    reportSpeechFailure(
      lastEngineError ??
        "No local Arabic speech voice installed and cloud TTS unavailable"
    );
    return;
  }

  const bestVoice = pickBestSpeechVoice(voices, speechLang, activeVoice);
  if (!bestVoice) {
    reportSpeechFailure(lastEngineError ?? "No matching browser speech voice");
    return;
  }

  try {
    const utterance = new SpeechSynthesisUtterance(cleanedText);
    utterance.lang =
      bestVoice.lang || (hasArabic || speechLang === "ar" ? "ar-EG" : "en-US");
    utterance.voice = bestVoice;
    utterance.pitch = voiceProfile.pitch;
    utterance.rate = voiceProfile.rate;
    activeSpeechUtterance = utterance;

    let started = false;
    let fellBack = false;
    const failSpeech = (reason: string) => {
      if (fellBack || sessionId !== activeSpeechSessionId || isPageUnloading) return;
      fellBack = true;
      window.clearTimeout(startWatchdog);
      if (activeSpeechUtterance === utterance) {
        activeSpeechUtterance = null;
      }
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
      reportSpeechFailure(reason);
    };

    const startWatchdog = window.setTimeout(() => {
      if (!started) {
        failSpeech(lastEngineError ?? "speechSynthesis timed out before starting");
      }
    }, 1500);

    utterance.onstart = () => {
      started = true;
      window.clearTimeout(startWatchdog);
    };

    utterance.onend = () => {
      window.clearTimeout(startWatchdog);
      if (fellBack) return;
      if (activeSpeechUtterance === utterance) {
        activeSpeechUtterance = null;
      }
      finishOnce();
    };

    utterance.onerror = (ev) => {
      window.clearTimeout(startWatchdog);
      if (sessionId !== activeSpeechSessionId || isPageUnloading) {
        finishOnce();
        return;
      }
      const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
      if (errCode === "interrupted" || errCode === "canceled") {
        finishOnce();
        return;
      }
      failSpeech(lastEngineError ?? `speechSynthesis error: ${errCode ?? "unknown"}`);
    };

    window.speechSynthesis.speak(utterance);
  } catch (err) {
    reportSpeechFailure(
      lastEngineError ?? (err instanceof Error ? err.message : "Speech playback failed")
    );
  }
}

export function detectReplyLanguage(
  messages: ChatMessage[],
  fallbackLang: Language,
  mode: CoachChatMode = "daily"
): Language {
  return detectEffectiveCoachLang(messages, fallbackLang, mode);
}

export function isReadOnlyStatusQuestion(text: string): boolean {
  return isReadOnlyQuestionShared(text);
}

function stableToolSignature(
  name: string,
  args: Record<string, unknown>
): string {
  const sortedKeys = Object.keys(args).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of sortedKeys) {
    const val = args[k];
    normalized[k] =
      typeof val === "string" ? val.trim().toLowerCase().replace(/\s+/g, " ") : val;
  }
  return `${name}:${JSON.stringify(normalized)}`;
}

async function extractAndExecuteInlineToolCalls(
  raw: string,
  enableTools: boolean,
  seenSignatures: Set<string>,
  onExecuteTool?: ExecuteCoachToolFn
): Promise<{
  cleanedText: string;
  inlineActions: CoachToolAction[];
  inlineHabitProposal?: PendingHabitProposal;
}> {
  const inlineActions: CoachToolAction[] = [];
  let inlineHabitProposal: PendingHabitProposal | undefined;
  if (enableTools && onExecuteTool) {
    const fnRegex =
      /<function=([a-zA-Z0-9_]+)(?:\s*|\s*>\s*)(\{[\s\S]*?\})(?:\s*<\/function>)?/gi;
    let match: RegExpExecArray | null;
    while ((match = fnRegex.exec(raw)) !== null) {
      const fnName = match[1] as CoachToolName;
      try {
        const parsedArgs = JSON.parse(match[2]) as Record<string, unknown>;
        const signature = stableToolSignature(fnName, parsedArgs);
        if (seenSignatures.has(signature)) continue;
        seenSignatures.add(signature);
        const result = await onExecuteTool(fnName, parsedArgs);
        if (fnName === "propose_habit") {
          const prop = result.toolOutput.habitProposal as PendingHabitProposal | undefined;
          if (result.toolOutput.proposed === true && prop?.title) {
            inlineHabitProposal = prop;
          }
        } else {
          inlineActions.push(result.action);
        }
      } catch {
        // Ignore malformed inline tool args
      }
    }
  }
  return {
    cleanedText: sanitizeCoachOutput(raw),
    inlineActions,
    inlineHabitProposal,
  };
}

function resolveLiveTimeContext(
  appStateSummary: CoachAppStateSummary,
  lang: Language
): {
  currentTime: string;
  dayOfWeek: string;
  timeOfDay: CoachTimeOfDay;
} {
  const now = new Date();
  const hour = now.getHours();
  const computedTimeOfDay: CoachTimeOfDay =
    hour >= 5 && hour < 12
      ? "morning"
      : hour < 17
      ? "afternoon"
      : hour < 22
      ? "evening"
      : "late_night";

  return {
    currentTime:
      appStateSummary.currentTime ||
      now.toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    dayOfWeek:
      appStateSummary.dayOfWeek ||
      now.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", {
        weekday: "long",
      }),
    timeOfDay: appStateSummary.timeOfDay || computedTimeOfDay,
  };
}

function collectCoachMemoryForState(
  appStateSummary: CoachAppStateSummary,
  queryContext = ""
): {
  mergedFacts: string[];
  relevantRag: string[];
  shortTermSummary: string;
} {
  const uncompletedHabits = appStateSummary.habits
    .filter((h) => !h.doneToday)
    .map((h) => `${h.name} (${h.streakDays}/${h.goalDays})`);
  const pendingTasks = appStateSummary.tasks
    .filter((t) => !t.completed)
    .map((t) =>
      t.scheduledTime ? `${t.title} @${t.scheduledTime}` : t.title
    );
  const storedMemory = readCoachMemoryFacts();
  const ragQuery = [
    queryContext,
    appStateSummary.initialGoalNote,
    ...uncompletedHabits,
    ...pendingTasks,
  ]
    .filter(Boolean)
    .join(" ");
  const relevantRag = retrieveRelevantRagMemories(ragQuery, 6).map(
    (m) => `[${m.category}/${m.importance}] ${m.fact}`
  );
  const shortTermSummary = readShortTermSummary();
  const mergedFacts = Array.from(
    new Set([...storedMemory, ...appStateSummary.learnedFacts])
  ).slice(-12);

  return { mergedFacts, relevantRag, shortTermSummary };
}

function buildCoachSystemPrompt(
  coachProfile: CoachProfile,
  appStateSummary: CoachAppStateSummary,
  mode: CoachChatMode,
  replyLang: Language,
  queryContext = "",
  messages: ChatMessage[] = []
): string {
  const timeCtx = resolveLiveTimeContext(appStateSummary, replyLang);
  const { mergedFacts, relevantRag, shortTermSummary } =
    collectCoachMemoryForState(appStateSummary, queryContext);

  const { systemInstruction } = buildUnifiedCoachSystemPrompt({
    messages:
      messages.length > 0
        ? messages
        : queryContext
        ? [{ role: "user", content: queryContext }]
        : [],
    userName: appStateSummary.userName,
    userGender: appStateSummary.userGender,
    lang: replyLang,
    mode,
    coachProfile,
    userProfileText: appStateSummary.userProfileText,
    initialGoalNote: appStateSummary.initialGoalNote,
    habits: appStateSummary.habits,
    tasks: appStateSummary.tasks,
    learnedFacts: mergedFacts,
    ragMemories: relevantRag,
    shortTermSummary,
    currentTime: timeCtx.currentTime,
    dayOfWeek: timeCtx.dayOfWeek,
    timeOfDay: timeCtx.timeOfDay,
    includeToolInstructions: true,
  });

  return systemInstruction;
}

export function buildOfflineCoachFallbackReply(
  coachProfile: CoachProfile,
  appStateSummary: CoachAppStateSummary,
  preferredLang?: Language
): string {
  const lang = preferredLang ?? appStateSummary.lang;
  const timeCtx = resolveLiveTimeContext(appStateSummary, lang);
  const pendingHabits = appStateSummary.habits.filter((h) => !h.doneToday);
  const targetHabit = pendingHabits[0] ?? appStateSummary.habits[0];
  const pendingTask = appStateSummary.tasks.find((t) => !t.completed);
  const analysis = analyzeUserNameAndTitle({
    userName: appStateSummary.userName,
    userGender: appStateSummary.userGender,
    replyLanguage: lang,
    userProfileText: appStateSummary.userProfileText,
    learnedFacts: appStateSummary.learnedFacts,
  });
  const firstName = analysis.first_name;
  const nickname = analysis.has_title
    ? ""
    : buildUserNickname(appStateSummary.userName, lang);
  const callName = nickname || firstName;
  const gender = analysis.gender;
  const isFemale = gender === "female";

  if (lang === "ar") {
    if (analysis.has_title) {
      const formalTarget = analysis.address_ar || "حضرتك";
      const startPhrase =
        analysis.address_ar === "حضرتك" || !analysis.address_ar
          ? `أهلاً بحضرتك ${analysis.emoji}`
          : `أهلاً بحضرتك ${formalTarget} ${analysis.emoji}`;

      if (gender === "unknown") {
        if (targetHabit) {
          return `${startPhrase} نبدأ بدقيقتين بس في ${targetHabit.name} عشان نحافظ على سلسلة ${targetHabit.streakDays} يوم؟ ✨`;
        }
        return `${startPhrase} نبدأ دلوقتي بخطوة بسيطة في ${pendingTask?.title || "مهمة اليوم"}؟ ✨`;
      }
      if (isFemale) {
        if (targetHabit) {
          return `${startPhrase} لو حابة نبدأ بدقيقتين تركيز في ${targetHabit.name} (${targetHabit.streakDays} يوم) هيكون إنجاز جميل النهاردة ✨`;
        }
        return `${startPhrase} خطوة خفيفة دقيقتين في ${pendingTask?.title || "مهمة اليوم"} هتفرق مع حضرتك جداً دلوقتي ✨`;
      }
      if (targetHabit) {
        return `${startPhrase} لو تحب نبدأ بدقيقتين تركيز في ${targetHabit.name} (${targetHabit.streakDays} يوم) هيكون إنجاز ممتاز النهاردة ✨`;
      }
      return `${startPhrase} خطوة خفيفة دقيقتين في ${pendingTask?.title || "مهمة اليوم"} هتفرق مع حضرتك جداً دلوقتي ✨`;
    }

    if (gender === "unknown") {
      if (targetHabit) {
        return `أهلاً بحضرتك يا ${firstName}، إيه رأيك ندي دقيقتين دلوقتي لـ ${targetHabit.name} (${targetHabit.streakDays} يوم)؟`;
      }
      return `أهلاً بحضرتك يا ${firstName}، ممكن نبدأ بخطوة بسيطة دقيقتين في ${pendingTask?.title || "يوم حضرتك"}؟`;
    }

    if (isFemale) {
      if (coachProfile.persona === "strict_sergeant") {
        if (targetHabit) {
          return `انتباه يا ${callName}! سلسلتك في ${targetHabit.name} وصلت ${targetHabit.streakDays} يوم، دقيقتين تركيز حالاً بدون حجج 🫡🔥.`;
        }
        return `اصحي يا ${callName}! افتحي ${pendingTask?.title || "مهمة اليوم"} وهاتي دقيقتين تركيز دلوقتي 🫡🔥.`;
      }

      if (coachProfile.persona === "calm_mentor") {
        if (targetHabit) {
          return `روقي بالك يا صاحبتي يا ${callName} ☕✨. خدي خطوة هادية دقيقتين في ${targetHabit.name} (${targetHabit.streakDays} يوم).`;
        }
        return `اهدي وخدي بق مية يا زميلتي يا ${callName} ☕✨. خطوة خفيفة في ${pendingTask?.title || "يومك"} كفاية دلوقتي.`;
      }

      if (coachProfile.persona === "hype_partner") {
        if (targetHabit) {
          return `عاش يا نجمة يا ${callName}! ${targetHabit.streakDays} يوم في ${targetHabit.name} رقم جامد، دقيقتين دلوقتي ونقفل النهاردة 🏆🔥.`;
        }
        return `يلا بينا يا فنانة يا ${callName}! دقيقتين في ${pendingTask?.title || "أهم مهمة"} وهنفرح بالإنجاز 🏆🔥.`;
      }

      if (targetHabit) {
        return `يلا بينا يا صاحبتي يا ${callName} 😂🔥، لسه قدامنا ${targetHabit.name} (${targetHabit.streakDays} يوم)، دقيقتين بس دلوقتي 💪.`;
      }
      return `أنا معاكي يا زميلتي يا ${callName} 😅💪، خدي خطوة دقيقتين في ${pendingTask?.title || "يومك"} وهتمشي لوحدها.`;
    }

    if (coachProfile.persona === "strict_sergeant") {
      if (targetHabit) {
        return `انتباه يا ${callName}! سلسلتك في ${targetHabit.name} وصلت ${targetHabit.streakDays} يوم، دقيقتين تركيز حالاً بدون حجج 🫡🔥.`;
      }
      return `اصحى يا ${callName}! افتح ${pendingTask?.title || "مهمة اليوم"} وهات دقيقتين تركيز دلوقتي 🫡🔥.`;
    }

    if (coachProfile.persona === "calm_mentor") {
      if (targetHabit) {
        return `روق بالك يا صاحبي يا ${callName} ☕✨. خد خطوة هادية دقيقتين في ${targetHabit.name} (${targetHabit.streakDays} يوم).`;
      }
      return `اهدا وخد بق مية يا زميلي يا ${callName} ☕✨. خطوة خفيفة في ${pendingTask?.title || "يومك"} كفاية دلوقتي.`;
    }

    if (coachProfile.persona === "hype_partner") {
      if (targetHabit) {
        return `عاش يا نجم يا ${callName}! ${targetHabit.streakDays} يوم في ${targetHabit.name} رقم جامد، دقيقتين دلوقتي ونقفل النهاردة 🏆🔥.`;
      }
      return `يلا بينا يا فنان يا ${callName}! دقيقتين في ${pendingTask?.title || "أهم مهمة"} وهنفرح بالإنجاز 🏆🔥.`;
    }

    if (targetHabit) {
      return `يلا بينا يا صاحبي يا ${callName} 😂🔥، لسه قدامنا ${targetHabit.name} (${targetHabit.streakDays} يوم)، دقيقتين بس دلوقتي 💪.`;
    }
    return `أنا معاك يا زميلي يا ${callName} 😅💪، خد خطوة دقيقتين في ${pendingTask?.title || "يومك"} وهتمشي لوحدها.`;
  }

  if (analysis.has_title) {
    const formalCallEn = analysis.address_en || "there";
    if (targetHabit) {
      return `Hello ${formalCallEn}, shall we take a calm 2-minute step on ${targetHabit.name} to build on your ${targetHabit.streakDays}-day streak?`;
    }
    return `Hello ${formalCallEn}, would you like to start with 2 focused minutes on ${pendingTask?.title || "today's priority"}?`;
  }

  const timeCueEn =
    timeCtx.timeOfDay === "late_night" || timeCtx.timeOfDay === "evening"
      ? "Since it's getting late, let's keep it ridiculously easy"
      : "Right now is prime momentum time";

  if (coachProfile.persona === "strict_sergeant") {
    if (targetHabit) {
      return `Drop the excuses, ${callName}! Your ${targetHabit.streakDays}-day streak on ${targetHabit.name} is watching you 🫡🔥. Give me 2 solid minutes right now, ${firstName}!`;
    }
    return `Attention, ${callName}! Drop and give me 2 focused minutes on ${pendingTask?.title || "your top task"} right now 🫡🔥!`;
  }

  if (coachProfile.persona === "calm_mentor") {
    if (targetHabit) {
      return `Deep breath, ${callName} ☕✨. ${timeCueEn}—give ${targetHabit.name} (${targetHabit.streakDays} days) one chill 2-minute step, no drama needed 🧠.`;
    }
    return `Slow down for a second, ${callName} ☕✨. One quiet 2-minute step on ${pendingTask?.title || "your day"} beats overthinking it.`;
  }

  if (coachProfile.persona === "hype_partner") {
    if (targetHabit) {
      return `${targetHabit.streakDays} days on ${targetHabit.name}, ${callName}?! That is championship energy 🏆🚀! Give me 2 minutes right now and lock in today's trophy 🔥!`;
    }
    return `Let's gooo ${callName}! Give ${pendingTask?.title || "one quick win"} 2 minutes right now and celebrate like we won the World Cup 🏆🚀🔥!`;
  }

  if (targetHabit) {
    return `Okay ${callName}, don't let ${targetHabit.name} side-eye you today 👀😂. ${timeCueEn}—do one tiny 2-minute step and protect that ${targetHabit.streakDays}-day streak 💪🔥!`;
  }
  return `Hey ${callName}, let's outsmart procrastination together 😅🔥. Knock out 2 tiny minutes on ${pendingTask?.title || "your goal"} right now 💪.`;
}

export async function sendCoachMessage(
  messages: ChatMessage[],
  coachProfile: CoachProfile,
  appStateSummary: CoachAppStateSummary,
  mode: CoachChatMode = "daily",
  onExecuteTool?: ExecuteCoachToolFn,
  onStreamDelta?: (partialText: string) => void
): Promise<SendCoachMessageResult> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error(
      appStateSummary.lang === "ar"
        ? "مفتاح Groq API غير مضاف. أضف VITE_GROQ_API_KEY أو احفظه في الإعدادات."
        : "Groq API key is missing. Set VITE_GROQ_API_KEY or configure it in Settings."
    );
  }

  const replyLang = detectReplyLanguage(messages, appStateSummary.lang, mode);
  updateShortTermSummary(messages, replyLang);
  const latestUserText =
    [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const systemPrompt = buildCoachSystemPrompt(
    coachProfile,
    appStateSummary,
    mode,
    replyLang,
    latestUserText,
    messages
  );

  const conversation: GroqMessagePayload[] = [
    { role: "system", content: systemPrompt },
    ...messages.slice(-12).map((m) => ({
      role: m.role,
      content: m.content,
    })),
  ];

  if (mode === "onboarding" && messages.length === 0) {
    conversation.push({
      role: "user",
      content:
        replyLang === "ar"
          ? "ابدأ التعارف معي الآن بسؤالك الأول."
          : "Please start our onboarding with your first tailored question.",
    });
  } else if (mode === "proactive_checkin") {
    conversation.push({
      role: "user",
      content:
        replyLang === "ar"
          ? "بادر الآن برسالة متابعة سريعة وطبيعية كصديق يطمئن عليّ بخصوص عاداتي غير المكتملة اليوم."
          : "Initiate a short, natural friend check-in now about my uncompleted habits today.",
    });
  } else if (replyLang === "en") {
    conversation.push({
      role: "system",
      content:
        "CRITICAL LANGUAGE RULE: Reply 100% in natural ENGLISH with ZERO Arabic characters.",
    });
  }

  const executedActions: CoachToolAction[] = [];
  let habitProposal: PendingHabitProposal | undefined;
  const seenToolSignatures = new Set<string>();
  const isReadOnlyQuery = isReadOnlyStatusQuestion(latestUserText);
  const enableTools =
    mode !== "proactive_checkin" &&
    Boolean(onExecuteTool) &&
    !isReadOnlyQuery;
  let lastModelUsed: string = GROQ_CHAT_MODELS[0];

  for (let round = 0; round < 3; round++) {
    const shouldStream = Boolean(onStreamDelta);
    const { data, modelUsed } = await callGroqWithFallback(
      apiKey,
      (model) => {
        const isGptOss = model.toLowerCase().includes("gpt-oss");
        return {
          model,
          messages: conversation,
          temperature: 0.55,
          max_tokens: 900,
          stream: shouldStream,
          ...(isGptOss
            ? {
                reasoning_effort: "low",
                include_reasoning: false,
              }
            : {}),
          tools: GROQ_COACH_TOOLS,
          tool_choice: enableTools ? "auto" : "none",
        };
      },
      onStreamDelta
    );

    lastModelUsed = modelUsed;
    const choiceMsg = data.choices?.[0]?.message;
    const toolCalls = choiceMsg?.tool_calls ?? [];

    if (enableTools && toolCalls.length > 0 && onExecuteTool) {
      conversation.push({
        role: "assistant",
        content: choiceMsg?.content
          ? sanitizeCoachOutput(choiceMsg.content) || null
          : null,
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        const fnName = tc.function.name as CoachToolName;
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function.arguments
            ? (JSON.parse(tc.function.arguments) as Record<string, unknown>)
            : {};
        } catch {
          parsedArgs = {};
        }

        const signature = stableToolSignature(fnName, parsedArgs);
        if (seenToolSignatures.has(signature)) {
          conversation.push({
            role: "tool",
            tool_call_id: tc.id,
            name: fnName,
            content: JSON.stringify({ ok: true, deduplicated: true }),
          });
          continue;
        }
        seenToolSignatures.add(signature);

        const result = await onExecuteTool(fnName, parsedArgs);
        if (fnName === "propose_habit") {
          const prop = result.toolOutput.habitProposal as PendingHabitProposal | undefined;
          if (result.toolOutput.proposed === true && prop?.title) {
            habitProposal = prop;
          }
        } else {
          executedActions.push(result.action);
        }

        conversation.push({
          role: "tool",
          tool_call_id: tc.id,
          name: fnName,
          content: JSON.stringify(result.toolOutput),
        });
      }
      continue;
    }

    const rawText = (choiceMsg?.content ?? "").trim();
    const { cleanedText, inlineActions, inlineHabitProposal } =
      await extractAndExecuteInlineToolCalls(
        rawText,
        enableTools,
        seenToolSignatures,
        onExecuteTool
      );
    if (inlineActions.length > 0) {
      executedActions.push(...inlineActions);
    }
    if (!habitProposal && inlineHabitProposal) {
      habitProposal = inlineHabitProposal;
    }

    let finalReply = cleanedText;
    if (replyLang === "en" && finalReply && /[\u0600-\u06FF]/.test(finalReply)) {
      try {
        const rewriteRes = await callGroqWithFallback(apiKey, (model) => {
          const isGptOss = model.toLowerCase().includes("gpt-oss");
          return {
            model,
            messages: [
              {
                role: "system",
                content:
                  "CRITICAL: Rewrite the assistant message 100% in natural ENGLISH with ZERO Arabic characters, preserving all facts and numbers accurately.",
              },
              {
                role: "user",
                content: `User wrote: "${latestUserText}"\nDraft reply: "${finalReply}"`,
              },
            ],
            temperature: 0.35,
            max_tokens: 900,
            ...(isGptOss
              ? { reasoning_effort: "low", include_reasoning: false }
              : {}),
          };
        });
        const rewritten = sanitizeCoachOutput(
          rewriteRes.data.choices?.[0]?.message?.content ?? ""
        );
        if (rewritten && !/[\u0600-\u06FF]/.test(rewritten)) {
          finalReply = rewritten;
          onStreamDelta?.(rewritten);
        }
      } catch {
        // Keep cleanedText if rewrite fails
      }
    }

    return {
      reply:
        finalReply ||
        (replyLang === "ar"
          ? "تم تنفيذ طلبك بنجاح! أنا معاك خطوة بخطوة."
          : "Done! Everything has been updated for you."),
      executedActions,
      habitProposal,
      modelUsed,
    };
  }

  return {
    reply:
      replyLang === "ar"
        ? "تم تحديث بياناتك بنجاح! أنا معاك خطوة بخطوة."
        : "Your updates have been applied inside Ma3ak.",
    executedActions,
    habitProposal,
    modelUsed: lastModelUsed,
  };
}

type ServerToolCallPayload = {
  name: string;
  args?: Record<string, unknown>;
  thoughtSignature?: string;
};

export async function sendCoachMessageViaServer(
  messages: ChatMessage[],
  coachProfile: CoachProfile,
  appStateSummary: CoachAppStateSummary,
  mode: CoachChatMode = "daily",
  onStreamDelta?: (partialText: string) => void,
  onExecuteTool?: ExecuteCoachToolFn
): Promise<SendCoachMessageResult> {
  const replyLang = detectReplyLanguage(messages, appStateSummary.lang, mode);
  updateShortTermSummary(messages, replyLang);
  const latestUserText =
    [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const timeCtx = resolveLiveTimeContext(appStateSummary, replyLang);
  const { mergedFacts, relevantRag, shortTermSummary } =
    collectCoachMemoryForState(appStateSummary, latestUserText);

  const postChatRound = async (
    toolExchange?: Array<{
      name: string;
      args: Record<string, unknown>;
      response: Record<string, unknown>;
      thoughtSignature?: string;
    }>
  ): Promise<{
    reply: string;
    toolCalls: ServerToolCallPayload[];
  }> => {
    const response = await fetchWithTimeout(
      "/api/coach/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: messages.slice(-14).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          userProfileText: appStateSummary.userProfileText,
          initialGoalNote: appStateSummary.initialGoalNote,
          habits: appStateSummary.habits,
          tasks: appStateSummary.tasks,
          learnedFacts: mergedFacts,
          ragMemories: relevantRag,
          shortTermSummary,
          currentTime: timeCtx.currentTime,
          dayOfWeek: timeCtx.dayOfWeek,
          timeOfDay: timeCtx.timeOfDay,
          mode,
          userName: appStateSummary.userName,
          userGender: appStateSummary.userGender,
          lang: replyLang,
          coachProfile,
          stream: Boolean(onStreamDelta),
          allowTools: Boolean(onExecuteTool) && mode !== "proactive_checkin",
          toolExchange,
          preferredModel: getPreferredAiModel(),
        }),
      },
      25000
    );

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/event-stream") && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalReply = "";
      let streamError = "";
      let receivedToolCalls: ServerToolCallPayload[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIdx: number;
        while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, newlineIdx).trim();
          buffer = buffer.slice(newlineIdx + 1);
          if (!line || !line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;

          try {
            const parsed = JSON.parse(payload) as {
              partial?: string;
              done?: boolean;
              reply?: string;
              toolCalls?: ServerToolCallPayload[];
              error?: string;
            };
            if (parsed.error) {
              streamError = parsed.error;
            }
            if (Array.isArray(parsed.toolCalls) && parsed.toolCalls.length > 0) {
              receivedToolCalls = parsed.toolCalls;
            }
            if (typeof parsed.partial === "string" && parsed.partial) {
              finalReply = parsed.partial;
              onStreamDelta?.(parsed.partial);
            }
            if (typeof parsed.reply === "string" && parsed.reply) {
              finalReply = sanitizeCoachOutput(parsed.reply) || parsed.reply;
              if (parsed.done) {
                onStreamDelta?.(finalReply);
              }
            }
          } catch {
            // Ignore malformed chunk
          }
        }
      }

      if (streamError && !finalReply && receivedToolCalls.length === 0) {
        throw new Error(streamError);
      }

      return {
        reply: sanitizeCoachOutput(finalReply),
        toolCalls: receivedToolCalls,
      };
    }

    const data = (await response.json().catch(() => ({}))) as {
      reply?: string;
      toolCalls?: ServerToolCallPayload[];
      error?: string;
    };
    const toolCalls = Array.isArray(data.toolCalls) ? data.toolCalls : [];
    if (!response.ok || (!data.reply && toolCalls.length === 0)) {
      throw new Error(data.error || "Server coach request failed");
    }
    return {
      reply: sanitizeCoachOutput(data.reply ?? "") || (data.reply ?? ""),
      toolCalls,
    };
  };

  const firstRound = await postChatRound();
  const executedActions: CoachToolAction[] = [];
  let habitProposal: PendingHabitProposal | undefined;
  const seenSignatures = new Set<string>();
  let finalReply = firstRound.reply;

  if (onExecuteTool && firstRound.toolCalls.length > 0) {
    const toolExchange: Array<{
      name: string;
      args: Record<string, unknown>;
      response: Record<string, unknown>;
      thoughtSignature?: string;
    }> = [];
    let needsFollowUpReply = !finalReply;

    for (const tc of firstRound.toolCalls) {
      const fnName = tc.name as CoachToolName;
      const args = tc.args ?? {};
      const signature = stableToolSignature(fnName, args);
      if (seenSignatures.has(signature)) continue;
      seenSignatures.add(signature);

      const res = await onExecuteTool(fnName, args);
      if (fnName === "propose_habit") {
        const prop = res.toolOutput.habitProposal as PendingHabitProposal | undefined;
        if (res.toolOutput.proposed === true && prop?.title) {
          habitProposal = prop;
        }
      } else {
        executedActions.push(res.action);
      }
      toolExchange.push({
        name: fnName,
        args,
        response: res.toolOutput,
        ...(tc.thoughtSignature ? { thoughtSignature: tc.thoughtSignature } : {}),
      });

      if (
        res.toolOutput.ok === false ||
        res.toolOutput.alreadyExists === true ||
        res.toolOutput.ambiguous === true ||
        res.toolOutput.renamed === true ||
        res.toolOutput.updatedTime === true ||
        res.toolOutput.cancelledByUser === true
      ) {
        needsFollowUpReply = true;
      }
    }

    if (needsFollowUpReply && toolExchange.length > 0) {
      try {
        const followUp = await postChatRound(toolExchange);
        if (followUp.reply) {
          finalReply = followUp.reply;
        }
      } catch {
        // Build concise deterministic confirmation if follow-up call fails
      }
    }
  }

  if (!finalReply && executedActions.length > 0) {
    const primary = executedActions[0];
    finalReply = replyLang === "ar" ? primary.labelAr : primary.labelEn;
  }

  if (!finalReply && !habitProposal) {
    throw new Error(
      replyLang === "ar"
        ? "لم يتمكن المدرب الذكي من توليد رد حالياً."
        : "AI Coach returned an empty response."
    );
  }

  return {
    reply: finalReply,
    executedActions,
    habitProposal,
    modelUsed: "gemini-server",
  };
}

export function shouldPreferGroqTools(
  _messages: ChatMessage[],
  _mode: CoachChatMode = "daily"
): boolean {
  // Server-side Gemini (/api/coach/chat) now natively handles all coach tools
  // (create_habit, delete_habit, complete_habit, create_task, delete_task,
  // save_user_preference) with faster latency and zero client-side 404 risk.
  // Keep Groq as automatic fallback inside AICoachScreen when server fails.
  return false;
}

export async function generateProactiveFriendCheckIn(
  messages: ChatMessage[],
  coachProfile: CoachProfile,
  appStateSummary: CoachAppStateSummary
): Promise<{ reply: string; modelUsed: string }> {
  try {
    const serverResult = await sendCoachMessageViaServer(
      messages,
      coachProfile,
      appStateSummary,
      "proactive_checkin"
    );
    return { reply: serverResult.reply, modelUsed: serverResult.modelUsed };
  } catch {
    if (getGroqApiKey() && !isGroqTemporarilyUnavailable()) {
      const result = await sendCoachMessage(
        messages,
        coachProfile,
        appStateSummary,
        "proactive_checkin"
      );
      return { reply: result.reply, modelUsed: result.modelUsed };
    }
    throw new Error("Could not generate proactive friend check-in");
  }
}

export async function testGeminiVisionConnection(
  lang: Language
): Promise<{ ok: boolean; model?: string; message: string }> {
  try {
    const res = await fetchWithTimeout(
      "/api/gemini/health",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang }),
      },
      DEFAULT_FETCH_TIMEOUT_MS
    );
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      model?: string;
      message?: string;
    };
    return {
      ok: Boolean(data.ok),
      model: data.model,
      message:
        data.message ||
        (res.ok
          ? lang === "ar"
            ? "متصل بنجاح عبر الخادم"
            : "Connected on server"
          : lang === "ar"
          ? "تعذر الاتصال بخدمة Gemini على الخادم."
          : "Could not reach Gemini service on server."),
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

export async function testGroqCoachConnection(
  lang: Language
): Promise<{ ok: boolean; model?: string; message: string }> {
  const apiKey = getGroqApiKey();

  // Prefer the local key when present, otherwise test the server-side Groq key
  // (the production backend keeps SPEECH__APIKEY / GROQ__APIKEY configured).
  if (!apiKey) {
    try {
      const response = await fetchWithTimeout(
        "/api/coach/groq-test",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lang }),
        },
        20000
      );
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        configured?: boolean;
        model?: string;
        message?: string;
        error?: string;
      };
      if (response.ok && data.ok) {
        const model = data.model || "groq";
        return {
          ok: true,
          model,
          message:
            data.message ||
            (lang === "ar"
              ? `متصل بنجاح عبر ${model} (مفتاح الخادم)`
              : `Connected successfully via ${model} (server key)`),
        };
      }
      return {
        ok: false,
        message:
          data.error ||
          (lang === "ar"
            ? "Groq غير مهيأ على الخادم."
            : "Groq is not configured on the server."),
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Connection failed",
      };
    }
  }

  try {
    clearGroqCooldown();
    const { data, modelUsed } = await callGroqWithFallback(apiKey, (model) => ({
      model,
      messages: [
        {
          role: "user",
          content: "Reply with exactly: OK",
        },
      ],
      max_tokens: 12,
      temperature: 0,
    }));
    const txt = data.choices?.[0]?.message?.content?.trim();
    if (!txt) {
      throw new Error("Empty Groq response");
    }
    return {
      ok: true,
      model: modelUsed,
      message:
        lang === "ar"
          ? `متصل بنجاح عبر ${modelUsed}`
          : `Connected successfully via ${modelUsed}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Connection failed",
    };
  }
}
