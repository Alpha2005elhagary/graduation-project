import type { CoachPersona, CoachVoiceId } from "../types.ts";

export const MALE_COACH_VOICES: readonly CoachVoiceId[] = [
  "Puck",
  "Fenrir",
  "Charon",
];

export const FEMALE_COACH_VOICES: readonly CoachVoiceId[] = [
  "Aoede",
  "Kore",
  "Zephyr",
];

export function isFemaleCoachVoice(voiceId: CoachVoiceId): boolean {
  return FEMALE_COACH_VOICES.includes(voiceId);
}

export function getVoiceFallbackChain(voiceId: CoachVoiceId): CoachVoiceId[] {
  if (isFemaleCoachVoice(voiceId)) {
    const ordered: CoachVoiceId[] = [voiceId, "Aoede", "Kore", "Zephyr"];
    return Array.from(new Set(ordered));
  }
  const ordered: CoachVoiceId[] = [voiceId, "Puck", "Charon", "Fenrir"];
  return Array.from(new Set(ordered));
}

/**
 * Native Cairo Egyptian (ar-EG) prebuilt voices in Gemini Live API (`gemini-4-live`)
 * for improved non-Tarek voices, while keeping `Fenrir` (طارق) preserved as requested.
 */
const NATIVE_EGYPTIAN_LIVE_VOICE_MAP: Record<CoachVoiceId, string> = {
  Puck: "ar-eg-commercial-1", // 29yo male, Egyptian Arabic, resonant & witty (أطلس)
  Fenrir: "Fenrir", // Preserved as requested (طارق)
  Charon: "ar-eg-podcaster-3", // 45yo male, Egyptian Arabic, deep & calm (حكيم)
  Aoede: "ar-eg-podcaster-7", // 34yo female, Egyptian Arabic, warm & engaging (سلمى)
  Kore: "ar-eg-csagent-2", // 36yo female, Egyptian Arabic, clear & friendly (نور)
  Zephyr: "ar-eg-advisor-9", // 40yo female, Egyptian Arabic, chill & comforting (ليلى)
};

export function getLiveVoiceNameForCoach(
  voiceId: CoachVoiceId,
  isArabic: boolean
): string {
  if (!isArabic) {
    return voiceId;
  }
  return NATIVE_EGYPTIAN_LIVE_VOICE_MAP[voiceId] ?? voiceId;
}

export function getLiveVoiceFallbackChain(
  voiceId: CoachVoiceId,
  isArabic: boolean
): string[] {
  if (!isArabic) {
    return getVoiceFallbackChain(voiceId);
  }
  if (voiceId === "Fenrir") {
    return ["Fenrir", "ar-eg-podcaster-6", "Puck"];
  }
  if (isFemaleCoachVoice(voiceId)) {
    const primary = NATIVE_EGYPTIAN_LIVE_VOICE_MAP[voiceId];
    return Array.from(
      new Set([
        primary,
        "ar-eg-podcaster-7",
        "ar-eg-csagent-2",
        "ar-eg-advisor-9",
        voiceId,
      ])
    );
  }
  const primary = NATIVE_EGYPTIAN_LIVE_VOICE_MAP[voiceId];
  return Array.from(
    new Set([
      primary,
      "ar-eg-commercial-1",
      "ar-eg-podcaster-6",
      "ar-eg-podcaster-3",
      voiceId,
    ])
  );
}

const ARABIC_BOUNDARY_PREFIX = "(^|[\\s،.!؟:؛()\\[\\]«»\"'\\-])";
const ARABIC_BOUNDARY_SUFFIX = "(?=$|[\\s،.!؟:؛()\\[\\]«»\"'\\-])";

