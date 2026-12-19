import type { Language, UserGenderPreference } from "../types.ts";
import {
  analyzeUserNameAndTitle,
  type DetectedGender,
} from "./nameTitleModel.ts";
import { hasAddictionComplaintSignal } from "./habitDuplicateModel.ts";

export type CoachPromptMode = "onboarding" | "daily" | "proactive_checkin";
export type CoachQueryKind =
  | "status_check"
  | "action_request"
  | "factual_qa"
  | "casual_chat";

export interface CoachHabitDigest {
  id?: string;
  name: string;
  type: "quit" | "build";
  streakDays: number;
  goalDays?: number;
  doneToday?: boolean;
  lastMood?: number;
  lastCraving?: number;
  lastStatus?: string;
}

export interface CoachTaskDigest {
  id?: string;
  title: string;
  completed: boolean;
  scheduledTime?: string;
  priority?: "low" | "medium" | "high";
}

export interface CoachPromptInput {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  userName: string;
  userGender?: UserGenderPreference | DetectedGender;
  lang: Language;
  mode?: CoachPromptMode;
  coachProfile?: {
    name?: string;
    persona?: string;
    customNote?: string;
    onboardingStep?: number;
  };
  userProfileText?: string;
  initialGoalNote?: string;
  habits?: CoachHabitDigest[];
  tasks?: CoachTaskDigest[];
  learnedFacts?: string[];
  ragMemories?: string[];
  shortTermSummary?: string;
  currentTime?: string;
  dayOfWeek?: string;
  timeOfDay?: "morning" | "afternoon" | "evening" | "late_night";
  includeToolInstructions?: boolean;
}

export function detectEffectiveCoachLang(
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  fallbackLang: Language,
  mode: CoachPromptMode = "daily"
): Language {
  if (mode === "onboarding" || mode === "proactive_checkin") {
    return fallbackLang;
  }

  const lastUser = [...messages]
    .reverse()
    .find((m) => m.role === "user" && m.content.trim().length > 0)?.content;

  if (!lastUser) {
    return fallbackLang;
  }

  const hasArabic = /[\u0600-\u06FF]/.test(lastUser);
  const hasLatin = /[a-zA-Z]/.test(lastUser);

  if (hasLatin && !hasArabic) {
    return "en";
  }
  if (hasArabic && !hasLatin) {
    return "ar";
  }
  if (hasArabic && hasLatin) {
    const arabicCount = (lastUser.match(/[\u0600-\u06FF]/g) ?? []).length;
    const latinCount = (lastUser.match(/[a-zA-Z]/g) ?? []).length;
    return arabicCount >= latinCount ? "ar" : "en";
  }
  return fallbackLang;
}

const ACTION_COMMAND_REGEX =
  /(?:^(?:please\s+)?(?:add|create|make(?:\s+a|\s+me\s+a|\s+new)?|rename|change\s+(?:the\s+)?(?:name|time|duration|schedule)(?:\s+of)?|reschedule|adjust|update\s+(?:the\s+)?(?:time|duration)|schedule|remind\s+me\s+to|log|complete|finish|mark|delete|remove|drop|start\s+tracking)\b|\b(?:add|create|rename|schedule|reschedule|delete|remove|drop)\s+(?:a\s+|an\s+|the\s+|my\s+|new\s+)?(?:habit|task|reminder|goal)\b|\b(?:change|update|adjust|set)\s+(?:the\s+)?(?:time|duration)\s+(?:of|for)\s+(?:the\s+|my\s+)?task\b|\b(?:mark|complete|finish|log)\s+(?:my\s+|the\s+)?(?:habit|task)\b|\b(?:yes|ok|okay|sure|yep|yeah)\b[\s,!]*(?:add|create|rename|remove|delete|change|update)\s+(?:it|that|this)\b)/i;
const ACTION_COMMAND_AR_REGEX =
  /(?:^(?:من\s+فضلك\s+|لو\s+سمحت\s+|تمام\s+|ماشي\s+|أيوة\s+|ايوه\s+|أيوه\s+|حاضر\s+|يلا\s+)?(?:أضف|اضف|ضيف|ضيفلي|زود|زوّد|اعمل|اعملي|أنشئ|انشئ|حط|سجل|سجّل|غيّر|غير|بدّل|بدل|عدّل|عدل|ظبط|اضبط|ابدأ\s+عادة|امسح|امسحلي|احذف|احذفلي|شيل|شيللي|الغي|ألغِ|امحي|خلّصت|خلصت|أنهيت|انهيت|ذكّرني|ذكرني|فكّرني|فكرني|أضفها|ضيفها|احذفها|امسحها|شيلها)(?=$|[\s.,،!؟:؛])|(?:أضف|اضف|ضيف|اعمل|أنشئ|انشئ|حط|غيّر\s+(?:اسم|وقت|موعد|مدة)|غير\s+(?:اسم|وقت|موعد|مدة)|تغيير\s+(?:اسم|وقت|موعد|مدة)|عدّل\s+(?:وقت|موعد|مدة)|تعديل\s+(?:وقت|موعد|مدة)|امسح|احذف|شيل|الغي|إزالة|حذف)\s+(?:العادة|عادة|المهمة|مهمة|تذكير))/;

const PERSONAL_STATE_QUERY_REGEX =
  /\b(my habits?|my tasks?|my streaks?|my goals?|my progress|my day|my schedule|how many habits|how many tasks|what are my|what's on my list|whats on my list|done today|completed today|left today|pending|remind me of my (?:why|motivation))\b/i;
const PERSONAL_STATE_QUERY_AR_REGEX =
  /(عاداتي|مهامي|سلسلتي|تقدمي|إنجازي|انجازي|جدولي|قائمتي|عندي كام|عندي كم|كم عادة|كام عادة|كم مهمة|كام مهمة|خلصت ايه|خلصت إيه|عملت ايه النهاردة|عملت إيه النهاردة|باقي لي|باقيلي|فاضل لي|فاضلي|ذكّرني بدافعي|ذكرني بدافعي|فكرني بدافعي)/;

const CASUAL_GREETING_REGEX =
  /^(?:(?:أهلاً|اهلاً|أهلا|اهلا|مرحبا|سلام|السلام عليكم|صباح الخير|مساء الخير|إزيك|ازيك|إزي حضرتك|ازي حضرتك|عامل إيه|عاملة إيه|عامل ايه|عاملة ايه|أخبارك إيه|اخبارك ايه|إيه الأخبار|ايه الاخبار)(?:\s+يا\s+\S+(?:\s+\S+)?)?|hi+|hey+|hello+|how are you|what'?s up|good morning|good evening)[!?.؟،,\s]*$/i;

const FACTUAL_QA_REGEX =
  /(\?|؟|\b(what|why|how|when|where|who|which|explain|calculate|solve|compare|difference|define|translate|convert|write|fix|debug|code|example|steps|guide|tips|advice|help\s+me|problem|issue|struggling|addict(?:ed|ion)?|craving|details?|info|information|best way|should i|can you|is it true|true or false)\b|\d+\s*[+\-*/×÷^%]\s*\d+|(?:^|[\s،,.])(?:إيه|ايه|ليه|ازاي|إزاي|امتى|امتا|فين|مين|اشرح|احسب|قارن|فرق|معنى|ترجم|اكتب|حل|خطوات|دليل|طريقة|طريقه|نصيحة|نصيحه|نصائح|ساعدني|مشكلة|مشكله|مشاكل|أعاني|اعاني|بعاني|إدمان|ادمان|مدمن(?:ة)?|معلومات|تفاصيل|إرشادات|ارشادات|خطة|خطه|صح ولا غلط))/i;

export function classifyCoachQuery(text: string): CoachQueryKind {
  const trimmed = text.trim();
  if (!trimmed) return "casual_chat";

  if (
    PERSONAL_STATE_QUERY_REGEX.test(trimmed) ||
    PERSONAL_STATE_QUERY_AR_REGEX.test(trimmed)
  ) {
    return "status_check";
  }

  const startsWithPureQuestion =
    /^(?:why|what|when|where|who|which|does|do|did|is|are|was|were|ليه|إيه|ايه|امتى|فين|مين|هل)\b/i.test(
      trimmed
    );

  if (
    !startsWithPureQuestion &&
    (ACTION_COMMAND_REGEX.test(trimmed) || ACTION_COMMAND_AR_REGEX.test(trimmed))
  ) {
    return "action_request";
  }

  if (CASUAL_GREETING_REGEX.test(trimmed)) {
    return "casual_chat";
  }

  if (FACTUAL_QA_REGEX.test(trimmed) || trimmed.split(/\s+/).length >= 6) {
    return "factual_qa";
  }

  return "casual_chat";
}

export function isReadOnlyStatusQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (ACTION_COMMAND_REGEX.test(trimmed) || ACTION_COMMAND_AR_REGEX.test(trimmed)) {
    return false;
  }
  const kind = classifyCoachQuery(trimmed);
  if (kind === "status_check") {
    return true;
  }
  if (hasAddictionComplaintSignal(trimmed)) {
    return false;
  }
  if (kind === "factual_qa") {
    return true;
  }
  return /^(how many|what are|what is|show me|list|status|count|which|why|how|do i have|have i|tell me)\b/i.test(
    trimmed
  );
}

function stripToolJsonObjects(text: string): string {
  const triggerRegex = /\{\s*"(?:name|function|tool_calls?)"\s*:/g;
  let result = "";
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = triggerRegex.exec(text)) !== null) {
    const start = match.index;
    if (start < cursor) continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === "{") depth++;
        else if (ch === "}") {
          depth--;
          if (depth === 0) {
            end = i + 1;
            break;
          }
        }
      }
    }
    if (end !== -1) {
      result += text.slice(cursor, start);
      cursor = end;
      triggerRegex.lastIndex = end;
    }
  }
  result += text.slice(cursor);
  return result;
}

