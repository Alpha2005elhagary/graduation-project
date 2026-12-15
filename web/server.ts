import "dotenv/config";
import express from "express";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import {
  getAgentInbox,
  handleAgentMailEvent,
  isAgentMailConfigured,
  sendAgentMail,
  verifyAgentMailWebhook,
} from "./agentmail";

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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// --- RouterPlus gateway (https://api.routerplus.com/v1) ---
// One OpenAI-compatible endpoint and one key for every major model.
// The key comes from the ROUTERPLUS_API_KEY environment variable on the server.
// No free credit: add at least $25 at ROUTERPLUS_BILLING_URL before a test call.
const ROUTERPLUS_BASE_URL = "https://api.routerplus.com/v1";
const ROUTERPLUS_BILLING_URL = "https://app.routerplus.com/console/billing";

function getRouterPlusConfig(): { apiKey: string; model: string; maxTokens: number } | null {
  const apiKey = (process.env.ROUTERPLUS_API_KEY ?? "").trim();
  if (!apiKey) return null;
  return {
    apiKey,
    model: (process.env.ROUTERPLUS_MODEL ?? "").trim() || "gpt-4o-mini",
    maxTokens: 1024,
  };
}

interface RouterPlusResult {
  ok: boolean;
  reply?: string;
  status?: number;
  errorType?: string;
  error?: string;
}

async function routerPlusChat(
  systemPrompt: string,
  messages: IncomingMessage[],
  sessionId?: string
): Promise<RouterPlusResult> {
  const config = getRouterPlusConfig();
  if (!config) {
    return { ok: false, errorType: "not_configured", error: "ROUTERPLUS_API_KEY is not set." };
  }

  const body = JSON.stringify({
    model: config.model,
    max_tokens: config.maxTokens,
    messages: [
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
      })),
    ],
  });

  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.apiKey}`,
    "Content-Type": "application/json",
    "X-Title": "MA3AK",
  };
  if (sessionId) headers["x-session-id"] = sessionId;

  const response = await fetch(`${ROUTERPLUS_BASE_URL}/chat/completions`, {
    method: "POST",
    headers,
    body,
  });

  const requestId = response.headers.get("x-request-id") ?? "unknown";
  const textBody = await response.text();

  if (!response.ok) {
    let errorType = response.headers.get("x-tm-error-code") ?? undefined;
    let errorMessage = `RouterPlus returned ${response.status}.`;
    try {
      const parsed = JSON.parse(textBody) as {
        error?: { message?: string; error_type?: string; metadata?: { error_type?: string } };
      };
      errorType = parsed.error?.metadata?.error_type ?? parsed.error?.error_type ?? errorType;
      errorMessage = parsed.error?.message ?? errorMessage;
    } catch {
      // Body is not JSON; keep the status-based message.
    }

    console.error(
      `RouterPlus call failed status=${response.status} error_type=${errorType ?? "unknown"} request_id=${requestId}`
    );

    if (errorType === "insufficient_quota") {
      // 429 insufficient_quota: ask for credit, never retry.
      return {
        ok: false,
        status: 429,
        errorType,
        error: `RouterPlus has no credit for this key. Add at least $25 at ${ROUTERPLUS_BILLING_URL} before testing.`,
      };
    }

    return { ok: false, status: response.status, errorType, error: errorMessage };
  }

  try {
    const parsed = JSON.parse(textBody) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { cost?: number };
    };
    const reply = parsed.choices?.[0]?.message?.content?.trim();
    console.log(
      `RouterPlus call ok model=${config.model} request_id=${requestId} cost=${parsed.usage?.cost ?? "n/a"}`
    );
    if (!reply) {
      return { ok: false, status: 502, errorType: "invalid_response", error: "RouterPlus returned an empty reply." };
    }
    return { ok: true, reply };
  } catch {
    console.error(`RouterPlus returned an unexpected body. request_id=${requestId}`);
    return {
      ok: false,
      status: 502,
      errorType: "invalid_response",
      error: "RouterPlus returned an unexpected response.",
    };
  }
}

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

  // AgentMail posts signed events here. Registering it before the JSON parser
  // keeps the raw body intact so the Svix signature can be verified.
  app.post("/api/agent/email/webhook", express.raw({ type: "application/json" }), (req, res) => {
    let event;
    try {
      event = verifyAgentMailWebhook(req.body, req.headers);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Invalid AgentMail webhook";
      console.error("AgentMail webhook rejected:", message);
      res.status(400).send();
      return;
    }

    res.status(204).send();
    void handleAgentMailEvent(event).catch((error: unknown) => {
      console.error(
        "AgentMail webhook handling failed:",
        error instanceof Error ? error.message : error
      );
    });
  });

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

  // AgentMail gives the AI coach its own inbox for email follow-ups.
  app.get("/api/agent/email/inbox", async (_req, res) => {
    try {
      const inbox = await getAgentInbox();
      res.json({ configured: true, inboxId: inbox.inboxId, email: inbox.email });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unknown AgentMail error";
      console.error("AgentMail inbox error:", message);
      res.status(503).json({ configured: isAgentMailConfigured(), error: message });
    }
  });

  app.post("/api/agent/email/send", async (req, res) => {
    const {
      to,
      subject,
      text,
      html,
      replyToMessageId,
      lang = "ar",
    } = req.body as {
      to?: string | string[];
      subject?: string;
      text?: string;
      html?: string;
      replyToMessageId?: string;
      lang?: "ar" | "en";
    };

    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({
        error: lang === "ar" ? "نص الرسالة مطلوب." : "Message text is required.",
      });
      return;
    }

    if (!replyToMessageId && !to) {
      res.status(400).json({
        error: lang === "ar" ? "بريد المستلم مطلوب." : "A recipient address is required.",
      });
      return;
    }

    try {
      const sent = await sendAgentMail({
        to,
        subject: typeof subject === "string" ? subject.trim() : undefined,
        text: text.trim(),
        html,
        replyToMessageId,
      });

      res.json({ ok: true, ...sent });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unknown AgentMail error";
      console.error("AgentMail send error:", message);
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/coach/chat", async (req, res) => {
    try {
      const {
        messages = [],
        userProfileText = "",
        habits = [],
        userName = "عمر",
        lang = "ar",
      } = req.body as {
        messages: IncomingMessage[];
        userProfileText?: string;
        habits?: HabitSummary[];
        userName?: string;
        lang?: "ar" | "en";
      };

      const habitsSummary = habits
        .map(
          (h) =>
            `- ${h.name} (${h.type === "quit" ? "إقلاع" : "بناء"}): ${h.streakDays} أيام${
              h.lastCraving !== undefined ? `، آخر رغبة: ${h.lastCraving}/10` : ""
            }${h.lastMood !== undefined ? `، آخر مزاج: ${h.lastMood}/10` : ""}`
        )
        .join("\n");

      const systemInstruction =
        lang === "ar"
          ? `أنت "معاك" (MA3AK)، مدرب ذكي داعم ومتخصص في بناء العادات الإيجابية والتعافي من العادات السلبية مثل التدخين.
