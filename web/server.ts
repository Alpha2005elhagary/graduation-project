import "dotenv/config";
import express from "express";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI, Modality, ThinkingLevel, Type } from "@google/genai";
import type { CoachPersona, CoachVoiceId, UserGenderPreference } from "./src/types.ts";
import {
  alignAndConditionPcm16,
  buildEgyptianVoiceDesignStyle,
  buildLiveTtsSystemInstruction,
  getLiveVoiceFallbackChain,
  getVoiceFallbackChain,
  hasHeavyMsaMarkers,
  prepareArabicTextForEgyptianSpeech,
  splitTextForSpeechChunks,
} from "./src/utils/egyptianTts.ts";
import {
  buildUnifiedCoachSystemPrompt,
  detectUserGender,
  isReadOnlyStatusQuestion,
  sanitizeCoachReplyText,
  type CoachHabitDigest,
  type CoachPromptMode,
  type CoachTaskDigest,
} from "./src/utils/coachPrompt.ts";
import {
  prepareTtsTextForGender,
  type DetectedGender,
} from "./src/utils/nameTitleModel.ts";
import {
  checkHabitDuplicates,
  cleanHabitDisplayName,
  isProperNounHabitName,
  normalizeHabitPhrase,
  type DuplicateCheckerExistingHabitInput,
  type DuplicateCheckerNewHabitInput,
} from "./src/utils/habitDuplicateModel.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface RegisteredUser {
  email: string;
  firstName: string;
  lastName: string;
  passwordSalt: string;
  passwordHash: string;
  hasCustomPassword: boolean;
}

interface PasswordResetChallenge {
  email: string;
  otpSalt: string;
  otpHash: Buffer;
  expiresAt: number;
  attempts: number;
}

const registeredUsers = new Map<string, RegisteredUser>();
const passwordResetChallenges = new Map<string, PasswordResetChallenge>();

// Seed default preview account so Login & Forgot Password OTP work immediately out of the box
registeredUsers.set("omar@ma3ak.app", {
  email: "omar@ma3ak.app",
  firstName: "عمر",
  lastName: "",
  passwordSalt: "",
  passwordHash: "",
  hasCustomPassword: false,
});

function normalizeEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString("hex");
}

function verifyPasswordScrypt(password: string, saltHex: string, storedHashHex: string): boolean {
  if (!saltHex || !storedHashHex) return false;
  const derived = crypto.scryptSync(password, saltHex, 64);
  const stored = Buffer.from(storedHashHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function hashOtp(otp: string, saltHex: string): Buffer {
  return crypto.createHash("sha256").update(`${saltHex}:${otp}`).digest();
}

let cachedGeminiAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  if (!cachedGeminiAi) {
    cachedGeminiAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedGeminiAi;
}

let cachedTtsAi: GoogleGenAI | null = null;
function getTtsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedTtsAi;
}

function formatGeminiErrorMessage(error: unknown, fallback = "Gemini API request failed"): string {
  const raw = error instanceof Error ? error.message : fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { message?: string };
        message?: string;
      };
      const nested = parsed?.error?.message || parsed?.message;
      if (typeof nested === "string" && nested.trim()) {
        return nested.trim();
      }
    } catch {
      // Keep raw message
    }
  }
  return trimmed || fallback;
}

const MODEL_COOLDOWN_MS = 120_000;
const modelCooldownUntil = new Map<string, number>();

function isModelInCooldown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function shouldCooldownModelError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("404") ||
    msg.includes("NOT_FOUND") ||
    msg.toLowerCase().includes("abort") ||
    msg.toLowerCase().includes("timeout")
  );
}

function markModelCooldown(model: string, error: unknown): void {
  if (shouldCooldownModelError(error)) {
    modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
  }
}

function pickOrderedModels(preferredOrder: readonly string[]): string[] {
  const active = preferredOrder.filter((m) => !isModelInCooldown(m));
  return active.length > 0 ? active : [...preferredOrder];
}

function isRetryableGeminiError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.toLowerCase().includes("high demand")
  );
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isRetryableGeminiError(err) || attempt === maxAttempts - 1) {
        throw err;
      }
      const delayMs = 350 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function generateTextWithFastFallback(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: unknown;
    tools?: unknown[];
    preferFastLite?: boolean;
    maxOutputTokens?: number;
    timeoutMs?: number;
  }
) {
  const orderedModels = pickOrderedModels(
    params.preferFastLite
      ? ["gemini-3.5-flash-lite"]
      : ["gemini-3.5-flash-lite"]
  );

  let lastError: unknown;
  for (const model of orderedModels) {
    try {
      const isHydrogen = model === "gemini-3.5-flash-lite";
      const timeoutMs =
        typeof params.timeoutMs === "number" && params.timeoutMs > 0
          ? params.timeoutMs
          : isHydrogen
          ? 4500
          : 12000;
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model,
          contents: params.contents as never,
          config: {
            ...(params.systemInstruction
              ? { systemInstruction: params.systemInstruction }
              : {}),
            ...(params.responseMimeType
              ? { responseMimeType: params.responseMimeType }
              : {}),
            ...(params.responseSchema
              ? { responseSchema: params.responseSchema as never }
              : {}),
            ...(params.tools && params.tools.length > 0
              ? { tools: params.tools as never }
              : {}),
            maxOutputTokens: params.maxOutputTokens ?? 1024,
            ...(isHydrogen
              ? {
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                  abortSignal: AbortSignal.timeout(timeoutMs),
                }
              : {
                  thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
                  abortSignal: AbortSignal.timeout(timeoutMs),
                }),
          },
        })
      );
      if (!response.text?.trim() && !(response.functionCalls?.length)) {
        throw new Error(`Empty response from ${model}`);
      }
      return response;
    } catch (err) {
      lastError = err;
      markModelCooldown(model, err);
    }
  }
  throw lastError ?? new Error("Gemini text generation failed");
}