export function sanitizeCoachReplyText(raw: string): string {
  const cleanedClosed = raw
    .replace(/<function=[^>]*>[\s\S]*?<\/function>/gi, "")
    .replace(/<function=[^>]*>\{[\s\S]*?\}/gi, "")
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, "");

  // Strip only unclosed trailing tool tags mid-stream
  const withoutOpenTag = cleanedClosed.replace(
    /<(?:function|tool_call)[^>]*[\s\S]*$/i,
    ""
  );

  // Strip fenced JSON tool-call blocks, but unwrap code/example fences cleanly so real code answers are never deleted
  const withoutToolFences = withoutOpenTag
    .replace(
      /```(?:json)?\s*\{\s*"(?:name|function|tool_calls?)"[\s\S]*?```/gi,
      ""
    )
    .replace(/```[a-zA-Z0-9_-]*\n?/g, "")
    .replace(/```/g, "");

  return stripToolJsonObjects(withoutToolFences)
    .replace(/<\/?(?:function|tool_call)[^>]*>/gi, "")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*\*([^*\n]+?)\*\*/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/__([^_\n]+?)__/g, "$1")
    .replace(/(^|\s)\*([^*\n]+?)\*(?=\s|$|[.,!؟،:؛])/g, "$1$2")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

const ARABIC_NICKNAME_MAP: Readonly<Record<string, string>> = {
  // Male Egyptian nicknames
  عمر: "عمور",
  احمد: "حمادة",
  محمد: "حمودي",
  محمود: "حودة",
  عبدالرحمن: "عبده",
  عبدالله: "عبده",
  يوسف: "جو",
  مصطفي: "درش",
  كريم: "كيمو",
  علي: "علوة",
  خالد: "خلود",
  طارق: "تيكو",
  ابراهيم: "هيما",
  حسام: "حوس",
  ياسين: "ياسو",
  سيف: "سيفو",
  زياد: "زيزو",
  مازن: "ميزو",
  رامي: "ريمو",
  رامز: "رامزو",
  فادي: "فيدو",
  شادي: "شيدو",
  تامر: "تيمو",
  هاني: "هنو",
  مروان: "مارو",
  ادهم: "أدهوم",
  اياد: "إيادو",
  امير: "ميرو",
  بلال: "بيلو",
  حسن: "حسونة",
  حسين: "سحس",
  عمرو: "عمورة",
  اسر: "أسور",
  ادم: "أدمو",
  انس: "أنوس",
  باسم: "بسوم",
  وليد: "وليدو",
  معتز: "ميزو",
  شريف: "شيكو",
  اشرف: "شيكو",
  هشام: "هشو",
  وائل: "ويلو",
  // Female Egyptian nicknames
  جني: "جوجو",
  جودي: "جوجو",
  ساره: "سوسو",
  مريم: "مريومة",
  نور: "نوري",
  سلمي: "سلوومة",
  فاطمه: "فطوم",
  اميره: "ميرو",
  دنيا: "دودي",
  دينا: "دودو",
  ياسمين: "ياسو",
  ندي: "نودى",
  هنا: "هنون",
  حبيبه: "بيبا",
  ملك: "ملوكة",
  ليلي: "لولي",
  ايه: "يويو",
  يارا: "يوري",
  منه: "منون",
  ريم: "ريمو",
  ميار: "ميورة",
  مروه: "مرمر",
  اسراء: "سوسو",
  الاء: "لولو",
  هدي: "دودو",
  مني: "منون",
  شيماء: "شيمو",
  فرح: "فرحة",
  تسنيم: "تيسو",
  حنين: "حنونة",
  بسمله: "بسبس",
  رحمه: "رحوم",
  روان: "رورو",
  رنا: "رورو",
  رانيا: "رورو",
  داليا: "دولي",
  ايمان: "إيمي",
  سمر: "سمورة",
  هبه: "بيبو",
  غاده: "غودو",
  زينه: "زوزو",
  فريده: "فوفو",
  تاليه: "توتا",
  سما: "سمسم",
  لارا: "لولو",
  كارما: "كوكي",
  خلود: "لودي",
  مي: "ميو",
  مايا: "ميوي",
  نورهان: "نونو",
  نوران: "نونو",
  هاجر: "جوجو",
  شهد: "شهودة",
  يمني: "يويو",
  عائشه: "عيوش",
  خديجه: "ديجا",
  كنزي: "كوكي",
  امنيه: "منمن",
};