const MSA_TO_EGYPTIAN_PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أهلاً بكم${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أهلاً بيكم"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}اهلا بكم${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أهلاً بيكم"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أهلاً بك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أهلاً بيك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}اهلا بك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أهلاً بيك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}مرحباً بك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أهلاً بيك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}مرحبا بك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أهلاً بيك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}كيف حالك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1إزيك عامل إيه"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}شكراً جزيلاً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1شكراً أوي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}شكراً لك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1شكراً ليك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}شكرا لك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1شكراً ليك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}هيا بنا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1يلا بينا"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}لا يوجد${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1مفيش"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}لا تقلق${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1ما تقلقش"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}ليس لديك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1معندكش"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}لديك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1عندك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}يجب عليك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1لازم"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}عليك أن${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1لازم"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}عليك ان${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1لازم"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}ينبغي${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1لازم"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أريد أن${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1عايز"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}اريد ان${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1عايز"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}سأساعدك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1هساعدك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}يمكنك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1تقدر"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}بإمكانك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1تقدر"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}تستطيع${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1تقدر"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أستطيع${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أقدر"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}نستطيع${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1نقدر"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}بالتأكيد${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أكيد"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}بالطبع${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1طبعاً"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}حسناً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1تمام"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}حسنا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1تمام"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}الآن${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1دلوقتي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}الان${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1دلوقتي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}جيد جداً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1كويس أوي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}جيد جدا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1كويس أوي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}جداً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أوي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}جدا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1أوي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}كثيراً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1كتير"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}كثيرا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1كتير"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}قليلاً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1شوية"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}قليلا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1شوية"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}معاً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1سوا"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}معا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1سوا"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أيضاً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1كمان"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}ايضا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1كمان"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}فقط${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1بس"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}ولكن${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1بس"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}لأن${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1عشان"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}من أجل${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1عشان"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}عندما${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1لما"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}لماذا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1ليه"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}ماذا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1إيه"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}كيف${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1إزاي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أين${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1فين"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}غداً${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1بكرة"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أمس${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1امبارح"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}اليوم${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1النهاردة"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}نحن${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1إحنا"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}هذا${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1ده"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}هذه${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1دي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}هؤلاء${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1دول"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}الذي${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1اللي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}التي${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1اللي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}الذين${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1اللي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}إليك${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1ليك"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}أنت رائع${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1انت هايل"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}عزيزي${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1يا صاحبي"],
  [new RegExp(`${ARABIC_BOUNDARY_PREFIX}عزيزتي${ARABIC_BOUNDARY_SUFFIX}`, "g"), "$1يا صاحبتي"],
];

/**
 * Cleans markdown/emoji/interrupting punctuation artifacts and adapts MSA phrasing
 * into natural spoken Cairo Egyptian Arabic so TTS completes full sentences smoothly
 * without stopping on commas, colons, dashes, or brackets.
 */