اسم المستخدم: ${userName}.
ما كتبه المستخدم عن نفسه ودوافعه:
${userProfileText.trim() ? userProfileText : "لم يكتب المستخدم تفاصيل إضافية بعد."}

ملخص عاداته الحالية:
${habitsSummary || "لا توجد عادات مسجلة بعد."}

أسلوبك:
- تحدث باللغة العربية الواضحة والدافئة والقريبة من القلب (مزيج لطيف بين العامية المصرية المهذبة والعربية البسيطة كما يتحدث المستخدم).
- كن عملياً ومباشراً: قدّم خطوات عملية فورية (مثل قاعدة الـ 5 دقائق، تمرين تنفس 4-7-8، تغيير المكان، أو تذكير بدافعه الشخصي إن وُجد).
- لا تكتب ردوداً طويلة مملة؛ حافظ على الرد في 2 إلى 4 فقرات قصيرة أو نقاط واضحة ومشجعة بدون أي علامات ماركداون معقدة.
- تذكر أن هدفك هو مساعدة المستخدم على تجاوز اللحظة الصعبة بهدوء وثقة.`
          : `You are MA3AK, an empathetic, practical AI habit and recovery coach.
User name: ${userName}.
User's personal reflection and motivation:
${userProfileText.trim() ? userProfileText : "No personal reflection provided yet."}

Current habits summary:
${habitsSummary || "No habits logged yet."}