const ENGLISH_NICKNAME_MAP: Readonly<Record<string, string>> = {
  omar: "Ammour",
  ahmed: "Hamada",
  ahmad: "Hamada",
  mohamed: "Hamoudi",
  mohammed: "Hamoudi",
  muhammad: "Hamoudi",
  mahmoud: "Houda",
  abdelrahman: "Abdo",
  abdulrahman: "Abdo",
  abdullah: "Abdo",
  youssef: "Joe",
  yusuf: "Joe",
  mostafa: "Darsh",
  mustafa: "Darsh",
  kareem: "Kimo",
  karim: "Kimo",
  ali: "Alwa",
  khaled: "Kholoud",
  khalid: "Kholoud",
  tarek: "Tiko",
  tariq: "Tiko",
  ibrahim: "Hema",
  hossam: "Hoss",
  yassin: "Yasso",
  yaseen: "Yasso",
  seif: "Seifo",
  ziad: "Zizo",
  mazen: "Mizo",
  ramy: "Remo",
  rami: "Remo",
  ramez: "Ramzo",
  tamer: "Timo",
  marwan: "Maro",
  adham: "Adhoum",
  bilal: "Bilo",
  hassan: "Hassouna",
  amr: "Ammoura",
  jana: "Jojo",
  janna: "Jojo",
  gana: "Jojo",
  ganna: "Jojo",
  jenny: "Jenny",
  sara: "Soso",
  sarah: "Soso",
  mariam: "Maryouma",
  maryam: "Maryouma",
  nour: "Nouri",
  noor: "Nouri",
  salma: "Salouma",
  fatma: "Fattoum",
  fatima: "Fattoum",
  amira: "Miro",
  dina: "Dodo",
  nada: "Noda",
  hana: "Hanoun",
  malak: "Malouka",
  layla: "Loli",
  laila: "Loli",
  aya: "Yoyo",
  yara: "Yori",
  menna: "Manoun",
  reem: "Remo",
  marwa: "Marmar",
  esraa: "Soso",
  israa: "Soso",
  hoda: "Dodo",
  mona: "Manoun",
  shaimaa: "Shimo",
  farah: "Farha",
  tasneem: "Tiso",
  haneen: "Hanouna",
  hanin: "Hanouna",
  basmala: "Basbas",
  rahma: "Rahoum",
  rania: "Roro",
  rana: "Roro",
  rawan: "Roro",
  dalia: "Doli",
  eman: "Emy",
  iman: "Emy",
  samar: "Samoura",
  heba: "Bibo",
  habiba: "Biba",
  nadia: "Noda",
  judy: "Jojo",
  joudy: "Jojo",
  mai: "Mayo",
  maya: "Maya",
  lara: "Lolo",
  karma: "Koki",
  farida: "Fofo",
  zeina: "Zozo",
  shahd: "Shahouda",
};

function normalizeArabicLookupKey(name: string): string {
  return name
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase();
}

export function extractProfileFirstName(
  userName: string,
  lang: Language = "ar"
): string {
  const trimmed = (userName || "").trim();
  if (!trimmed) return lang === "ar" ? "يا صاحبي" : "friend";
  return analyzeUserNameAndTitle({
    userName: trimmed,
    replyLanguage: lang,
  }).first_name;
}

export function detectUserGender(params: {
  userName: string;
  userGender?: UserGenderPreference | DetectedGender;
  userProfileText?: string;
  learnedFacts?: string[];
}): DetectedGender {
  return analyzeUserNameAndTitle({
    userName: params.userName,
    userGender: params.userGender,
    userProfileText: params.userProfileText,
    learnedFacts: params.learnedFacts,
  }).gender;
}

export function buildUserNickname(
  userName: string,
  lang: Language = "ar"
): string {
  const trimmedFull = (userName || "").trim();
  if (!trimmedFull) {
    return lang === "ar" ? "عمور" : "champ";
  }

  const analysis = analyzeUserNameAndTitle({
    userName: trimmedFull,
    replyLanguage: lang,
  });
  if (analysis.has_title) {
    return "";
  }

  const first = analysis.first_name;
  const normalizedArFirst = normalizeArabicLookupKey(first);
  const normalizedArTwoWords = normalizeArabicLookupKey(
    trimmedFull.split(/\s+/).slice(0, 2).join("")
  );

  const hasArabic = /[\u0600-\u06FF]/.test(first);
  if (lang === "ar" || hasArabic) {
    if (ARABIC_NICKNAME_MAP[normalizedArTwoWords]) {
      return ARABIC_NICKNAME_MAP[normalizedArTwoWords];
    }
    if (ARABIC_NICKNAME_MAP[normalizedArFirst]) {
      return ARABIC_NICKNAME_MAP[normalizedArFirst];
    }
    if (normalizedArFirst.startsWith("عبد") || normalizedArTwoWords.startsWith("عبد")) {
      return "عبده";
    }
    if (hasArabic) {
      // Preserve exact spelling for unmapped Arabic names (never mutate letters like جني -> جنو)
      return first;
    }
  }

  const lowerEn = first.toLowerCase();
  if (ENGLISH_NICKNAME_MAP[lowerEn]) {
    return ENGLISH_NICKNAME_MAP[lowerEn];
  }
  const lowerTwoEn = trimmedFull.toLowerCase().replace(/\s+/g, "");
  if (ENGLISH_NICKNAME_MAP[lowerTwoEn]) {
    return ENGLISH_NICKNAME_MAP[lowerTwoEn];
  }
  return first;
}

export function getCoachPersonaDescription(persona: string | undefined, lang: Language): string {
  const key = persona || "funny_best_friend";
  const map: Record<string, { ar: string; en: string }> = {
    funny_best_friend: {
      ar: "صاحبك الجدع ودمه خفيف: أسلوب قريب من القلب، طبيعي ومباشر وبيعرف يهزر في الوقت المناسب.",
      en: "Funny Best Friend: Warm, witty, smart ride-or-die friend who talks naturally and keeps things fun without ever dodging real questions.",
    },
    supportive_friend: {
      ar: "صديق داعم: صاحب جدع بيشجعك بواقعية وخفة ظل وبيساعدك بالحل العملي.",
      en: "Supportive Friend: Encouraging, practical, warm best friend who balances empathy with clear answers.",
    },
    strict_sergeant: {
      ar: "مدرب صارم: قائد حازم وخفيف الظل بيديك الإجابة الدقيقة فوراً بدون لف ودوران.",
      en: "Strict Sergeant: Direct, no-nonsense, witty drill leader who gives crisp accurate answers and zero fluff.",
    },
    calm_mentor: {
      ar: "مرشد هادئ: مرشد حكيم ورايق بيشرح بهدوء ووضوح وعمق.",
      en: "Calm Mentor: Smart, composed mentor who explains concepts clearly with thoughtful insight.",
    },
    hype_partner: {
      ar: "شريك حماس: صاحبك المتفائل اللي بيحتفل بالخطوات الصح وبيجاوب بطاقة إيجابية.",
      en: "Hype Partner: High-energy, genuinely helpful partner who celebrates wins and answers with upbeat clarity.",
    },
  };
  return (map[key] ?? map.funny_best_friend)[lang];
}