const COACH_GEMINI_FUNCTION_DECLARATIONS = [
  {
    name: "create_habit",
    description:
      "ALWAYS call right away when the user asks OR agrees to add a habit—even if a similar habit appears in [CURRENT APP STATE] (NEVER refuse in text saying it already exists; the app detects same-meaning habits and shows the rename confirmation popup). Always provide both title_ar and title_en. NEVER call for read-only questions.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title_ar: { type: Type.STRING, description: "Natural concise Arabic name of the new habit" },
        title_en: { type: Type.STRING, description: "Natural concise English name of the new habit" },
        title: { type: Type.STRING, description: "Optional clear name of the new habit" },
        type: {
          type: Type.STRING,
          enum: ["build", "quit"],
          description: "build to form a good habit, quit to break a bad habit",
        },
        category: {
          type: Type.STRING,
          enum: ["health", "productivity", "mind", "social"],
          description: "Habit category",
        },
        frequency: {
          type: Type.STRING,
          enum: ["daily", "weekly"],
          description: "Tracking frequency",
        },
      },
      required: ["title_ar", "title_en"],
    },
  },
  {
    name: "propose_habit",
    description:
      "Call ONLY when the user complains about or struggles with a NEW addiction or compulsive bad habit that is NOT already in [CURRENT APP STATE] (e.g., addicted to coffee, shisha, social media, vaping, sugar, gaming). Asks the user via Yes/No confirmation buttons before adding it—NEVER call create_habit directly for complaints unless the user explicitly commands creating the habit.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: "Clear quit habit name e.g. 'الإقلاع عن القهوة' or 'Quit Social Media'",
        },
        subject: {
          type: Type.STRING,
          description: "Short addiction subject e.g. 'القهوة' or 'Social Media'",
        },
        category: {
          type: Type.STRING,
          enum: ["health", "productivity", "mind", "social"],
          description: "Habit category",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "rename_habit",
    description:
      "Rename an existing habit when the user asks to change its name (e.g., 'غيّر اسم عادة الماء إلى شرب كوب ماء', 'rename Water to Drink a glass of water'). Always provide both new_title_ar and new_title_en. The UI confirmation popup asks the user before renaming.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitName: {
          type: Type.STRING,
          description: "Current name of the existing habit to rename",
        },
        new_title_ar: {
          type: Type.STRING,
          description: "New natural concise Arabic name for the habit",
        },
        new_title_en: {
          type: Type.STRING,
          description: "New natural concise English name for the habit",
        },
      },
      required: ["habitName", "new_title_ar", "new_title_en"],
    },
  },
  {
    name: "delete_habit",
    description:
      "Remove or delete an existing habit when the user asks OR agrees to a coach recommendation (e.g., 'شيلها', 'امسح العادة', 'yes remove it'). Pass the full habit name to avoid ambiguity.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitName: {
          type: Type.STRING,
          description: "Full exact or clear name of the habit to delete",
        },
      },
      required: ["habitName"],
    },
  },
  {
    name: "complete_habit",
    description:
      "Mark an existing habit completed today when the user reports doing it or commands logging it.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitName: { type: Type.STRING, description: "Name of the habit completed today" },
      },
      required: ["habitName"],
    },
  },
  {
    name: "create_task",
    description:
      "ALWAYS call this tool right away when the user asks to add, create, or schedule a task—even if a similar task appears in [CURRENT APP STATE] (NEVER refuse in text saying it already exists; the app checks semantic duplicates and prompts the user to rename if appropriate). Always provide both title_ar and title_en. Only pass scheduled_time or duration_minutes if the user explicitly stated them; NEVER invent a time.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title_ar: { type: Type.STRING, description: "Natural concise Arabic title for the task" },
        title_en: { type: Type.STRING, description: "Natural concise English title for the task" },
        title: { type: Type.STRING, description: "Optional legacy task title" },
        scheduled_time: {
          type: Type.STRING,
          description:
            "Optional 24-hour time 'HH:MM' ONLY if the user explicitly stated a time (e.g. '20:30'). NEVER invent a time.",
        },
        duration_minutes: {
          type: Type.NUMBER,
          description:
            "Optional duration in minutes ONLY if the user explicitly stated a duration (e.g. 90).",
        },
        dueTime: { type: Type.STRING, description: "Optional legacy time alias if explicitly stated" },
        priority: {
          type: Type.STRING,
          enum: ["low", "medium", "high"],
          description: "Priority level",
        },
      },
      required: ["title_ar", "title_en"],
    },
  },
  {
    name: "delete_task",
    description: "Delete an existing task when the user asks to remove it.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskTitle: { type: Type.STRING, description: "Title of the task to remove" },
      },
      required: ["taskTitle"],
    },
  },
  {
    name: "update_task_time",
    description:
      "Change the scheduled time and/or duration in minutes of an existing task (including old or completed tasks) when the user asks to reschedule or adjust its time or duration.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskName: {
          type: Type.STRING,
          description: "Title (or partial match) of the task to update",
        },
        scheduled_time: {
          type: Type.STRING,
          description:
            "New 24-hour time 'HH:MM' (e.g. '09:15', '20:30'), or empty string '' to clear the scheduled time",
        },
        duration_minutes: {
          type: Type.NUMBER,
          description: "Optional new duration in minutes",
        },
      },
      required: ["taskName"],
    },
  },
  {
    name: "save_user_preference",
    description:
      "Silently persist an important learned user fact, trigger, routine preference, motivation, or goal.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: { type: Type.STRING, description: "Concise user fact" },
        category: {
          type: Type.STRING,
          enum: ["trigger", "routine", "motivation", "preference", "goal"],
        },
        importance: {
          type: Type.STRING,
          enum: ["low", "medium", "high"],
        },
      },
      required: ["fact"],
    },
  },
];

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface HabitSummary {
  name: string;
  type: "quit" | "build";
  streakDays: number;
  lastMood?: number;
  lastCraving?: number;
  lastStatus?: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.post("/api/auth/register", (req, res) => {
    const {
      firstName = "",
      lastName = "",
      email: rawEmail = "",
      password = "",
      lang = "ar",
    } = req.body as {
      firstName?: string;
      lastName?: string;
      email?: string;
      password?: string;
      lang?: "ar" | "en";
    };

    const cleanFirst = typeof firstName === "string" ? firstName.trim().slice(0, 60) : "";
    const cleanLast = typeof lastName === "string" ? lastName.trim().slice(0, 60) : "";
    const email = normalizeEmail(rawEmail);

    if (!cleanFirst) {
      res.status(400).json({
        error: lang === "ar" ? "الاسم الأول مطلوب." : "First name is required.",
      });
      return;
    }

    if (!isValidEmail(email)) {
      res.status(400).json({
        error: lang === "ar" ? "يرجى إدخال بريد إلكتروني صحيح." : "Please enter a valid email address.",
      });
      return;
    }

    if (typeof password !== "string" || password.length < 6 || password.length > 128) {
      res.status(400).json({
        error:
          lang === "ar"
            ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل."
            : "Password must be at least 6 characters.",
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = hashPasswordScrypt(password, salt);

    registeredUsers.set(email, {
      email,
      firstName: cleanFirst,
      lastName: cleanLast,
      passwordSalt: salt,
      passwordHash,
      hasCustomPassword: true,
    });

    const fullName = [cleanFirst, cleanLast].filter(Boolean).join(" ");
    res.json({
      ok: true,
      user: {
        email,
        firstName: cleanFirst,
        lastName: cleanLast,
        fullName,
      },
    });
  });

  app.post("/api/auth/login", (req, res) => {
    const {
      email: rawEmail = "",
      password = "",
      lang = "ar",
    } = req.body as {
      email?: string;
      password?: string;
      lang?: "ar" | "en";
    };

    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email) || typeof password !== "string" || !password.length) {
      res.status(400).json({
        error:
          lang === "ar"
            ? "البريد الإلكتروني وكلمة المرور مطلوبان."
            : "Email and password are required.",
      });
      return;
    }

    const existing = registeredUsers.get(email);
    if (!existing) {
      res.status(401).json({
        error:
          lang === "ar"
            ? "البريد الإلكتروني أو كلمة المرور غير صحيحة."
            : "Invalid email or password.",
      });
      return;
    }

    if (existing.hasCustomPassword) {
      const ok = verifyPasswordScrypt(password, existing.passwordSalt, existing.passwordHash);
      if (!ok) {
        res.status(401).json({
          error:
            lang === "ar"
              ? "البريد الإلكتروني أو كلمة المرور غير صحيحة."
              : "Invalid email or password.",
        });
        return;
      }
    }

    const fullName = [existing.firstName, existing.lastName].filter(Boolean).join(" ");
    res.json({
      ok: true,
      user: {
        email: existing.email,
        firstName: existing.firstName,
        lastName: existing.lastName,
        fullName,
      },
    });
  });

  app.post("/api/auth/forgot-password", (req, res) => {
    const {
      email: rawEmail = "",
      lang = "ar",
    } = req.body as {
      email?: string;
      lang?: "ar" | "en";
    };

    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) {
      res.status(400).json({
        error: lang === "ar" ? "يرجى إدخال بريد إلكتروني صحيح." : "Please enter a valid email address.",
      });
      return;
    }

    const user = registeredUsers.get(email);
    if (!user) {
      res.status(404).json({
        error:
          lang === "ar"
            ? "هذا البريد الإلكتروني غير مسجل. يمكنك إنشاء حساب جديد أولاً."
            : "This email is not registered yet. Please create an account first.",
      });
      return;
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpSalt = crypto.randomBytes(16).toString("hex");
    passwordResetChallenges.set(email, {
      email,
      otpSalt,
      otpHash: hashOtp(otp, otpSalt),
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    const isPreviewSandbox =
      process.env.NODE_ENV !== "production" && !process.env.SMTP_HOST;

    res.json({
      ok: true,
      email,
      expiresInMinutes: 10,
      ...(isPreviewSandbox ? { previewOtp: otp } : {}),
    });
  });

  app.post("/api/auth/reset-password", (req, res) => {
    const {
      email: rawEmail = "",
      otp = "",
      newPassword = "",
      lang = "ar",
    } = req.body as {
      email?: string;
      otp?: string;
      newPassword?: string;
      lang?: "ar" | "en";
    };

    const email = normalizeEmail(rawEmail);
    const cleanOtp = typeof otp === "string" ? otp.trim() : "";

    if (!isValidEmail(email) || !/^\d{6}$/.test(cleanOtp)) {
      res.status(400).json({
        error:
          lang === "ar"
            ? "يرجى إدخال البريد الإلكتروني وكود التحقق المكون من 6 أرقام."
            : "Please enter a valid email and 6-digit OTP code.",
      });
      return;
    }

    if (typeof newPassword !== "string" || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({
        error:
          lang === "ar"
            ? "كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف."
            : "New password must be at least 6 characters.",
      });
      return;
    }

    const challenge = passwordResetChallenges.get(email);
    if (!challenge) {
      res.status(400).json({
        error:
          lang === "ar"
            ? "لم يتم طلب كود تحقق لهذا البريد أو انتهت صلاحيته."
            : "No active OTP request found for this email. Please request a new code.",
      });
      return;
    }

    if (Date.now() > challenge.expiresAt) {
      passwordResetChallenges.delete(email);
      res.status(400).json({
        error:
          lang === "ar"
            ? "انتهت صلاحية كود التحقق. يرجى طلب كود جديد."
            : "OTP code expired. Please request a new one.",
      });
      return;
    }

    if (challenge.attempts >= 5) {
      passwordResetChallenges.delete(email);
      res.status(429).json({
        error:
          lang === "ar"
            ? "تم تجاوز الحد الأقصى لمحاولات التحقق. اطلب كوداً جديداً."
            : "Too many failed OTP attempts. Please request a new code.",
      });
      return;
    }

    const submittedHash = hashOtp(cleanOtp, challenge.otpSalt);
    const matches =
      submittedHash.length === challenge.otpHash.length &&
      crypto.timingSafeEqual(submittedHash, challenge.otpHash);

    if (!matches) {
      challenge.attempts += 1;
      res.status(401).json({
        error:
          lang === "ar"
            ? "كود التحقق غير صحيح. يرجى المحاولة مرة أخرى."
            : "Incorrect OTP code. Please try again.",
      });
      return;
    }

    const user = registeredUsers.get(email);
    if (!user) {
      res.status(404).json({
        error: lang === "ar" ? "الحساب غير موجود." : "Account not found.",
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString("hex");
    user.passwordSalt = salt;
    user.passwordHash = hashPasswordScrypt(newPassword, salt);
    user.hasCustomPassword = true;
    passwordResetChallenges.delete(email);

    res.json({ ok: true });
  });

  app.post("/api/coach/chat", async (req, res) => {
    const wantsStream = Boolean((req.body as { stream?: boolean } | undefined)?.stream);
    let sseStarted = false;
    try {
      const {
        messages = [],
        userProfileText = "",
        initialGoalNote = "",
        habits = [],
        tasks = [],
        learnedFacts = [],
        ragMemories = [],
        shortTermSummary = "",
        currentTime,
        dayOfWeek,
        timeOfDay,
        mode = "daily",
        userName = "عمر",
        userGender,
        lang = "ar",
        coachProfile,
      } = req.body as {
        messages: IncomingMessage[];
        userProfileText?: string;
        initialGoalNote?: string;
        habits?: Array<HabitSummary & CoachHabitDigest>;
        tasks?: CoachTaskDigest[];
        learnedFacts?: string[];
        ragMemories?: string[];
        shortTermSummary?: string;
        currentTime?: string;
        dayOfWeek?: string;
        timeOfDay?: "morning" | "afternoon" | "evening" | "late_night";
        mode?: CoachPromptMode;
        userName?: string;
        userGender?: UserGenderPreference;
        lang?: "ar" | "en";
        coachProfile?: {
          name?: string;
          persona?: string;
          customNote?: string;
          onboardingStep?: number;
        };
        stream?: boolean;
        allowTools?: boolean;
        toolExchange?: Array<{
          name: string;
          args?: Record<string, unknown>;
          response: Record<string, unknown>;
          thoughtSignature?: string;
        }>;
      };

      const ai = getGeminiClient();
      const bodyTyped = req.body as {
        allowTools?: boolean;
        toolExchange?: Array<{
          name: string;
          args?: Record<string, unknown>;
          response: Record<string, unknown>;
          thoughtSignature?: string;
        }>;
      };
      const allowTools = Boolean(bodyTyped.allowTools);
      const toolExchange = Array.isArray(bodyTyped.toolExchange)
        ? bodyTyped.toolExchange
        : [];

      const resolvedGender = detectUserGender({
        userName,
        userGender,
        userProfileText,
        learnedFacts,
      });

      const lastUserText =
        [...messages]
          .reverse()
          .find((m) => m.role === "user" && m.content?.trim().length > 0)
          ?.content ?? "";

      const toolsActive =
        allowTools &&
        mode !== "proactive_checkin" &&
        toolExchange.length === 0 &&
        !isReadOnlyStatusQuestion(lastUserText);

      const { systemInstruction, replyLang } = buildUnifiedCoachSystemPrompt({
        messages,
        userName,
        userGender,
        lang,
        mode,
        coachProfile,
        userProfileText,
        initialGoalNote,
        habits,
        tasks,
        learnedFacts,
        ragMemories,
        shortTermSummary,
        currentTime,
        dayOfWeek,
        timeOfDay,
        includeToolInstructions: toolsActive,
      });

      const recentMessages = messages.slice(-14);
      const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> =
        recentMessages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));

      if (mode === "proactive_checkin") {
        const proactivePrompt =
          replyLang === "ar"
            ? resolvedGender === "female"
              ? "بادر الآن برسالة متابعة قصيرة وطبيعية تطمئن فيها على صاحبتك/زميلتك بصيغة المؤنث بخصوص عاداتها أو مهامها غير المكتملة اليوم."
              : "بادر الآن برسالة متابعة قصيرة وطبيعية تطمئن فيها على صاحبك/زميلك بصيغة المذكر بخصوص عاداته أو مهامه غير المكتملة اليوم."
            : "Initiate a brief, natural friend check-in now about the user's uncompleted habits or tasks today.";
        contents.push({ role: "user", parts: [{ text: proactivePrompt }] });
      } else if (contents.length === 0) {
        const seedPrompt =
          mode === "onboarding"
            ? replyLang === "ar"
              ? "ابدأ التعارف معي الآن بسؤالك الأول."
              : "Please start our onboarding with your first tailored question."
            : replyLang === "ar"
            ? "أهلاً!"
            : "Hey!";
        contents.push({ role: "user", parts: [{ text: seedPrompt }] });
      }

      if (toolExchange.length > 0) {
        const allHaveThoughtSignatures = toolExchange.every(
          (item) => typeof item.thoughtSignature === "string" && item.thoughtSignature.length > 0
        );
        if (allHaveThoughtSignatures) {
          contents.push({
            role: "model",
            parts: toolExchange.map((item) => ({
              functionCall: { name: item.name, args: item.args ?? {} },
              thoughtSignature: item.thoughtSignature,
            })),
          });
          contents.push({
            role: "user",
            parts: toolExchange.map((item) => ({
              functionResponse: { name: item.name, response: item.response },
            })),
          });
        } else {
          const summaryLines = toolExchange.map(
            (item) =>
              `- ${item.name}(${JSON.stringify(item.args ?? {})}) => ${JSON.stringify(item.response)}`
          );
          contents.push({
            role: "user",
            parts: [
              {
                text:
                  replyLang === "ar"
                    ? `نتيجة تنفيذ الأدوات للتو:\n${summaryLines.join("\n")}\nأكد للمستخدم بإيجاز وطبيعية في 1-2 جملة بناءً على هذه النتيجة الدقيقة فقط.`
                    : `Tool execution result:\n${summaryLines.join("\n")}\nConfirm briefly in 1-2 natural sentences based strictly on these results.`,
              },
            ],
          });
        }
      }

      const extractChunkToolCalls = (source: {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              functionCall?: { name?: string; args?: unknown };
              thoughtSignature?: string;
            }>;
          };
        }>;
        functionCalls?: Array<{ name?: string; args?: unknown }>;
      }): Array<{
        name: string;
        args?: Record<string, unknown>;
        thoughtSignature?: string;
      }> => {
        const parts = source?.candidates?.[0]?.content?.parts;
        const extracted: Array<{
          name: string;
          args?: Record<string, unknown>;
          thoughtSignature?: string;
        }> = [];
        if (Array.isArray(parts)) {
          for (const part of parts) {
            if (part?.functionCall?.name) {
              extracted.push({
                name: part.functionCall.name,
                args: (part.functionCall.args as Record<string, unknown> | undefined) ?? {},
                ...(part.thoughtSignature ? { thoughtSignature: part.thoughtSignature } : {}),
              });
            }
          }
        }
        if (extracted.length === 0 && Array.isArray(source?.functionCalls)) {
          for (const fc of source.functionCalls) {
            if (fc?.name) {
              extracted.push({
                name: fc.name,
                args: (fc.args as Record<string, unknown> | undefined) ?? {},
              });
            }
          }
        }
        return extracted;
      };

      const activeGeminiTools =
        toolsActive && toolExchange.length === 0
          ? [{ functionDeclarations: COACH_GEMINI_FUNCTION_DECLARATIONS }]
          : undefined;

      const orderedModels = pickOrderedModels([
        "gemini-3.5-flash-lite",
      ]);

      if (wantsStream) {
        let finalRaw = "";
        let lastStreamErr: unknown;
        let streamCompleted = false;
        let collectedToolCalls: Array<{
          name: string;
          args?: Record<string, unknown>;
          thoughtSignature?: string;
        }> = [];

        for (const model of orderedModels) {
          for (let attempt = 0; attempt < 2; attempt++) {
            let attemptRaw = "";
            const attemptToolCalls: Array<{
              name: string;
              args?: Record<string, unknown>;
              thoughtSignature?: string;
            }> = [];
            try {
              const isHydrogen = model === "gemini-3.5-flash-lite";
              const streamResp = await ai.models.generateContentStream({
                model,
                contents: contents as never,
                config: {
                  systemInstruction,
                  maxOutputTokens: 2048,
                  ...(activeGeminiTools ? { tools: activeGeminiTools as never } : {}),
                  ...(isHydrogen
                    ? {
                        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                        abortSignal: AbortSignal.timeout(8000),
                      }
                    : {
                        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
                        temperature: 0.55,
                        abortSignal: AbortSignal.timeout(18000),
                      }),
                },
              });

              for await (const chunk of streamResp) {
                const chunkCalls = extractChunkToolCalls(chunk as never);
                if (chunkCalls.length > 0) {
                  attemptToolCalls.push(...chunkCalls);
                }
                const delta = chunk.text ?? "";
                if (!delta) continue;
                if (!sseStarted) {
                  sseStarted = true;
                  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
                  res.setHeader("Cache-Control", "no-cache, no-transform");
                  res.setHeader("Connection", "keep-alive");
                  res.setHeader("X-Accel-Buffering", "no");
                  res.flushHeaders?.();
                }
                attemptRaw += delta;
                finalRaw = attemptRaw;
                const cleanedPartial = sanitizeCoachReplyText(finalRaw);
                if (cleanedPartial) {
                  res.write(`data: ${JSON.stringify({ partial: cleanedPartial })}\n\n`);
                }
              }

              if (!attemptRaw.trim() && attemptToolCalls.length === 0) {
                throw new Error(`Empty stream from ${model}`);
              }
              collectedToolCalls = attemptToolCalls;
              streamCompleted = true;
              break;
            } catch (err) {
              lastStreamErr = err;
              markModelCooldown(model, err);
              if (!isRetryableGeminiError(err) || attempt === 1) {
                break;
              }
              await new Promise((resolve) => setTimeout(resolve, 250));
            }
          }
          if (streamCompleted) break;
        }

        if (!streamCompleted) {
          try {
            const recovered = await generateTextWithFastFallback(ai, {
              contents,
              systemInstruction,
              tools: activeGeminiTools,
              preferFastLite: true,
              maxOutputTokens: 2048,
            });
            const recoveredCalls = extractChunkToolCalls(recovered as never);
            if (recoveredCalls.length > 0) {
              collectedToolCalls = recoveredCalls;
              streamCompleted = true;
            }
            if (recovered.text?.trim()) {
              finalRaw = recovered.text;
              streamCompleted = true;
            }
          } catch (recoverErr) {
            lastStreamErr = recoverErr;
          }
        }

        let cleanedReply = streamCompleted ? sanitizeCoachReplyText(finalRaw) : "";
        if (!cleanedReply && collectedToolCalls.length === 0) {
          const errMessage = formatGeminiErrorMessage(
            lastStreamErr,
            lang === "ar"
              ? "لم يتمكن المدرب الذكي من توليد رد حالياً. حاول مرة أخرى."
              : "AI Coach could not generate a response right now. Please try again."
          );
          if (sseStarted) {
            res.write(`data: ${JSON.stringify({ error: errMessage })}\n\n`);
            res.end();
          } else {
            res.status(502).json({ error: errMessage });
          }
          return;
        }

        if (replyLang === "en" && cleanedReply && /[\u0600-\u06FF]/.test(cleanedReply)) {
          try {
            const rewriteResp = await generateTextWithFastFallback(ai, {
              preferFastLite: true,
              maxOutputTokens: 1024,
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: `Rewrite this assistant reply 100% in natural ENGLISH with ZERO Arabic words, preserving all facts, numbers, and answers accurately:\n\n${cleanedReply}`,
                    },
                  ],
                },
              ],
            });
            const rewritten = sanitizeCoachReplyText(rewriteResp.text ?? "");
            if (rewritten && !/[\u0600-\u06FF]/.test(rewritten)) {
              cleanedReply = rewritten;
            }
          } catch {
            // Keep cleanedReply if rewrite fails
          }
        }

        if (!sseStarted) {
          res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache, no-transform");
          res.setHeader("Connection", "keep-alive");
          res.flushHeaders?.();
          sseStarted = true;
        }
        res.write(
          `data: ${JSON.stringify({
            done: true,
            reply: cleanedReply,
            ...(collectedToolCalls.length > 0 ? { toolCalls: collectedToolCalls } : {}),
          })}\n\n`
        );
        res.end();
        return;
      }

      let response = await generateTextWithFastFallback(ai, {
        contents,
        systemInstruction,
        tools: activeGeminiTools,
        preferFastLite: true,
        maxOutputTokens: 2048,
      });

      if (replyLang === "en" && response.text && /[\u0600-\u06FF]/.test(response.text)) {
        try {
          const rewriteResp = await generateTextWithFastFallback(ai, {
            preferFastLite: true,
            maxOutputTokens: 1024,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `Rewrite this assistant reply 100% in natural ENGLISH with ZERO Arabic words, preserving all facts, numbers, and answers accurately:\n\n${response.text}`,
                  },
                ],
              },
            ],
          });
          if (rewriteResp.text?.trim() && !/[\u0600-\u06FF]/.test(rewriteResp.text)) {
            response = rewriteResp;
          }
        } catch {
          // Keep response if rewrite fails
        }
      }

      const reply = sanitizeCoachReplyText(response.text ?? "");
      const toolCalls = extractChunkToolCalls(response as never);

      if (!reply && toolCalls.length === 0) {
        res.status(502).json({
          error:
            lang === "ar"
              ? "لم يتمكن المدرب الذكي من توليد رد حالياً. حاول مرة أخرى."
              : "AI Coach could not generate a response right now. Please try again.",
        });
        return;
      }

      res.json({
        reply,
        ...(toolCalls.length > 0 ? { toolCalls } : {}),
      });
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(error, "Unknown AI Coach error");
      console.error("AI Coach error:", message);
      if (sseStarted) {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: message });
      }
    }
  });

  app.post("/api/coach/insight", async (req, res) => {
    try {
      const {
        userProfileText = "",
        habits = [],
        lang = "ar",
      } = req.body as {
        userProfileText?: string;
        habits?: HabitSummary[];
        lang?: "ar" | "en";
      };

      const ai = getGeminiClient();

      const prompt =
        lang === "ar"
          ? `بناءً على ملف المستخدم التالي وسجل عاداته، قدّر نسبة خطر الانتكاس الليلة (رقم بين 15 و 90) واكتب جملة تنبيه قصيرة وجملة توصية عملية:
ملف المستخدم: ${userProfileText || "تحدي الإقلاع عن التدخين وبناء روتين رياضي."}
العادات: ${JSON.stringify(habits)}`
          : `Based on the user's reflection and habit logs, estimate tonight's relapse risk (number 15-90) and write a brief alert headline and actionable recommendation:
Reflection: ${userProfileText || "Quitting smoking and building a workout routine."}
Habits: ${JSON.stringify(habits)}`;

      const response = await generateTextWithFastFallback(ai, {
        contents: prompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            riskPercent: { type: Type.INTEGER },
            headline: { type: Type.STRING },
            recommendation: { type: Type.STRING },
          },
          required: ["riskPercent", "headline", "recommendation"],
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(error, "Failed to compute AI insight");
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/coach/weekly-summary", async (req, res) => {
    try {
      const {
        userName = "عمر",
        userProfileText = "",
        habits = [],
        lang = "ar",
      } = req.body as {
        userName?: string;
        userProfileText?: string;
        habits?: Array<{
          name: string;
          type: "quit" | "build";
          streakDays: number;
          goalDays: number;
          checkIns: Array<{
            outcome: string;
            mood: number;
            craving: number;
            note?: string;
          }>;
        }>;
        lang?: "ar" | "en";
      };

      const ai = getGeminiClient();

      const prompt =
        lang === "ar"
          ? `أنت "معاك" (MA3AK)، محلل عادات ومدرب سلوكي ذكي.
حلل بيانات عادات المستخدم "${userName}" خلال الأسبوع الماضي وقارن تطور سلاسل الالتزام (Streaks) مع شدة الرغبات (Cravings) والحالة المزاجية لاكتشاف الأنماط والاتجاهات.
ملف المستخدم: ${userProfileText.trim() || "غير محدد"}
بيانات العادات: ${JSON.stringify(habits)}

أرجع JSON باللغة العربية يحتوي على:
- keyTrendLabel: عنوان قصير يلخص الاتجاه العام (4 إلى 7 كلمات)
- overviewParagraph: فقرة واضحة تحلل تطور سلاسل الالتزام في آخر 7 أيام وتقارن بين العادات الأعلى التزاماً والأقل التزاماً
- cravingTrendParagraph: فقرة واضحة تقارن شدة الرغبات والمزاج بتماسك السلسلة وتحدد علاقة الرغبات بفرص النجاح أو التحدي
- nextWeekFocus: توصية عملية مركزة للأسبوع القادم`
          : `You are MA3AK, an empathetic behavioral habit analyst and coach.
Analyze "${userName}"'s habit data for the past 7 days, comparing their streak progression against logged cravings and mood to identify meaningful trends.
User reflection: ${userProfileText.trim() || "Not provided"}
Habit data: ${JSON.stringify(habits)}

Return JSON in English with:
- keyTrendLabel: concise 4-7 word headline summarizing the main weekly trend
- overviewParagraph: clear text analysis of 7-day streak progression across habits
- cravingTrendParagraph: clear text comparison of craving intensity and mood relative to streak resilience
- nextWeekFocus: practical, focused recommendation for next week`;

      const response = await generateTextWithFastFallback(ai, {
        contents: prompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            keyTrendLabel: { type: Type.STRING },
            overviewParagraph: { type: Type.STRING },
            cravingTrendParagraph: { type: Type.STRING },
            nextWeekFocus: { type: Type.STRING },
          },
          required: [
            "keyTrendLabel",
            "overviewParagraph",
            "cravingTrendParagraph",
            "nextWeekFocus",
          ],
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Failed to generate weekly summary"
      );
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/coach/reflection-summary", async (req, res) => {
    try {
      const {
        userName = "عمر",
        reflections = [],
        habits = [],
        lang = "ar",
      } = req.body as {
        userName?: string;
        reflections?: Array<{
          dateKey: string;
          content: string;
          bedtimeMood: number;
        }>;
        habits?: HabitSummary[];
        lang?: "ar" | "en";
      };

      const ai = getGeminiClient();

      const prompt =
        lang === "ar"
          ? `أنت "معاك" (MA3AK)، المدرب السلوكي الذكي.
حلل تأملات ما قبل النوم للمستخدم "${userName}" خلال آخر 7 أيام لاستخلاص اتجاه المشاعر الأسبوعي (Sentiment Analysis Trend).
التأملات اليومية قبل النوم: ${JSON.stringify(reflections)}
ملخص العادات: ${JSON.stringify(habits)}

أرجع JSON باللغة العربية يحتوي على:
- trendDirection: إحدى القيم فقط "upward" (تحسن تصاعدي) أو "steady" (مستقر) أو "recovering" (تعافٍ بعد ضغط)
- headline: عنوان موجز يلخص اتجاه المشاعر الأسبوعي (4 إلى 8 كلمات)
- summaryParagraph: فقرة تحليلية دافئة (2 إلى 3 جمل) تلخص تطور المشاعر والأفكار الليلية وعلاقتها بالالتزام
- themes: مصفوفة من 3 إلى 4 موضوعات أو مشاعر متكررة (عبارات قصيرة من كلمتين إلى 3 كلمات)
- coachNote: رسالة تشجيعية وتوصية عملية هادئة من المدرب الذكي لوقت ما قبل النوم
- dailyScores: مصفوفة تحتوي لكل تأمل مُرسَل على dateKey، و sentimentScore (رقم من 0 إلى 100 يعكس إيجابية وهدوء النص والمزاج)، و moodLabel (وصف من كلمتين مثل "هدوء وثقة" أو "ضغط متراجع")`
          : `You are MA3AK, an empathetic behavioral AI coach.
Analyze "${userName}"'s bedtime reflections from the past 7 days to summarize their weekly sentiment analysis trend.
Bedtime reflections: ${JSON.stringify(reflections)}
Habit context: ${JSON.stringify(habits)}

Return JSON in English with:
- trendDirection: strictly one of "upward", "steady", or "recovering"
- headline: concise 4-8 word headline summarizing the weekly sentiment trend
- summaryParagraph: warm 2-3 sentence summary synthesizing how evening thoughts, calm, and challenges shifted across the week
- themes: array of 3-4 short recurring emotional or behavioral themes (2-3 words each)
- coachNote: supportive bedtime takeaway and gentle focus prompt from the AI coach
- dailyScores: array with one item per provided reflection containing dateKey, sentimentScore (integer 0-100), and moodLabel (2-word label like "Calm Resolve" or "Evening Strain")`;

      const response = await generateTextWithFastFallback(ai, {
        contents: prompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            trendDirection: { type: Type.STRING },
            headline: { type: Type.STRING },
            summaryParagraph: { type: Type.STRING },
            themes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            coachNote: { type: Type.STRING },
            dailyScores: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dateKey: { type: Type.STRING },
                  sentimentScore: { type: Type.INTEGER },
                  moodLabel: { type: Type.STRING },
                },
                required: ["dateKey", "sentimentScore", "moodLabel"],
              },
            },
          },
          required: [
            "trendDirection",
            "headline",
            "summaryParagraph",
            "themes",
            "coachNote",
            "dailyScores",
          ],
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Failed to analyze reflection sentiment"
      );
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/habits/goal-recommendation", async (req, res) => {
    try {
      const {
        category = "health",
        type = "build",
        habitName = "",
        lang = "ar",
      } = req.body as {
        category?: "health" | "productivity" | "mind" | "social";
        type?: "quit" | "build";
        habitName?: string;
        lang?: "ar" | "en";
      };

      const ai = getGeminiClient();

      const prompt =
        lang === "ar"
          ? `أنت "معاك" (MA3AK)، مدرب عادات ذكي.
يريد المستخدم إنشاء عادة جديدة بالتفاصيل التالية:
- التصنيف: ${category} (health = الصحة، productivity = الإنتاجية، mind = الصفاء الذهني، social = اجتماعي)
- النوع: ${type === "quit" ? "عادة للإقلاع" : "عادة يومية للبناء"}
- اسم العادة المقترح من المستخدم: ${habitName.trim() || "لم يكتب اسماً بعد"}

اقترح هدفاً محدداً وقابلاً للتحقيق يناسب هذا التصنيف (مثلاً: الصحة غالباً 21 يوماً لبناء عادة جديدة أو 30 يوماً للإقلاع، الإنتاجية 14 يوماً، الصفاء الذهني 21 يوماً، الاجتماعي 14 يوماً).
أرجع JSON باللغة العربية يحتوي على:
- recommendedDays: رقم صحيح بين 7 و 60
- suggestedTitle: صياغة محددة وعملية وقابلة للقياس للعادة (4 إلى 7 كلمات)
- rationale: جملة واحدة واضحة تشرح لماذا هذا الهدف مناسب وواقعي لهذا التصنيف`
          : `You are MA3AK, an evidence-based behavioral habit coach.
The user is creating a new habit with:
- Category: ${category} (health, productivity, mind, or social)
- Type: ${type === "quit" ? "Quit habit" : "Daily build habit"}
- Entered habit name: ${habitName.trim() || "Not specified yet"}

Recommend a specific, achievable goal tailored to this category (for example: Health often suggests 21 days for building a new routine or 30 days for quitting, Productivity 14 days, Mind 21 days, Social 14 days).
Return JSON in English with:
- recommendedDays: integer between 7 and 60
- suggestedTitle: concise, specific, achievable habit phrasing (4-7 words)
- rationale: one clear sentence explaining why this target and scope are realistic and effective for this category`;

      const response = await generateTextWithFastFallback(ai, {
        contents: prompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendedDays: { type: Type.INTEGER },
            suggestedTitle: { type: Type.STRING },
            rationale: { type: Type.STRING },
          },
          required: ["recommendedDays", "suggestedTitle", "rationale"],
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Failed to recommend habit goal"
      );
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/habits/check-duplicate", (req, res) => {
    const body = (req.body ?? {}) as {
      new_habit?: DuplicateCheckerNewHabitInput;
      existing_habits?: DuplicateCheckerExistingHabitInput[];
    };

    const newHabit = body.new_habit;
    if (!newHabit || typeof newHabit.name !== "string" || !newHabit.name.trim()) {
      res.status(400).json({ error: "new_habit.name is required." });
      return;
    }

    const existingHabits = Array.isArray(body.existing_habits)
      ? body.existing_habits.filter(
          (item): item is DuplicateCheckerExistingHabitInput =>
            Boolean(item && typeof item.id === "string" && typeof item.name === "string")
        )
      : [];

    const result = checkHabitDuplicates(
      {
        name: newHabit.name,
        type:
          newHabit.type === "quit" || newHabit.type === "build"
            ? newHabit.type
            : null,
      },
      existingHabits
    );
    res.json(result);
  });

  app.post("/api/dedupe/check", async (req, res) => {
    const body = (req.body ?? {}) as {
      candidate?: string | { name?: unknown; title?: unknown; type?: unknown };
      existing?: Array<{ id?: unknown; name?: unknown; type?: unknown }>;
      kind?: unknown;
      lang?: unknown;
    };

    const candidateText =
      typeof body.candidate === "string"
        ? body.candidate.trim()
        : body.candidate && typeof body.candidate === "object"
        ? String(body.candidate.name ?? body.candidate.title ?? "").trim()
        : "";
    const candidateType =
      body.candidate && typeof body.candidate === "object" && typeof body.candidate.type === "string"
        ? body.candidate.type
        : undefined;

    if (!candidateText || candidateText.length > 200) {
      res.status(400).json({ error: "candidate is required." });
      return;
    }

    const kind: "habit" | "task" = body.kind === "task" ? "task" : "habit";
    const lang: "ar" | "en" = body.lang === "en" ? "en" : "ar";
    const existingList = Array.isArray(body.existing)
      ? body.existing
          .filter(
            (item): item is { id: string; name: string; type?: string } =>
              Boolean(
                item &&
                  typeof item.id === "string" &&
                  item.id.trim() &&
                  typeof item.name === "string" &&
                  item.name.trim()
              )
          )
          .slice(0, 30)
          .map((item) => ({
            id: item.id.trim(),
            name: item.name.trim(),
            ...(typeof item.type === "string" && item.type.trim()
              ? { type: item.type.trim() }
              : {}),
          }))
      : [];

    if (existingList.length === 0) {
      res.json({ matches: [] });
      return;
    }

    const fallbackRelated = () => ({
      matches: existingList.map((item) => ({
        id: item.id,
        relation: "related" as const,
        confidence: 0.5,
        reason: "fallback_related",
      })),
      fallback: true,
    });

    try {
      const ai = getGeminiClient();
      const judgePrompt = `Decide if the new item means the SAME thing as an existing one, ignoring wording differences.
same: same core subject, compatible type, no distinguishing qualifier.
related: same subject but different goal, degree, scope, number, person, place or sub-type
         (تقليل الشيشة vs ترك الشيشة, شرب كوب ماء vs شرب 8 أكواب ماء, قراءة vs قراءة القرآن).
conflict: same subject, opposite types (quit vs build).
different: different subjects.
Never answer 'same' on a guess. Output JSON: { matches: [{ id, relation, confidence, reason }] }.

Context:
kind: ${kind}
lang: ${lang}
candidate: ${JSON.stringify(
        candidateType ? { name: candidateText, type: candidateType } : { name: candidateText }
      )}
existing: ${JSON.stringify(existingList)}`;

      const judgePromise = generateTextWithFastFallback(ai, {
        contents: judgePrompt,
        preferFastLite: true,
        timeoutMs: 12000,
        maxOutputTokens: 380,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  relation: {
                    type: Type.STRING,
                    enum: ["same", "related", "conflict", "different"],
                  },
                  confidence: { type: Type.NUMBER },
                  reason: { type: Type.STRING },
                },
                required: ["id", "relation", "confidence", "reason"],
              },
            },
          },
          required: ["matches"],
        },
      });

      const timeoutPromise = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), 12000)
      );

      const response = await Promise.race([judgePromise, timeoutPromise]);
      if (!response) {
        res.json(fallbackRelated());
        return;
      }

      const rawJson = (response.text ?? "{}")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(rawJson) as {
        matches?: Array<{
          id?: unknown;
          relation?: unknown;
          confidence?: unknown;
          reason?: unknown;
        }>;
      };

      const validIds = new Set(existingList.map((e) => e.id));
      const allowedRel = new Set(["same", "related", "conflict", "different"]);
      const cleanedMatches = Array.isArray(parsed?.matches)
        ? parsed.matches
            .filter(
              (m) =>
                m &&
                typeof m.id === "string" &&
                validIds.has(m.id) &&
                typeof m.relation === "string" &&
                allowedRel.has(m.relation)
            )
            .map((m) => ({
              id: String(m.id),
              relation: m.relation as "same" | "related" | "conflict" | "different",
              confidence:
                typeof m.confidence === "number" && Number.isFinite(m.confidence)
                  ? Math.max(0, Math.min(1, m.confidence))
                  : 0.7,
              reason: typeof m.reason === "string" ? m.reason : "AI semantic judge",
            }))
        : [];

      if (cleanedMatches.length === 0) {
        res.json(fallbackRelated());
        return;
      }

      res.json({ matches: cleanedMatches });
    } catch {
      res.json(fallbackRelated());
    }
  });

  const habitNameTranslationCache = new Map<
    string,
    { nameAr: string; nameEn: string; isProperNoun?: boolean }
  >();
  const translateRateLimitBuckets = new Map<string, number[]>();
  const TRANSLATE_RATE_WINDOW_MS = 60_000;
  const TRANSLATE_RATE_LIMIT = 40;

  function isTranslateRateLimited(ipKey: string): boolean {
    const now = Date.now();
    const recent = (translateRateLimitBuckets.get(ipKey) ?? []).filter(
      (ts) => now - ts < TRANSLATE_RATE_WINDOW_MS
    );
    if (recent.length >= TRANSLATE_RATE_LIMIT) {
      translateRateLimitBuckets.set(ipKey, recent);
      return true;
    }
    recent.push(now);
    translateRateLimitBuckets.set(ipKey, recent);
    if (translateRateLimitBuckets.size > 500) {
      const oldestKey = translateRateLimitBuckets.keys().next().value;
      if (oldestKey) translateRateLimitBuckets.delete(oldestKey);
    }
    return false;
  }

  function validateHabitNameTranslationPair(
    raw: unknown,
    sourceText: string
  ): { nameAr: string; nameEn: string; isProperNoun?: boolean } | null {
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as Record<string, unknown>;
    if (typeof obj.nameAr !== "string" || typeof obj.nameEn !== "string") {
      return null;
    }

    const cleanField = (val: string) =>
      val
        .trim()
        .replace(/^["'«“]|["'»”]$/g, "")
        .replace(/\s+/g, " ")
        .trim();

    const nameAr = cleanField(obj.nameAr);
    const nameEn = cleanField(obj.nameEn);
    if (!nameAr || !nameEn) return null;
    if (nameAr.length > 80 || nameEn.length > 80) return null;
    if (nameAr.split(/\s+/).length > 10 || nameEn.split(/\s+/).length > 10) {
      return null;
    }

    const isProperNoun =
      obj.isProperNoun === true || isProperNounHabitName(sourceText);

    if (isProperNoun) {
      return { nameAr, nameEn, isProperNoun: true };
    }

    const hasArabicInAr = /[\u0600-\u06FF]/.test(nameAr);
    const hasLatinInEn = /[a-zA-Z]/.test(nameEn);
    if (!hasArabicInAr || !hasLatinInEn) {
      return null;
    }

    return { nameAr, nameEn };
  }

  app.post("/api/habits/translate-name", async (req, res) => {
    const body = (req.body ?? {}) as {
      text?: unknown;
      from?: unknown;
      kind?: unknown;
    };
    const rawText = typeof body.text === "string" ? body.text.trim() : "";
    const cleaned = cleanHabitDisplayName(rawText) || rawText;

    if (!cleaned || cleaned.length > 160) {
      res.status(400).json({ error: "Valid short habit or task name is required." });
      return;
    }

    const kind: "habit" | "task" = body.kind === "task" ? "task" : "habit";
    const hasAr = /[\u0600-\u06FF]/.test(cleaned);
    const hasEn = /[a-zA-Z]/.test(cleaned);
    const from: "ar" | "en" =
      body.from === "ar" || body.from === "en"
        ? body.from
        : hasAr
        ? "ar"
        : "en";

    if (isProperNounHabitName(cleaned) || (hasAr && hasEn)) {
      res.json({
        nameAr: cleaned,
        nameEn: cleaned,
        isProperNoun: isProperNounHabitName(cleaned),
        cached: false,
      });
      return;
    }

    const normKey =
      normalizeHabitPhrase(cleaned) || cleaned.toLowerCase().replace(/\s+/g, " ");
    const cacheKey = `${kind}:${normKey}`;
    const cached = habitNameTranslationCache.get(cacheKey);
    if (cached) {
      res.json({
        nameAr: cached.nameAr,
        nameEn: cached.nameEn,
        ...(cached.isProperNoun ? { isProperNoun: true } : {}),
        cached: true,
      });
      return;
    }

    const ipKey = req.ip || req.socket?.remoteAddress || "local";
    if (isTranslateRateLimited(ipKey)) {
      res.status(429).json({
        error: "Too many translation requests",
        nameAr: cleaned,
        nameEn: cleaned,
        fallback: true,
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = `You localize short habit and to-do names for the bilingual Arabic/English app MA3AK.
Input (${kind}, source="${from}"): "${cleaned}"

Rules:
1. Produce natural, idiomatic ${kind} titles (usually 1–4 words) — NOT literal word-by-word translations.
2. Preserve the exact intent (quit / reduce / build):
   - "المخدرات" <-> nameAr: "المخدرات", nameEn: "Drugs"
   - "Quit Drugs" <-> nameAr: "الابتعاد عن المخدرات", nameEn: "Quit Drugs"
   - "Reading before bed" <-> nameAr: "القراءة قبل النوم", nameEn: "Reading Before Bed"
   - "تقليل القهوة" <-> nameAr: "تقليل القهوة", nameEn: "Reduce Coffee"
3. Keep standalone brand names or proper nouns (like "TikTok", "Netflix") or already bilingual titles unchanged in both fields and set isProperNoun: true.
4. Keep the original language side clean and idiomatic (nameAr in natural Arabic, nameEn in concise Title Case English).
5. Return ONLY strict JSON matching the schema, with zero explanation.`;

      const response = await generateTextWithFastFallback(ai, {
        contents: prompt,
        preferFastLite: true,
        maxOutputTokens: 160,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nameAr: { type: Type.STRING },
            nameEn: { type: Type.STRING },
            isProperNoun: { type: Type.BOOLEAN },
          },
          required: ["nameAr", "nameEn"],
        },
      });

      const rawJson = (response.text ?? "{}")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(rawJson) as unknown;
      const validated = validateHabitNameTranslationPair(parsed, cleaned);

      if (!validated) {
        res.json({ nameAr: cleaned, nameEn: cleaned, fallback: true });
        return;
      }

      if (habitNameTranslationCache.size >= 1000) {
        const oldestKey = habitNameTranslationCache.keys().next().value;
        if (oldestKey) habitNameTranslationCache.delete(oldestKey);
      }
      habitNameTranslationCache.set(cacheKey, validated);

      res.json({
        nameAr: validated.nameAr,
        nameEn: validated.nameEn,
        ...(validated.isProperNoun ? { isProperNoun: true } : {}),
        cached: false,
      });
    } catch {
      res.json({ nameAr: cleaned, nameEn: cleaned, fallback: true });
    }
  });

  app.post("/api/translate", async (req, res) => {
    try {
      const {
        text = "",
        targetLang = "en",
        kind = "habit",
      } = (req.body ?? {}) as {
        text?: string;
        targetLang?: "ar" | "en";
        kind?: "habit" | "task";
      };

      const cleaned = typeof text === "string" ? text.trim() : "";
      if (!cleaned || cleaned.length > 200) {
        res.status(400).json({ error: "Valid short text is required." });
        return;
      }

      const target = targetLang === "ar" ? "ar" : "en";
      const ai = getGeminiClient();
      const prompt =
        target === "en"
          ? `Translate this short ${kind === "task" ? "to-do task" : "habit"} title into concise natural English (Title Case, no quotes, no explanation): "${cleaned}"`
          : `ترجم عنوان ${kind === "task" ? "المهمة" : "العادة"} القصير التالي إلى عربية واضحة وموجزة ومناسبة للتطبيق (بدون علامات تنصيص أو شرح): "${cleaned}"`;

      const response = await generateTextWithFastFallback(ai, {
        contents: prompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: { type: Type.STRING },
          },
          required: ["translatedText"],
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim()) as {
        translatedText?: string;
      };
      const translatedText =
        typeof parsed.translatedText === "string"
          ? parsed.translatedText.trim().replace(/^["«“]|["»”]$/g, "")
          : "";
      res.json({ translatedText: translatedText || null });
    } catch {
      res.json({ translatedText: null });
    }
  });

  app.get("/api/gemini/status", (_req, res) => {
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: "gemini-3.5-flash-lite",
    });
  });

  app.post("/api/gemini/health", async (req, res) => {
    const { lang = "ar" } = (req.body ?? {}) as { lang?: "ar" | "en" };
    try {
      const ai = getGeminiClient();
      const tinyPngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
      const models = pickOrderedModels([
        "gemini-3.5-flash-lite",
      ]);
      let model = models[0];
      let responseText = "";
      let lastProbeErr: unknown;
      for (const candidate of models) {
        try {
          const probe = await ai.models.generateContent({
            model: candidate,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: tinyPngBase64,
                  },
                },
                { text: "Reply with OK." },
              ],
            },
            config: {
              abortSignal: AbortSignal.timeout(5000),
            },
          });
          if (probe.text?.trim()) {
            model = candidate;
            responseText = probe.text.trim();
            break;
          }
        } catch (err) {
          lastProbeErr = err;
          markModelCooldown(candidate, err);
        }
      }
      if (!responseText) {
        if (lastProbeErr) throw lastProbeErr;
        res.status(502).json({
          ok: false,
          message:
            lang === "ar"
              ? "تعذر الحصول على استجابة من Gemini على الخادم."
              : "Gemini server probe returned an empty response.",
        });
        return;
      }
      res.json({
        ok: true,
        model,
        message:
          lang === "ar"
            ? `متصل بنجاح عبر الخادم (${model})`
            : `Connected on server via ${model}`,
      });
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Gemini server check failed"
      );
      res.status(500).json({ ok: false, message });
    }
  });

  app.post("/api/habits/verify-proof", async (req, res) => {
    try {
      const {
        taskTitle = "",
        habitTitle = "",
        habitType,
        requirementNote = "",
        imageBase64 = "",
        mimeType = "image/jpeg",
        lang = "ar",
      } = req.body as {
        taskTitle?: string;
        habitTitle?: string;
        habitType?: "quit" | "build";
        requirementNote?: string;
        imageBase64?: string;
        mimeType?: string;
        lang?: "ar" | "en";
      };

      const targetTitle = (taskTitle || habitTitle).trim();
      if (!targetTitle || !imageBase64.trim()) {
        res.status(400).json({
          error:
            lang === "ar"
              ? "اسم المهمة والصورة مطلوبان للتحقق."
              : "Task title and image are required for verification.",
        });
        return;
      }

      const ai = getGeminiClient();
      const isQuitHabit =
        habitType === "quit" ||
        /\b(quit|stop|no)\b/i.test(targetTitle) ||
        /(ترك|إقلاع|الاقلاع|بدون)/.test(targetTitle);

      const quitRulesAr = `نوع العادة: عادة إقلاع (Quit Habit) — "${targetTitle}".
- إذا أظهرت الصورة أي سيجارة أو فيب/شيشة أو ولاعة أو دخان، أو كانت صورة غير مرتبطة (مثل سيلفي عشوائي أو بدلة رسمية أو حائط فارغ أو شاشة سوداء/مطموسة)، يجب وضع verified: false و matchScore بين 0 و 25.
- اجعل verified: true و matchScore >= 80 فقط إذا أظهرت الصورة دليلاً واضحاً ومباشراً على الالتزام بالإقلاع مثل نشاط بديل صحي (كوب ماء، قهوة، رياضة، مذاكرة) أو مكتب/مساحة عمل نظيفة وخالية تماماً من أي سجائر أو فيب أو دخان.`;

      const buildRulesAr = `نوع العادة: عادة بناء إيجابية (Build Habit) — "${targetTitle}".
- إذا كانت الصورة غير مرتبطة بالعادة (مثل ارتداء بدلة رسمية لعادة مشي أو رياضة، أو سيلفي عشوائي، أو حائط فارغ، أو عدم وجود دليل بصري واضح على ممارسة العادة)، يجب وضع verified: false و matchScore بين 0 و 25.
- اجعل verified: true و matchScore >= 80 فقط عند وجود دليل بصري واضح ومباشر على ممارسة العادة (مثل حذاء رياضي أو مسار مشي أو ساعة لياقة للمشي؛ كتاب مفتوح أو ملاحظات أو شاشة كود للمذاكرة؛ كوب ماء لشرب الماء).`;

      const quitRulesEn = `Habit type: QUIT HABIT ("${targetTitle}").
- If any cigarette, vape, lighter, or smoke is visible, OR if the photo is unrelated (random selfie, formal suit, blank wall, pitch-black/blurry image), you MUST set verified: false and matchScore between 0 and 25.
- Only set verified: true and matchScore >= 80 when there is clear visual evidence of a healthy replacement activity (water, coffee, workout, studying) or a clean, smoke-free desk/workspace with ZERO cigarettes, vapes, or smoke visible.`;

      const buildRulesEn = `Habit type: BUILD HABIT ("${targetTitle}").
- If the photo is unrelated (e.g., wearing a formal suit for a workout/walking habit, a random selfie, a blank wall, or no clear visual proof of doing the habit), you MUST set verified: false and matchScore between 0 and 25.
- Only set verified: true and matchScore >= 80 when there is clear, direct visual evidence of doing the habit (e.g., running shoes / outdoor walking path / fitness tracker for walking; open book / notes / code screen for studying; glass of water for hydration).`;

      const prompt =
        lang === "ar"
          ? `أنت قاضٍ صارم للتحقق من إثبات العادات بالرؤية الحاسوبية. قارن الصورة بعنوان العادة: "${targetTitle}".
${isQuitHabit ? quitRulesAr : buildRulesAr}
${requirementNote.trim() ? `تفاصيل إضافية: "${requirementNote.trim()}"` : ""}

أعد JSON صارم باللغة العربية بالحقول:
- verified: boolean (true فقط إذا matchScore >= 80)
- matchScore: عدد صحيح من 0 إلى 100 (0 = صورة غير مرتبطة تماماً، 100 = دليل مباشر لا لبس فيه على العادة)
- reason: جملة أو جملتان واضحتان تصفان ما يظهر في الصورة وسبب التطابق أو الرفض`
          : `You are a strict habit-verification judge. Compare the photo against the habit title: "${targetTitle}".
${isQuitHabit ? quitRulesEn : buildRulesEn}
${requirementNote.trim() ? `Extra note: "${requirementNote.trim()}"` : ""}

Return strict JSON in English:
- verified: boolean (true ONLY if matchScore >= 80)
- matchScore: integer 0-100 (0 = completely unrelated photo, 100 = unmistakable direct proof of the habit)
- reason: 1-2 concise sentences describing what is visible and why it matched or failed`;

      const runVisionCheck = async (
        modelName: string,
        options: { withLowThinking?: boolean; structured?: boolean } = {}
      ) => {
        const { withLowThinking = false, structured = true } = options;
        return ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: mimeType || "image/jpeg",
                  data: imageBase64,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            ...(withLowThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            ...(structured
              ? {
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      verified: { type: Type.BOOLEAN },
                      matchScore: { type: Type.INTEGER },
                      reason: { type: Type.STRING },
                    },
                    required: ["verified", "matchScore", "reason"],
                  },
                }
              : {
                  responseMimeType: "application/json",
                }),
          },
        });
      };

      const runWithTimeout = async <T,>(promise: Promise<T>, ms: number): Promise<T> =>
        Promise.race([
          promise,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Vision model timeout after ${ms}ms`)), ms)
          ),
        ]);

      let model = "gemini-3.5-flash-lite";
      let response;
      try {
        response = await runWithTimeout(
          runVisionCheck("gemini-3.5-flash-lite", { withLowThinking: false, structured: true }),
          7000
        );
      } catch {
        try {
          model = "gemini-3.5-flash-lite";
          response = await runWithTimeout(
            runVisionCheck("gemini-3.5-flash-lite", { withLowThinking: true, structured: true }),
            9000
          );
        } catch {
          model = "gemini-3.5-flash-lite";
          response = await runWithTimeout(
            runVisionCheck("gemini-3.5-flash-lite", { withLowThinking: false, structured: false }),
            8000
          );
        }
      }

      const rawJsonText = (response.text ?? "{}")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      let parsed: {
        verified?: unknown;
        matchScore?: unknown;
        confidence?: unknown;
        reason?: unknown;
      } = {};
      try {
        parsed = JSON.parse(rawJsonText) as typeof parsed;
      } catch {
        const objectMatch = rawJsonText.match(/\{[\s\S]*\}/);
        if (objectMatch) {
          parsed = JSON.parse(objectMatch[0]) as typeof parsed;
        }
      }

      const rawScore = Number(parsed.matchScore ?? parsed.confidence);
      const matchScore = Number.isFinite(rawScore)
        ? rawScore > 0 && rawScore <= 1
          ? Math.max(0, Math.min(100, Math.round(rawScore * 100)))
          : Math.max(0, Math.min(100, Math.round(rawScore)))
        : 0;
      const isTrulyVerified = parsed.verified === true && matchScore >= 80;
      const reason =
        typeof parsed.reason === "string" && parsed.reason.trim()
          ? parsed.reason.trim()
          : isTrulyVerified
          ? lang === "ar"
            ? "الصورة مطابقة بوضوح لإتمام العادة اليوم."
            : "The photo clearly supports completing this habit today."
          : lang === "ar"
          ? "الصورة لا تُظهر دليلاً مباشراً ومطابقاً لهذه العادة."
          : "The photo does not match or show clear visual evidence of this habit.";

      res.json({
        verified: isTrulyVerified,
        matchScore,
        confidence: matchScore,
        reason,
        feedback: reason,
        detectedItems: [model],
        modelUsed: model,
      });
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Failed to verify proof image"
      );
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/coach/transcribe", async (req, res) => {
    try {
      const {
        audioBase64 = "",
        mimeType = "audio/webm",
        lang = "ar",
      } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        lang?: "ar" | "en";
      };

      if (!audioBase64.trim()) {
        res.status(400).json({
          error:
            lang === "ar"
              ? "الملف الصوتي فارغ."
              : "Audio recording payload is empty.",
        });
        return;
      }

      const ai = getGeminiClient();
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: mimeType || "audio/webm",
                  data: audioBase64,
                },
              },
              {
                text:
                  lang === "ar"
                    ? "فرّغ هذا المقطع الصوتي إلى نص عربي باللهجة المصرية أو الفصحى أو الإنجليزية بدقة كما نُطق دون إضافات."
                    : "Transcribe this spoken audio accurately as text without extra commentary.",
              },
            ],
          },
        })
      );

      const transcript = response.text?.trim() ?? "";
      res.json({ transcript });
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Failed to transcribe voice audio"
      );
      res.status(500).json({ error: message });
    }
  });

  const synthesizeTtsShared = async (params: {
    text: string;
    lang: "ar" | "en";
    voiceId: string;
    persona: string;
    userGender?: DetectedGender | UserGenderPreference | string;
    preferFastFallback?: boolean;
    skipMsaRewrite?: boolean;
    onStreamPcmChunk?: (pcmChunk: Buffer) => void;
    isClientDisconnected: () => boolean;
    setActiveCloser: (closer: (() => void) | null) => void;
  }): Promise<{
    streamed: boolean;
    audioBase64?: string;
    mimeType?: string;
    engine?: "gemini" | "gemini_live" | "google_tts";
    voiceId: CoachVoiceId;
    errorMessage?: string;
  }> => {
    const resolvedTtsGender: DetectedGender =
      params.userGender === "male" || params.userGender === "female"
        ? params.userGender
        : "unknown";
    let cleaned = prepareTtsTextForGender(
      prepareArabicTextForEgyptianSpeech(params.text),
      resolvedTtsGender
    );
    if (!cleaned) {
      return {
        streamed: false,
        voiceId: "Puck",
        errorMessage: "Text is required for TTS.",
      };
    }

    const VALID_VOICES = new Set<CoachVoiceId>([
      "Puck",
      "Fenrir",
      "Charon",
      "Aoede",
      "Kore",
      "Zephyr",
    ]);
    const requestedVoice: CoachVoiceId = VALID_VOICES.has(
      params.voiceId as CoachVoiceId
    )
      ? (params.voiceId as CoachVoiceId)
      : "Puck";
    const validPersonas = new Set<CoachPersona>([
      "funny_best_friend",
      "supportive_friend",
      "strict_sergeant",
      "calm_mentor",
      "hype_partner",
    ]);
    const requestedPersona: CoachPersona = validPersonas.has(
      params.persona as CoachPersona
    )
      ? (params.persona as CoachPersona)
      : "funny_best_friend";

    const hasArabicText = /[\u0600-\u06FF]/.test(cleaned);
    const isArabic = params.lang === "ar" || hasArabicText;

    // Optional MSA adaptation only for buffered calls when heavy MSA markers exist
    if (
      !params.skipMsaRewrite &&
      isArabic &&
      hasHeavyMsaMarkers(cleaned) &&
      process.env.GEMINI_API_KEY
    ) {
      try {
        const textAi = getGeminiClient();
        const adaptResp = await textAi.models.generateContent({
          model: "gemini-3.5-flash-lite",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `حوّل النص العربي التالي إلى عامية مصرية قاهرية طبيعية متصلة مناسبة للنطق الصوتي، مع الحفاظ التام على نفس المعنى والأسماء والأرقام وبدون إيموجي أو علامات ترقيم أو فواصل زائدة. أعد النص المحوّل فقط:\n\n${cleaned}`,
                },
              ],
            },
          ],
          config: {
            maxOutputTokens: 520,
            temperature: 0.3,
            abortSignal: AbortSignal.timeout(2200),
          },
        });
        const adapted = adaptResp.text?.trim();
        if (adapted && /[\u0600-\u06FF]/.test(adapted)) {
          cleaned = prepareTtsTextForGender(
            prepareArabicTextForEgyptianSpeech(adapted),
            resolvedTtsGender
          );
        }
      } catch {
        // Keep deterministically conditioned Egyptian text
      }
    }

    const ai = getTtsGeminiClient();
    const stylePrompt = buildEgyptianVoiceDesignStyle(
      requestedVoice,
      requestedPersona,
      isArabic
    );
    const ttsModels = [
      "gemini-3.8-flash-tts",
      "gemini-3.8-flash-lite-tts",
    ] as const;

    const wrapRawPcmToWav = (pcmBytes: Buffer, sampleRate = 24000): Buffer => {
      const conditioned = Buffer.from(
        alignAndConditionPcm16(pcmBytes, sampleRate)
      );
      const numChannels = 1;
      const bitsPerSample = 16;
      const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
      const blockAlign = (numChannels * bitsPerSample) / 8;
      const header = Buffer.alloc(44);
      header.write("RIFF", 0);
      header.writeUInt32LE(36 + conditioned.length, 4);
      header.write("WAVE", 8);
      header.write("fmt ", 12);
      header.writeUInt32LE(16, 16);
      header.writeUInt16LE(1, 20);
      header.writeUInt16LE(numChannels, 22);
      header.writeUInt32LE(sampleRate, 24);
      header.writeUInt32LE(byteRate, 28);
      header.writeUInt16LE(blockAlign, 32);
      header.writeUInt16LE(bitsPerSample, 34);
      header.write("data", 36);
      header.writeUInt32LE(conditioned.length, 40);
      return Buffer.concat([header, conditioned]);
    };

    const runSingleLiveChunk = async (
      voiceName: string,
      systemInstruction: string,
      chunkText: string,
      onPcmData: (buf: Buffer) => void
    ): Promise<number> => {
      if (params.isClientDisconnected()) {
        throw new Error("Client disconnected");
      }
      let sessionRef: { close: () => void } | null = null;
      let settled = false;
      let receivedBytes = 0;

      await new Promise<void>((resolve, reject) => {
        let activityTimer: ReturnType<typeof setTimeout> | null = null;
        let maxTimer: ReturnType<typeof setTimeout> | null = null;

        const clearTimers = () => {
          if (activityTimer) clearTimeout(activityTimer);
          if (maxTimer) clearTimeout(maxTimer);
        };

        const closeSessionSafely = () => {
          try {
            sessionRef?.close();
          } catch {
            // Ignore close errors
          }
          params.setActiveCloser(null);
        };

        const finishOk = () => {
          if (settled) return;
          settled = true;
          clearTimers();
          closeSessionSafely();
          resolve();
        };

        const finishErr = (err: unknown) => {
          if (settled) return;
          settled = true;
          clearTimers();
          closeSessionSafely();
          reject(err);
        };

        const resetActivityTimer = (timeoutMs: number) => {
          if (activityTimer) clearTimeout(activityTimer);
          activityTimer = setTimeout(() => {
            if (receivedBytes > 0) {
              finishOk();
            } else {
              finishErr(
                new Error(`Gemini Live TTS inactivity timeout after ${timeoutMs}ms`)
              );
            }
          }, timeoutMs);
        };

        params.setActiveCloser(() => {
          finishErr(new Error("Client disconnected"));
        });

        // First-chunk wait = 11s; each incoming PCM chunk resets a 10s inactivity watchdog
        resetActivityTimer(11_000);
        maxTimer = setTimeout(() => {
          if (receivedBytes > 0) {
            finishOk();
          } else {
            finishErr(new Error("Gemini Live TTS max chunk duration exceeded"));
          }
        }, 42_000);

        ai.live
          .connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              systemInstruction,
            },
            callbacks: {
              onmessage: (msg) => {
                const parts = msg.serverContent?.modelTurn?.parts ?? [];
                for (const part of parts) {
                  if (part.inlineData?.data) {
                    const buf = Buffer.from(part.inlineData.data, "base64");
                    if (buf.length > 0) {
                      receivedBytes += buf.length;
                      resetActivityTimer(10_000);
                      onPcmData(buf);
                    }
                  }
                }
                if (msg.serverContent?.turnComplete) {
                  setTimeout(finishOk, 90);
                }
              },
              onerror: (err) => finishErr(err),
              onclose: () => {
                if (receivedBytes > 0) {
                  finishOk();
                } else {
                  finishErr(new Error("Gemini Live TTS closed with no audio"));
                }
              },
            },
          })
          .then((session) => {
            if (settled || params.isClientDisconnected()) {
              try {
                session.close();
              } catch {
                // Ignore
              }
              return;
            }
            sessionRef = session;
            try {
              session.sendClientContent({
                turns: [{ role: "user", parts: [{ text: chunkText }] }],
                turnComplete: true,
              });
            } catch (sendErr) {
              finishErr(sendErr);
            }
          })
          .catch(finishErr);
      });

      return receivedBytes;
    };

    const speechChunks = splitTextForSpeechChunks(cleaned, 650, 380);
    let inlineData: { data?: string; mimeType?: string } | undefined;
    let engineUsed: "gemini" | "gemini_live" = "gemini";
    let lastTtsError: unknown = null;
    let streamedAnyBytes = false;

    const tryTtsModels = async () => {
      const voiceCandidates = getVoiceFallbackChain(requestedVoice).slice(0, 2);
      for (const modelName of ttsModels) {
        if (params.isClientDisconnected()) break;
        if (isModelInCooldown(modelName)) continue;
        for (const voiceName of voiceCandidates) {
          if (params.isClientDisconnected()) break;
          try {
            const voiceStyle =
              voiceName === requestedVoice
                ? stylePrompt
                : buildEgyptianVoiceDesignStyle(
                    voiceName,
                    requestedPersona,
                    isArabic
                  );

            const response = await ai.models.generateContent({
              model: modelName,
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: cleaned,
                      speechMetadata: {
                        style: voiceStyle,
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                  },
                },
                abortSignal: AbortSignal.timeout(15000),
              },
            });
            const part =
              response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
            if (part?.data) {
              inlineData = part;
              engineUsed = "gemini";
              return;
            }
          } catch (err) {
            lastTtsError = err;
            markModelCooldown(modelName, err);
            const errMsg = err instanceof Error ? err.message : String(err ?? "");
            if (
              errMsg.includes("429") ||
              errMsg.includes("RESOURCE_EXHAUSTED") ||
              errMsg.includes("404") ||
              errMsg.includes("NOT_FOUND") ||
              errMsg.includes("AbortError") ||
              errMsg.includes("TimeoutError")
            ) {
              break;
            }
          }
        }
      }
    };

    const tryLiveTtsAllChunks = async (): Promise<boolean> => {
      if (params.isClientDisconnected() || isModelInCooldown("gemini-4-live")) {
        return false;
      }
      const liveCandidates = getLiveVoiceFallbackChain(
        requestedVoice,
        isArabic
      ).slice(0, 2);
      const liveSystemInstruction = buildLiveTtsSystemInstruction(
        requestedVoice,
        isArabic
      );

      let activeVoiceIndex = 0;
      const allBufferedPcm: Buffer[] = [];

      for (const chunkText of speechChunks) {
        if (params.isClientDisconnected()) return false;
        let chunkCompleted = false;

        while (activeVoiceIndex < liveCandidates.length && !chunkCompleted) {
          const liveVoiceName = liveCandidates[activeVoiceIndex];
          const chunkParts: Buffer[] = [];
          let chunkEmittedToStream = false;

          try {
            const bytes = await runSingleLiveChunk(
              liveVoiceName,
              liveSystemInstruction,
              chunkText,
              (buf) => {
                if (params.onStreamPcmChunk) {
                  chunkEmittedToStream = true;
                  streamedAnyBytes = true;
                  params.onStreamPcmChunk(buf);
                } else {
                  chunkParts.push(buf);
                }
              }
            );
            if (bytes >= 400) {
              chunkCompleted = true;
              if (!params.onStreamPcmChunk) {
                allBufferedPcm.push(...chunkParts);
              }
            } else {
              throw new Error("Gemini Live TTS returned insufficient chunk audio");
            }
          } catch (err) {
            lastTtsError = err;
            const errMsg = err instanceof Error ? err.message : String(err ?? "");
            if (errMsg.includes("429") || errMsg.includes("RESOURCE_EXHAUSTED")) {
              markModelCooldown("gemini-4-live", err);
              return false;
            }
            if (chunkEmittedToStream) {
              // Already streamed part of this chunk; proceed to next sentence cleanly
              chunkCompleted = true;
              break;
            }
            activeVoiceIndex += 1;
          }
        }

        if (!chunkCompleted && activeVoiceIndex >= liveCandidates.length) {
          if (!streamedAnyBytes) {
            return false;
          }
          break;
        }
      }

      if (params.onStreamPcmChunk && streamedAnyBytes) {
        return true;
      }
      if (!params.onStreamPcmChunk && allBufferedPcm.length > 0) {
        const combined = Buffer.concat(allBufferedPcm);
        if (combined.length >= 1000) {
          const wavBuf = wrapRawPcmToWav(combined, 24000);
          inlineData = {
            data: wavBuf.toString("base64"),
            mimeType: "audio/wav",
          };
          engineUsed = "gemini_live";
          return true;
        }
      }
      return false;
    };

    if (!params.preferFastFallback && process.env.GEMINI_API_KEY) {
      if (isArabic && requestedVoice !== "Fenrir") {
        const streamedOk = await tryLiveTtsAllChunks();
        if (streamedOk && params.onStreamPcmChunk) {
          return {
            streamed: true,
            engine: "gemini_live",
            voiceId: requestedVoice,
          };
        }
        if (!inlineData?.data && !streamedAnyBytes && !params.isClientDisconnected()) {
          await tryTtsModels();
        }
      } else {
        await tryTtsModels();
        if (!inlineData?.data && !params.isClientDisconnected()) {
          const streamedOk = await tryLiveTtsAllChunks();
          if (streamedOk && params.onStreamPcmChunk) {
            return {
              streamed: true,
              engine: "gemini_live",
              voiceId: requestedVoice,
            };
          }
        }
      }
    }

    if (params.isClientDisconnected()) {
      return { streamed: streamedAnyBytes, voiceId: requestedVoice };
    }

    if (!inlineData?.data) {
      const chunkText = (input: string, maxLen = 175): string[] => {
        const words = input.split(/\s+/).filter(Boolean);
        const chunks: string[] = [];
        let curr = "";
        for (const w of words) {
          if ((curr ? `${curr} ${w}` : w).length <= maxLen) {
            curr = curr ? `${curr} ${w}` : w;
          } else {
            if (curr) chunks.push(curr);
            curr = w.length > maxLen ? w.slice(0, maxLen) : w;
          }
        }
        if (curr) chunks.push(curr);
        return chunks.length > 0 ? chunks : [input.slice(0, maxLen)];
      };

      try {
        const chunks = chunkText(cleaned, 175);
        const buffers: Buffer[] = [];
        const tl = isArabic ? "ar-EG" : "en";
        for (const partText of chunks) {
          const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${encodeURIComponent(
            partText
          )}`;
          const gtRes = await fetch(ttsUrl, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            },
            signal: AbortSignal.timeout(8000),
          });
          if (!gtRes.ok) {
            throw new Error(`Google TTS fallback HTTP ${gtRes.status}`);
          }
          const arrBuf = await gtRes.arrayBuffer();
          if (arrBuf.byteLength > 0) {
            buffers.push(Buffer.from(arrBuf));
          }
        }

        if (buffers.length > 0) {
          const combinedMp3 = Buffer.concat(buffers);
          return {
            streamed: false,
            audioBase64: combinedMp3.toString("base64"),
            mimeType: "audio/mpeg",
            engine: "google_tts",
            voiceId: requestedVoice,
          };
        }
      } catch (gtErr) {
        lastTtsError = gtErr ?? lastTtsError;
      }

      return {
        streamed: false,
        voiceId: requestedVoice,
        errorMessage: formatGeminiErrorMessage(
          lastTtsError,
          isArabic
            ? "تعذر توليد الصوت حالياً."
            : "Could not synthesize speech audio right now."
        ),
      };
    }

    const rawBuf = Buffer.from(inlineData.data, "base64");
    const rawMime = (inlineData.mimeType || "").toLowerCase();
    const hasRiffHeader =
      rawBuf.length >= 12 &&
      rawBuf.subarray(0, 4).toString("ascii") === "RIFF";

    let finalBase64 = inlineData.data;
    let finalMime = rawMime || "audio/wav";

    if (
      !hasRiffHeader &&
      (rawMime.includes("pcm") ||
        rawMime.includes("l16") ||
        !rawMime.includes("mp3"))
    ) {
      const rateMatch = rawMime.match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
      finalBase64 = wrapRawPcmToWav(rawBuf, sampleRate).toString("base64");
      finalMime = "audio/wav";
    } else if (hasRiffHeader) {
      finalMime = "audio/wav";
    }

    return {
      streamed: false,
      audioBase64: finalBase64,
      mimeType: finalMime,
      engine: engineUsed,
      voiceId: requestedVoice,
    };
  };

  app.post("/api/coach/tts-stream", async (req, res) => {
    let clientDisconnected = false;
    let activeCloser: (() => void) | null = null;
    res.on("close", () => {
      if (!res.writableFinished) {
        clientDisconnected = true;
        try {
          activeCloser?.();
        } catch {
          // Ignore close cleanup errors
        }
        activeCloser = null;
      }
    });

    try {
      const {
        text = "",
        lang = "ar",
        voiceId = "Puck",
        persona = "funny_best_friend",
        userGender = "unknown",
      } = req.body as {
        text?: string;
        lang?: "ar" | "en";
        voiceId?: string;
        persona?: string;
        userGender?: string;
      };

      if (!prepareArabicTextForEgyptianSpeech(text)) {
        res.status(400).json({ error: "Text is required for TTS." });
        return;
      }

      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("X-Accel-Buffering", "no");

      let wroteHeaderOrData = false;
      const writeNdjson = (obj: Record<string, unknown>) => {
        if (clientDisconnected || res.writableEnded) return;
        wroteHeaderOrData = true;
        res.write(`${JSON.stringify(obj)}\n`);
      };

      const result = await synthesizeTtsShared({
        text,
        lang,
        voiceId,
        persona,
        userGender,
        skipMsaRewrite: true,
        isClientDisconnected: () => clientDisconnected,
        setActiveCloser: (closer) => {
          activeCloser = closer;
        },
        onStreamPcmChunk: (pcmBuf) => {
          writeNdjson({
            chunk: pcmBuf.toString("base64"),
            sampleRate: 24000,
          });
        },
      });

      if (clientDisconnected || res.writableEnded) return;

      if (result.streamed) {
        writeNdjson({
          done: true,
          engine: result.engine ?? "gemini_live",
          voiceId: result.voiceId,
        });
        res.end();
        return;
      }

      if (result.audioBase64) {
        writeNdjson({
          audioBase64: result.audioBase64,
          mimeType: result.mimeType ?? "audio/wav",
          engine: result.engine ?? "gemini",
          voiceId: result.voiceId,
          done: true,
        });
        res.end();
        return;
      }

      if (!wroteHeaderOrData) {
        res.status(502).json({
          error: result.errorMessage || "Could not synthesize speech audio right now.",
        });
      } else {
        writeNdjson({
          done: true,
          error: result.errorMessage || "Speech stream ended early",
        });
        res.end();
      }
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Failed to synthesize streaming speech"
      );
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else if (!res.writableEnded) {
        res.write(`${JSON.stringify({ done: true, error: message })}\n`);
        res.end();
      }
    }
  });

  app.post("/api/coach/tts", async (req, res) => {
    try {
      const {
        text = "",
        lang = "ar",
        voiceId = "Puck",
        persona = "funny_best_friend",
        userGender = "unknown",
        preferFastFallback = false,
      } = req.body as {
        text?: string;
        lang?: "ar" | "en";
        voiceId?: string;
        persona?: string;
        userGender?: string;
        preferFastFallback?: boolean;
      };

      let clientDisconnected = false;
      let activeCloser: (() => void) | null = null;
      res.on("close", () => {
        if (!res.writableFinished) {
          clientDisconnected = true;
          try {
            activeCloser?.();
          } catch {
            // Ignore cleanup errors on aborted request
          }
          activeCloser = null;
        }
      });

      if (!prepareArabicTextForEgyptianSpeech(text)) {
        res.status(400).json({ error: "Text is required for TTS." });
        return;
      }

      const result = await synthesizeTtsShared({
        text,
        lang,
        voiceId,
        persona,
        userGender,
        preferFastFallback,
        skipMsaRewrite: true,
        isClientDisconnected: () => clientDisconnected,
        setActiveCloser: (closer) => {
          activeCloser = closer;
        },
      });

      if (clientDisconnected || res.writableEnded) {
        return;
      }

      if (!result.audioBase64) {
        res.status(502).json({
          error: result.errorMessage || "Could not synthesize speech audio right now.",
        });
        return;
      }

      res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType ?? "audio/wav",
        engine: result.engine ?? "gemini",
        voiceId: result.voiceId,
      });
    } catch (error: unknown) {
      const message = formatGeminiErrorMessage(
        error,
        "Failed to synthesize speech"
      );
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/progress/analyze", async (req, res) => {
    try {
      const {
        userName = "عمر",
        rangeDays = 30,
        metrics,
        habitBreakdowns = [],
        reflectionsCount = 0,
        lang = "ar",
      } = req.body as {
        userName?: string;
        rangeDays?: number;
        metrics?: Record<string, unknown>;
        habitBreakdowns?: Array<Record<string, unknown>>;
        reflectionsCount?: number;
        lang?: "ar" | "en";
      };

      if (!process.env.GEMINI_API_KEY) {
        res.json({ localFallback: true });
        return;
      }

      const ai = getGeminiClient();

      const prompt =
        lang === "ar"
          ? `أنت "معاك" (MA3AK)، مدرب سلوكي ومحلل بيانات شخصية.
اكتب تحليلاً واضحاً وسهل الفهم للمستخدم "${userName}" عن تقدمه ${
              rangeDays === 7 ? "خلال آخر 7 أيام" : `خلال آخر ${rangeDays} يوماً`
            } بصيغة إنسانية بسيطة ومباشرة (دون مصطلحات إحصائية معقدة).
المؤشرات المحسوبة: ${JSON.stringify(metrics ?? {})}
تفاصيل العادات: ${JSON.stringify(habitBreakdowns)}
عدد التأملات المسجلة: ${reflectionsCount}

أرجع JSON باللغة العربية يحتوي على:
- headline: عنوان واضح وملخص للتقدم (5 إلى 9 كلمات)
- overallSummary: فقرة من 3 إلى 4 جمل تشرح للمستخدم أين وصل الآن، ما الذي تحسن، وما الذي يؤثر على التزامه بأسلوب بسيط ومشجع
- strengths: مصفوفة من 3 نقاط قوة محددة مبنية على الأرقام الحقيقية
- watchouts: مصفوفة من نقطتين إلى 3 نقاط تحتاج انتباهاً لطيفاً
- actionPlan: مصفوفة من 3 خطوات عملية صغيرة وواضحة للأسبوع القادم`
          : `You are MA3AK, an empathetic behavioral analyst and coach.
Write an easy-to-understand progress analysis for "${userName}" covering the last ${rangeDays} days in plain, supportive human language (avoiding dense jargon).
Computed metrics: ${JSON.stringify(metrics ?? {})}
Habit breakdowns: ${JSON.stringify(habitBreakdowns)}
Bedtime reflections logged: ${reflectionsCount}

Return JSON in English with:
- headline: concise 5-9 word progress headline
- overallSummary: 3-4 plain-language sentences explaining where the user stands, what is working well, and what patterns matter most
- strengths: array of 3 concrete strengths grounded in the actual numbers
- watchouts: array of 2-3 gentle areas to watch
- actionPlan: array of 3 small, specific action steps for the coming week`;

      const response = await generateTextWithFastFallback(ai, {
        contents: prompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            overallSummary: { type: Type.STRING },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            watchouts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            actionPlan: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            "headline",
            "overallSummary",
            "strengths",
            "watchouts",
            "actionPlan",
          ],
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch {
      res.json({ localFallback: true });
    }
  });

  app.get("/MA3AK_Complete_Feature_Presentation.pptx", (_req, res) => {
    const pptxPath = path.resolve(
      __dirname,
      "MA3AK_Complete_Feature_Presentation.pptx"
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    );
    res.download(pptxPath, "MA3AK_Complete_Feature_Presentation.pptx");
  });

  app.get("/MA3AK_Models_And_Updates_Presentation.pptx", (_req, res) => {
    const pptxPath = path.resolve(
      __dirname,
      "MA3AK_Models_And_Updates_Presentation.pptx"
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    );
    res.download(pptxPath, "MA3AK_Models_And_Updates_Presentation.pptx");
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`MA3AK server listening on http://localhost:${PORT}`);
  });
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 180_000;
}

process.on("unhandledRejection", (reason) => {
  console.error("[Server] Unhandled promise rejection:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("[Server] Uncaught exception:", err);
});

startServer();