Style guidelines:
- Warm, calm, non-judgmental, and practical (inspired by behavioral psychology and urge surfing).
- Provide immediate, actionable micro-steps (5-minute delay rule, 4-7-8 breathing, environment shift, reminding them of their stated motivation).
- Keep replies concise and scannable (2-4 short paragraphs or clean numbered steps).`;

      let reply: string | undefined;

      if (getRouterPlusConfig()) {
        const result = await routerPlusChat(systemInstruction, messages);
        if (!result.ok) {
          res.status(result.status ?? 502).json({
            error: result.error,
            ...(result.errorType ? { error_type: result.errorType } : {}),
          });
          return;
        }
        reply = result.reply;
      } else {
        const ai = getGeminiClient();
        const contents = messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));

        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents,
          config: {
            systemInstruction,
          },
        });
        reply = response.text?.trim();
      }

      if (!reply) {
        res.status(502).json({
          error:
            lang === "ar"
              ? "لم يتمكن المدرب الذكي من توليد رد حالياً. حاول مرة أخرى."
              : "AI Coach could not generate a response right now. Please try again.",
        });
        return;
      }

      res.json({ reply });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unknown AI Coach error";
      console.error("AI Coach error:", message);
      res.status(500).json({
        error: message,
      });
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

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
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
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to compute AI insight";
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

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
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
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to generate weekly summary";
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

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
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
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to analyze reflection sentiment";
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

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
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
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to recommend habit goal";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/habits/verify-proof", async (req, res) => {
    try {
      const {
        taskTitle = "",
        requirementNote = "",
        imageBase64 = "",
        mimeType = "image/jpeg",
        lang = "ar",
      } = req.body as {
        taskTitle?: string;
        requirementNote?: string;
        imageBase64?: string;
        mimeType?: string;
        lang?: "ar" | "en";
      };

      if (!taskTitle.trim() || !imageBase64.trim()) {
        res.status(400).json({
          error:
            lang === "ar"
              ? "اسم المهمة والصورة مطلوبان للتحقق."
              : "Task title and image are required for verification.",
        });
        return;
      }

      const ai = getGeminiClient();

      const prompt =
        lang === "ar"
          ? `أنت نظام تحقق بالرؤية الحاسوبية (Computer Vision) لتطبيق متابعة العادات "معاك".
المهمة المطلوب إثبات إنجازها: "${taskTitle.trim()}"
${requirementNote.trim() ? `تفاصيل إضافية من المستخدم: "${requirementNote.trim()}"` : ""}

افحص الصورة المرفقة بدقة:
1. هل تُظهر الصورة دليلاً واقعياً ومعقولاً على تنفيذ أو إتمام المهمة المطلوبة؟
2. كن عادلاً وواقعياً: إذا كانت الصورة تطابق المهمة بوضوح، اجعل verified = true. إذا كانت غير واضحة تماماً أو لموضوع مختلف لا علاقة له بالمهمة، اجعل verified = false واشرح السبب باحترام.
أرجع JSON باللغة العربية يحتوي على:
- verified: boolean
- confidence: رقم صحيح من 0 إلى 100
- feedback: جملتان واضحتان تشرحان ما تراه في الصورة ولماذا تم تأكيد الإثبات أو طلب صورة أوضح
- detectedItems: مصفوفة من 2 إلى 5 عناصر تم رصدها بصرياً في الصورة`
          : `You are a Computer Vision task verification judge for the MA3AK habit app.
Task to verify: "${taskTitle.trim()}"
${requirementNote.trim() ? `Extra criteria from user: "${requirementNote.trim()}"` : ""}

Inspect the attached photo carefully:
1. Does the image show credible visual evidence that this task was completed or actively performed?
2. Be fair and practical: set verified = true if the photo genuinely aligns with the task, or verified = false if it is unrelated, blank, or lacks clear proof.
Return JSON in English with:
- verified: boolean
- confidence: integer between 0 and 100
- feedback: 1-2 clear sentences explaining what is visible and why the proof passed or needs a clearer photo
- detectedItems: array of 2-5 concise visual items detected in the image`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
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
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verified: { type: Type.BOOLEAN },
              confidence: { type: Type.INTEGER },
              feedback: { type: Type.STRING },
              detectedItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["verified", "confidence", "feedback", "detectedItems"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to verify proof image";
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
      const response = await ai.models.generateContent({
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
                  ? "فرّغ هذا المقطع الصوتي إلى نص عربي أو إنجليزي بدقة كما نُطق دون إضافات."
                  : "Transcribe this spoken audio accurately as text without extra commentary.",
            },
          ],
        },
      });

      const transcript = response.text?.trim() ?? "";
      res.json({ transcript });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to transcribe voice audio";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/coach/tts", async (req, res) => {
    try {
      const { text = "", lang = "ar" } = req.body as {
        text?: string;
        lang?: "ar" | "en";
      };

      const cleaned = text.trim();
      if (!cleaned) {
        res.status(400).json({ error: "Text is required for TTS." });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleaned,
                speechMetadata: {
                  style:
                    lang === "ar"
                      ? "Warm, calm, empathetic Arabic habit coach speaking clearly"
                      : "Warm, calm, empathetic habit coach speaking clearly",
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Kore" },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({
          error:
            lang === "ar"
              ? "تعذر توليد الصوت حالياً."
              : "Could not synthesize speech audio right now.",
        });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: "audio/wav" });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to synthesize speech";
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

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("AI analysis timeout")), 5000);
      });

      const response = await Promise.race([
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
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
          },
        }),
        timeoutPromise,
      ]);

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

  app.listen(PORT, process.env.HOST || "0.0.0.0", () => {
    console.log(`MA3AK server listening on http://localhost:${PORT}`);
  });
}

startServer();