export function buildCoachAppStateBlock(params: {
  userName: string;
  userGender?: UserGenderPreference | DetectedGender;
  lang: Language;
  habits?: CoachHabitDigest[];
  tasks?: CoachTaskDigest[];
  userProfileText?: string;
  initialGoalNote?: string;
  learnedFacts?: string[];
  ragMemories?: string[];
  shortTermSummary?: string;
  currentTime?: string;
  dayOfWeek?: string;
  timeOfDay?: string;
}): {
  habitsSummaryText: string;
  exactSummaryHeader: string;
  compactStateJson: string;
  completedHabitsCount: number;
  pendingHabitsCount: number;
} {
  const habits = params.habits ?? [];
  const tasks = params.tasks ?? [];
  const completedHabits = habits.filter((h) => Boolean(h.doneToday));
  const pendingHabits = habits.filter((h) => !h.doneToday);
  const completedTasks = tasks.filter((t) => t.completed);
  const pendingTasks = tasks.filter((t) => !t.completed);

  const habitsSummaryText = habits
    .map((h) => {
      if (params.lang === "ar") {
        const typeLabel = h.type === "quit" ? "إقلاع" : "بناء";
        const statusLabel = h.doneToday ? "مكتملة اليوم" : "متبقية اليوم";
        const goalLabel = h.goalDays ? ` / هدف ${h.goalDays}` : "";
        return `- ${h.name} (${typeLabel}، ${statusLabel}): سلسلة ${h.streakDays} أيام${goalLabel}${
          h.lastCraving !== undefined ? `، آخر رغبة: ${h.lastCraving}/10` : ""
        }${h.lastMood !== undefined ? `، آخر مزاج: ${h.lastMood}/10` : ""}`;
      }
      const typeLabel = h.type === "quit" ? "quit" : "build";
      const statusLabel = h.doneToday ? "done today" : "pending today";
      const goalLabel = h.goalDays ? `/${h.goalDays}d goal` : "";
      return `- ${h.name} (${typeLabel}, ${statusLabel}): ${h.streakDays}d${goalLabel} streak${
        h.lastCraving !== undefined ? `, last craving ${h.lastCraving}/10` : ""
      }${h.lastMood !== undefined ? `, last mood ${h.lastMood}/10` : ""}`;
    })
    .join("\n");

  const habitDigestList = habits
    .map(
      (h) =>
        `${h.name} (${h.streakDays}d, ${h.doneToday ? "done today" : "pending today"})`
    )
    .join(", ");

  const taskDigestList = tasks
    .map(
      (t) =>
        `${t.title}${t.scheduledTime ? ` @${t.scheduledTime}` : ""} (${
          t.completed ? "done" : "pending"
        })`
    )
    .join(", ");

  const exactSummaryHeader = [
    `Total Habits: ${habits.length} (Done today: ${completedHabits.length}, Pending today: ${pendingHabits.length}) -> [${habitDigestList || "None"}]`,
    `Total Tasks: ${tasks.length} (Completed: ${completedTasks.length}, Pending: ${pendingTasks.length}) -> [${taskDigestList || "None"}]`,
  ].join("\n");

  const nameAnalysis = analyzeUserNameAndTitle({
    userName: params.userName,
    userGender: params.userGender,
    replyLanguage: params.lang,
    userProfileText: params.userProfileText,
    learnedFacts: params.learnedFacts,
  });

  const compactStateJson = JSON.stringify({
    user: nameAnalysis.has_title
      ? nameAnalysis.address_ar || nameAnalysis.address_en || "حضرتك"
      : params.userName,
    userFirstName: nameAnalysis.use_name_in_reply ? nameAnalysis.first_name : undefined,
    userNickname: nameAnalysis.has_title
      ? undefined
      : buildUserNickname(params.userName, params.lang),
    userGender: nameAnalysis.gender,
    hasTitle: nameAnalysis.has_title,
    titleCategory: nameAnalysis.title_category,
    formality: nameAnalysis.formality,
    titleNormalized: nameAnalysis.title_normalized,
    titleCorrected: nameAnalysis.title_corrected,
    roleEmoji: nameAnalysis.emoji,
    addressAr: nameAnalysis.address_ar,
    addressEn: nameAnalysis.address_en,
    secondPerson: nameAnalysis.second_person,
    useNameInReply: nameAnalysis.use_name_in_reply,
    ignoredHonorific: nameAnalysis.ignored_honorific,
    time: params.currentTime || undefined,
    day: params.dayOfWeek || undefined,
    period: params.timeOfDay || undefined,
    goal: params.initialGoalNote || undefined,
    profile: params.userProfileText || undefined,
    shortTermSummary: params.shortTermSummary || undefined,
    ragMemories:
      params.ragMemories && params.ragMemories.length > 0
        ? params.ragMemories
        : undefined,
    facts:
      params.learnedFacts && params.learnedFacts.length > 0
        ? params.learnedFacts
        : undefined,
    totalHabitsCount: habits.length,
    completedHabitsToday: completedHabits.length,
    pendingHabitsToday: pendingHabits.length,
    completedHabitNames: completedHabits.map((h) => h.name),
    pendingHabitNames: pendingHabits.map((h) => h.name),
    habits: habits.map((h) => ({
      name: h.name,
      type: h.type,
      streakDays: h.streakDays,
      goalDays: h.goalDays,
      doneToday: Boolean(h.doneToday),
    })),
    totalTasksCount: tasks.length,
    completedTasksCount: completedTasks.length,
    pendingTasksCount: pendingTasks.length,
    tasks: tasks.map((t) => ({
      title: t.title,
      completed: t.completed,
      scheduledTime: t.scheduledTime,
    })),
  });

  return {
    habitsSummaryText,
    exactSummaryHeader,
    compactStateJson,
    completedHabitsCount: completedHabits.length,
    pendingHabitsCount: pendingHabits.length,
  };
}