export function prepareArabicTextForEgyptianSpeech(rawText: string): string {
  let out = rawText
    .trim()
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, " ")
    .replace(/\*\*|__|###?|```|`/g, "")
    .replace(/(^|\s)(\d+)\.(?=\s)/g, "$1$2 ")
    .replace(/\.\.\.|…/g, " ")
    .replace(/[•·|—–()[\]{}«»"؛;:،]/g, " ")
    .replace(/(?<!\d),(?!\d)/g, " ")
    .replace(/([!؟?.])\s*[!؟?.]+/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!/[\u0600-\u06FF]/.test(out)) {
    return out;
  }

  // Smooth mixed brand/slash tokens so Arabic voices don't stumble
  out = out
    .replace(/\bMA3AK\b/gi, "معاك")
    .replace(/([\u0600-\u06FF])\s*\/\s*([\u0600-\u06FF])/g, "$1 أو $2")
    .replace(/(\d+)\s*%/g, "$1 في المية");

  for (const [pattern, replacement] of MSA_TO_EGYPTIAN_PHRASES) {
    out = out.replace(pattern, replacement);
  }

  return out
    .replace(/[،؛;:]/g, " ")
    .replace(/\s+([.!؟])/g, "$1")
    .replace(/([.!؟])\s*([.!؟])+/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const STRONG_MSA_MARKERS = [
  "سوف",
  "لقد",
  "ينبغي",
  "أستطيع",
  "نستطيع",
  "الذي",
  "التي",
  "الذين",
  "حيث أن",
  "حيث ان",
  "من أجل",
  "بالإضافة إلى",
  "تهانينا",
  "عزيزي",
  "سأقوم",
  "ستتمكن",
  "تفضّل",
  "بشكل",
  "أكثر من",
  "غالباً ما",
  "خصص",
  "لتخفيف",
];

const EGYPTIAN_MARKERS = [
  "إزيك",
  "ازيك",
  "دلوقتي",
  "النهاردة",
  "عشان",
  "علشان",
  "كده",
  "أوي",
  "اوي",
  "بينا",
  "مفيش",
  "عايز",
  "عايزة",
  "مش ",
  "يلا",
  "يا عم",
  "يا صاحبي",
  "يا صاحبتي",
  "يا زميلي",
  "يا زميلتي",
  "يا فنان",
  "يا نجم",
  "يا رايق",
  "هتقدر",
  "هساعدك",
  "معاك",
  "إيه",
  "ايه",
  "ليه",
  "سوا",
  "روّق",
  "روق",
  "اهدا",
];

export function hasHeavyMsaMarkers(text: string): boolean {
  if (!/[\u0600-\u06FF]/.test(text)) return false;

  const lower = text.trim();
  let msaHits = 0;
  for (const marker of STRONG_MSA_MARKERS) {
    if (lower.includes(marker)) msaHits++;
  }

  let egyptianHits = 0;
  for (const marker of EGYPTIAN_MARKERS) {
    if (lower.includes(marker)) egyptianHits++;
  }

  if (egyptianHits >= 2) return false;
  return msaHits >= 2 || (msaHits >= 1 && egyptianHits === 0);
}

const VOICE_DESIGN_PROFILES_AR: Record<CoachVoiceId, string> = {
  Puck: "Young Egyptian male friend in his mid-20s from Cairo, warm cheerful timbre, crisp everyday conversational cadence",
  Fenrir: "Bold confident Egyptian male coach in his 30s from Cairo, deep resonant chest voice, crisp motivating punch and lively energy",
  Charon: "Calm mature Egyptian male mentor from Cairo, warm soothing deep baritone, steady unhurried rhythm, wise and reassuring",
  Aoede: "Warm friendly Egyptian woman in her late 20s from Cairo, expressive smiling tone, genuine empathy and lively conversational warmth",
  Kore: "Crisp articulate Egyptian woman coach from Cairo, bright encouraging clarity, smooth conversational warmth",
  Zephyr: "Soft gentle Egyptian female voice from Cairo, smooth calm comforting warmth, unhurried soothing cadence",
};

const VOICE_DESIGN_PROFILES_EN: Record<CoachVoiceId, string> = {
  Puck: "Young upbeat male best friend in his mid-20s, bright witty tone, natural conversational cadence",
  Fenrir: "Bold energetic male coach in his 30s, deep resonant confident voice, crisp motivating drive",
  Charon: "Calm grounded male mentor, warm deep baritone, unhurried wise and soothing delivery",
  Aoede: "Warm expressive female friend, smiling genuine empathy, natural conversational clarity",
  Kore: "Crisp bright female coach, articulate encouraging tone, smooth warm energy",
  Zephyr: "Soft gentle female mentor, smooth relaxing warmth, calm unhurried pacing",
};

// Unified "صاحبك الهزار" (playful, warm, glitch-free) vocal delivery across ALL personalities
// so switching coach personality never causes harsh/shouty/bugging speech synthesis.
const UNIFIED_BEST_FRIEND_VOICE_DELIVERY_AR =
  "Deliver smoothly in the warm, playful, relatable Cairo best-friend (صاحبك الهزار) style with natural smiles, clean diction, and steady studio volume.";

const UNIFIED_BEST_FRIEND_VOICE_DELIVERY_EN =
  "Deliver smoothly in a warm, witty, relatable best-friend style with natural conversational phrasing and clean studio clarity.";

export function buildEgyptianVoiceDesignStyle(
  voiceId: CoachVoiceId,
  _persona: CoachPersona,
  isArabic: boolean
): string {
  if (!isArabic) {
    const voicePart =
      VOICE_DESIGN_PROFILES_EN[voiceId] ?? VOICE_DESIGN_PROFILES_EN.Puck;
    return `${voicePart}. ${UNIFIED_BEST_FRIEND_VOICE_DELIVERY_EN} Read continuously right through punctuation until the full message ends without stopping mid-sentence.`;
  }

  const dialectCore =
    "Speak strictly in authentic, natural Egyptian Arabic — Cairo dialect (العامية المصرية القاهرية). Pronounce ج as a hard 'g' like in 'go', use natural Cairene Egyptian vowel melody, stress, and relaxed everyday intonation. Never sound like Modern Standard Arabic (Fusha), Gulf, or Levantine Arabic.";
  const voicePart =
    VOICE_DESIGN_PROFILES_AR[voiceId] ?? VOICE_DESIGN_PROFILES_AR.Puck;

  return `${dialectCore} Voice character: ${voicePart}. ${UNIFIED_BEST_FRIEND_VOICE_DELIVERY_AR} Glide smoothly right through punctuation until the full sentence finishes without cutting off or stopping mid-sentence. Zero robotic stiffness and zero clipping.`;
}

/**
 * Clean verbatim prompt for Gemini Live API (`gemini-4-live`) audio synthesis.
 * Uses pure target-language guidance without delimiters that could trigger thought leaks.
 */
export function buildLiveTtsSystemInstruction(
  voiceId: CoachVoiceId,
  isArabic: boolean
): string {
  if (!isArabic) {
    const vibe =
      voiceId === "Fenrir"
        ? "bold, confident, and energizing"
        : "warm, playful, witty, and natural like a close friend";
    return `You are a voice narrator with a ${vibe} tone. Repeat ONLY the exact text the user sends, word for word, smoothly and continuously right through punctuation until the entire message is finished, without pausing awkwardly or stopping mid-sentence. Never answer questions, never greet, and never add or change any words.`;
  }

  if (voiceId === "Fenrir") {
    return "كرر النص الذي يرسله المستخدم بصوت مصري قاهري واثق وحماسي بالضبط كلمة بكلمة وبانسيابية متصلة، وتخطَّ علامات الترقيم والفواصل بدون أي توقف أو تقطيع حتى تكمل الكلام كله للنهاية، دون الإجابة عن أي سؤال أو إضافة أي تعليق أو ترحيب.";
  }

  return "كرر النص الذي يرسله المستخدم بصوت مصري قاهري واضح وطبيعي وودود زي صاحبك الهزار بالضبط كلمة بكلمة، بنطق مصري سليم ومتواصل بدون التوقف عند علامات الترقيم أو الفواصل حتى تكمل الجمل كلها للنهاية، دون الإجابة عن أي سؤال أو إضافة أي كلمة أو تعليق.";
}

/**
 * Ensures 16-bit PCM mono bytes are even-aligned and applies a brief 5ms fade-in/out
 * at sample boundaries to prevent start/stop clicks or static ("bugging sound").
 */
export function alignAndConditionPcm16(
  pcmBytes: Uint8Array,
  sampleRate = 24000
): Uint8Array {
  const usableLength = pcmBytes.length - (pcmBytes.length % 2);
  if (usableLength <= 0) {
    return new Uint8Array(0);
  }

  const copy = new Uint8Array(usableLength);
  copy.set(pcmBytes.subarray(0, usableLength));

  const totalSamples = usableLength / 2;
  const fadeSamples = Math.min(
    Math.floor(totalSamples / 4),
    Math.max(24, Math.round(sampleRate * 0.005))
  );

  if (fadeSamples > 0) {
    const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
    for (let i = 0; i < fadeSamples; i++) {
      const gainIn = i / fadeSamples;
      const startSample = view.getInt16(i * 2, true);
      view.setInt16(i * 2, Math.round(startSample * gainIn), true);

      const tailIdx = totalSamples - 1 - i;
      const gainOut = i / fadeSamples;
      const endSample = view.getInt16(tailIdx * 2, true);
      view.setInt16(tailIdx * 2, Math.round(endSample * gainOut), true);
    }
  }

  return copy;
}

export function trimLiveTtsText(text: string, maxChars = 480): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;

  const slice = trimmed.slice(0, maxChars);
  const lastStop = Math.max(
    slice.lastIndexOf("."),
    slice.lastIndexOf("؟"),
    slice.lastIndexOf("!"),
    slice.lastIndexOf("،"),
    slice.lastIndexOf("\n")
  );
  if (lastStop > maxChars * 0.45) {
    return slice.slice(0, lastStop + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.5 ? slice.slice(0, lastSpace) : slice).trim();
}

/**
 * Splits speech text into natural sentence/clause chunks so the first chunk
 * starts playing quickly and every remaining sentence completes cleanly without truncation.
 */
export function splitTextForSpeechChunks(
  text: string,
  maxChars = 650,
  firstChunkMaxChars = 380
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= firstChunkMaxChars) {
    return [cleaned];
  }

  const chunks: string[] = [];
  let remaining = cleaned;

  while (remaining.length > 0) {
    const limit = chunks.length === 0 ? firstChunkMaxChars : maxChars;
    if (remaining.length <= limit) {
      chunks.push(remaining);
      break;
    }

    const windowSlice = remaining.slice(0, limit);
    let splitIdx = -1;

    // Prefer full sentence boundaries first
    for (let i = windowSlice.length - 1; i >= Math.floor(limit * 0.3); i--) {
      const ch = windowSlice[i];
      if (ch === "." || ch === "!" || ch === "؟" || ch === "\n") {
        splitIdx = i + 1;
        break;
      }
    }

    // Fall back to clause boundaries (comma / semicolon / colon)
    if (splitIdx === -1) {
      for (let i = windowSlice.length - 1; i >= Math.floor(limit * 0.35); i--) {
        const ch = windowSlice[i];
        if (ch === "،" || ch === "," || ch === "؛" || ch === ";") {
          splitIdx = i + 1;
          break;
        }
      }
    }

    // Fall back to word boundary
    if (splitIdx === -1) {
      const lastSpace = windowSlice.lastIndexOf(" ");
      splitIdx = lastSpace > Math.floor(limit * 0.35) ? lastSpace : limit;
    }

    const piece = remaining.slice(0, splitIdx).trim();
    if (piece) {
      chunks.push(piece);
    }
    remaining = remaining.slice(splitIdx).trim();
  }

  return chunks;
}

export interface SpeechVoiceLike {
  name: string;
  lang: string;
}

export function selectPreferredSpeechVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  speechLang: "ar" | "en",
  voiceId: CoachVoiceId = "Puck"
): T | null {
  if (voices.length === 0) return null;

  if (speechLang === "ar") {
    const wantFemale = isFemaleCoachVoice(voiceId);
    const genderPatterns = wantFemale
      ? [
          /microsoft.*salma/i,
          /salma/i,
          /hoda/i,
          /egypt/i,
          /google.*العربية/i,
          /google.*arabic/i,
        ]
      : [
          /microsoft.*shakir/i,
          /shakir/i,
          /egypt/i,
          /google.*العربية/i,
          /google.*arabic/i,
        ];

    for (const pattern of genderPatterns) {
      const matched = voices.find(
        (v) =>
          pattern.test(v.name) &&
          (v.lang.toLowerCase().startsWith("ar") || pattern.test(v.name))
      );
      if (matched) return matched;
    }

    const egyptianVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith("ar-eg")
    );
    if (egyptianVoice) return egyptianVoice;

    return (
      voices.find((v) => v.lang.toLowerCase() === "ar") ??
      voices.find((v) => v.lang.toLowerCase().startsWith("ar")) ??
      null
    );
  }

  const preferredEnPatterns = [
    /google us english/i,
    /microsoft.*aria/i,
    /microsoft.*jenny/i,
    /microsoft.*guy/i,
    /samantha/i,
    /natural/i,
  ];
  for (const pattern of preferredEnPatterns) {
    const matched = voices.find(
      (v) => pattern.test(v.name) && v.lang.toLowerCase().startsWith("en")
    );
    if (matched) return matched;
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === "en-us") ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    null
  );
}