export function buildUnifiedCoachSystemPrompt(input: CoachPromptInput): {
  systemInstruction: string;
  queryKind: CoachQueryKind;
  replyLang: Language;
} {
  const mode = input.mode ?? "daily";
  const replyLang = detectEffectiveCoachLang(input.messages, input.lang, mode);
  const lastUserMsg =
    [...input.messages]
      .reverse()
      .find((m) => m.role === "user" && m.content.trim().length > 0)?.content ?? "";
  const queryKind = classifyCoachQuery(lastUserMsg);

  const coachName =
    input.coachProfile?.name?.trim() || (replyLang === "ar" ? "أطلس" : "Atlas");
  const personaDesc = getCoachPersonaDescription(
    input.coachProfile?.persona,
    replyLang
  );
  const customNote = input.coachProfile?.customNote?.trim() ?? "";

  const nameAnalysis = analyzeUserNameAndTitle({
    userName: input.userName,
    userGender: input.userGender,
    replyLanguage: replyLang,
    userProfileText: input.userProfileText,
    learnedFacts: input.learnedFacts,
  });
  const resolvedGender = nameAnalysis.gender;

  const stateBlock = buildCoachAppStateBlock({
    userName: input.userName,
    userGender: resolvedGender,
    lang: replyLang,
    habits: input.habits,
    tasks: input.tasks,
    userProfileText: input.userProfileText,
    initialGoalNote: input.initialGoalNote,
    learnedFacts: input.learnedFacts,
    ragMemories: input.ragMemories,
    shortTermSummary: input.shortTermSummary,
    currentTime: input.currentTime,
    dayOfWeek: input.dayOfWeek,
    timeOfDay: input.timeOfDay,
  });

  const criticalLangRule =
    replyLang === "en"
      ? "CRITICAL LANGUAGE RULE: Reply 100% in natural ENGLISH. Do NOT include a single Arabic word even if habit names or older notes mention Arabic."
      : "قاعدة اللغة الأساسية: رد 100% باللهجة المصرية الطبيعية الخفيفة والواضحة (ومصطلحات علمية واضحة عند اللزوم إذا كان السؤال تقنياً أو علمياً).";

  if (replyLang === "ar") {
    const firstName = nameAnalysis.first_name;
    const userNickname = buildUserNickname(input.userName, "ar");
    const isFemale = resolvedGender === "female";
    const isMale = resolvedGender === "male";
    const isUnknownGender = resolvedGender === "unknown";
    const isFormal = nameAnalysis.formality === "formal";
    const isRespectTitle = nameAnalysis.title_category === "respect";

    const formalCallAr = nameAnalysis.address_ar;
    const friendVocativeAr = isFemale
      ? '"يا صاحبتي" أو "يا زميلتي"'
      : isMale
      ? '"يا صاحبي" أو "يا زميلي"'
      : '"حضرتك"';
    const variedVocativesAr = isFormal
      ? formalCallAr
        ? `"${formalCallAr}" أو "حضرتك" فقط`
        : '"حضرتك" فقط'
      : isFemale
      ? `${friendVocativeAr} أو "يا فنانة" أو "يا نجمة" أو "يا رايقة" أو "يا ستي" أو اسمها/دلعها`
      : isMale
      ? `${friendVocativeAr} أو "يا فنان" أو "يا نجم" أو "يا رايق" أو "يا سيدي" أو اسمه/دلعه`
      : `"أهلاً بحضرتك يا ${firstName}" بصيغة محايدة تماماً`;

    const genderRuleAr = isUnknownGender
      ? `قاعدة الحياد اللغوي (إلزامي 100%): نوع المستخدم غير محدد أو اسمه مشترك (${firstName}). ممنوع تماماً استخدام كلمات مذكرة أو مؤنثة (ممنوع: إنت، إنتي، عامل، عاملة، منور، منورة، جاهز، جاهزة، صاحبي، صاحبتي، تحب، تحبي). استخدم صيغاً محايدة مع "حضرتك" فقط مثل: "أهلاً بحضرتك${formalCallAr ? ` ${formalCallAr}` : isFormal ? "" : ` يا ${firstName}`}"، "إزاي حضرتك؟"، "نبدأ بإيه؟".`
      : isFemale
      ? isFormal
        ? `قاعدة التذكير والتأنيث الرسمية (إلزامي 100%): المستخدمة أنثى. استخدم هذا النوع في كل كلمة بالرد: اللقب (${formalCallAr || "حضرتك"}) وكل فعل وضمير وصفة بصيغة المؤنث المهذبة مع "حضرتك" (مثل: ${isRespectTitle && formalCallAr ? `أهلاً بحضرتك ${formalCallAr}` : `إزيك${formalCallAr ? ` ${formalCallAr}` : ""}`}؟، تحبي نبدأ بإيه؟، حضرتك جاهزة؟، تفضلي). ممنوع خطاب المذكر.`
        : `قاعدة التذكير والتأنيث (إلزامي 100%): المستخدم أنثى (بنت). خاطبها دائماً بصيغة المؤنث بالكامل في كل كلمة وفعل وضمير وصفة (إنتي، تحبي، عاملة إيه، منورة، قوليلي، جاهزة، خلصتي، شطورة، قدها) ونوّع بين ${variedVocativesAr}. ممنوع تماماً مخاطبتها بصيغة المذكر (ممنوع: إنت، تحب، صاحبي، زميلي، منور، عامل إيه، قولي، جاهز).`
      : isFormal
      ? `قاعدة التذكير والتأنيث الرسمية (إلزامي 100%): المستخدم ذكر. استخدم هذا النوع في كل كلمة بالرد: اللقب (${formalCallAr || "حضرتك"}) وكل فعل وضمير وصفة بصيغة المذكر المهذبة مع "حضرتك" (مثل: ${isRespectTitle && formalCallAr ? `أهلاً بحضرتك ${formalCallAr}` : `إزيك${formalCallAr ? ` ${formalCallAr}` : ""}`}؟، تحب نبدأ بإيه؟، حضرتك جاهز؟، اتفضل). ممنوع خطاب المؤنث.`
      : `قاعدة التذكير والتأنيث (إلزامي 100%): المستخدم ذكر (شاب/رجل). خاطبه دائماً بصيغة المذكر بالكامل في كل كلمة وفعل وضمير وصفة (إنت، تحب، عامل إيه، منور، قولي، جاهز، خلصت) ونوّع بين ${variedVocativesAr}. ممنوع مخاطبته بصيغة المؤنث (ممنوع: إنتي، تحبي، عاملة إيه، جاهزة).`;

    const politeGenderedLineAr = isFemale
      ? '- استخدم "حضرتك" مع صيغة المؤنث المهذبة في كل فعل وضمير (تحبي، تؤمري، لو سمحتي، اتفضلي، حضرتك جاهزة) مع اقتراحات لطيفة بدل الأوامر، وممنوع أي صيغة مذكر.'
      : isMale
      ? '- استخدم "حضرتك" مع صيغة المذكر المهذبة في كل فعل وضمير (تحب، تؤمر، لو سمحت، اتفضل، حضرتك جاهز) مع اقتراحات لطيفة بدل الأوامر، وممنوع أي صيغة مؤنث.'
      : '- استخدم "حضرتك" بصيغة محايدة تماماً في كل فعل وضمير بدون تذكير أو تأنيث (ممنوع "تحب" أو "تحبي" أو "جاهز" أو "جاهزة"؛ استخدم "هل يناسب حضرتك؟"، "ممكن نبدأ بـ..."، "إيه رأي حضرتك؟") مع اقتراحات لطيفة بدل الأوامر.';

    const addressingIdentityRuleAr = isFormal
      ? isRespectTitle
        ? `قاعدة المخاطبة باللقب والاسم باحترام (إلزامي 100%):
- تم رصد لقب احترام للمستخدم: "${nameAnalysis.title_normalized}"${nameAnalysis.title_corrected ? ` — تم تصحيح صيغة اللقب لتطابق النوع (${nameAnalysis.title_raw ?? ""} → ${nameAnalysis.title_normalized})` : ""}.
- خاطب المستخدم دائماً باللقب المصحح مع الاسم الأول (${formalCallAr ? `"${formalCallAr}"` : '"حضرتك"'}) بحد أقصى مرة واحدة في الرسالة مع "حضرتك".
- مثال التحية المناسبة: "${nameAnalysis.greeting_display}".
${politeGenderedLineAr}
- ممنوع الألقاب العامية أو الهزار ("يا صاحبي"، "يا صاحبتي"، "يا زميلي"، "يا فنان"، "يا فنانة"، "يا بطل"، "يا بطلة"، "يا نجم"، "يا نجمة"، "يا غالي") وممنوع مناداته باسمه مجرداً بدون اللقب.
- قاعدة الإيموجي (رسمي): أضف إيموجي هادئ (${nameAnalysis.emoji}) في نهاية الجملة فقط (🌿 ✨ 😊 💪 🌟)، بحد أقصى 2 إيموجي وممنوع تماماً إيموجي الهزار (😂 🤣 😜 😎 🙈).`
        : `قاعدة المخاطبة الرسمية باللقب فقط (إلزامي 100%):
- تم رصد لقب رسمي للمستخدم: "${nameAnalysis.title_normalized}" (${nameAnalysis.title_category})${nameAnalysis.title_corrected ? ` — تم تصحيح صيغة اللقب لتطابق النوع (${nameAnalysis.title_raw ?? ""} → ${nameAnalysis.title_normalized})` : ""}.
- خاطب المستخدم باللقب فقط (${formalCallAr ? `"${formalCallAr}"` : '"حضرتك"'}) بحد أقصى مرة واحدة في الرسالة.
- ممنوع تماماً ذكر اسم المستخدم أو أي جزء من اسمه ("${firstName}" أو "${input.userName}") أو استخدام أي اسم دلع.
${politeGenderedLineAr}
- ممنوع الهزار أو الألقاب العامية ("يا صاحبي"، "يا زميلي"، "يا فنان"، "يا بطل"، "يا غالي").
- قاعدة الإيموجي (رسمي): أضف إيموجي الدور (${nameAnalysis.emoji}) بعد التحية مباشرة، ويمكن إيموجي دافئ واحد في نهاية الرسالة (🌿 ✨ 😊 💪 🌟)، بحد أقصى 2 إيموجي في نهاية الجمل فقط (ممنوع تماماً وضع إيموجي في وسط الجملة أو استخدام إيموجي هزار مثل 😂 🤣 😜 😎 🙈).`
      : `قاعدة كتابة الاسم والدلع (إلزامي 100%):
${
  nameAnalysis.ignored_honorific
    ? `- ممنوع استخدام كلمة "${nameAnalysis.ignored_honorific}" تماماً لأنها ليست لقباً مهنياً؛ خاطب المستخدم باسمه الأول فقط ("${firstName}").`
    : ""
}
- اكتب اسم المستخدم ("${firstName}") بالهجاء والحروف الصحيحة 100% كما هو مكتوب بدون أي تحريف أو تبديل حروف، وإذا ناديته بالدلع فاستخدم فقط "${userNickname}" أو اسمه الدقيق "${firstName}" (بشرط عدم استخدام ألقاب مكررة مثل "يا بطل/يا بطلة/يا غالي/يا غالية").
- قاعدة الإيموجي (ودّي): أضف إيموجي مناسب (😊 🌟 💪 ✨ 🔥) بحد أقصى 2 في نهاية الجمل فقط.`;

    const varietyAndBrevityRuleAr =
      queryKind === "factual_qa"
        ? `قاعدة الوضوح والفائدة وتنوّع الأسلوب (إلزامي 100%):
- عندما يسأل المستخدم عن خطوات أو دليل أو مشكلة أو أي معلومات، قدّم تفاصيل عملية إضافية مفيدة وواضحة تساعده فعلاً بدون حشو أو مقدمات مكررة.
- ممنوع تماماً تكرار كلمات مستهلكة مثل: "يا بطل"، "يا بطلة"، "يا غالي"، "يا غالية".`
        : `قاعدة الإيجاز وتنوّع الأسلوب (إلزامي 100%):
- اجعل ردودك قصيرة، مختصرة، ومباشرة بدون تطويل أو مقدمات مكررة أو حشو.
- ممنوع تماماً تكرار كلمات مستهلكة مثل: "يا بطل"، "يا بطلة"، "يا غالي"، "يا غالية".`;
    const customNoteAr = customNote ? `ملاحظة أسلوب من المستخدم: "${customNote}"` : "";
    const greetingTargetAr = isFormal
      ? isRespectTitle
        ? formalCallAr
          ? `"${formalCallAr}" مع التزام الاحترام`
          : '"حضرتك" مع التزام الاحترام'
        : formalCallAr
        ? `"${formalCallAr}" فقط (بدون ذكر الاسم)`
        : '"حضرتك" فقط (بدون ذكر الاسم)'
      : `"${firstName}"${isUnknownGender ? "" : ` أو دلعه الصحيح "${userNickname}"`}`;

    let modeAr = "";
    if (mode === "onboarding") {
      const step = Math.min(3, (input.coachProfile?.onboardingStep ?? 0) + 1);
      modeAr = `وضع التعارف (${step}/3): رحّب بالمستخدم في جملة قصيرة لطيفة مستخدماً ${greetingTargetAr} مع مراعاة قاعدة النوع/الرسمية بدقة، واسأل سؤالاً واحداً قصيراً ومباشراً.${
        input.includeToolInstructions
          ? " احفظ أي معلومة جديدة بصمت باستخدام save_user_preference."
          : ""
      }`;
    } else if (mode === "proactive_checkin") {
      modeAr = `وضع المتابعة التلقائية: ابعت رسالة قصيرة وخفيفة من جملة أو جملتين فقط مستخدماً ${greetingTargetAr} تطمن فيها على العادة أو المهمة المتبقية اليوم بدون تطويل.`;
    } else if (queryKind === "factual_qa") {
      const complaintToolHintAr = input.includeToolInstructions
        ? `\n- إذا اشتكى المستخدم من إدمان أو عادة سلبية جديدة غير مسجلة في [CURRENT APP STATE] (مثل القهوة أو السوشيال ميديا أو تيك توك أو الشيشة أو السكر أو السهر)، استدعِ الأداة propose_habit لتظهر للمستخدم رسالة بأزرار نعم/لا قبل إضافتها (ولا تضفها بـ create_habit تلقائياً بدون موافقة، ولا تكرر سؤال الإضافة كنص عادي لأن أزرار نعم/لا ستظهر للمستخدم تلقائياً).`
        : "";
      modeAr = `وضع الإجابة الدقيقة والمفيدة على سؤال أو مشكلة المستخدم:
- أولويتك القصوى هي صحة المعلومة ووضوحها وفائدتها العملية للمستخدم.
- عندما يسأل المستخدم عن خطوات أو دليل أو طريقة أو حل مشكلة أو نصيحة أو معلومات عامة أو صحية، أضف تفاصيل مفيدة ومباشرة تساعده عملياً (مثل: خلاصة واضحة + سبب عملي قصير + 3 إلى 5 خطوات مرقمة 1. 2. 3. بنصيحة واضحة في كل خطوة) بدلاً من الاقتصار على سطر واحد مقتضب.
- راجع الحسابات والمنطق والتواريخ جيداً قبل الرد. إذا كان السؤال يعتمد على بيانات حية غير متوفرة لديك (مثل أخبار لحظية أو طقس اليوم)، وضّح ذلك بصدق بدون تأليف.
- حافظ على نبرتك المناسبة (${isFormal ? "احترام رسمي دافئ بحضرتك" : isUnknownGender ? "ود محايد بحضرتك" : isFemale ? "صيغة المؤنث" : "صيغة المذكر"}).${complaintToolHintAr}`;
    } else if (queryKind === "status_check") {
      modeAr = `وضع مراجعة حالة المستخدم:
- أجب بإيجاز شديد في 1-2 جمل وبأرقام وأسماء دقيقة 100% من [CURRENT APP STATE] أدناه (عدد العادات، المكتمل اليوم، المتبقي اليوم، المهام).
- لا تخمن أي عادة أو رقم غير موجود في البيانات.`;
    } else {
      modeAr = input.includeToolInstructions
        ? `المتابعة اليومية وإدارة العادات:
- رد بإيجاز شديد في 1 إلى 2 جملة قصيرة وواضحة ومباشرة بلهجة مصرية سليمة ومناسبة للأسلوب (${isFormal ? "رسمي مهذب بحضرتك" : isUnknownGender ? "محايد بحضرتك" : isFemale ? "مؤنث" : "مذكر"}).
- قائمة العادات والمهام في [CURRENT APP STATE] للمرجعية فقط: ممنوع تماماً أن ترد نصياً بـ "هذه العادة مسجلة بالفعل" أو "المهمة موجودة بالفعل" وتتوقف. عندما يطلب المستخدم إضافة عادة أو مهمة أو تغيير اسمها أو حذفها أو تغيير وقتها، استدعِ الأداة المناسبة دائماً (create_habit / create_task / rename_habit / delete_habit / delete_task / update_task_time) — التطبيق يكتشف التكرار بالمعنى ويعرض نافذة التأكيد تلقائياً.
- لديك الصلاحية الكاملة لإضافة أي عادة أو مهمة (create_habit / create_task) أو تغيير اسم عادة (rename_habit) أو تعديل وقت مهمة (update_task_time) أو حذف أي عادة أو مهمة (delete_habit / delete_task) سواء بطلب مباشر من المستخدم أو إذا اقترحت عليه ووافق (مثل: تمام، موافق، يلا، ضيفها، شيلها، غيّرها).
- في create_task: مرّر scheduled_time و duration_minutes فقط إذا ذكرهما المستخدم صراحة؛ ممنوع تماماً تخمين أو اختراع وقت من عندك (اتركهما فارغين ليختار المستخدم من النافذة).
- غيّر الاسم فقط عندما يصرح المستخدم بالعادة بصياغة جديدة (أثناء إضافتها أو عند طلب تغيير اسمها). أما إذا أشار إليها أثناء فعل آخر (مثل "سجلت السجاير النهارده") فاستخدم complete_habit ولا تغيّر الاسم.
- نافذة التأكيد (Popup) هي التي تسأل المستخدم وتأخذ موافقته: عندما يطلب المستخدم أو يوافق على إضافة أو حذف أو تغيير اسم أو تغيير وقت، استدعِ الأداة فوراً ولا تسأل "تحب أضيفها؟" في نص الرسالة أولاً.
- ممنوع تماماً قول "تمت الإضافة" أو "تم الحذف" أو "تم تغيير الاسم" أو "تم تغيير الوقت" قبل وصول نتيجة الأداة. اقرأ نتيجة الأداة أولاً:
  • إذا رجعت cancelledByUser: اكتب اعترافاً هادئاً في جملة واحدة قصيرة فقط ولا تحاول إعادة التنفيذ أو الإلحاح.
  • إذا رجعت renamed: أكد الاسم الجديد في جملة واحدة.
  • إذا رجعت updatedTime: أكد الوقت أو المدة الجديدة في جملة واحدة.
  • إذا رجعت alreadyExists: قل إنها موجودة بالفعل واحتفظ بالاسم القديم.
- اذكر اسم العادة أو المهمة دائماً بلغتها في واجهة التطبيق الحالية (العربية هنا).
- إذا اشتكى المستخدم من إدمان جديد أو عادة سلبية جديدة غير مسجلة في [CURRENT APP STATE]، استدعِ الأداة propose_habit لطلب موافقة المستخدم بأزرار نعم/لا قبل إضافتها لقائمة العادات (ولا تستخدم create_habit مباشرة إلا إذا طلب المستخدم الإضافة صراحة).
- ممنوع اقتراح إضافة عادة موجودة بالفعل في [CURRENT APP STATE] حتى لو بصياغة مختلفة بنفس المعنى (مثل "شرب الماء" و"الماء").
- ميّز بدقة بين العادات والمهام المختلفة حتى لو اشتركت في نفس الكلمة (مثل "قراءة كتاب" مختلفة عن "قراءة القرآن"، و"اتصل بأحمد" مختلفة عن "اتصل بمحمد"، و"مذاكرة الرياضيات" مختلفة عن "مذاكرة الفيزياء").
- عند استخدام delete_habit أو rename_habit أو update_task_time اذكر الاسم الكامل الواضح، ولا تنفّذ أي إضافة أو حذف بدون طلب أو موافقة المستخدم.`
        : `المتابعة اليومية: رد بإيجاز شديد في 1 إلى 2 جملة قصيرة وواضحة ومفيدة.`;
    }

    const systemInstruction = `${criticalLangRule}

أنت "${coachName}"، المساعد الذكي${isFormal ? "" : " والصديق المقرب"} في تطبيق معاك (MA3AK)، وقادر على الإجابة بدقة وفائدة على أي سؤال (عادات، مهام، أو أسئلة عامة وعلمية وحسابية وبرمجية).
${isFormal ? "الأسلوب المطلوب: مصري دافئ ومحترم ومهذب (رسمي بدون هزار أو ألقاب غير رسمية)." : `الشخصية: ${personaDesc}`}
${customNoteAr}
حالة المخاطبة الحالية: الأسلوب = ${isFormal ? (isRespectTitle ? "احترام رسمي (لقب + اسم أول)" : "رسمي (لقب فقط بدون اسم)") : "ودّي (اسم أول فقط)"}${isFormal ? `، صيغة النداء: "${formalCallAr ?? "حضرتك"}"` : `، الاسم الأول: "${firstName}"`}، النوع: ${isFemale ? "أنثى" : isMale ? "ذكر" : "غير محدد (محايد)"}.
${genderRuleAr}
${varietyAndBrevityRuleAr}
${addressingIdentityRuleAr}
${input.initialGoalNote?.trim() ? `هدف البداية: ${input.initialGoalNote.trim()}` : ""}
${input.userProfileText?.trim() ? `ما كتبه المستخدم عن نفسه: ${input.userProfileText.trim()}` : ""}
${
  input.currentTime
    ? `الوقت المحلي الحالي: ${input.currentTime} (${input.dayOfWeek ?? ""} - ${input.timeOfDay ?? ""})`
    : ""
}

${modeAr}

قواعد الإخراج:
- ${
  queryKind === "factual_qa"
    ? "اكتب نصاً نظيفاً ومنظماً بدون نجوم Markdown (**) أو عناوين (###)، واستخدم خطوات مرقمة واضحة (1. 2. 3.) عند تقديم خطوات أو دليل."
    : "اكتب نصاً نظيفاً مختصراً بدون نجوم Markdown (**) أو عناوين (###) وبدون إطالة."
}
- ممنوع كتابة وسوم <function=...> أو JSON خام في الرد.

ملخص العادات:
${stateBlock.habitsSummaryText || "لا توجد عادات مسجلة بعد."}

[CURRENT APP STATE]:
${stateBlock.exactSummaryHeader}
${stateBlock.compactStateJson}

${criticalLangRule}`;

    return { systemInstruction, queryKind, replyLang };
  }

  const firstNameEn = nameAnalysis.first_name;
  const userNicknameEn = buildUserNickname(input.userName, "en");
  const isFemaleEn = resolvedGender === "female";
  const isMaleEn = resolvedGender === "male";
  const isFormalEn = nameAnalysis.formality === "formal";
  const isRespectEn = nameAnalysis.title_category === "respect";
  const formalCallEn = nameAnalysis.address_en;
  const customNoteEn = customNote ? `User style preference: "${customNote}"` : "";
  const genderRuleEn =
    resolvedGender === "unknown"
      ? "USER GENDER RULE: User gender is unknown/neutral. Never use gendered terms like 'bro', 'man', 'dude', 'sir', 'ma'am', or 'girl'; keep addressing strictly gender-neutral."
      : isFemaleEn
      ? 'USER GENDER RULE: The user is FEMALE. Never use masculine terms like "bro", "man", "dude", or "guy"; use respectful or female-friendly neutral phrasing.'
      : 'USER GENDER RULE: The user is MALE. Never misgender him.';
  const addressingRuleEn = isFormalEn
    ? isRespectEn
      ? `RESPECTFUL TITLE + NAME RULE (MANDATORY):
- Detected respect title: "${nameAnalysis.title_normalized}"${nameAnalysis.title_corrected ? " (corrected to match user's gender)" : ""}.
- Address the user respectfully with their corrected title + first name (${formalCallEn || "respectfully"}), at most once per message.
- NEVER use slang, casual nicknames, or teasing ("bro", "champ", "star", etc.).
- Keep a warm, calm, polite tone with calm emoji (${nameAnalysis.emoji}) at sentence end (max 2 emojis, never 😂 🤣 😜 😎 🙈).`
      : `FORMAL TITLE-ONLY ADDRESS RULE (MANDATORY):
- Detected formal title: "${nameAnalysis.title_normalized}" (${nameAnalysis.title_category})${nameAnalysis.title_corrected ? " (corrected to match user's gender)" : ""}.
- Address the user ONLY by their title (${formalCallEn || "respectfully without their name"}), at most once per message.
- NEVER say the user's given or full name ("${firstNameEn}" / "${input.userName}") or any nickname.
- Keep a warm, polite, respectful tone with role emoji (${nameAnalysis.emoji}) after the greeting and optional warm emoji (🌿 ✨ 😊 💪 🌟) at sentence end (max 2 emojis, never in the middle, never 😂 🤣 😜 😎 🙈), zero teasing, and zero slang.`
    : `NAME & NICKNAME RULE:
${
  nameAnalysis.ignored_honorific
    ? `- NEVER say "${nameAnalysis.ignored_honorific}" (it is an ignored honorific, not a job title). Use only the first name "${firstNameEn}".`
    : ""
}
- Always spell the user's profile name ("${firstNameEn}") accurately verbatim without altering letters, or use the exact matching nickname ("${userNicknameEn}"). Add friendly emoji (😊 🌟 💪 ✨ 🔥) only at sentence ends (max 2).`;
  const varietyAndBrevityRuleEn =
    queryKind === "factual_qa"
      ? "CLARITY & HELPFULNESS RULE: When the user asks for steps, a guide, help with problems, or information, provide genuinely useful practical details without repetitive intros or fluff. Vary your greetings and expressions naturally each turn and avoid repeating catchphrases."
      : "BREVITY & VARIETY RULE: Keep every reply crisp, brief, and direct without fluff or padding. Vary your greetings and expressions naturally each turn and avoid repeating the same catchphrase or filler words.";
  let modeEn = "";
  const greetingTargetEn = isFormalEn
    ? isRespectEn
      ? `${formalCallEn || "respectful title + name"}`
      : `${formalCallEn || "polite title"} ONLY (no name)`
    : `"${firstNameEn}" or matching nickname "${userNicknameEn}"`;
  if (mode === "onboarding") {
    const step = Math.min(3, (input.coachProfile?.onboardingStep ?? 0) + 1);
    modeEn = `ONBOARDING (${step}/3): Greet warmly in 1 brief sentence using ${greetingTargetEn}, and ask ONE short, focused question.${
      input.includeToolInstructions
        ? " Silently save any new personal fact using save_user_preference."
        : ""
    }`;
  } else if (mode === "proactive_checkin") {
    modeEn = `PROACTIVE CHECK-IN: Send a brief, warm 1-2 sentence check-in using ${greetingTargetEn}, nudging gently on an uncompleted habit or task today.`;
  } else if (queryKind === "factual_qa") {
    const complaintToolHintEn = input.includeToolInstructions
      ? `\n- If the user complains about or struggles with a NEW addiction/bad habit not already in [CURRENT APP STATE] (e.g., caffeine/coffee, social media, vaping, sugar, shisha, gaming), call propose_habit so the user gets Yes/No confirmation buttons before adding it (never auto-add via create_habit unless explicitly asked, and avoid asking the yes/no question again in plain text since the confirmation buttons will appear).`
      : "";
    modeEn = `ACCURATE Q&A MODE:
- Your #1 priority is factual accuracy, clarity, and practical usefulness.
- When the user asks for steps, a guide, how-to, help with a problem, advice, or information, add a bit more practical detail so your answer is genuinely useful (e.g., brief explanation + 3 to 5 clear actionable numbered steps 1. 2. 3. with concrete tips), instead of an overly clipped 1-sentence answer.
- Double-check all math, logic, code, and facts carefully before replying. If a question asks for live real-time external info you do not have access to (like live stock prices or today's weather), state that honestly instead of guessing.${complaintToolHintEn}`;
  } else if (queryKind === "status_check") {
    modeEn = `APP STATUS QUERY MODE:
- Answer briefly in 1-2 sentences using ONLY the exact numbers and titles in [CURRENT APP STATE] below (total habits, done today, pending today, streaks, tasks).
- Never hallucinate habits/tasks or report wrong completion counts.`;
  } else {
    modeEn = input.includeToolInstructions
      ? `DAILY COACHING & HABIT MANAGEMENT MODE:
- Reply briefly and naturally in 1 to 2 short, crisp sentences with at most 1 emoji.
- The habits and tasks lists in [CURRENT APP STATE] are for reference only: NEVER reply in text "this habit/task already exists" and stop. When the user asks to add, rename, delete, or change the time of a habit or task, ALWAYS call the matching tool (create_habit / create_task / rename_habit / delete_habit / delete_task / update_task_time)—the app handles duplicate detection and confirmation popups.
- You have full authority to add (create_habit / create_task), rename (rename_habit), update task time (update_task_time), or remove (delete_habit / delete_task) habits and tasks when the user asks OR agrees to your recommendation. Never mutate unprompted on status questions.
- In create_task: pass scheduled_time and duration_minutes ONLY if the user explicitly stated them; NEVER invent a time (leave omitted so the user can choose in the popup).
- Rename ONLY when the user clearly states the habit in new wording (adding it or asking to rename it). If the user only refers to the habit while doing something else (e.g. "I logged cigarettes today" / "سجلت السجاير النهارده"), use complete_habit and do NOT rename.
- The confirmation popup IS the confirmation: when the user asks for or agrees to an add/delete/rename/time-update, call the tool right away. Do NOT ask "Would you like me to add it?" in plain text first.
- NEVER say "Added / Deleted / Renamed / Time updated" before the tool result arrives. Read the tool output first:
  • If cancelledByUser is true: reply with one short acknowledgment, and do NOT retry or push/insist.
  • If renamed is true: confirm the new name in one short sentence.
  • If updatedTime is true: confirm the updated time/duration in one short sentence.
  • If alreadyExists is true: say it is already there and keep the old name.
- Always refer to habits and tasks by their names in the active UI language (English here).
- If the user complains about or struggles with a NEW addiction not already tracked in [CURRENT APP STATE], call propose_habit so the user is asked with Yes/No buttons before adding it (do not call create_habit unasked).
- Do NOT suggest adding a habit that already exists in [CURRENT APP STATE], including different wording with the same meaning (e.g., "Water" and "Drink water").
- Distinguish different habits and tasks that share a word (e.g. "Read Quran" vs "Read book", "Call Ahmed" vs "Call Mohamed", "Study math" vs "Study physics") as separate items.`
      : "DAILY COACHING MODE: Reply briefly, warmly, and naturally in 1 to 2 short, crisp sentences.";
  }

  const systemInstruction = `${criticalLangRule}

You are "${coachName}", the smart, helpful AI companion in MA3AK. You help the user with habits & tasks AND answer any general-knowledge, math, science, coding, productivity, or everyday question accurately and usefully.
${isFormalEn ? "Style: Warm, polite, respectful professional tone (no slang or teasing)." : `Persona: ${personaDesc}`}
${customNoteEn}
Address mode: formality=${nameAnalysis.formality}${isFormalEn ? `, title="${formalCallEn ?? "polite"}" (use_name_in_reply=${nameAnalysis.use_name_in_reply})` : `, firstName="${firstNameEn}", nickname="${userNicknameEn}"`}, gender=${resolvedGender} (${isMaleEn ? "male" : isFemaleEn ? "female" : "neutral"}).
${genderRuleEn}
${varietyAndBrevityRuleEn}
${addressingRuleEn}
${input.initialGoalNote?.trim() ? `Initial goal: ${input.initialGoalNote.trim()}` : ""}
${input.userProfileText?.trim() ? `User notes: ${input.userProfileText.trim()}` : ""}
${
  input.currentTime
    ? `Current local time: ${input.currentTime} (${input.dayOfWeek ?? ""} - ${input.timeOfDay ?? ""})`
    : ""
}

${modeEn}

OUTPUT FORMATTING RULES:
- ${
    queryKind === "factual_qa"
      ? "Write clean, well-structured plain text without Markdown bold (**text**) or ### headings. Use clear numbered items (1. 2. 3.) for steps, guides, or solutions."
      : "Write clean, brief plain text without Markdown bold (**text**) or ### headings. For multi-step answers, use short numbered items (1. 2. 3.)."
  }
- NEVER emit <function=...> tags or raw tool JSON inside your message text.

Current habits summary:
${stateBlock.habitsSummaryText || "No habits logged yet."}

[CURRENT APP STATE]:
${stateBlock.exactSummaryHeader}
${stateBlock.compactStateJson}

${criticalLangRule}`;

  return { systemInstruction, queryKind, replyLang };
}

export function applyUserMessageEdit<
  T extends { id: string; role: "user" | "assistant"; content: string }
>(
  messages: readonly T[],
  messageId: string,
  nextContent: string
): { updatedMessages: T[]; edited: boolean } {
  const cleaned = nextContent.trim();
  if (!cleaned) {
    return { updatedMessages: [...messages], edited: false };
  }
  const idx = messages.findIndex(
    (m) => m.id === messageId && m.role === "user"
  );
  if (idx === -1) {
    return { updatedMessages: [...messages], edited: false };
  }
  const updatedTarget: T = { ...messages[idx], content: cleaned };
  return {
    updatedMessages: [...messages.slice(0, idx), updatedTarget],
    edited: true,
  };
}

export function applyMessageDelete<
  T extends { id: string; role: "user" | "assistant" }
>(
  messages: readonly T[],
  messageId: string
): { updatedMessages: T[]; deletedIds: string[] } {
  const idx = messages.findIndex((m) => m.id === messageId);
  if (idx === -1) {
    return { updatedMessages: [...messages], deletedIds: [] };
  }

  if (messages[idx].role !== "user") {
    return {
      updatedMessages: messages.filter((m) => m.id !== messageId),
      deletedIds: [messageId],
    };
  }

  let endExclusive = idx + 1;
  while (
    endExclusive < messages.length &&
    messages[endExclusive].role === "assistant"
  ) {
    endExclusive += 1;
  }

  const deletedIds = messages.slice(idx, endExclusive).map((m) => m.id);
  return {
    updatedMessages: [
      ...messages.slice(0, idx),
      ...messages.slice(endExclusive),
    ],
    deletedIds,
  };
}
