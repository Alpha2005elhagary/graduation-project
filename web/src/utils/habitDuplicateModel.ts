import { accountScopedKey } from "../services/memoryService";

export type HabitDuplicateTypeInput = "quit" | "build" | null | undefined;
export type ResolvedHabitType = "quit" | "build" | "unknown";
export type HabitTypeSource = "given" | "inferred" | "unknown";
export type HabitRelation = "same" | "related" | "conflict" | "different";

export interface DuplicateCheckerNewHabitInput {
  name: string;
  type?: HabitDuplicateTypeInput;
}

export interface DuplicateCheckerExistingHabitInput {
  id: string;
  name: string;
  type?: HabitDuplicateTypeInput;
  streakDays?: number;
}

export interface DuplicateCheckerMatch {
  existing_id: string;
  existing_name: string;
  core_subject: string;
  relation: HabitRelation;
  is_same_habit: boolean;
  confidence: number;
  reason: string;
  keep_id: string | null;
  suggested_display_name: string | null;
}

export interface DuplicateCheckResult {
  new_habit: {
    name: string;
    core_subject: string;
    type_used: ResolvedHabitType;
    type_source: HabitTypeSource;
  };
  matches: DuplicateCheckerMatch[];
  has_duplicate: boolean;
  suggested_message_ar: string | null;
}

export interface ParsedHabitConcept {
  originalName: string;
  normalizedFull: string;
  coreSubjectKey: string;
  coreSubjectDisplay: string;
  familyKey: string | null;
  qualifiers: string[];
  hasReduceModifier: boolean;
  hasExplicitQuitWrapper: boolean;
  hasExplicitBuildWrapper: boolean;
  isViceSubject: boolean;
  typeUsed: ResolvedHabitType;
  typeSource: HabitTypeSource;
  hasCleanSpelling: boolean;
}

const ARABIC_DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_TATWEEL_REGEX = /\u0640+/g;
const PUNCTUATION_AND_SYMBOLS_REGEX = /[\p{P}\p{S}]+/gu;
const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;
const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const EASTERN_ARABIC_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(EASTERN_ARABIC_DIGITS.indexOf(d)));
}

function foldOrthographicArabic(text: string): string {
  return text
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/گ/g, "ك")
    .replace(/ڤ/g, "ف")
    .replace(/پ/g, "ب");
}

function collapseRepeatedChars(text: string): string {
  return text
    .replace(/ا{2,}/g, "ا")
    .replace(/([^\s\d])\1{2,}/g, "$1");
}

/**
 * Strips leading/trailing stray punctuation and whitespace for clean display.
 */
export function cleanHabitDisplayName(raw: string): string {
  return raw
    .trim()
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Section 1: Spelling normalization applied to every habit word/token:
 * - ة = ه at word end, ي = ى, أ إ آ = ا
 * - Remove diacritics, tatweel, punctuation, extra spaces
 * - Collapse 3+ repeated letters
 * - Ignore leading definite article "ال" on Arabic nouns (when >= 3 letters remain)
 * - Ignore case in English and normalize common Franco-Arab doubled vowels
 */
export function normalizeHabitTokenForMatching(rawToken: string): string {
  if (!rawToken) return "";
  let token = normalizeDigits(rawToken.normalize("NFKC"))
    .toLowerCase()
    .replace(ARABIC_TATWEEL_REGEX, "")
    .replace(ARABIC_DIACRITICS_REGEX, "")
    .replace(PUNCTUATION_AND_SYMBOLS_REGEX, "")
    .trim();

  if (!token) return "";

  if (!ARABIC_CHAR_REGEX.test(token)) {
    // Latin / English / Franco-Arab normalization: preserve standard 2-letter vowels (sleep, book, free)
    // while collapsing 3+ stretched letters (shiiisha -> shisha).
    return token.replace(/([a-z])\1{2,}/g, "$1");
  }

  token = collapseRepeatedChars(token);

  // Handle preposition ب + definite ال (e.g., "بالشيشة" -> "شيشه", "بالرياضة" -> "رياضه")
  if (token.startsWith("بال") && token.slice(3).length >= 3) {
    token = token.slice(3);
  } else if (
    (token.startsWith("ال") || token.startsWith("ٱل")) &&
    token.slice(2).length >= 3
  ) {
    // Strip leading bare definite "ال" BEFORE folding hamza so "ألوان" stays "الوان"
    // while "الإقلاع" -> "إقلاع" -> "اقلاع" and "الماء" -> "ماء".
    token = token.slice(2);
  }

  token = foldOrthographicArabic(token);
  token = collapseRepeatedChars(token);
  return token;
}

export function normalizeHabitPhrase(raw: string): string {
  if (!raw || !raw.trim()) return "";

  // Preserve hyphenated "-free" patterns before stripping punctuation
  const preExpanded = raw
    .replace(/([a-zA-Z0-9\u0600-\u06FF]+)-(free)\b/gi, "$1 free")
    .replace(/\bبـ\s*/g, "ب ");

  const rawWords = normalizeDigits(preExpanded.normalize("NFKC"))
    .toLowerCase()
    .replace(ARABIC_TATWEEL_REGEX, "")
    .replace(ARABIC_DIACRITICS_REGEX, "")
    .replace(PUNCTUATION_AND_SYMBOLS_REGEX, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return rawWords
    .map((w) => normalizeHabitTokenForMatching(w))
    .filter(Boolean)
    .join(" ");
}

/**
 * Multi-word and single-word wrappers sorted longest-first.
 * All entries are ALREADY in normalized token form (post-Section-1).
 */
const QUIT_PHRASES: readonly string[] = [
  "توقف عن",
  "التوقف عن",
  "اقلاع عن",
  "امتناع عن",
  "ابتعاد عن",
  "الابتعاد عن",
  "من غير",
  "لا لل",
  "لا ل",
  "give up",
  "giving up",
  "cut out",
  "cutting out",
  "no more",
  "free from",
  "free of",
  "quit",
  "quitting",
  "stop",
  "stopping",
  "avoid",
  "avoiding",
  "without",
  "no",
  "اقلاع",
  "ترك",
  "بطل",
  "تبطيل",
  "وقف",
  "اوقف",
  "توقف",
  "امتناع",
  "ابتعاد",
  "تجنب",
  "منع",
  "عدم",
  "بدون",
  "بغير",
  "بلا",
  "بلاش",
  "مفيش",
  "مافيش",
  "مش",
  "لا",
];

const REDUCE_PHRASES: readonly string[] = [
  "تقليل من",
  "تخفيف من",
  "حد من",
  "cut down on",
  "cut down",
  "cutting down",
  "cut back on",
  "cut back",
  "cutting back",
  "تقليل",
  "تخفيف",
  "انقاص",
  "نقص",
  "اقل",
  "reduce",
  "reducing",
  "limit",
  "limiting",
  "less",
  "moderate",
  "moderating",
];

const BUILD_PHRASES: readonly string[] = [
  "الالتزام ب",
  "التزام ب",
  "مواظبه علي",
  "مداومه علي",
  "استمرار علي",
  "الاستمرار علي",
  "commit to",
  "habit of",
  "ممارسه",
  "التزام",
  "مواظبه",
  "مداومه",
  "استمرار",
  "عاده",
  "تحدي",
  "بناء",
  "practice",
  "practicing",
  "doing",
  "do",
  "build",
  "building",
  "maintain",
  "maintaining",
  "keep",
  "keeping",
  "habit",
  "challenge",
];

const FREQUENCY_PHRASES: readonly string[] = [
  "بشكل يومي",
  "يوم بعد يوم",
  "كل يوم",
  "كل اسبوع",
  "كل شهر",
  "every day",
  "each day",
  "every week",
  "every month",
  "يوميا",
  "يومي",
  "يوميه",
  "اسبوعيا",
  "اسبوعي",
  "اسبوعيه",
  "شهريا",
  "دايما",
  "دائما",
  "daily",
  "everyday",
  "weekly",
  "monthly",
  "always",
];

const ATTACHMENT_VERBS = new Set<string>([
  "شرب",
  "تدخين",
  "اكل",
  "تناول",
  "تعاطي",
  "استخدام",
  "استعمال",
  "استهلاك",
  "تصفح",
  "مشاهده",
  "لعب",
  "مارسه",
  "drink",
  "drinking",
  "smoke",
  "smoking",
  "eat",
  "eating",
  "consume",
  "consuming",
  "use",
  "using",
  "browse",
  "browsing",
  "scroll",
  "scrolling",
  "watch",
  "watching",
  "play",
  "playing",
  "practice",
  "practicing",
  "doing",
]);

// Filler / size / intensity words that do not change the subject. Stripped from
// both sides of a comparison so "شرب كوب ماء" and "شرب كوب ماء كبير جداً" match.
const FILLER_WORDS = new Set<string>([
  "كبير",
  "كبيره",
  "صغير",
  "صغيره",
  "جدا",
  "جداً",
  "كتير",
  "شوية",
  "كويس",
  "بارد",
  "ساخن",
  "big",
  "large",
  "small",
  "very",
  "lot",
  "cold",
  "hot",
  "much",
  "little",
]);

function removeFillerWords(tokens: string[]): string[] {
  return tokens.filter((t) => !FILLER_WORDS.has(t));
}

const SIZE_INTENSITY_FILLER_PHRASES: readonly string[] = [
  "a lot of",
  "a lot",
  "very much",
  "so much",
  "بشكل كبير",
  "بشكل كويس",
];

const SIZE_INTENSITY_FILLER_WORDS = new Set<string>([
  "كبير",
  "كبيره",
  "صغير",
  "صغيره",
  "ضخم",
  "ضخمه",
  "جدا",
  "كثير",
  "كتير",
  "كثيره",
  "كتيره",
  "شويه",
  "كويس",
  "كويسه",
  "بارد",
  "بارده",
  "ساقع",
  "ساقعه",
  "ساخن",
  "ساخنه",
  "سخن",
  "سخنه",
  "دافئ",
  "دافئه",
  "دافي",
  "دافيه",
  "فاتر",
  "فاتره",
  "big",
  "large",
  "small",
  "huge",
  "very",
  "really",
  "super",
  "much",
  "lot",
  "lots",
  "cold",
  "cool",
  "hot",
  "warm",
  "good",
  "nice",
  "great",
  "fresh",
]);

function removeFillerAndSizeWords(tokens: string[]): string[] {
  if (tokens.length <= 1) return tokens;
  let out = [...tokens];

  for (const phrase of SIZE_INTENSITY_FILLER_PHRASES) {
    const pWords = phrase.split(" ");
    for (let i = 0; i <= out.length - pWords.length; ) {
      let match = true;
      for (let j = 0; j < pWords.length; j++) {
        if (out[i + j] !== pWords[j]) {
          match = false;
          break;
        }
      }
      if (match && out.length - pWords.length >= 1) {
        out.splice(i, pWords.length);
      } else {
        i++;
      }
    }
  }

  const filtered = out.filter((t) => !SIZE_INTENSITY_FILLER_WORDS.has(t));
  return filtered.length >= 1 ? filtered : out;
}

interface CanonicalSubjectSpec {
  key: string;
  displayAr: string;
  familyKey: string | null;
  isVice: boolean;
  aliases: readonly string[];
}

export const CANONICAL_SUBJECTS: readonly CanonicalSubjectSpec[] = [
  {
    key: "shisha",
    displayAr: "الشيشة",
    familyKey: "tobacco_nicotine",
    isVice: true,
    aliases: [
      "شيشه",
      "نرجيله",
      "ارجيله",
      "معسل",
      "shisha",
      "shesha",
      "hoka",
      "hookah",
      "huka",
      "waterpipe",
      "water pipe",
      "nargile",
      "nargila",
      "argile",
      "argila",
    ],
  },
  {
    key: "smoking",
    displayAr: "التدخين",
    familyKey: "tobacco_nicotine",
    isVice: true,
    aliases: [
      "تدخين",
      "سجاير",
      "سجائر",
      "سيجاره",
      "دخان",
      "تبغ",
      "نيكوتين",
      "smoking",
      "smoke",
      "cigarettes",
      "cigarette",
      "cigs",
      "cig",
      "tobacco",
      "nicotine",
      "sagayer",
      "sigara",
      "sigaara",
      "dokhan",
      "dokhan",
      "tadkhin",
    ],
  },
  {
    key: "vape",
    displayAr: "الفيب",
    familyKey: "tobacco_nicotine",
    isVice: true,
    aliases: [
      "فيب",
      "ايكوس",
      "سجاره الكترونيه",
      "شيشه الكترونيه",
      "vape",
      "vaping",
      "iqos",
      "ecig",
      "e cigarette",
    ],
  },
  {
    key: "water",
    displayAr: "الماء",
    familyKey: "hydration",
    isVice: false,
    aliases: [
      "ماء",
      "ميه",
      "مياه",
      "مايه",
      "water",
      "h2o",
      "maya",
      "mayya",
      "moia",
      "moya",
    ],
  },
  {
    key: "tea",
    displayAr: "الشاي",
    familyKey: null,
    isVice: false,
    aliases: ["شاي", "tea", "shai", "shay"],
  },
  {
    key: "coffee",
    displayAr: "القهوة",
    familyKey: "caffeine",
    isVice: false,
    aliases: [
      "قهوه",
      "نسكافيه",
      "اسبريسو",
      "كوفي",
      "لاتيه",
      "كابتشينو",
      "coffee",
      "espresso",
      "latte",
      "cappuccino",
      "ahwa",
      "2ahwa",
      "qahwa",
    ],
  },
  {
    key: "caffeine",
    displayAr: "الكافيين",
    familyKey: "caffeine",
    isVice: true,
    aliases: ["كافيين", "caffeine"],
  },
  {
    key: "social_media",
    displayAr: "السوشيال ميديا",
    familyKey: "digital_media",
    isVice: true,
    aliases: [
      "سوشيال ميديا",
      "سوشيال",
      "مواقع تواصل اجتماعي",
      "مواقع تواصل",
      "تواصل اجتماعي",
      "سوشال ميديا",
      "social media",
      "socialmedia",
      "soshial",
      "soshal",
    ],
  },
  {
    key: "tiktok",
    displayAr: "تيك توك",
    familyKey: "digital_media",
    isVice: true,
    aliases: ["تيك توك", "تيكتوك", "tiktok", "tik tok"],
  },
  {
    key: "instagram",
    displayAr: "إنستجرام",
    familyKey: "digital_media",
    isVice: true,
    aliases: ["انستجرام", "انستا", "انستغرام", "instagram", "insta"],
  },
  {
    key: "facebook",
    displayAr: "فيسبوك",
    familyKey: "digital_media",
    isVice: true,
    aliases: ["فيسبوك", "فيس بوك", "فيس", "facebook", "fb"],
  },
  {
    key: "phone_screen",
    displayAr: "الموبايل",
    familyKey: "digital_media",
    isVice: true,
    aliases: [
      "موبايل",
      "تليفون",
      "هاتف",
      "جوال",
      "تلفون",
      "شاشات",
      "شاشه",
      "phone",
      "smartphone",
      "mobile",
      "screen time",
      "doomscrolling",
    ],
  },
  {
    key: "sugar",
    displayAr: "السكر",
    familyKey: "sugar_sweets",
    isVice: true,
    aliases: ["سكر", "سكريات", "sugar", "sugars", "sokar", "sokkar"],
  },
  {
    key: "sweets",
    displayAr: "الحلويات",
    familyKey: "sugar_sweets",
    isVice: true,
    aliases: ["حلويات", "شوكولاته", "شيكولاته", "sweets", "dessert", "desserts", "candy"],
  },
  {
    key: "soda",
    displayAr: "المشروبات الغازية",
    familyKey: "sugar_sweets",
    isVice: true,
    aliases: [
      "صودا",
      "مشروبات غازيه",
      "بيبسي",
      "كولا",
      "كوكاكولا",
      "soda",
      "soft drinks",
      "cola",
      "pepsi",
    ],
  },
  {
    key: "fast_food",
    displayAr: "الأكل السريع",
    familyKey: "junk_food",
    isVice: true,
    aliases: [
      "اكل سريع",
      "وجبات سريعه",
      "اكل جاهز",
      "فاست فود",
      "جنك فود",
      "جانك فود",
      "مقليات",
      "fast food",
      "junk food",
    ],
  },
  {
    key: "procrastination",
    displayAr: "التسويف",
    familyKey: null,
    isVice: true,
    aliases: ["تسويف", "مماطله", "تاجيل", "procrastination", "procrastinating"],
  },
  {
    key: "pornography",
    displayAr: "الإباحية",
    familyKey: null,
    isVice: true,
    aliases: [
      "اباحيه",
      "افلام اباحيه",
      "مواقع اباحيه",
      "عاده سريه",
      "porn",
      "pornography",
      "nofap",
    ],
  },
  {
    key: "alcohol",
    displayAr: "الكحول",
    familyKey: null,
    isVice: true,
    aliases: ["كحول", "كحوليات", "خمر", "خمور", "بيره", "alcohol", "booze", "beer"],
  },
  {
    key: "gambling",
    displayAr: "القمار",
    familyKey: null,
    isVice: true,
    aliases: ["قمار", "مراهنات", "رهانات", "gambling", "betting"],
  },
  {
    key: "nail_biting",
    displayAr: "قضم الأظافر",
    familyKey: null,
    isVice: true,
    aliases: ["قضم اظافر", "قرض ضوافر", "عض ضوافر", "nail biting"],
  },
  {
    key: "swearing",
    displayAr: "الشتائم",
    familyKey: null,
    isVice: true,
    aliases: ["شتائم", "شتايم", "شتم", "سب", "الفاظ نابيه", "swearing", "cursing"],
  },
  {
    key: "drugs",
    displayAr: "المخدرات",
    familyKey: "substances",
    isVice: true,
    aliases: [
      "مخدرات",
      "مخدر",
      "تعاطي مخدرات",
      "ادمان مخدرات",
      "كبتاجون",
      "ترامادول",
      "استروكس",
      "شابو",
      "drugs",
      "drug",
      "narcotics",
      "substance abuse",
      "mokhadarat",
      "mokhadrat",
    ],
  },
  {
    key: "cannabis",
    displayAr: "الحشيش",
    familyKey: "substances",
    isVice: true,
    aliases: [
      "حشيش",
      "بانجو",
      "ماريجوانا",
      "cannabis",
      "weed",
      "marijuana",
      "hashish",
      "hash",
      "hasheesh",
      "7ashish",
    ],
  },
  {
    key: "gaming",
    displayAr: "ألعاب الفيديو",
    familyKey: "digital_media",
    isVice: true,
    aliases: [
      "ألعاب",
      "ألعاب فيديو",
      "ألعاب الفيديو",
      "ألعاب الكترونيه",
      "الألعاب الإلكترونية",
      "فيديو جيمز",
      "جيمنج",
      "جيمز",
      "بلايستيشن",
      "gaming",
      "video games",
      "games",
      "playstation",
      "xbox",
    ],
  },
  {
    key: "mobile_games",
    displayAr: "ألعاب الموبايل",
    familyKey: "digital_media",
    isVice: true,
    aliases: [
      "ألعاب موبايل",
      "ألعاب الموبايل",
      "ألعاب تليفون",
      "ألعاب هاتف",
      "ببجي",
      "فري فاير",
      "mobile games",
      "mobile gaming",
      "phone games",
      "pubg",
      "free fire",
    ],
  },
  {
    key: "movies_streaming",
    displayAr: "الأفلام والمسلسلات",
    familyKey: "digital_media",
    isVice: true,
    aliases: [
      "افلام",
      "مسلسلات",
      "افلام ومسلسلات",
      "مشاهده افلام",
      "نتفليكس",
      "نتفلكس",
      "movies",
      "netflix",
      "series",
      "binge watching",
      "tv shows",
      "aflam",
    ],
  },
  {
    key: "staying_up_late",
    displayAr: "السهر",
    familyKey: "sleep_cycle",
    isVice: true,
    aliases: ["سهر", "staying up late", "sahar"],
  },
  {
    key: "early_sleep",
    displayAr: "النوم المبكر",
    familyKey: "sleep_cycle",
    isVice: false,
    aliases: [
      "نوم مبكر",
      "نوم بدري",
      "نوم باكرا",
      "early sleep",
      "sleep early",
      "early bedtime",
    ],
  },
  {
    key: "sleep",
    displayAr: "النوم",
    familyKey: "sleep_cycle",
    isVice: false,
    aliases: ["نوم", "sleep", "sleeping", "noum"],
  },
  {
    key: "reading",
    displayAr: "القراءة",
    familyKey: "reading_family",
    isVice: false,
    aliases: ["قراءه", "قرايه", "مطالعه", "reading", "read", "iraya", "eraya"],
  },
  {
    key: "quran",
    displayAr: "القرآن",
    familyKey: "reading_family",
    isVice: false,
    aliases: ["قران", "قران كريم", "مصحف", "quran", "koran"],
  },
  {
    key: "exercise",
    displayAr: "الرياضة",
    familyKey: "fitness",
    isVice: false,
    aliases: [
      "رياضه",
      "تمرين",
      "تمارين",
      "جيم",
      "exercise",
      "workout",
      "workouts",
      "fitness",
      "gym",
      "riyada",
      "reyada",
      "tamrin",
      "tamreen",
    ],
  },
  {
    key: "walking",
    displayAr: "المشي",
    familyKey: "fitness",
    isVice: false,
    aliases: ["مشي", "تمشيه", "walking", "walk", "mashi"],
  },
  {
    key: "running",
    displayAr: "الجري",
    familyKey: "fitness",
    isVice: false,
    aliases: ["جري", "ركض", "running", "jogging", "run", "gary"],
  },
  {
    key: "meditation",
    displayAr: "التأمل",
    familyKey: null,
    isVice: false,
    aliases: ["تامل", "استرخاء", "مديتيشن", "meditation", "mindfulness", "taamol", "ta2amol"],
  },
  {
    key: "prayer",
    displayAr: "الصلاة",
    familyKey: "worship",
    isVice: false,
    aliases: ["صلاه", "صلوات", "فروض", "prayer", "praying", "salah", "salat", "salaat"],
  },
  {
    key: "dhikr",
    displayAr: "الأذكار",
    familyKey: "worship",
    isVice: false,
    aliases: ["اذكار", "ذكر", "تسبيح", "استغفار", "azkar", "dhikr", "tasbeeh"],
  },
  {
    key: "journaling",
    displayAr: "التدوين",
    familyKey: null,
    isVice: false,
    aliases: ["تدوين", "يوميات", "كتابه يوميات", "journaling", "journal", "yawmiyat", "tadwin"],
  },
  {
    key: "studying",
    displayAr: "المذاكرة",
    familyKey: null,
    isVice: false,
    aliases: ["مذاكره", "دراسه", "studying", "study", "mozakra", "mozakara"],
  },
  {
    key: "organizing",
    displayAr: "التنظيم والترتيب",
    familyKey: null,
    isVice: false,
    aliases: [
      "تنظيم",
      "ترتيب",
      "تنظيف",
      "تنظيم غرفه",
      "ترتيب غرفه",
      "تنظيف غرفه",
      "organizing",
      "organization",
      "cleaning",
      "declutter",
      "tidy",
      "tidying",
      "tanzeem",
      "tanzif",
    ],
  },
];

// Build lookup table from normalized alias string -> CanonicalSubjectSpec
const ALIAS_TO_SUBJECT = new Map<string, CanonicalSubjectSpec>();
const MULTIWORD_ALIASES: Array<{ words: string[]; spec: CanonicalSubjectSpec }> = [];

function toFrancoPhoneticKey(text: string): string {
  return text
    .replace(/ee+/g, "i")
    .replace(/oo+|ou+/g, "u")
    .replace(/aa+/g, "a")
    .replace(/([a-z])h\b/g, "$1")
    .replace(/\bsh/g, "sh");
}

for (const spec of CANONICAL_SUBJECTS) {
  for (const rawAlias of spec.aliases) {
    const norm = normalizeHabitPhrase(rawAlias);
    if (!norm) continue;
    ALIAS_TO_SUBJECT.set(norm, spec);
    if (!ARABIC_CHAR_REGEX.test(norm)) {
      const phonetic = toFrancoPhoneticKey(norm);
      if (phonetic && !ALIAS_TO_SUBJECT.has(phonetic)) {
        ALIAS_TO_SUBJECT.set(phonetic, spec);
      }
    }
    const words = norm.split(" ").filter(Boolean);
    if (words.length >= 2) {
      MULTIWORD_ALIASES.push({ words, spec });
    }
  }
}
MULTIWORD_ALIASES.sort((a, b) => b.words.length - a.words.length);

function lookupAliasSpec(phraseOrToken: string): CanonicalSubjectSpec | undefined {
  const direct = ALIAS_TO_SUBJECT.get(phraseOrToken);
  if (direct) return direct;
  if (!ARABIC_CHAR_REGEX.test(phraseOrToken)) {
    return ALIAS_TO_SUBJECT.get(toFrancoPhoneticKey(phraseOrToken));
  }
  return undefined;
}

// Connector tokens stripped only when separating core subject from qualifiers
const PREPOSITION_CONNECTORS = new Set<string>([
  "في",
  "من",
  "علي",
  "عن",
  "الي",
  "مع",
  "عند",
  "قبل",
  "بعد",
  "اثناء",
  "خلال",
  "in",
  "at",
  "on",
  "during",
  "after",
  "before",
  "with",
]);

function stripLeadingPhrases(
  tokens: string[],
  phrases: readonly string[]
): { remaining: string[]; matched: string | null } {
  const padded = tokens.join(" ");
  for (const phrase of phrases) {
    if (padded === phrase || padded.startsWith(`${phrase} `)) {
      const phraseLen = phrase.split(" ").length;
      return {
        remaining: tokens.slice(phraseLen),
        matched: phrase,
      };
    }
  }
  return { remaining: tokens, matched: null };
}

function stripTrailingFreeSuffix(tokens: string[]): {
  remaining: string[];
  matched: boolean;
} {
  if (tokens.length >= 2 && tokens[tokens.length - 1] === "free") {
    return { remaining: tokens.slice(0, -1), matched: true };
  }
  return { remaining: tokens, matched: false };
}

function removeFrequencyWords(tokens: string[]): string[] {
  let out = [...tokens];
  for (const phrase of FREQUENCY_PHRASES) {
    const pWords = phrase.split(" ");
    if (pWords.length === 1) {
      out = out.filter((t) => t !== pWords[0]);
    } else {
      for (let i = 0; i <= out.length - pWords.length; ) {
        let match = true;
        for (let j = 0; j < pWords.length; j++) {
          if (out[i + j] !== pWords[j]) {
            match = false;
            break;
          }
        }
        if (match) {
          out.splice(i, pWords.length);
        } else {
          i++;
        }
      }
    }
  }
  return out;
}

function normalizeQualifierTokens(tokens: string[]): string[] {
  return tokens.filter((t) => t && !PREPOSITION_CONNECTORS.has(t));
}

function findSubjectInTokens(tokens: string[]): {
  spec: CanonicalSubjectSpec | null;
  matchedSliceStart: number;
  matchedSliceLen: number;
} {
  // 1. Exact full match
  const full = tokens.join(" ");
  const direct = lookupAliasSpec(full);
  if (direct) {
    return { spec: direct, matchedSliceStart: 0, matchedSliceLen: tokens.length };
  }

  // 2. Multi-word alias anywhere inside tokens (prefer longest match & earliest)
  for (const entry of MULTIWORD_ALIASES) {
    for (let i = 0; i <= tokens.length - entry.words.length; i++) {
      let ok = true;
      for (let j = 0; j < entry.words.length; j++) {
        if (tokens[i + j] !== entry.words[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        return {
          spec: entry.spec,
          matchedSliceStart: i,
          matchedSliceLen: entry.words.length,
        };
      }
    }
  }

  // 3. Single-token alias at start first (e.g. "شيشة في الشغل" -> "شيشة" + qualifiers ["في","الشغل"])
  for (let i = 0; i < tokens.length; i++) {
    const hit = lookupAliasSpec(tokens[i]);
    if (hit) {
      return { spec: hit, matchedSliceStart: i, matchedSliceLen: 1 };
    }
  }

  return { spec: null, matchedSliceStart: -1, matchedSliceLen: 0 };
}

function hasSpellingQualityIssues(rawName: string): boolean {
  const trimmed = rawName.trim();
  if (!trimmed) return true;
  if (ARABIC_TATWEEL_REGEX.test(trimmed)) return true;
  if (/([^\s\d])\1{2,}/.test(trimmed)) return true;
  if (/^[\p{P}\p{S}]|[\p{P}\p{S}]$/u.test(trimmed)) return true;
  return false;
}

const STANDALONE_ARTICLES = new Set<string>(["the", "a", "an", "el", "al"]);

function stripStandaloneArticles(tokens: string[]): string[] {
  if (tokens.length <= 1) return tokens;
  const filtered = tokens.filter((t) => !STANDALONE_ARTICLES.has(t));
  return filtered.length > 0 ? filtered : tokens;
}

const NUMBER_WORDS_MAP: Readonly<Record<string, number>> = {
  "1": 1,
  one: 1,
  a: 1,
  an: 1,
  واحد: 1,
  واحده: 1,
  "2": 2,
  two: 2,
  اتنين: 2,
  اثنين: 2,
  "3": 3,
  three: 3,
  تلاته: 3,
  ثلاثه: 3,
  ثلاث: 3,
  "4": 4,
  four: 4,
  اربعه: 4,
  اربع: 4,
  "5": 5,
  five: 5,
  خمسه: 5,
  خمس: 5,
  "6": 6,
  six: 6,
  سته: 6,
  ست: 6,
  "7": 7,
  seven: 7,
  سبعه: 7,
  سبع: 7,
  "8": 8,
  eight: 8,
  تمنيه: 8,
  تمانيه: 8,
  ثمانيه: 8,
  ثمان: 8,
  "9": 9,
  nine: 9,
  تسعه: 9,
  تسع: 9,
  "10": 10,
  ten: 10,
  عشره: 10,
  عشر: 10,
};

const SINGULAR_CONTAINER_WORDS = new Set<string>([
  "كوب",
  "كاس",
  "كاسه",
  "كبايه",
  "كوبايه",
  "فنجان",
  "زجاجه",
  "ازازه",
  "glass",
  "cup",
  "bottle",
  "mug",
]);

const PLURAL_CONTAINER_WORDS = new Set<string>([
  "اكواب",
  "كاسات",
  "كوبايات",
  "كبايات",
  "فناجين",
  "زجاجات",
  "ازايز",
  "glasses",
  "cups",
  "bottles",
  "mugs",
]);

const DUAL_CONTAINER_WORDS = new Set<string>([
  "كوبين",
  "كوبايتين",
  "كبايتين",
  "كاسين",
  "فنجانين",
  "زجاجتين",
  "ازازتين",
]);

const MEASURE_UNIT_GROUP: Readonly<Record<string, string>> = {
  لتر: "liter",
  لترات: "liter",
  liter: "liter",
  liters: "liter",
  litre: "liter",
  litres: "liter",
  مل: "ml",
  ml: "ml",
  دقيقه: "minute",
  دقائق: "minute",
  دقايق: "minute",
  min: "minute",
  mins: "minute",
  minute: "minute",
  minutes: "minute",
  ساعه: "hour",
  ساعات: "hour",
  hour: "hour",
  hours: "hour",
  صفحه: "page",
  صفحات: "page",
  page: "page",
  pages: "page",
};

function parsePositiveNumberToken(token: string): number | null {
  if (/^\d+$/.test(token)) {
    const n = Number(token);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return NUMBER_WORDS_MAP[token] ?? null;
}

function isContainerUnitWord(token: string): boolean {
  return (
    SINGULAR_CONTAINER_WORDS.has(token) ||
    PLURAL_CONTAINER_WORDS.has(token) ||
    DUAL_CONTAINER_WORDS.has(token)
  );
}

function stripAndNormalizeContainerQualifiers(tokens: string[]): {
  remainingTokens: string[];
  qtyQualifiers: string[];
} {
  let out = [...tokens];
  const qtyQualifiers: string[] = [];

  const consumeLeadingOrTrailing = (atStart: boolean): boolean => {
    if (out.length < 2) return false;
    if (atStart) {
      // Pattern: [num] [container|measure] [of|من]?
      const n0 = parsePositiveNumberToken(out[0]);
      if (n0 !== null && out.length >= 3 && isContainerUnitWord(out[1])) {
        let drop = 2;
        if (out[drop] === "of" || out[drop] === "من") drop++;
        if (out.length - drop >= 1) {
          if (n0 !== 1) qtyQualifiers.push(`qty:${n0}:container`);
          out = out.slice(drop);
          return true;
        }
      }
      if (n0 !== null && out.length >= 3 && MEASURE_UNIT_GROUP[out[1]]) {
        const grp = MEASURE_UNIT_GROUP[out[1]];
        let drop = 2;
        if (out[drop] === "of" || out[drop] === "من") drop++;
        if (out.length - drop >= 1) {
          qtyQualifiers.push(`qty:${n0}:${grp}`);
          out = out.slice(drop);
          return true;
        }
      }
      // Pattern: [singular container] [of|من]?
      if (SINGULAR_CONTAINER_WORDS.has(out[0])) {
        let drop = 1;
        if (out[drop] === "of" || out[drop] === "من") drop++;
        if (out.length - drop >= 1) {
          out = out.slice(drop);
          return true;
        }
      }
      // Pattern: [dual container] [of|من]?
      if (DUAL_CONTAINER_WORDS.has(out[0])) {
        let drop = 1;
        if (out[drop] === "of" || out[drop] === "من") drop++;
        if (out.length - drop >= 1) {
          qtyQualifiers.push("qty:2:container");
          out = out.slice(drop);
          return true;
        }
      }
      // Pattern: [plural container without count] [of|من]?
      if (PLURAL_CONTAINER_WORDS.has(out[0])) {
        let drop = 1;
        if (out[drop] === "of" || out[drop] === "من") drop++;
        if (out.length - drop >= 1) {
          qtyQualifiers.push("qty:plural:container");
          out = out.slice(drop);
          return true;
        }
      }
      // Pattern: leading lone "a" / "an" / "one" before noun
      if ((out[0] === "a" || out[0] === "an" || out[0] === "one") && out.length >= 2) {
        out = out.slice(1);
        return true;
      }
      return false;
    }

    // Trailing patterns: [num] [container|measure] at the end
    const len = out.length;
    if (len >= 3) {
      const nTail = parsePositiveNumberToken(out[len - 2]);
      const unitTail = out[len - 1];
      if (nTail !== null && isContainerUnitWord(unitTail)) {
        if (nTail !== 1) qtyQualifiers.push(`qty:${nTail}:container`);
        out = out.slice(0, len - 2);
        return true;
      }
      if (nTail !== null && MEASURE_UNIT_GROUP[unitTail]) {
        qtyQualifiers.push(`qty:${nTail}:${MEASURE_UNIT_GROUP[unitTail]}`);
        out = out.slice(0, len - 2);
        return true;
      }
    }
    return false;
  };

  for (let pass = 0; pass < 3; pass++) {
    const didStart = consumeLeadingOrTrailing(true);
    const didEnd = consumeLeadingOrTrailing(false);
    if (!didStart && !didEnd) break;
  }

  return { remainingTokens: out, qtyQualifiers };
}

/**
 * Parses a habit name + optional type into its core subject, intent wrappers, qualifiers, and resolved type.
 */
export function parseHabitConcept(
  name: string,
  explicitType?: HabitDuplicateTypeInput
): ParsedHabitConcept {
  const cleanedName = cleanHabitDisplayName(name) || name.trim();
  const normalizedFull = normalizeHabitPhrase(cleanedName);
  let tokens = normalizedFull ? normalizedFull.split(" ").filter(Boolean) : [];

  let hasReduceModifier = false;
  let hasExplicitQuitWrapper = false;
  let hasExplicitBuildWrapper = false;

  // Iteratively strip wrappers & frequency words at edges so e.g. "تحدي الإقلاع عن الشيشة يومياً" works
  tokens = removeFrequencyWords(tokens);
  tokens = removeFillerWords(tokens);

  for (let pass = 0; pass < 3; pass++) {
    const reduceRes = stripLeadingPhrases(tokens, REDUCE_PHRASES);
    if (reduceRes.matched) {
      hasReduceModifier = true;
      tokens = reduceRes.remaining;
      continue;
    }

    const quitRes = stripLeadingPhrases(tokens, QUIT_PHRASES);
    if (quitRes.matched && quitRes.remaining.length > 0) {
      hasExplicitQuitWrapper = true;
      tokens = quitRes.remaining;
      continue;
    }

    const freeRes = stripTrailingFreeSuffix(tokens);
    if (freeRes.matched && freeRes.remaining.length > 0) {
      hasExplicitQuitWrapper = true;
      tokens = freeRes.remaining;
      continue;
    }

    const buildRes = stripLeadingPhrases(tokens, BUILD_PHRASES);
    if (buildRes.matched && buildRes.remaining.length > 0) {
      // Only treat build wrapper as explicit build if it wasn't just "habit" / "عاده" without action
      const buildActionWord = buildRes.matched.split(" ")[0];
      if (buildActionWord !== "عاده" && buildActionWord !== "habit") {
        hasExplicitBuildWrapper = true;
      }
      tokens = buildRes.remaining;
      continue;
    }

    break;
  }

  tokens = removeFrequencyWords(tokens);
  tokens = removeFillerWords(tokens);

  // Strip leading attachment verb ONLY when a clear noun follows it
  if (tokens.length >= 2 && ATTACHMENT_VERBS.has(tokens[0])) {
    tokens = tokens.slice(1);
  }

  // Also strip leading prepositions if leftover ("عن الشيشة" -> "الشيشة")
  while (tokens.length >= 2 && PREPOSITION_CONNECTORS.has(tokens[0])) {
    tokens = tokens.slice(1);
  }

  const containerRes = stripAndNormalizeContainerQualifiers(tokens);
  tokens = removeFillerAndSizeWords(containerRes.remainingTokens);
  const qtyQualifiers = containerRes.qtyQualifiers;

  tokens = stripStandaloneArticles(tokens);

  // Handle "قراءة القرآن" or "قراءة كتاب" specially:
  // If tokens[0] is a non-attachment action ("قراءة" / "reading") AND there is an object after it,
  // treat the phrase as a compound subject unless the existing habit is ONLY that action ("قراءة")!
  const subjectTokens = [...tokens];
  let coreSubjectKey = subjectTokens.join(" ");
  let coreSubjectDisplay = cleanedName || coreSubjectKey;
  let familyKey: string | null = null;
  let isViceSubject = false;
  let qualifiers: string[] = [...qtyQualifiers];

  if (subjectTokens.length > 0) {
    // Check if the entire remaining subject is a canonical alias
    const exactSubject = lookupAliasSpec(subjectTokens.join(" "));
    if (exactSubject) {
      coreSubjectKey = exactSubject.key;
      coreSubjectDisplay = exactSubject.displayAr;
      familyKey = exactSubject.familyKey;
      isViceSubject = exactSubject.isVice;
      qualifiers = [...qtyQualifiers];
    } else if (
      subjectTokens.length >= 2 &&
      (subjectTokens[0] === "قراءه" ||
        subjectTokens[0] === "قرايه" ||
        subjectTokens[0] === "read" ||
        subjectTokens[0] === "reading" ||
        subjectTokens[0] === "مذاكره" ||
        subjectTokens[0] === "دراسه" ||
        subjectTokens[0] === "studying" ||
        subjectTokens[0] === "study")
    ) {
      // Compound subject like "قراءة القرآن" or "قراءة كتاب" or "مذاكرة الفيزياء":
      // keep action + object together so "قراءة القرآن" ≠ "قراءة كتاب",
      // while "قراءة" is detected as a subset of "قراءة القرآن" / "قراءة كتاب".
      const actionKey =
        lookupAliasSpec(subjectTokens[0])?.key ?? subjectTokens[0];
      const objMatch = findSubjectInTokens(subjectTokens.slice(1));
      if (objMatch.spec) {
        coreSubjectKey = `${actionKey} ${objMatch.spec.key}`;
        coreSubjectDisplay = `${
          actionKey === "studying" ? "مذاكرة" : "قراءة"
        } ${objMatch.spec.displayAr}`;
        familyKey = null;
        isViceSubject = false;
        const leftover = subjectTokens
          .slice(1)
          .filter(
            (_, idx) =>
              idx < objMatch.matchedSliceStart ||
              idx >= objMatch.matchedSliceStart + objMatch.matchedSliceLen
          );
        qualifiers = [
          ...qtyQualifiers,
          ...normalizeQualifierTokens(leftover),
        ];
      } else {
        coreSubjectKey = [actionKey, ...subjectTokens.slice(1)].join(" ");
        coreSubjectDisplay = extractReadableSubjectFromRaw(cleanedName, subjectTokens);
        familyKey = null;
      }
    } else {
      const hit = findSubjectInTokens(subjectTokens);
      if (hit.spec && hit.matchedSliceStart === 0) {
        coreSubjectKey = hit.spec.key;
        coreSubjectDisplay = hit.spec.displayAr;
        familyKey = hit.spec.familyKey;
        isViceSubject = hit.spec.isVice;
        qualifiers = [
          ...qtyQualifiers,
          ...normalizeQualifierTokens(subjectTokens.slice(hit.matchedSliceLen)),
        ];
      } else if (hit.spec && hit.matchedSliceStart > 0) {
        // E.g. "حفظ القرآن" (verb before canonical noun) or "3 لتر ماء" (qty before noun)
        const prefixTokens = subjectTokens.slice(0, hit.matchedSliceStart);
        const suffixTokens = subjectTokens.slice(
          hit.matchedSliceStart + hit.matchedSliceLen
        );
        const isQtyOrTimePrefix = prefixTokens.every(
          (t) =>
            /^\d+$/.test(t) ||
            Boolean(NUMBER_WORDS_MAP[t]) ||
            isContainerUnitWord(t) ||
            Boolean(MEASURE_UNIT_GROUP[t])
        );
        if (isQtyOrTimePrefix) {
          coreSubjectKey = hit.spec.key;
          coreSubjectDisplay = hit.spec.displayAr;
          familyKey = hit.spec.familyKey;
          isViceSubject = hit.spec.isVice;
          qualifiers = [
            ...qtyQualifiers,
            ...normalizeQualifierTokens([...prefixTokens, ...suffixTokens]),
          ];
        } else {
          coreSubjectKey = subjectTokens.join(" ");
          coreSubjectDisplay = extractReadableSubjectFromRaw(cleanedName, subjectTokens);
          familyKey = hit.spec.familyKey;
          isViceSubject = false;
        }
      } else {
        coreSubjectKey = subjectTokens.join(" ");
        coreSubjectDisplay = extractReadableSubjectFromRaw(cleanedName, subjectTokens);
      }
    }
  }

  qualifiers = removeFillerWords(qualifiers);

  // Resolve habit type according to Section 3
  let typeUsed: ResolvedHabitType = "unknown";
  let typeSource: HabitTypeSource = "unknown";

  if (explicitType === "quit" || explicitType === "build") {
    typeUsed = explicitType;
    typeSource = "given";
  } else if (hasExplicitQuitWrapper) {
    typeUsed = "quit";
    typeSource = "inferred";
  } else if (hasExplicitBuildWrapper) {
    typeUsed = "build";
    typeSource = "inferred";
  } else if (isViceSubject) {
    typeUsed = "quit";
    typeSource = "inferred";
  }

  return {
    originalName: name,
    normalizedFull,
    coreSubjectKey,
    coreSubjectDisplay,
    familyKey,
    qualifiers,
    hasReduceModifier,
    hasExplicitQuitWrapper,
    hasExplicitBuildWrapper,
    isViceSubject,
    typeUsed,
    typeSource,
    hasCleanSpelling: !hasSpellingQualityIssues(name),
  };
}

function extractReadableSubjectFromRaw(
  cleanedRaw: string,
  remainingNormalizedTokens: string[]
): string {
  if (remainingNormalizedTokens.length === 0) return cleanedRaw;
  const rawWords = cleanedRaw
    .replace(PUNCTUATION_AND_SYMBOLS_REGEX, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (rawWords.length >= remainingNormalizedTokens.length) {
    // Match trailing slice if normalized words align
    const tail = rawWords.slice(rawWords.length - remainingNormalizedTokens.length);
    const tailNorm = tail.map((w) => normalizeHabitTokenForMatching(w)).join(" ");
    if (tailNorm === remainingNormalizedTokens.join(" ")) {
      return tail.join(" ");
    }
  }

  return remainingNormalizedTokens.join(" ");
}

function areQualifiersEquivalent(qA: readonly string[], qB: readonly string[]): boolean {
  if (qA.length === 0 && qB.length === 0) return true;
  if (qA.length !== qB.length) return false;
  for (let i = 0; i < qA.length; i++) {
    if (qA[i] !== qB[i]) return false;
  }
  return true;
}

function areTypesOpposite(a: ResolvedHabitType, b: ResolvedHabitType): boolean {
  return (a === "quit" && b === "build") || (a === "build" && b === "quit");
}

function isCompoundSubsetOfSingle(
  conceptA: ParsedHabitConcept,
  conceptB: ParsedHabitConcept
): boolean {
  const wordsA = conceptA.coreSubjectKey.split(" ").filter(Boolean);
  const wordsB = conceptB.coreSubjectKey.split(" ").filter(Boolean);
  if (wordsA.length === wordsB.length) return false;

  const shorter = wordsA.length < wordsB.length ? wordsA : wordsB;
  const longer = wordsA.length < wordsB.length ? wordsB : wordsA;
  if (shorter.length === 0) return false;

  return shorter.every((tok) => longer.includes(tok));
}

function scoreDisplayClarity(
  name: string,
  concept: ParsedHabitConcept,
  effectiveType: ResolvedHabitType
): number {
  let score = 0;
  if (concept.hasCleanSpelling) score += 20;
  if (effectiveType === "quit") {
    if (concept.hasExplicitQuitWrapper) score += 30;
  } else if (effectiveType === "build") {
    if (concept.hasExplicitBuildWrapper) score += 15;
  }
  if (name.trim().split(/\s+/).length >= 2) score += 12;
  // Prefer standard taa-marbuta spelling over bare ه when otherwise equal
  if (/ة(?=\s|$)/.test(name)) score += 6;
  if (ARABIC_CHAR_REGEX.test(name)) score += 4;
  return score;
}

export function pickClearerDisplayName(
  nameA: string,
  conceptA: ParsedHabitConcept,
  nameB: string,
  conceptB: ParsedHabitConcept,
  fallbackKeptName: string
): string {
  const cleanA = cleanHabitDisplayName(nameA) || nameA.trim();
  const cleanB = cleanHabitDisplayName(nameB) || nameB.trim();
  const effectiveType: ResolvedHabitType =
    conceptA.typeUsed !== "unknown" ? conceptA.typeUsed : conceptB.typeUsed;

  const scoreA = scoreDisplayClarity(cleanA, conceptA, effectiveType);
  const scoreB = scoreDisplayClarity(cleanB, conceptB, effectiveType);

  if (scoreA > scoreB) return cleanA;
  if (scoreB > scoreA) return cleanB;
  return cleanHabitDisplayName(fallbackKeptName) || fallbackKeptName.trim();
}

/**
 * Picks which existing habit should be kept when merging two duplicate habits:
 * higher streakDays wins; if tied, the earlier/older habit wins.
 */
export function pickHabitToKeep<
  T extends { id: string; streakDays?: number }
>(firstOlderHabit: T, secondHabit: T): T {
  const streakFirst = firstOlderHabit.streakDays ?? 0;
  const streakSecond = secondHabit.streakDays ?? 0;
  if (streakSecond > streakFirst) return secondHabit;
  return firstOlderHabit;
}

export function compareParsedHabits(
  newConcept: ParsedHabitConcept,
  existingConcept: ParsedHabitConcept,
  existingHabit: DuplicateCheckerExistingHabitInput
): DuplicateCheckerMatch {
  const existingCleanName =
    cleanHabitDisplayName(existingHabit.name) || existingHabit.name.trim();

  if (!newConcept.coreSubjectKey || !existingConcept.coreSubjectKey) {
    return {
      existing_id: existingHabit.id,
      existing_name: existingHabit.name,
      core_subject: existingConcept.coreSubjectDisplay,
      relation: "different",
      is_same_habit: false,
      confidence: 0.9,
      reason: "One or both habit names are empty.",
      keep_id: null,
      suggested_display_name: null,
    };
  }

  const sameCoreSubject =
    newConcept.coreSubjectKey === existingConcept.coreSubjectKey;

  if (sameCoreSubject) {
    // 1. Check opposite types first (quit vs build => conflict)
    if (areTypesOpposite(newConcept.typeUsed, existingConcept.typeUsed)) {
      return {
        existing_id: existingHabit.id,
        existing_name: existingHabit.name,
        core_subject: existingConcept.coreSubjectDisplay,
        relation: "conflict",
        is_same_habit: false,
        confidence: 0.92,
        reason: "Same subject with opposite habit types (quit vs build).",
        keep_id: null,
        suggested_display_name: null,
      };
    }

    // 2. Check reduce vs quit/build goal mismatch ("تقليل الشيشة" vs "ترك الشيشة")
    if (newConcept.hasReduceModifier !== existingConcept.hasReduceModifier) {
      return {
        existing_id: existingHabit.id,
        existing_name: existingHabit.name,
        core_subject: existingConcept.coreSubjectDisplay,
        relation: "related",
        is_same_habit: false,
        confidence: 0.86,
        reason: "Same subject with different goal (reduce vs quit/complete).",
        keep_id: null,
        suggested_display_name: null,
      };
    }

    // 3. Check distinguishing qualifiers (place, time, quantity, sub-type)
    if (!areQualifiersEquivalent(newConcept.qualifiers, existingConcept.qualifiers)) {
      return {
        existing_id: existingHabit.id,
        existing_name: existingHabit.name,
        core_subject: existingConcept.coreSubjectDisplay,
        relation: "related",
        is_same_habit: false,
        confidence: 0.84,
        reason: "Same subject but different place, time, or quantity qualifier.",
        keep_id: null,
        suggested_display_name: null,
      };
    }

    // 4. Exact same habit!
    const clearerName = pickClearerDisplayName(
      newConcept.originalName,
      newConcept,
      existingCleanName,
      existingConcept,
      existingCleanName
    );
    const confidence =
      newConcept.normalizedFull === existingConcept.normalizedFull
        ? 0.98
        : newConcept.typeSource === "given" && existingConcept.typeSource === "given"
        ? 0.95
        : 0.92;

    return {
      existing_id: existingHabit.id,
      existing_name: existingHabit.name,
      core_subject: existingConcept.coreSubjectDisplay,
      relation: "same",
      is_same_habit: true,
      confidence,
      reason: "Same core subject and compatible habit type.",
      keep_id: existingHabit.id,
      suggested_display_name: clearerName,
    };
  }

  // Different core subject keys: check subset ("قراءة" vs "قراءة القرآن") or shared family ("الشيشة" vs "التدخين")
  if (isCompoundSubsetOfSingle(newConcept, existingConcept)) {
    return {
      existing_id: existingHabit.id,
      existing_name: existingHabit.name,
      core_subject: existingConcept.coreSubjectDisplay,
      relation: "related",
      is_same_habit: false,
      confidence: 0.8,
      reason: "One habit is a broader or narrower subset of the other.",
      keep_id: null,
      suggested_display_name: null,
    };
  }

  if (
    newConcept.familyKey &&
    existingConcept.familyKey &&
    newConcept.familyKey === existingConcept.familyKey
  ) {
    return {
      existing_id: existingHabit.id,
      existing_name: existingHabit.name,
      core_subject: existingConcept.coreSubjectDisplay,
      relation: "related",
      is_same_habit: false,
      confidence: 0.72,
      reason: "Related habits or different products within the same category.",
      keep_id: null,
      suggested_display_name: null,
    };
  }

  return {
    existing_id: existingHabit.id,
    existing_name: existingHabit.name,
    core_subject: existingConcept.coreSubjectDisplay,
    relation: "different",
    is_same_habit: false,
    confidence: 0.94,
    reason: "Different core habit subjects.",
    keep_id: null,
    suggested_display_name: null,
  };
}

/**
 * Main Habit Duplicate Checker implementing Sections 1–6:
 * Compares a new habit against one or more existing habits and returns structured JSON.
 */
export function checkHabitDuplicates(
  newHabit: DuplicateCheckerNewHabitInput,
  existingHabits: readonly DuplicateCheckerExistingHabitInput[]
): DuplicateCheckResult {
  const newConcept = parseHabitConcept(newHabit.name, newHabit.type);

  const matches: DuplicateCheckerMatch[] = existingHabits.map((existing) => {
    const existingConcept = parseHabitConcept(existing.name, existing.type);
    return compareParsedHabits(newConcept, existingConcept, existing);
  });

  // Sort tie-breakers for "same" matches: if multiple existing habits match the same subject,
  // suggest keeping the one with higher streakDays (or first listed if tied).
  const sameMatches = matches.filter((m) => m.relation === "same");
  if (sameMatches.length > 1) {
    let bestExisting = existingHabits.find((h) => h.id === sameMatches[0].existing_id)!;
    for (const sm of sameMatches.slice(1)) {
      const candidate = existingHabits.find((h) => h.id === sm.existing_id);
      if (candidate) {
        bestExisting = pickHabitToKeep(bestExisting, candidate);
      }
    }
    for (const m of matches) {
      if (m.relation === "same") {
        m.keep_id = bestExisting.id;
      }
    }
  }

  const bestSameMatch = sameMatches.sort((a, b) => b.confidence - a.confidence)[0];
  const bestRelatedMatch = matches
    .filter((m) => m.relation === "related")
    .sort((a, b) => b.confidence - a.confidence)[0];

  let suggestedMessageAr: string | null = null;
  if (bestSameMatch) {
    const cleanMatchName =
      cleanHabitDisplayName(bestSameMatch.existing_name) ||
      bestSameMatch.existing_name.trim();
    suggestedMessageAr = `في عادة بنفس المعنى متسجلة: «${cleanMatchName}». تحب ندمجهم؟`;
  } else if (bestRelatedMatch) {
    const cleanRelatedName =
      cleanHabitDisplayName(bestRelatedMatch.existing_name) ||
      bestRelatedMatch.existing_name.trim();
    suggestedMessageAr = `في عادة قريبة منها: «${cleanRelatedName}». تحب نخليهم عادتين منفصلتين؟`;
  }

  return {
    new_habit: {
      name: newHabit.name,
      core_subject: newConcept.coreSubjectDisplay,
      type_used: newConcept.typeUsed,
      type_source: newConcept.typeSource,
    },
    matches,
    has_duplicate: sameMatches.length > 0,
    suggested_message_ar: suggestedMessageAr,
  };
}

/**
 * App-friendly adapter checking a new habit against active app Habit[] records
 * (evaluating both nameAr and nameEn when they differ).
 */
export function checkAppHabitDuplicate<
  T extends {
    id: string;
    nameAr: string;
    nameEn: string;
    type?: "quit" | "build";
    streakDays?: number;
  }
>(
  newHabit: { name: string; type?: HabitDuplicateTypeInput },
  existingHabits: readonly T[]
): {
  result: DuplicateCheckResult;
  sameHabit: T | null;
  sameMatch: DuplicateCheckerMatch | null;
  relatedHabit: T | null;
  relatedMatch: DuplicateCheckerMatch | null;
  conflictHabit: T | null;
  conflictMatch: DuplicateCheckerMatch | null;
} {
  const flattenedInputs: DuplicateCheckerExistingHabitInput[] = [];
  const itemById = new Map<string, T>();

  for (const h of existingHabits) {
    itemById.set(h.id, h);
    flattenedInputs.push({
      id: h.id,
      name: h.nameAr || h.nameEn,
      type: h.type,
      streakDays: h.streakDays ?? 0,
    });
  }

  const primaryResult = checkHabitDuplicates(newHabit, flattenedInputs);

  // Also check English names if they differ from nameAr and weren't already matched as "same"
  const newConcept = parseHabitConcept(newHabit.name, newHabit.type);
  const upgradedMatches = primaryResult.matches.map((m) => {
    const item = itemById.get(m.existing_id);
    if (!item || !item.nameEn || item.nameEn === item.nameAr) return m;
    const enConcept = parseHabitConcept(item.nameEn, item.type);
    const enMatch = compareParsedHabits(newConcept, enConcept, {
      id: item.id,
      name: item.nameEn,
      type: item.type,
      streakDays: item.streakDays ?? 0,
    });

    const rank: Record<HabitRelation, number> = {
      same: 4,
      conflict: 3,
      related: 2,
      different: 1,
    };
    if (rank[enMatch.relation] > rank[m.relation]) {
      return {
        ...enMatch,
        existing_name: item.nameAr || item.nameEn,
      };
    }
    return m;
  });

  const bestSame =
    upgradedMatches
      .filter((m) => m.relation === "same")
      .sort((a, b) => b.confidence - a.confidence)[0] ?? null;
  const bestRelated =
    upgradedMatches
      .filter((m) => m.relation === "related")
      .sort((a, b) => b.confidence - a.confidence)[0] ?? null;
  const bestConflict =
    upgradedMatches
      .filter((m) => m.relation === "conflict")
      .sort((a, b) => b.confidence - a.confidence)[0] ?? null;

  let suggestedMessageAr: string | null = null;
  if (bestSame) {
    const cleanMatchName =
      cleanHabitDisplayName(bestSame.existing_name) || bestSame.existing_name.trim();
    suggestedMessageAr = `في عادة بنفس المعنى متسجلة: «${cleanMatchName}». تحب ندمجهم؟`;
  } else if (bestRelated) {
    const cleanRelatedName =
      cleanHabitDisplayName(bestRelated.existing_name) ||
      bestRelated.existing_name.trim();
    suggestedMessageAr = `في عادة قريبة منها: «${cleanRelatedName}». تحب نخليهم عادتين منفصلتين؟`;
  }

  return {
    result: {
      new_habit: primaryResult.new_habit,
      matches: upgradedMatches,
      has_duplicate: bestSame !== null,
      suggested_message_ar: suggestedMessageAr,
    },
    sameHabit: bestSame ? itemById.get(bestSame.existing_id) ?? null : null,
    sameMatch: bestSame,
    relatedHabit: bestRelated ? itemById.get(bestRelated.existing_id) ?? null : null,
    relatedMatch: bestRelated,
    conflictHabit: bestConflict ? itemById.get(bestConflict.existing_id) ?? null : null,
    conflictMatch: bestConflict,
  };
}

export interface DetectedAddictionProposal {
  title: string;
  subjectLabel: string;
  type: "quit";
  category: "health" | "productivity" | "mind" | "social";
}

interface ExtraComplaintViceSpec {
  key: string;
  displayAr: string;
  displayEn: string;
  category: "health" | "productivity" | "mind" | "social";
  aliases: readonly string[];
}

export const EXTRA_COMPLAINT_VICE_SPECS: readonly ExtraComplaintViceSpec[] = [
  {
    key: "coffee",
    displayAr: "القهوة",
    displayEn: "Coffee",
    category: "health",
    aliases: ["قهوه", "نسكافيه", "اسبريسو", "coffee", "espresso", "ahwa"],
  },
  {
    key: "energy_drinks",
    displayAr: "مشروبات الطاقة",
    displayEn: "Energy Drinks",
    category: "health",
    aliases: [
      "مشروبات طاقه",
      "مشروب طاقه",
      "ريدبول",
      "ريد بول",
      "مونستر",
      "energy drinks",
      "energy drink",
      "redbull",
      "red bull",
    ],
  },
  {
    key: "gaming",
    displayAr: "الألعاب الإلكترونية",
    displayEn: "Video Games",
    category: "productivity",
    aliases: [
      "العاب",
      "العاب فيديو",
      "العاب الكترونيه",
      "جيمنج",
      "جيمز",
      "بلايستيشن",
      "ببجي",
      "فيديو جيمز",
      "gaming",
      "video games",
      "games",
      "playstation",
      "pubg",
    ],
  },
  {
    key: "short_videos",
    displayAr: "الفيديوهات القصيرة",
    displayEn: "Short Videos",
    category: "mind",
    aliases: [
      "فيديوهات قصيره",
      "ريلز",
      "شورتس",
      "يوتيوب",
      "reels",
      "shorts",
      "youtube",
    ],
  },
  {
    key: "shopping",
    displayAr: "التسوق الزائد",
    displayEn: "Impulse Shopping",
    category: "mind",
    aliases: ["تسوق", "شوبينج", "اونلاين شوبينج", "shopping", "impulse shopping"],
  },
];

const SUBJECT_CATEGORY_BY_KEY: Readonly<
  Record<string, "health" | "productivity" | "mind" | "social">
> = {
  shisha: "health",
  smoking: "health",
  vape: "health",
  caffeine: "health",
  sugar: "health",
  sweets: "health",
  soda: "health",
  fast_food: "health",
  alcohol: "health",
  drugs: "health",
  cannabis: "health",
  staying_up_late: "health",
  early_sleep: "health",
  sleep: "health",
  water: "health",
  exercise: "health",
  walking: "health",
  running: "health",
  nail_biting: "health",
  social_media: "social",
  tiktok: "social",
  instagram: "social",
  facebook: "social",
  phone_screen: "productivity",
  gaming: "productivity",
  mobile_games: "productivity",
  movies_streaming: "productivity",
  organizing: "productivity",
  studying: "productivity",
  procrastination: "productivity",
  pornography: "mind",
  gambling: "mind",
  reading: "mind",
  quran: "mind",
  meditation: "mind",
  prayer: "mind",
  dhikr: "mind",
  journaling: "mind",
  swearing: "social",
};

export const SUBJECT_DISPLAY_EN_BY_KEY: Readonly<Record<string, string>> = {
  shisha: "Shisha",
  smoking: "Smoking",
  vape: "Vaping",
  water: "Water",
  tea: "Tea",
  coffee: "Coffee",
  caffeine: "Caffeine",
  sugar: "Sugar",
  sweets: "Sweets",
  soda: "Soda",
  fast_food: "Fast Food",
  alcohol: "Alcohol",
  drugs: "Drugs",
  cannabis: "Cannabis",
  staying_up_late: "Staying Up Late",
  early_sleep: "Early Sleep",
  sleep: "Sleep",
  reading: "Reading",
  quran: "Quran",
  exercise: "Exercise",
  walking: "Walking",
  running: "Running",
  meditation: "Meditation",
  prayer: "Prayer",
  dhikr: "Dhikr",
  journaling: "Journaling",
  studying: "Studying",
  organizing: "Organizing",
  nail_biting: "Nail Biting",
  social_media: "Social Media",
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
  phone_screen: "Phone Screen Time",
  procrastination: "Procrastination",
  pornography: "Pornography",
  gambling: "Gambling",
  swearing: "Swearing",
  energy_drinks: "Energy Drinks",
  gaming: "Video Games",
  mobile_games: "Mobile Games",
  movies_streaming: "Movies & Netflix",
  short_videos: "Short Videos",
  shopping: "Impulse Shopping",
};

const BILINGUAL_SUBJECT_BY_KEY = new Map<
  string,
  { displayAr: string; displayEn: string }
>();

for (const spec of CANONICAL_SUBJECTS) {
  BILINGUAL_SUBJECT_BY_KEY.set(spec.key, {
    displayAr: spec.displayAr,
    displayEn: SUBJECT_DISPLAY_EN_BY_KEY[spec.key] ?? spec.displayAr,
  });
}

for (const spec of EXTRA_COMPLAINT_VICE_SPECS) {
  if (!BILINGUAL_SUBJECT_BY_KEY.has(spec.key)) {
    BILINGUAL_SUBJECT_BY_KEY.set(spec.key, {
      displayAr: spec.displayAr,
      displayEn: spec.displayEn,
    });
  }
}

const KNOWN_PROPER_NOUN_BRANDS = new Set<string>([
  "tiktok",
  "tik tok",
  "instagram",
  "facebook",
  "youtube",
  "netflix",
  "spotify",
  "whatsapp",
  "snapchat",
  "discord",
  "notion",
  "duolingo",
  "chatgpt",
  "reddit",
  "telegram",
  "twitter",
  "linkedin",
  "steam",
  "playstation",
  "xbox",
  "pubg",
  "fortnite",
  "valorant",
  "strava",
  "fitbit",
  "zoom",
  "slack",
  "github",
]);

const LATIN_CHAR_REGEX = /[a-zA-Z]/;

/**
 * Detects standalone proper nouns / brand names (e.g. "TikTok", "Netflix", "YouTube", "Duolingo")
 * that should stay intact without machine translation.
 */
export function isProperNounHabitName(rawName: string): boolean {
  const cleaned = cleanHabitDisplayName(rawName) || rawName.trim();
  if (!cleaned || ARABIC_CHAR_REGEX.test(cleaned)) return false;

  const lower = cleaned.toLowerCase().replace(/\s+/g, " ").trim();
  if (KNOWN_PROPER_NOUN_BRANDS.has(lower)) return true;

  // Check single or two-word branded CamelCase token (e.g. "TikTok", "ChatGPT", "YouTube", "iPhone")
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 1 && words.length <= 2) {
    const isCamelOrMixedBrand = words.every(
      (w) =>
        /^(?:[A-Z][a-z]+[A-Z][A-Za-z0-9]*|[a-z][A-Z][A-Za-z0-9]*|[A-Z]{2,}[A-Za-z0-9]*)$/.test(
          w
        )
    );
    if (isCamelOrMixedBrand) {
      const parsed = parseHabitConcept(cleaned);
      if (
        !parsed.hasExplicitQuitWrapper &&
        !parsed.hasReduceModifier &&
        !parsed.hasExplicitBuildWrapper
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Returns true if the bilingual pair has an unexpected script mismatch:
 * - nameEn contains Arabic characters (unless it's a proper noun), or
 * - nameAr contains only Latin letters with no Arabic characters (unless it's a proper noun).
 */
export function hasWrongScriptBilingualFields(
  nameAr: string,
  nameEn: string
): boolean {
  const ar = (nameAr ?? "").trim();
  const en = (nameEn ?? "").trim();
  if (en && ARABIC_CHAR_REGEX.test(en) && !isProperNounHabitName(en)) {
    return true;
  }
  if (
    ar &&
    LATIN_CHAR_REGEX.test(ar) &&
    !ARABIC_CHAR_REGEX.test(ar) &&
    !isProperNounHabitName(ar)
  ) {
    return true;
  }
  return false;
}

export function doesHabitNeedBilingualTranslation(habit: {
  nameAr: string;
  nameEn: string;
  translationPending?: boolean;
}): boolean {
  const ar = (habit.nameAr ?? "").trim();
  const en = (habit.nameEn ?? "").trim();
  if (!ar && !en) return false;

  if (ar && ar === en) {
    if (isProperNounHabitName(ar)) return false;
    const hasAr = ARABIC_CHAR_REGEX.test(ar);
    const hasEn = LATIN_CHAR_REGEX.test(ar);
    if (hasAr && hasEn) return false;
    return hasAr || hasEn;
  }

  if (hasWrongScriptBilingualFields(ar, en)) {
    return true;
  }

  return Boolean(habit.translationPending && (!ar || !en));
}

export function doesTaskNeedBilingualTranslation(task: {
  titleAr: string;
  titleEn: string;
  translationPending?: boolean;
}): boolean {
  return doesHabitNeedBilingualTranslation({
    nameAr: task.titleAr,
    nameEn: task.titleEn,
    translationPending: task.translationPending,
  });
}

export interface HabitNameTranslationPair {
  nameAr: string;
  nameEn: string;
  isProperNoun?: boolean;
}

const CLIENT_TRANSLATION_STORAGE_KEY = "ma3ak_habit_name_translations_v1";
const CLIENT_TRANSLATION_CACHE = new Map<string, HabitNameTranslationPair>();
const IN_FLIGHT_TRANSLATION_CACHE = new Map<
  string,
  Promise<HabitNameTranslationPair | null>
>();
let clientStorageLoaded = false;

function buildHabitTranslationCacheKey(rawText: string): string {
  const cleaned = cleanHabitDisplayName(rawText) || rawText.trim();
  const norm = normalizeHabitPhrase(cleaned);
  return norm || cleaned.toLowerCase().replace(/\s+/g, " ");
}

function hydrateClientTranslationCacheFromStorage(): void {
  if (clientStorageLoaded) return;
  clientStorageLoaded = true;
  try {
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(accountScopedKey(CLIENT_TRANSLATION_STORAGE_KEY));
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, HabitNameTranslationPair>;
    if (parsed && typeof parsed === "object") {
      for (const [key, val] of Object.entries(parsed)) {
        if (
          val &&
          typeof val.nameAr === "string" &&
          typeof val.nameEn === "string" &&
          val.nameAr.trim() &&
          val.nameEn.trim()
        ) {
          CLIENT_TRANSLATION_CACHE.set(key, val);
        }
      }
    }
  } catch {
    // Ignore storage access or parse errors
  }
}

function persistClientTranslationCacheToStorage(): void {
  try {
    if (typeof localStorage === "undefined") return;
    const entries = Array.from(CLIENT_TRANSLATION_CACHE.entries()).slice(-300);
    localStorage.setItem(
      accountScopedKey(CLIENT_TRANSLATION_STORAGE_KEY),
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function getCachedHabitNameTranslation(
  rawText: string
): HabitNameTranslationPair | null {
  hydrateClientTranslationCacheFromStorage();
  const key = buildHabitTranslationCacheKey(rawText);
  if (!key) return null;
  return CLIENT_TRANSLATION_CACHE.get(key) ?? null;
}

export function saveCachedHabitNameTranslation(
  rawText: string,
  pair: HabitNameTranslationPair
): void {
  hydrateClientTranslationCacheFromStorage();
  const key = buildHabitTranslationCacheKey(rawText);
  if (!key) return;
  CLIENT_TRANSLATION_CACHE.set(key, pair);
  // Also index by both translated strings if non-empty so subsequent reverse lookups hit cache
  const arKey = buildHabitTranslationCacheKey(pair.nameAr);
  const enKey = buildHabitTranslationCacheKey(pair.nameEn);
  if (arKey && !CLIENT_TRANSLATION_CACHE.has(arKey)) {
    CLIENT_TRANSLATION_CACHE.set(arKey, pair);
  }
  if (enKey && !CLIENT_TRANSLATION_CACHE.has(enKey)) {
    CLIENT_TRANSLATION_CACHE.set(enKey, pair);
  }
  persistClientTranslationCacheToStorage();
}

export function clearHabitNameTranslationCache(): void {
  CLIENT_TRANSLATION_CACHE.clear();
  IN_FLIGHT_TRANSLATION_CACHE.clear();
  clientStorageLoaded = false;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(accountScopedKey(CLIENT_TRANSLATION_STORAGE_KEY));
    }
  } catch {
    // Ignore storage errors
  }
}

export interface ResolvedHabitBilingualNames {
  nameAr: string;
  nameEn: string;
  matchedCanonical: boolean;
  translationPending?: boolean;
  isProperNoun?: boolean;
  fromCache?: boolean;
}

export interface ResolveHabitBilingualOptions {
  type?: HabitDuplicateTypeInput;
  existing?: {
    nameAr: string;
    nameEn: string;
  };
  kind?: "habit" | "task";
  fetchFn?: typeof fetch;
  endpointUrl?: string;
}

function isCanonicalSubjectKey(key: string): boolean {
  return (
    key === "reading quran" ||
    BILINGUAL_SUBJECT_BY_KEY.has(key) ||
    COMPLAINT_VICE_LOOKUP.has(key)
  );
}

function formatArabicQuitWrapperTitle(
  normalizedInput: string,
  displayAr: string
): string {
  if (normalizedInput.startsWith("ابتعاد عن ")) {
    return `الابتعاد عن ${displayAr}`;
  }
  if (normalizedInput.startsWith("امتناع عن ")) {
    return `الامتناع عن ${displayAr}`;
  }
  if (normalizedInput.startsWith("توقف عن ")) {
    return `التوقف عن ${displayAr}`;
  }
  if (normalizedInput.startsWith("تجنب ")) {
    return `تجنب ${displayAr}`;
  }
  if (normalizedInput.startsWith("ترك ")) {
    return `ترك ${displayAr}`;
  }
  if (normalizedInput.startsWith("وقف ") || normalizedInput.startsWith("اوقف ")) {
    return `وقف ${displayAr}`;
  }
  return `الإقلاع عن ${displayAr}`;
}

function formatArabicReduceWrapperTitle(
  normalizedInput: string,
  displayAr: string
): string {
  if (normalizedInput.startsWith("تخفيف من ")) {
    return `تخفيف من ${displayAr}`;
  }
  if (normalizedInput.startsWith("تخفيف ")) {
    return `تخفيف ${displayAr}`;
  }
  if (normalizedInput.startsWith("حد من ")) {
    return `الحد من ${displayAr}`;
  }
  return `تقليل ${displayAr}`;
}

/**
 * Synchronous fast path for bilingual habit naming:
 * 1) Standalone proper nouns (e.g. "TikTok") stay intact without translation.
 * 2) Canonical subject dictionary lookup (offline-first).
 * 3) Local in-memory / localStorage translation cache.
 * 4) Otherwise returns original cleaned name with translationPending: true.
 */
export function resolveHabitBilingualNamesSync(
  rawName: string,
  typeHintOrOpts?: HabitDuplicateTypeInput | ResolveHabitBilingualOptions
): ResolvedHabitBilingualNames {
  const cleaned = cleanHabitDisplayName(rawName) || rawName.trim();
  if (!cleaned) {
    return {
      nameAr: "",
      nameEn: "",
      matchedCanonical: false,
      translationPending: false,
    };
  }

  const opts: ResolveHabitBilingualOptions =
    typeof typeHintOrOpts === "object" && typeHintOrOpts !== null
      ? typeHintOrOpts
      : { type: typeHintOrOpts };

  if (isProperNounHabitName(cleaned)) {
    return {
      nameAr: cleaned,
      nameEn: cleaned,
      matchedCanonical: false,
      isProperNoun: true,
      translationPending: false,
    };
  }

  const parsed = parseHabitConcept(cleaned, opts.type);
  let matchedPair: { displayAr: string; displayEn: string } | undefined;

  if (parsed.qualifiers.length === 0) {
    if (parsed.coreSubjectKey === "reading quran") {
      matchedPair = { displayAr: "قراءة القرآن", displayEn: "Reading Quran" };
    } else {
      matchedPair = BILINGUAL_SUBJECT_BY_KEY.get(parsed.coreSubjectKey);
      if (!matchedPair && parsed.coreSubjectKey) {
        const extra = COMPLAINT_VICE_LOOKUP.get(parsed.coreSubjectKey);
        if (extra) {
          matchedPair = {
            displayAr: extra.displayAr,
            displayEn: extra.displayEn,
          };
        }
      }
    }
  }

  if (matchedPair) {
    const normalizedInput = normalizeHabitPhrase(cleaned);
    if (parsed.hasReduceModifier) {
      return {
        nameAr: formatArabicReduceWrapperTitle(
          normalizedInput,
          matchedPair.displayAr
        ),
        nameEn: `Reduce ${matchedPair.displayEn}`,
        matchedCanonical: true,
        translationPending: false,
      };
    }
    if (parsed.hasExplicitQuitWrapper) {
      return {
        nameAr: formatArabicQuitWrapperTitle(
          normalizedInput,
          matchedPair.displayAr
        ),
        nameEn: `Quit ${matchedPair.displayEn}`,
        matchedCanonical: true,
        translationPending: false,
      };
    }
    return {
      nameAr: matchedPair.displayAr,
      nameEn: matchedPair.displayEn,
      matchedCanonical: true,
      translationPending: false,
    };
  }

  const cached = getCachedHabitNameTranslation(cleaned);
  if (cached) {
    return {
      nameAr: cached.nameAr,
      nameEn: cached.nameEn,
      matchedCanonical: false,
      isProperNoun: cached.isProperNoun,
      fromCache: true,
      translationPending: false,
    };
  }

  const hasAr = ARABIC_CHAR_REGEX.test(cleaned);
  const hasEn = LATIN_CHAR_REGEX.test(cleaned);
  const needsTranslation = (hasAr && !hasEn) || (hasEn && !hasAr);

  return {
    nameAr: cleaned,
    nameEn: cleaned,
    matchedCanonical: false,
    translationPending: needsTranslation,
  };
}

function isValidTranslatedPairResponse(
  raw: unknown
): raw is { nameAr: string; nameEn: string; isProperNoun?: boolean; fallback?: boolean } {
  if (!raw || typeof raw !== "object") return false;
  const obj = raw as Record<string, unknown>;
  if (obj.fallback === true) return false;
  if (typeof obj.nameAr !== "string" || typeof obj.nameEn !== "string") return false;

  const ar = obj.nameAr.trim();
  const en = obj.nameEn.trim();
  if (!ar || !en || ar.length > 100 || en.length > 100) return false;

  if (obj.isProperNoun === true || isProperNounHabitName(en) || isProperNounHabitName(ar)) {
    return true;
  }

  return ARABIC_CHAR_REGEX.test(ar) && LATIN_CHAR_REGEX.test(en);
}

/**
 * Calls POST /api/habits/translate-name directly (bypassing the canonical dictionary)
 * with in-flight deduplication and client cache persistence.
 */
export async function requestHabitNameTranslationFromEndpoint(
  rawName: string,
  opts: ResolveHabitBilingualOptions = {}
): Promise<ResolvedHabitBilingualNames> {
  const cleaned = cleanHabitDisplayName(rawName) || rawName.trim();
  if (!cleaned) {
    return {
      nameAr: "",
      nameEn: "",
      matchedCanonical: false,
      translationPending: false,
    };
  }

  if (isProperNounHabitName(cleaned)) {
    return {
      nameAr: cleaned,
      nameEn: cleaned,
      matchedCanonical: false,
      isProperNoun: true,
      translationPending: false,
    };
  }

  const cached = getCachedHabitNameTranslation(cleaned);
  if (cached) {
    return {
      nameAr: cached.nameAr,
      nameEn: cached.nameEn,
      matchedCanonical: false,
      isProperNoun: cached.isProperNoun,
      fromCache: true,
      translationPending: false,
    };
  }

  const hasAr = ARABIC_CHAR_REGEX.test(cleaned);
  const hasEn = LATIN_CHAR_REGEX.test(cleaned);
  if (hasAr && hasEn) {
    return {
      nameAr: cleaned,
      nameEn: cleaned,
      matchedCanonical: false,
      translationPending: false,
    };
  }

  const cacheKey = `${opts.kind ?? "habit"}:${buildHabitTranslationCacheKey(cleaned)}`;
  const existingFlight = IN_FLIGHT_TRANSLATION_CACHE.get(cacheKey);
  if (existingFlight) {
    const flightResult = await existingFlight;
    if (flightResult) {
      return {
        nameAr: flightResult.nameAr,
        nameEn: flightResult.nameEn,
        matchedCanonical: false,
        isProperNoun: flightResult.isProperNoun,
        fromCache: true,
        translationPending: false,
      };
    }
    return {
      nameAr: cleaned,
      nameEn: cleaned,
      matchedCanonical: false,
      translationPending: true,
    };
  }

  const fetchImpl = opts.fetchFn ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    return {
      nameAr: cleaned,
      nameEn: cleaned,
      matchedCanonical: false,
      translationPending: true,
    };
  }

  const from: "ar" | "en" = hasAr ? "ar" : "en";
  const endpoint = opts.endpointUrl ?? "/api/habits/translate-name";

  const flightPromise = (async (): Promise<HabitNameTranslationPair | null> => {
    try {
      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller
        ? setTimeout(() => controller.abort(), 8000)
        : null;
      try {
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: cleaned,
            from,
            kind: opts.kind ?? "habit",
          }),
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (!res.ok) return null;
        const data: unknown = await res.json();
        if (!isValidTranslatedPairResponse(data)) return null;
        const pair: HabitNameTranslationPair = {
          nameAr: data.nameAr.trim(),
          nameEn: data.nameEn.trim(),
          ...(data.isProperNoun ? { isProperNoun: true } : {}),
        };
        saveCachedHabitNameTranslation(cleaned, pair);
        return pair;
      } finally {
        if (timer !== null) clearTimeout(timer);
      }
    } catch {
      return null;
    } finally {
      IN_FLIGHT_TRANSLATION_CACHE.delete(cacheKey);
    }
  })();

  IN_FLIGHT_TRANSLATION_CACHE.set(cacheKey, flightPromise);
  const translated = await flightPromise;

  if (translated) {
    return {
      nameAr: translated.nameAr,
      nameEn: translated.nameEn,
      matchedCanonical: false,
      isProperNoun: translated.isProperNoun,
      translationPending: false,
    };
  }

  return {
    nameAr: cleaned,
    nameEn: cleaned,
    matchedCanonical: false,
    translationPending: true,
  };
}

/**
 * Single source of truth for bilingual habit naming:
 * (a) Check internal canonical dictionary & local cache synchronously.
 * (b) If missing, call POST /api/habits/translate-name.
 * (c) On failure, safely return original text in both fields with translationPending: true.
 */
export async function resolveHabitBilingualNames(
  rawName: string,
  typeHintOrOpts?: HabitDuplicateTypeInput | ResolveHabitBilingualOptions
): Promise<ResolvedHabitBilingualNames> {
  const syncResult = resolveHabitBilingualNamesSync(rawName, typeHintOrOpts);
  if (
    !syncResult.translationPending ||
    syncResult.matchedCanonical ||
    syncResult.isProperNoun ||
    syncResult.fromCache
  ) {
    return syncResult;
  }

  const opts: ResolveHabitBilingualOptions =
    typeof typeHintOrOpts === "object" && typeHintOrOpts !== null
      ? typeHintOrOpts
      : { type: typeHintOrOpts };

  return requestHabitNameTranslationFromEndpoint(rawName, opts);
}

/**
 * Retries resolveHabitBilingualNames with exponential backoff up to maxRetries
 * when the endpoint is temporarily unreachable.
 */
export async function resolveHabitBilingualNamesWithRetry(
  rawName: string,
  opts: ResolveHabitBilingualOptions & {
    maxRetries?: number;
    retryDelaysMs?: readonly number[];
  } = {}
): Promise<ResolvedHabitBilingualNames> {
  const maxRetries = opts.maxRetries ?? 3;
  const delays = opts.retryDelaysMs ?? [1500, 4000, 10000];

  let latest = await resolveHabitBilingualNames(rawName, opts);
  for (let attempt = 0; attempt < maxRetries && latest.translationPending; attempt++) {
    const waitMs = delays[Math.min(attempt, delays.length - 1)] ?? 1500;
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    latest = await resolveHabitBilingualNames(rawName, opts);
  }
  return latest;
}

export interface MergeHabitBilingualResult<
  T extends {
    id: string;
    nameAr: string;
    nameEn: string;
    type?: "quit" | "build";
    translationPending?: boolean;
  }
> {
  habit: T;
  resolved: ResolvedHabitBilingualNames;
  cleanedInput: string;
}

/**
 * Pure synchronous merge helper used when merging a duplicate habit with a new/suggested
 * display name. Always updates both nameAr and nameEn synchronously in sync (from dictionary,
 * proper-noun check, or cache, or setting translationPending: true for background fetch)
 * while keeping all stats, check-ins, and habit identifiers untouched.
 */
export function mergeHabitWithBilingualNames<
  T extends {
    id: string;
    nameAr: string;
    nameEn: string;
    type?: "quit" | "build";
    translationPending?: boolean;
  }
>(habit: T, suggestedDisplayName: string): MergeHabitBilingualResult<T> | null {
  const cleaned =
    cleanHabitDisplayName(suggestedDisplayName) || suggestedDisplayName.trim();
  if (!cleaned) return null;

  const resolved = resolveHabitBilingualNamesSync(cleaned, {
    type: habit.type,
    existing: {
      nameAr: habit.nameAr,
      nameEn: habit.nameEn,
    },
  });

  const nextNameAr = resolved.nameAr || cleaned;
  const nextNameEn = resolved.nameEn || cleaned;

  return {
    habit: {
      ...habit,
      nameAr: nextNameAr,
      nameEn: nextNameEn,
      translationPending: Boolean(resolved.translationPending),
    },
    resolved,
    cleanedInput: cleaned,
  };
}

export interface ReconcileHabitNamesResult<
  T extends {
    nameAr: string;
    nameEn: string;
    type?: "quit" | "build";
    translationPending?: boolean;
  }
> {
  habit: T;
  changed: boolean;
  needsAsyncTranslation: boolean;
  sourceTitle?: string;
}

/**
 * Reconciles legacy single-language habits (nameAr === nameEn), wrong-script fields
 * (Arabic inside nameEn or Latin-only inside nameAr for non-proper-nouns),
 * translationPending habits, and contradictory previously-merged habits
 * while leaving already-consistent bilingual habits untouched.
 */
export function reconcileInconsistentHabitNames<
  T extends {
    nameAr: string;
    nameEn: string;
    type?: "quit" | "build";
    translationPending?: boolean;
  }
>(habit: T): ReconcileHabitNamesResult<T> {
  const nameAr = (habit.nameAr ?? "").trim();
  const nameEn = (habit.nameEn ?? "").trim();

  if (!nameAr && !nameEn) {
    return { habit, changed: false, needsAsyncTranslation: false };
  }

  if (!nameAr || !nameEn || nameAr === nameEn) {
    const single = nameAr || nameEn;
    if (isProperNounHabitName(single)) {
      const nextHabit =
        habit.translationPending || !nameAr || !nameEn
          ? {
              ...habit,
              nameAr: single,
              nameEn: single,
              translationPending: false,
            }
          : habit;
      return {
        habit: nextHabit,
        changed: nextHabit !== habit,
        needsAsyncTranslation: false,
      };
    }

    const resolved = resolveHabitBilingualNamesSync(single, { type: habit.type });
    if (
      resolved.matchedCanonical ||
      resolved.fromCache ||
      resolved.nameAr !== resolved.nameEn
    ) {
      const nextNameAr = resolved.nameAr || single;
      const nextNameEn = resolved.nameEn || single;
      return {
        habit: {
          ...habit,
          nameAr: nextNameAr,
          nameEn: nextNameEn,
          translationPending: false,
        },
        changed:
          nextNameAr !== habit.nameAr ||
          nextNameEn !== habit.nameEn ||
          Boolean(habit.translationPending),
        needsAsyncTranslation: false,
      };
    }

    const needsPending = Boolean(resolved.translationPending);
    const nextHabit =
      !nameAr || !nameEn || Boolean(habit.translationPending) !== needsPending
        ? {
            ...habit,
            nameAr: single,
            nameEn: single,
            translationPending: needsPending,
          }
        : habit;
    return {
      habit: nextHabit,
      changed: nextHabit !== habit,
      needsAsyncTranslation: needsPending,
      sourceTitle: needsPending ? single : undefined,
    };
  }

  if (hasWrongScriptBilingualFields(nameAr, nameEn)) {
    const reference =
      ARABIC_CHAR_REGEX.test(nameAr) && !LATIN_CHAR_REGEX.test(nameAr)
        ? nameAr
        : LATIN_CHAR_REGEX.test(nameEn) && !ARABIC_CHAR_REGEX.test(nameEn)
        ? nameEn
        : nameAr;
    const resolved = resolveHabitBilingualNamesSync(reference, {
      type: habit.type,
      existing: { nameAr, nameEn },
    });
    if (resolved.matchedCanonical || resolved.fromCache) {
      const nextNameAr = resolved.nameAr || reference;
      const nextNameEn = resolved.nameEn || reference;
      return {
        habit: {
          ...habit,
          nameAr: nextNameAr,
          nameEn: nextNameEn,
          translationPending: false,
        },
        changed: true,
        needsAsyncTranslation: false,
      };
    }
    const nextHabit = {
      ...habit,
      translationPending: true,
    };
    return {
      habit: nextHabit,
      changed: !habit.translationPending,
      needsAsyncTranslation: true,
      sourceTitle: reference,
    };
  }

  const arParsed = parseHabitConcept(nameAr, habit.type);
  const enParsed = parseHabitConcept(nameEn, habit.type);

  const wrapperMismatch =
    arParsed.hasExplicitQuitWrapper !== enParsed.hasExplicitQuitWrapper ||
    arParsed.hasReduceModifier !== enParsed.hasReduceModifier;

  const sameCoreSubject = arParsed.coreSubjectKey === enParsed.coreSubjectKey;
  const arIsCanonical = isCanonicalSubjectKey(arParsed.coreSubjectKey);
  const enIsCanonical = isCanonicalSubjectKey(enParsed.coreSubjectKey);

  const coreSubjectConflict =
    !sameCoreSubject &&
    ((arIsCanonical && enIsCanonical) ||
      (arIsCanonical &&
        arParsed.qualifiers.length === 0 &&
        enParsed.familyKey !== arParsed.familyKey) ||
      (enIsCanonical &&
        enParsed.qualifiers.length === 0 &&
        arParsed.familyKey !== enParsed.familyKey));

  if (!wrapperMismatch && !coreSubjectConflict) {
    if (habit.translationPending) {
      return {
        habit: { ...habit, translationPending: false },
        changed: true,
        needsAsyncTranslation: false,
      };
    }
    return { habit, changed: false, needsAsyncTranslation: false };
  }

  let referenceTitle = nameAr;
  if (wrapperMismatch) {
    const arHasWrapper =
      arParsed.hasExplicitQuitWrapper || arParsed.hasReduceModifier;
    const enHasWrapper =
      enParsed.hasExplicitQuitWrapper || enParsed.hasReduceModifier;
    if (enHasWrapper && !arHasWrapper) {
      referenceTitle = nameEn;
    } else {
      referenceTitle = nameAr;
    }
  } else if (enIsCanonical && !arIsCanonical) {
    referenceTitle = nameEn;
  }

  const resolved = resolveHabitBilingualNamesSync(referenceTitle, {
    type: habit.type,
    existing: { nameAr, nameEn },
  });

  const nextNameAr = resolved.nameAr || referenceTitle;
  const nextNameEn = resolved.nameEn || referenceTitle;
  const needsAsync = !resolved.matchedCanonical && !resolved.fromCache && nextNameAr === nextNameEn;
  const changed =
    nextNameAr !== habit.nameAr ||
    nextNameEn !== habit.nameEn ||
    Boolean(habit.translationPending) !== needsAsync;

  return {
    habit: changed
      ? {
          ...habit,
          nameAr: nextNameAr,
          nameEn: nextNameEn,
          translationPending: needsAsync,
        }
      : habit,
    changed,
    needsAsyncTranslation: needsAsync,
    sourceTitle: needsAsync ? referenceTitle : undefined,
  };
}

const COMPLAINT_SIGNAL_AR_REGEX =
  /(?:^|[\s،,.!؟])(?:مدمن(?:ة)?(?:\s+على)?|إدمان|ادمان|أعاني\s+من|اعاني\s+من|بعاني\s+من|تعبان(?:ة)?\s+من|تعبت\s+من|زهقت\s+من|مخنوق(?:ة)?\s+من|غصب\s+عني|بتغلبني|متعلق(?:ة)?\s+ب|مبتل[ىي](?:ة)?\s+ب|مش\s+(?:قادر|قادرة|عارف|عارفة)\s+(?:أبطل|ابطل|أوقف|اوقف|أسيب|اسيب|أبعد|ابعد)|مبقتش\s+(?:قادر|قادرة)\s+(?:أوقف|اوقف|أبطل|ابطل)|عايز(?:ة)?\s+(?:أبطل|ابطل|أوقف|اوقف)|نفسي\s+(?:أبطل|ابطل|أوقف|اوقف)|محتاج(?:ة)?\s+(?:أبطل|ابطل|أوقف|اوقف)|عندي\s+مشكلة\s+(?:مع|في)|عندي\s+مشكله\s+(?:مع|في)|مشكلتي\s+(?:مع|في)|بضيع\s+وقتي\s+(?:على|في))/i;

const COMPLAINT_SIGNAL_EN_REGEX =
  /\b(?:addicted\s+to|addiction\s+to|my\s+addiction|struggling\s+with|can'?t\s+stop|cannot\s+stop|can'?t\s+quit|cannot\s+quit|hooked\s+on|obsessed\s+with|suffering\s+from|problem\s+with|relapsing\s+on|want\s+to\s+quit|trying\s+to\s+quit|hard\s+to\s+quit)\b/i;

const EXPLICIT_HABIT_ADD_COMMAND_REGEX =
  /(?:(?:^|\s)(?:أضف|اضف|ضيف|ضيفلي|اعمل|اعملي|أنشئ|انشئ|حط|سجل|سجّل)\s+(?:لي\s+)?(?:العادة|عادة)\b|\b(?:add|create|make|start\s+tracking)\s+(?:a\s+|new\s+)?habit\b)/i;

const COMPLAINT_VICE_LOOKUP = new Map<
  string,
  {
    key: string;
    displayAr: string;
    displayEn: string;
    category: "health" | "productivity" | "mind" | "social";
  }
>();

for (const spec of CANONICAL_SUBJECTS) {
  if (!spec.isVice) continue;
  const entry = {
    key: spec.key,
    displayAr: spec.displayAr,
    displayEn: SUBJECT_DISPLAY_EN_BY_KEY[spec.key] ?? spec.displayAr,
    category: SUBJECT_CATEGORY_BY_KEY[spec.key] ?? "health",
  };
  for (const rawAlias of spec.aliases) {
    const norm = normalizeHabitPhrase(rawAlias);
    if (!norm) continue;
    COMPLAINT_VICE_LOOKUP.set(norm, entry);
    if (!ARABIC_CHAR_REGEX.test(norm)) {
      const phonetic = toFrancoPhoneticKey(norm);
      if (phonetic && !COMPLAINT_VICE_LOOKUP.has(phonetic)) {
        COMPLAINT_VICE_LOOKUP.set(phonetic, entry);
      }
    }
  }
}

for (const spec of EXTRA_COMPLAINT_VICE_SPECS) {
  const entry = {
    key: spec.key,
    displayAr: spec.displayAr,
    displayEn: spec.displayEn,
    category: spec.category,
  };
  for (const rawAlias of spec.aliases) {
    const norm = normalizeHabitPhrase(rawAlias);
    if (!norm) continue;
    COMPLAINT_VICE_LOOKUP.set(norm, entry);
    if (!ARABIC_CHAR_REGEX.test(norm)) {
      const phonetic = toFrancoPhoneticKey(norm);
      if (phonetic && !COMPLAINT_VICE_LOOKUP.has(phonetic)) {
        COMPLAINT_VICE_LOOKUP.set(phonetic, entry);
      }
    }
  }
}

export function hasAddictionComplaintSignal(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (EXPLICIT_HABIT_ADD_COMMAND_REGEX.test(trimmed)) return false;
  return (
    COMPLAINT_SIGNAL_AR_REGEX.test(trimmed) ||
    COMPLAINT_SIGNAL_EN_REGEX.test(trimmed)
  );
}

function extractCustomAddictionSubject(rawText: string): string | null {
  const arMatch = rawText.match(
    /(?:إدمان|ادمان|مدمن(?:ة)?(?:\s+على)?|أعاني\s+من|بعاني\s+من|تعبان(?:ة)?\s+من|تعبت\s+من|مش\s+(?:قادر|قادرة|عارف|عارفة)\s+(?:أبطل|ابطل|أوقف|اوقف)|عايز(?:ة)?\s+(?:أبطل|ابطل|أوقف|اوقف)|نفسي\s+(?:أبطل|ابطل|أوقف|اوقف)|عندي\s+مشكلة\s+(?:مع|في)|عندي\s+مشكله\s+(?:مع|في)|مشكلتي\s+(?:مع|في))\s+([^\n.،,؛!؟]{2,45})/i
  );
  if (arMatch?.[1]) {
    let chunk = arMatch[1]
      .replace(
        /^(?:عادة|ادمان|إدمان|شرب|أكل|اكل|استخدام|تصفح|لعب|موضوع|مشكلة|مشكله)\s+/i,
        ""
      )
      .split(
        /\s+(?:و|ومش|عشان|لأن|لان|بس|كل\s+يوم|جدا|جداً|كتير|كثير|بقالي|من\s+فترة|بشكل)\b/i
      )[0]
      ?.trim();
    chunk = cleanHabitDisplayName(chunk ?? "");
    const wordCount = chunk.split(/\s+/).filter(Boolean).length;
    if (chunk.length >= 2 && wordCount >= 1 && wordCount <= 3) {
      return chunk;
    }
  }

  const enMatch = rawText.match(
    /(?:addicted\s+to|addiction\s+to|struggling\s+with|can'?t\s+stop|cannot\s+stop|can'?t\s+quit|cannot\s+quit|hooked\s+on|want\s+to\s+quit)\s+([a-zA-Z0-9\s-]{2,45})/i
  );
  if (enMatch?.[1]) {
    let chunk = enMatch[1]
      .replace(/^(?:the\s+|my\s+|habit\s+of\s+|drinking\s+|eating\s+|using\s+|playing\s+)/i, "")
      .split(/\s+(?:and|but|because|since|every\s+day|all\s+the\s+time|too\s+much)\b/i)[0]
      ?.trim();
    chunk = cleanHabitDisplayName(chunk ?? "");
    const wordCount = chunk.split(/\s+/).filter(Boolean).length;
    if (chunk.length >= 2 && wordCount >= 1 && wordCount <= 3) {
      return chunk.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  return null;
}

export function detectComplainedAddictionHabit<
  T extends {
    id: string;
    nameAr: string;
    nameEn: string;
    type?: "quit" | "build";
    streakDays?: number;
  }
>(
  userText: string,
  existingHabits: readonly T[],
  lang: "ar" | "en"
): DetectedAddictionProposal | null {
  if (!hasAddictionComplaintSignal(userText)) {
    return null;
  }

  const normalizedPhrase = normalizeHabitPhrase(userText);
  const words = normalizedPhrase.split(/\s+/).filter(Boolean);

  let matchedSubject: {
    displayAr: string;
    displayEn: string;
    category: "health" | "productivity" | "mind" | "social";
  } | null = null;

  // Prefer longest phrase match first (3-gram, 2-gram, 1-gram)
  outer: for (let size = 3; size >= 1; size--) {
    for (let i = 0; i <= words.length - size; i++) {
      const gram = words.slice(i, i + size).join(" ");
      const found =
        COMPLAINT_VICE_LOOKUP.get(gram) ??
        (!ARABIC_CHAR_REGEX.test(gram)
          ? COMPLAINT_VICE_LOOKUP.get(toFrancoPhoneticKey(gram))
          : undefined);
      if (found) {
        matchedSubject = found;
        break outer;
      }
    }
  }

  let subjectLabel = "";
  let title = "";
  let category: "health" | "productivity" | "mind" | "social" = "health";

  if (matchedSubject) {
    subjectLabel =
      lang === "ar" ? matchedSubject.displayAr : matchedSubject.displayEn;
    title =
      lang === "ar"
        ? `الإقلاع عن ${matchedSubject.displayAr}`
        : `Quit ${matchedSubject.displayEn}`;
    category = matchedSubject.category;
  } else {
    const customSubject = extractCustomAddictionSubject(userText);
    if (!customSubject) {
      return null;
    }
    subjectLabel = customSubject;
    const hasArabicSubject = ARABIC_CHAR_REGEX.test(customSubject);
    title =
      lang === "ar" || hasArabicSubject
        ? `الإقلاع عن ${customSubject}`
        : `Quit ${customSubject}`;
  }

  // Never propose if this addiction is already tracked in active habits
  const titleDup = checkAppHabitDuplicate(
    { name: title, type: "quit" },
    existingHabits
  );
  if (titleDup.sameHabit) {
    return null;
  }

  const subjectDup = checkAppHabitDuplicate(
    { name: subjectLabel, type: "quit" },
    existingHabits
  );
  if (subjectDup.sameHabit) {
    return null;
  }

  return {
    title,
    subjectLabel,
    type: "quit",
    category,
  };
}

// ---------------------------------------------------------------------------
// Incomplete Title Validation (Habits & Tasks)
// ---------------------------------------------------------------------------

const INCOMPLETE_WRAPPER_ONLY_PHRASES = new Set<string>(
  [
    ...QUIT_PHRASES,
    ...REDUCE_PHRASES,
    ...BUILD_PHRASES,
    ...Array.from(ATTACHMENT_VERBS),
  ].filter((p) => p !== "تدخين" && p !== "smoke" && p !== "smoking")
);

const INCOMPLETE_TASK_IMPERATIVE_TOKENS = new Set<string>([
  "ذاكر",
  "ادرس",
  "اتصل",
  "كلم",
  "اشتري",
  "اشتر",
  "ابعت",
  "ارسل",
  "بعت",
  "راجع",
  "خلص",
  "انهي",
  "كمل",
  "اكمل",
  "اقرا",
  "اكتب",
  "نظف",
  "نضف",
  "رتب",
  "ادفع",
  "احجز",
  "قابل",
  "حضر",
  "جهز",
  "اعمل",
  "سوي",
  "افعل",
  "شوف",
  "روح",
  "اذهب",
  "call",
  "buy",
  "send",
  "finish",
  "study",
  "review",
  "do",
  "make",
  "write",
  "read",
  "clean",
  "pay",
  "book",
  "meet",
  "prepare",
  "check",
  "fix",
  "work",
]);

const INCOMPLETE_TASK_VERBAL_NOUNS = new Set<string>([
  "مذاكره",
  "اتصال",
  "مكالمه",
  "شراء",
  "ارسال",
  "مراجعه",
  "تخليص",
  "انهاء",
  "دراسه",
  "قراءه",
  "كتابه",
  "دفع",
  "حجز",
  "calling",
  "buying",
  "sending",
  "finishing",
  "studying",
  "reviewing",
]);

const INCOMPLETE_CONNECTOR_TOKENS = new Set<string>([
  "عن",
  "من",
  "في",
  "علي",
  "الي",
  "ب",
  "ل",
  "مع",
  "to",
  "on",
  "in",
  "for",
  "with",
  "about",
  "up",
  "down",
  "of",
  "at",
  "the",
  "a",
  "an",
]);

/**
 * Checks whether a habit or task title is incomplete (bare wrapper/modifier/task verb
 * with no actual subject or target, e.g. "ذاكر", "call", "تقليل", "ترك", "الإقلاع عن").
 */
export function isIncompleteHabitTitle(
  rawTitle: string,
  kind: "habit" | "task" = "habit"
): boolean {
  const cleaned = cleanHabitDisplayName(rawTitle) || rawTitle.trim();
  if (!cleaned) return true;

  const normPhrase = normalizeHabitPhrase(cleaned);
  if (!normPhrase) return true;

  const tokens = normPhrase.split(" ").filter(Boolean);
  if (tokens.length === 0) return true;

  // Strip trailing prepositions/connectors like "اتصل ب" or "call to" or "الإقلاع عن"
  const meaningful = tokens.filter((t) => !INCOMPLETE_CONNECTOR_TOKENS.has(t));
  if (meaningful.length === 0) return true;

  const joinedMeaningful = meaningful.join(" ");
  if (INCOMPLETE_WRAPPER_ONLY_PHRASES.has(joinedMeaningful)) {
    return true;
  }

  if (meaningful.every((t) => INCOMPLETE_TASK_IMPERATIVE_TOKENS.has(t))) {
    return true;
  }

  if (
    kind === "task" &&
    meaningful.every(
      (t) =>
        INCOMPLETE_TASK_IMPERATIVE_TOKENS.has(t) ||
        INCOMPLETE_TASK_VERBAL_NOUNS.has(t) ||
        INCOMPLETE_WRAPPER_ONLY_PHRASES.has(t)
    )
  ) {
    return true;
  }

  // Also check if all meaningful tokens together only consist of wrappers/verbs (e.g. "تحدي ترك", "quit smoking" has "smoking" so false)
  if (
    meaningful.every(
      (t) =>
        INCOMPLETE_WRAPPER_ONLY_PHRASES.has(t) ||
        INCOMPLETE_TASK_IMPERATIVE_TOKENS.has(t)
    )
  ) {
    return true;
  }

  return false;
}

export function getIncompleteTitleError(
  lang: "ar" | "en",
  kind: "habit" | "task" = "task"
): string {
  if (kind === "task") {
    return lang === "ar"
      ? "اسم المهمة ناقص. اكتب المطلوب كامل، مثل: «ذاكر الرياضيات»."
      : "The task name is incomplete. Say what it is about, e.g. “Study math”.";
  }
  return lang === "ar"
    ? "اسم العادة ناقص. اكتب العادة كاملة، مثل: «شرب الماء» أو «ترك التدخين»."
    : 'The habit name is incomplete. Include the full subject, e.g. "Drink water" or "Quit smoking".';
}

// ---------------------------------------------------------------------------
// Shared Semantic Duplicate Checker (Habits AND Tasks) - Step A & Step B
// ---------------------------------------------------------------------------

export type DedupeKind = "habit" | "task";

export interface SemanticDedupeCandidateInput {
  name?: string;
  title?: string;
  type?: HabitDuplicateTypeInput;
}

export interface SemanticDedupeExistingItem {
  id: string;
  name?: string;
  title?: string;
  nameAr?: string;
  nameEn?: string;
  titleAr?: string;
  titleEn?: string;
  type?: HabitDuplicateTypeInput;
  archived?: boolean;
  completed?: boolean;
  streakDays?: number;
}

export interface SemanticDuplicateResult<
  T extends SemanticDedupeExistingItem = SemanticDedupeExistingItem
> {
  relation: HabitRelation;
  match: T | null;
  reason: string;
  confidence: number;
  uncertain: boolean;
  unsureCandidates: T[];
  suggestedDisplayName: string | null;
  suggestedMessageAr: string | null;
  suggestedMessageEn: string | null;
  keepId: string | null;
}

const TASK_ACTION_CANONICAL: Readonly<Record<string, string>> = {
  ذاكر: "study",
  مذاكره: "study",
  ادرس: "study",
  دراسه: "study",
  study: "study",
  studying: "study",

  اتصل: "call",
  اتصال: "call",
  كلم: "call",
  مكالمه: "call",
  call: "call",
  calling: "call",
  phone: "call",
  ring: "call",

  اشتري: "buy",
  اشتر: "buy",
  شراء: "buy",
  buy: "buy",
  buying: "buy",
  purchase: "buy",

  ابعت: "send",
  ارسل: "send",
  ارسال: "send",
  بعت: "send",
  send: "send",
  sending: "send",
  email: "send",

  راجع: "review",
  مراجعه: "review",
  review: "review",
  reviewing: "review",
  revise: "review",

  خلص: "finish",
  تخليص: "finish",
  انهي: "finish",
  انهاء: "finish",
  كمل: "finish",
  اكمل: "finish",
  finish: "finish",
  finishing: "finish",
  complete: "finish",
  completing: "finish",

  اقرا: "read",
  قراءه: "read",
  قرايه: "read",
  read: "read",
  reading: "read",

  اكتب: "write",
  كتابه: "write",
  write: "write",
  writing: "write",

  نظف: "clean",
  نضف: "clean",
  تنظيف: "clean",
  رتب: "clean",
  ترتيب: "clean",
  clean: "clean",
  cleaning: "clean",
  tidy: "clean",
  organize: "clean",

  ادفع: "pay",
  دفع: "pay",
  سدد: "pay",
  سداد: "pay",
  pay: "pay",
  paying: "pay",

  احجز: "book",
  حجز: "book",
  book: "book",
  booking: "book",
  schedule: "book",
  reserve: "book",

  قابل: "meet",
  مقابله: "meet",
  اجتمع: "meet",
  اجتماع: "meet",
  meet: "meet",
  meeting: "meet",

  حضر: "prepare",
  تحضير: "prepare",
  جهز: "prepare",
  تجهيز: "prepare",
  اعمل: "prepare",
  عمل: "prepare",
  prepare: "prepare",
  preparing: "prepare",
};

const TASK_ENTITY_SYNONYMS: Readonly<Record<string, string>> = {
  احمد: "ahmed",
  ahmed: "ahmed",
  ahmad: "ahmed",
  محمد: "mohamed",
  mohamed: "mohamed",
  mohammed: "mohamed",
  muhammad: "mohamed",
  محمود: "mahmoud",
  mahmoud: "mahmoud",
  عمر: "omar",
  omar: "omar",
  علي: "ali",
  ali: "ali",
  يوسف: "youssef",
  youssef: "youssef",
  yusuf: "youssef",
  كريم: "karim",
  karim: "karim",
  خالد: "khaled",
  khaled: "khaled",
  khalid: "khaled",
  حسن: "hassan",
  hassan: "hassan",
  حسين: "hussein",
  hussein: "hussein",
  طارق: "tarek",
  tarek: "tarek",
  tariq: "tarek",
  ساره: "sara",
  sara: "sara",
  sarah: "sara",
  مني: "mona",
  mona: "mona",
  هبه: "heba",
  heba: "heba",
  مريم: "mariam",
  mariam: "mariam",
  maryam: "mariam",
  فاطمه: "fatma",
  fatma: "fatma",
  fatima: "fatma",
  ياسمين: "yasmin",
  yasmin: "yasmin",
  yasmine: "yasmin",
  نور: "nour",
  nour: "nour",
  noor: "nour",
  ماما: "mom",
  امي: "mom",
  mom: "mom",
  mother: "mom",
  بابا: "dad",
  ابي: "dad",
  dad: "dad",
  father: "dad",
  دكتور: "doctor",
  دكتوره: "doctor",
  doctor: "doctor",
  dr: "doctor",

  رياضيات: "math",
  حساب: "math",
  math: "math",
  maths: "math",
  mathematics: "math",
  فيزياء: "physics",
  فيزيا: "physics",
  physics: "physics",
  كيمياء: "chemistry",
  كيميا: "chemistry",
  chemistry: "chemistry",
  احياء: "biology",
  biology: "biology",
  انجليزي: "english",
  english: "english",
  عربي: "arabic",
  arabic: "arabic",
  تاريخ: "history",
  history: "history",
  جغرافيا: "geography",
  geography: "geography",
  برمجه: "coding",
  كود: "coding",
  coding: "coding",
  programming: "coding",
  code: "coding",
  تقرير: "report",
  report: "report",
  مشروع: "project",
  project: "project",
  ايميل: "email",
  بريد: "email",
  mail: "email",
  email: "email",
  فاتوره: "bill",
  فواتير: "bill",
  bill: "bill",
  bills: "bill",
  خبز: "bread",
  عيش: "bread",
  bread: "bread",
  لبن: "milk",
  حليب: "milk",
  milk: "milk",
  خضار: "vegetables",
  vegetables: "vegetables",
  دواء: "medicine",
  medicine: "medicine",
  غرفه: "room",
  اوضه: "room",
  room: "room",
  مكتب: "desk",
  desk: "desk",
  office: "office",
  سياره: "car",
  عربيه: "car",
  car: "car",
  قران: "quran",
  quran: "quran",
  ماء: "water",
  ميه: "water",
  مياه: "water",
  water: "water",
  قهوه: "coffee",
  coffee: "coffee",
  شاي: "tea",
  tea: "tea",
};

const TASK_TIME_CANONICAL: Readonly<Record<string, string>> = {
  اليوم: "today",
  النهارده: "today",
  today: "today",
  بكره: "tomorrow",
  غدا: "tomorrow",
  tomorrow: "tomorrow",
  الليله: "tonight",
  tonight: "tonight",
  صباحا: "morning",
  صبح: "morning",
  morning: "morning",
  مساء: "evening",
  ليل: "night",
  evening: "evening",
  night: "night",
  عصر: "afternoon",
  afternoon: "afternoon",
};

const TASK_PLACE_CANONICAL: Readonly<Record<string, string>> = {
  بيت: "home",
  منزل: "home",
  home: "home",
  house: "home",
  شغل: "work",
  عمل: "work",
  work: "work",
  جيم: "gym",
  gym: "gym",
  جامعه: "university",
  كليه: "university",
  university: "university",
  college: "university",
  مدرسه: "school",
  school: "school",
  سوبرماركت: "supermarket",
  سوبر: "supermarket",
  supermarket: "supermarket",
  market: "market",
  سوق: "market",
};

const TASK_STOPWORDS = new Set<string>([
  "ب",
  "ل",
  "عن",
  "علي",
  "الي",
  "في",
  "من",
  "مع",
  "the",
  "a",
  "an",
  "to",
  "for",
  "with",
  "on",
  "in",
  "at",
  "of",
]);

interface ParsedTaskConcept {
  original: string;
  normalizedFull: string;
  action: string | null;
  objectTokens: string[];
  timeQualifiers: string[];
  placeQualifiers: string[];
  numberQualifiers: string[];
}

function parseTaskConcept(rawTitle: string): ParsedTaskConcept {
  const cleaned = cleanHabitDisplayName(rawTitle) || rawTitle.trim();
  const preExpanded = cleaned
    .replace(/\bبـ\s*/g, "ب ")
    .replace(/\bلـ\s*/g, "ل ");
  const rawWords = normalizeDigits(preExpanded.normalize("NFKC"))
    .toLowerCase()
    .replace(ARABIC_TATWEEL_REGEX, "")
    .replace(ARABIC_DIACRITICS_REGEX, "")
    .replace(PUNCTUATION_AND_SYMBOLS_REGEX, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let action: string | null = null;
  const objectTokens: string[] = [];
  const timeQualifiers: string[] = [];
  const placeQualifiers: string[] = [];
  const numberQualifiers: string[] = [];

  for (let i = 0; i < rawWords.length; i++) {
    const rawW = rawWords[i];
    let norm = normalizeHabitTokenForMatching(rawW);
    if (!norm) continue;

    // Detect action at leading position (or before object if none found yet)
    if (i === 0 && TASK_ACTION_CANONICAL[norm]) {
      action = TASK_ACTION_CANONICAL[norm];
      continue;
    }

    // Handle attached Arabic prepositions like "بأحمد" / "بمحمد" / "لأحمد" / "للمدير"
    if (ARABIC_CHAR_REGEX.test(rawW)) {
      if (/^ب[أإآ]/.test(rawW) && rawW.slice(1).length >= 3) {
        norm = normalizeHabitTokenForMatching(rawW.slice(1));
      } else if (
        (action === "call" || action === "send" || action === "meet") &&
        (norm.startsWith("ب") || norm.startsWith("ل")) &&
        norm.slice(1).length >= 3
      ) {
        norm = normalizeHabitTokenForMatching(norm.slice(1));
      } else if (rawWords[i - 1] === "في" || rawWords[i - 1] === "من") {
        // Place handled below
      }
    }

    if (TASK_STOPWORDS.has(norm)) continue;

    // Check time tokens (and numeric times like 5:00 or 20:00)
    if (TASK_TIME_CANONICAL[norm]) {
      timeQualifiers.push(TASK_TIME_CANONICAL[norm]);
      continue;
    }
    if (norm === "ساعه" || norm === "clock" || norm === "pm" || norm === "am") {
      if (i + 1 < rawWords.length && /^\d+$/.test(normalizeHabitTokenForMatching(rawWords[i + 1]))) {
        timeQualifiers.push(`at:${normalizeHabitTokenForMatching(rawWords[i + 1])}`);
        i++;
        continue;
      }
      continue;
    }

    // Check place tokens (when preceded by preposition or clear place token)
    if (
      TASK_PLACE_CANONICAL[norm] &&
      (rawWords[i - 1] === "في" ||
        rawWords[i - 1] === "ب" ||
        rawWords[i - 1] === "at" ||
        rawWords[i - 1] === "in" ||
        (action !== "clean" && action !== "buy"))
    ) {
      placeQualifiers.push(TASK_PLACE_CANONICAL[norm]);
      continue;
    }

    // Numbers (other than 1 with a single container)
    const numVal = parsePositiveNumberToken(norm);
    if (numVal !== null && norm !== "a" && norm !== "an") {
      numberQualifiers.push(String(numVal));
      continue;
    }

    if (!action && i <= 1 && TASK_ACTION_CANONICAL[norm]) {
      action = TASK_ACTION_CANONICAL[norm];
      continue;
    }

    const mapped =
      TASK_ENTITY_SYNONYMS[norm] ??
      lookupAliasSpec(norm)?.key ??
      norm;
    objectTokens.push(mapped);
  }

  return {
    original: cleaned,
    normalizedFull: normalizeHabitPhrase(cleaned),
    action,
    objectTokens: Array.from(new Set(objectTokens)),
    timeQualifiers: Array.from(new Set(timeQualifiers)),
    placeQualifiers: Array.from(new Set(placeQualifiers)),
    numberQualifiers: Array.from(new Set(numberQualifiers)),
  };
}

function compareStringSets(a: readonly string[], b: readonly string[]): {
  equal: boolean;
  shared: string[];
  onlyA: string[];
  onlyB: string[];
} {
  const setA = new Set(a);
  const setB = new Set(b);
  const shared = a.filter((x) => setB.has(x));
  const onlyA = a.filter((x) => !setB.has(x));
  const onlyB = b.filter((x) => !setA.has(x));
  return {
    equal: onlyA.length === 0 && onlyB.length === 0 && a.length === b.length,
    shared,
    onlyA,
    onlyB,
  };
}

function compareParsedTasks(
  a: ParsedTaskConcept,
  b: ParsedTaskConcept
): {
  relation: HabitRelation;
  confidence: number;
  reason: string;
  uncertain: boolean;
} {
  if (!a.normalizedFull || !b.normalizedFull) {
    return {
      relation: "different",
      confidence: 0.9,
      reason: "One or both task titles are empty.",
      uncertain: false,
    };
  }

  if (a.normalizedFull === b.normalizedFull) {
    return {
      relation: "same",
      confidence: 0.98,
      reason: "Normalized task titles match identically.",
      uncertain: false,
    };
  }

  const objCmp = compareStringSets(a.objectTokens, b.objectTokens);
  const timeCmp = compareStringSets(a.timeQualifiers, b.timeQualifiers);
  const placeCmp = compareStringSets(a.placeQualifiers, b.placeQualifiers);
  const numCmp = compareStringSets(a.numberQualifiers, b.numberQualifiers);

  const sameOrCompatibleAction =
    a.action === b.action || !a.action || !b.action;

  // Different number / time / place when both specify one -> "different"
  if (
    (a.timeQualifiers.length > 0 && b.timeQualifiers.length > 0 && !timeCmp.equal) ||
    (a.placeQualifiers.length > 0 && b.placeQualifiers.length > 0 && !placeCmp.equal) ||
    (a.numberQualifiers.length > 0 && b.numberQualifiers.length > 0 && !numCmp.equal)
  ) {
    return {
      relation: "different",
      confidence: 0.92,
      reason: "Different number, time, or place in task.",
      uncertain: false,
    };
  }

  // Different person or object (non-empty on both sides and disjoint or conflicting tokens)
  if (a.objectTokens.length > 0 && b.objectTokens.length > 0) {
    if (objCmp.shared.length === 0) {
      return {
        relation: "different",
        confidence: 0.94,
        reason: "Different person or object in task.",
        uncertain: false,
      };
    }

    // Both have distinct extra object tokens (e.g. "تقرير المبيعات" vs "تقرير التسويق")
    if (objCmp.onlyA.length > 0 && objCmp.onlyB.length > 0) {
      return {
        relation: "different",
        confidence: 0.9,
        reason: "Tasks share a general word but refer to distinct subjects or people.",
        uncertain: false,
      };
    }
  }

  // Identical action (or compatible) + identical object + identical qualifiers -> SAME!
  if (
    sameOrCompatibleAction &&
    a.objectTokens.length > 0 &&
    objCmp.equal &&
    timeCmp.equal &&
    placeCmp.equal &&
    numCmp.equal
  ) {
    return {
      relation: "same",
      confidence: 0.95,
      reason: "Equivalent task verb and identical subject/person.",
      uncertain: false,
    };
  }

  // Shared core words, one has extra qualifier/sub-scope (or different unmapped action on same object) -> unsure/related
  if (objCmp.shared.length > 0) {
    return {
      relation: "related",
      confidence: 0.72,
      reason: "Tasks share core words with an extra qualifier or action difference.",
      uncertain: true,
    };
  }

  return {
    relation: "different",
    confidence: 0.92,
    reason: "Different task subjects.",
    uncertain: false,
  };
}

function getItemCandidateNames(item: SemanticDedupeExistingItem): string[] {
  const candidates = [
    item.nameAr,
    item.nameEn,
    item.name,
    item.titleAr,
    item.titleEn,
    item.title,
  ]
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .map((s) => s.trim());
  return Array.from(new Set(candidates));
}

function pickPrimaryDisplayName(item: SemanticDedupeExistingItem): string {
  return (
    item.nameAr ||
    item.titleAr ||
    item.name ||
    item.title ||
    item.nameEn ||
    item.titleEn ||
    ""
  ).trim();
}

function getRank(rel: HabitRelation): number {
  switch (rel) {
    case "same":
      return 4;
    case "conflict":
      return 3;
    case "related":
      return 2;
    case "different":
      return 1;
  }
}

function formatSemanticMessages(
  relation: HabitRelation,
  matchName: string,
  kind: DedupeKind
): { ar: string | null; en: string | null } {
  if (!matchName) return { ar: null, en: null };
  if (relation === "same") {
    return {
      ar:
        kind === "habit"
          ? `في عادة بنفس المعنى: «${matchName}». تحب ندمجهم؟`
          : `في مهمة بنفس المعنى: «${matchName}». تحب ندمجهم؟`,
      en: `There is already a ${kind} with the same meaning: "${matchName}". Merge them?`,
    };
  }
  if (relation === "related") {
    return {
      ar: `في عنصر قريب منها: «${matchName}». تحب نخليهم منفصلين؟`,
      en: `There is a similar item: "${matchName}". Keep them separate?`,
    };
  }
  if (relation === "conflict") {
    return {
      ar: `في تعارض في الهدف مع «${matchName}» (هدف إقلاع مقابل بناء). راجع النوع قبل الحفظ.`,
      en: `Opposite goal conflict with "${matchName}" (quit vs build). Please review before saving.`,
    };
  }
  return { ar: null, en: null };
}

/**
 * Shared Step-A semantic duplicate checker for BOTH habits and tasks.
 * Filters active items only (habits: !archived, tasks: !completed) and evaluates all
 * bilingual titles on each existing item.
 */
export function findSemanticDuplicate<
  T extends SemanticDedupeExistingItem = SemanticDedupeExistingItem
>(
  candidateInput: string | SemanticDedupeCandidateInput,
  existing: readonly T[],
  kind: DedupeKind = "habit"
): SemanticDuplicateResult<T> {
  const rawName =
    typeof candidateInput === "string"
      ? candidateInput
      : (candidateInput.name ?? candidateInput.title ?? "").trim();
  const explicitType =
    typeof candidateInput === "string" ? null : candidateInput.type ?? null;

  const cleanedCandidate = cleanHabitDisplayName(rawName) || rawName.trim();
  if (!cleanedCandidate) {
    return {
      relation: "different",
      match: null,
      reason: "Empty candidate title.",
      confidence: 1,
      uncertain: false,
      unsureCandidates: [],
      suggestedDisplayName: null,
      suggestedMessageAr: null,
      suggestedMessageEn: null,
      keepId: null,
    };
  }

  const activeItems = existing.filter((item) =>
    kind === "habit" ? !item.archived : !item.completed
  );

  if (activeItems.length === 0) {
    return {
      relation: "different",
      match: null,
      reason: "No active items to compare.",
      confidence: 1,
      uncertain: false,
      unsureCandidates: [],
      suggestedDisplayName: null,
      suggestedMessageAr: null,
      suggestedMessageEn: null,
      keepId: null,
    };
  }

  if (kind === "task") {
    const parsedNewTask = parseTaskConcept(cleanedCandidate);
    const sameMatches: Array<{ item: T; confidence: number; reason: string }> = [];
    const relatedMatches: Array<{
      item: T;
      confidence: number;
      reason: string;
      uncertain: boolean;
    }> = [];

    for (const item of activeItems) {
      const names = getItemCandidateNames(item);
      let best: ReturnType<typeof compareParsedTasks> | null = null;
      for (const n of names) {
        const cmp = compareParsedTasks(parsedNewTask, parseTaskConcept(n));
        if (
          !best ||
          getRank(cmp.relation) > getRank(best.relation) ||
          (cmp.relation === best.relation && cmp.confidence > best.confidence)
        ) {
          best = cmp;
        }
      }
      if (!best) continue;
      if (best.relation === "same") {
        sameMatches.push({ item, confidence: best.confidence, reason: best.reason });
      } else if (best.relation === "related") {
        relatedMatches.push({
          item,
          confidence: best.confidence,
          reason: best.reason,
          uncertain: best.uncertain,
        });
      }
    }

    if (sameMatches.length > 0) {
      sameMatches.sort((a, b) => b.confidence - a.confidence);
      const top = sameMatches[0];
      const matchName = pickPrimaryDisplayName(top.item);
      const msgs = formatSemanticMessages("same", matchName, "task");
      return {
        relation: "same",
        match: top.item,
        reason: top.reason,
        confidence: top.confidence,
        uncertain: false,
        unsureCandidates: [],
        suggestedDisplayName: matchName || cleanedCandidate,
        suggestedMessageAr: msgs.ar,
        suggestedMessageEn: msgs.en,
        keepId: top.item.id,
      };
    }

    if (relatedMatches.length > 0) {
      relatedMatches.sort((a, b) => b.confidence - a.confidence);
      const top = relatedMatches[0];
      const matchName = pickPrimaryDisplayName(top.item);
      const msgs = formatSemanticMessages("related", matchName, "task");
      const unsureCandidates = relatedMatches
        .filter((r) => r.uncertain)
        .map((r) => r.item);
      return {
        relation: "related",
        match: top.item,
        reason: top.reason,
        confidence: top.confidence,
        uncertain: unsureCandidates.length > 0,
        unsureCandidates,
        suggestedDisplayName: null,
        suggestedMessageAr: msgs.ar,
        suggestedMessageEn: msgs.en,
        keepId: null,
      };
    }

    return {
      relation: "different",
      match: null,
      reason: "Different tasks.",
      confidence: 0.94,
      uncertain: false,
      unsureCandidates: [],
      suggestedDisplayName: null,
      suggestedMessageAr: null,
      suggestedMessageEn: null,
      keepId: null,
    };
  }

  // kind === "habit"
  const newHabitConcept = parseHabitConcept(cleanedCandidate, explicitType);
  const sameMatches: Array<{
    item: T;
    match: DuplicateCheckerMatch;
  }> = [];
  const conflictMatches: Array<{
    item: T;
    match: DuplicateCheckerMatch;
  }> = [];
  const relatedMatches: Array<{
    item: T;
    match: DuplicateCheckerMatch;
    uncertain: boolean;
  }> = [];

  for (const item of activeItems) {
    const names = getItemCandidateNames(item);
    let bestMatch: DuplicateCheckerMatch | null = null;
    for (const n of names) {
      const exConcept = parseHabitConcept(n, item.type);
      const cmp = compareParsedHabits(newHabitConcept, exConcept, {
        id: item.id,
        name: n,
        type: item.type,
        streakDays: item.streakDays ?? 0,
      });
      if (
        !bestMatch ||
        getRank(cmp.relation) > getRank(bestMatch.relation) ||
        (cmp.relation === bestMatch.relation && cmp.confidence > bestMatch.confidence)
      ) {
        bestMatch = cmp;
      }
    }

    // Check shared non-wrapper words when compareParsedHabits said "different"
    // so Step B AI judge can catch wording variations on non-dictionary habits!
    let extraRelatedUncertain = false;
    if (bestMatch && bestMatch.relation === "different") {
      const candWords = new Set(
        newHabitConcept.coreSubjectKey
          .split(/\s+/)
          .filter((w) => w.length >= 2 && !PREPOSITION_CONNECTORS.has(w))
      );
      for (const n of names) {
        const exConcept = parseHabitConcept(n, item.type);
        const exWords = exConcept.coreSubjectKey
          .split(/\s+/)
          .filter((w) => w.length >= 2 && !PREPOSITION_CONNECTORS.has(w));
        const sharedWords = exWords.filter((w) => candWords.has(w));
        const isKnownDistinctActionPair =
          !isCanonicalSubjectKey(newHabitConcept.coreSubjectKey) &&
          !isCanonicalSubjectKey(exConcept.coreSubjectKey) &&
          exWords.length >= 2 &&
          candWords.size >= 2 &&
          sharedWords.length === 1 &&
          (sharedWords[0] === "قراءه" ||
            sharedWords[0] === "مذاكره" ||
            sharedWords[0] === "read" ||
            sharedWords[0] === "reading" ||
            sharedWords[0] === "study" ||
            sharedWords[0] === "studying");
        if (sharedWords.length > 0 && !isKnownDistinctActionPair) {
          extraRelatedUncertain = true;
          bestMatch = {
            ...bestMatch,
            relation: "related",
            confidence: 0.65,
            reason: "Shared words with unverified semantic equivalence.",
          };
          break;
        }
      }
    }

    if (!bestMatch) continue;
    if (bestMatch.relation === "same") {
      sameMatches.push({ item, match: bestMatch });
    } else if (bestMatch.relation === "conflict") {
      conflictMatches.push({ item, match: bestMatch });
    } else if (bestMatch.relation === "related") {
      relatedMatches.push({
        item,
        match: bestMatch,
        uncertain: extraRelatedUncertain,
      });
    }
  }

  if (sameMatches.length > 0) {
    let keepItem = sameMatches[0].item;
    for (const s of sameMatches.slice(1)) {
      keepItem = pickHabitToKeep(keepItem, s.item);
    }
    const keptEntry =
      sameMatches.find((s) => s.item.id === keepItem.id) ?? sameMatches[0];
    const matchName = pickPrimaryDisplayName(keepItem);
    const msgs = formatSemanticMessages("same", matchName, "habit");
    return {
      relation: "same",
      match: keepItem,
      reason: keptEntry.match.reason,
      confidence: keptEntry.match.confidence,
      uncertain: false,
      unsureCandidates: [],
      suggestedDisplayName:
        keptEntry.match.suggested_display_name || matchName || cleanedCandidate,
      suggestedMessageAr: msgs.ar,
      suggestedMessageEn: msgs.en,
      keepId: keepItem.id,
    };
  }

  if (conflictMatches.length > 0) {
    conflictMatches.sort((a, b) => b.match.confidence - a.match.confidence);
    const top = conflictMatches[0];
    const matchName = pickPrimaryDisplayName(top.item);
    const msgs = formatSemanticMessages("conflict", matchName, "habit");
    return {
      relation: "conflict",
      match: top.item,
      reason: top.match.reason,
      confidence: top.match.confidence,
      uncertain: false,
      unsureCandidates: [],
      suggestedDisplayName: null,
      suggestedMessageAr: msgs.ar,
      suggestedMessageEn: msgs.en,
      keepId: null,
    };
  }

  if (relatedMatches.length > 0) {
    relatedMatches.sort((a, b) => b.match.confidence - a.match.confidence);
    const top = relatedMatches[0];
    const matchName = pickPrimaryDisplayName(top.item);
    const msgs = formatSemanticMessages("related", matchName, "habit");
    const unsureCandidates = relatedMatches
      .filter((r) => r.uncertain)
      .map((r) => r.item);
    return {
      relation: "related",
      match: top.item,
      reason: top.match.reason,
      confidence: top.match.confidence,
      uncertain: unsureCandidates.length > 0,
      unsureCandidates,
      suggestedDisplayName: null,
      suggestedMessageAr: msgs.ar,
      suggestedMessageEn: msgs.en,
      keepId: null,
    };
  }

  return {
    relation: "different",
    match: null,
    reason: "Different core habit subjects.",
    confidence: 0.94,
    uncertain: false,
    unsureCandidates: [],
    suggestedDisplayName: null,
    suggestedMessageAr: null,
    suggestedMessageEn: null,
    keepId: null,
  };
}

export interface DedupeJudgeEndpointMatch {
  id: string;
  relation: HabitRelation;
  confidence?: number;
  reason?: string;
}

/**
 * Step B — runs Step A locally first, and ONLY when Step A is unsure
 * (shared words but not deterministically equal/distinct), queries POST /api/dedupe/check
 * with a 4s timeout. If the call fails or times out, safely falls back to "related"
 * so the user is asked once and never blocked silently.
 */
export async function findSemanticDuplicateWithJudge<
  T extends SemanticDedupeExistingItem = SemanticDedupeExistingItem
>(
  candidateInput: string | SemanticDedupeCandidateInput,
  existing: readonly T[],
  kind: DedupeKind = "habit",
  lang: "ar" | "en" = "ar",
  opts: {
    fetchFn?: typeof fetch;
    endpointUrl?: string;
    timeoutMs?: number;
  } = {}
): Promise<SemanticDuplicateResult<T>> {
  const stepA = findSemanticDuplicate(candidateInput, existing, kind);
  if (!stepA.uncertain || stepA.unsureCandidates.length === 0) {
    return stepA;
  }

  const fetchImpl = opts.fetchFn ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    return { ...stepA, relation: "related", uncertain: false };
  }

  const rawName =
    typeof candidateInput === "string"
      ? candidateInput
      : (candidateInput.name ?? candidateInput.title ?? "").trim();
  const candType =
    typeof candidateInput === "string" ? undefined : candidateInput.type ?? undefined;

  const candidatesForApi = stepA.unsureCandidates.slice(0, 30).map((item) => ({
    id: item.id,
    name:
      (lang === "ar"
        ? item.nameAr || item.titleAr
        : item.nameEn || item.titleEn) ||
      pickPrimaryDisplayName(item),
    ...(item.type ? { type: item.type } : {}),
  }));

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutMs = opts.timeoutMs ?? 12000;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetchImpl(opts.endpointUrl ?? "/api/dedupe/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        candidate: candType ? { name: rawName, type: candType } : rawName,
        existing: candidatesForApi,
        kind,
        lang,
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!res.ok) {
      return { ...stepA, relation: "related", uncertain: false };
    }

    const data = (await res.json()) as {
      matches?: DedupeJudgeEndpointMatch[];
      fallback?: boolean;
    };

    if (!Array.isArray(data?.matches) || data.matches.length === 0) {
      return { ...stepA, relation: "related", uncertain: false };
    }

    const byId = new Map(stepA.unsureCandidates.map((item) => [item.id, item]));
    const judged = data.matches
      .filter((m) => m && typeof m.id === "string" && byId.has(m.id))
      .map((m) => ({
        item: byId.get(m.id)!,
        relation: m.relation,
        confidence: typeof m.confidence === "number" ? m.confidence : 0.7,
        reason: typeof m.reason === "string" ? m.reason : "AI dedupe judge",
      }));

    if (judged.length === 0) {
      return { ...stepA, relation: "related", uncertain: false };
    }

    const sameHit = judged
      .filter((j) => j.relation === "same" && j.confidence >= 0.75)
      .sort((a, b) => b.confidence - a.confidence)[0];

    if (sameHit) {
      const matchName = pickPrimaryDisplayName(sameHit.item);
      const msgs = formatSemanticMessages("same", matchName, kind);
      return {
        relation: "same",
        match: sameHit.item,
        reason: sameHit.reason,
        confidence: sameHit.confidence,
        uncertain: false,
        unsureCandidates: [],
        suggestedDisplayName: matchName || rawName,
        suggestedMessageAr: msgs.ar,
        suggestedMessageEn: msgs.en,
        keepId: sameHit.item.id,
      };
    }

    const conflictHit = judged.find((j) => j.relation === "conflict");
    if (conflictHit) {
      const matchName = pickPrimaryDisplayName(conflictHit.item);
      const msgs = formatSemanticMessages("conflict", matchName, kind);
      return {
        relation: "conflict",
        match: conflictHit.item,
        reason: conflictHit.reason,
        confidence: conflictHit.confidence,
        uncertain: false,
        unsureCandidates: [],
        suggestedDisplayName: null,
        suggestedMessageAr: msgs.ar,
        suggestedMessageEn: msgs.en,
        keepId: null,
      };
    }

    const relatedHit = judged.find((j) => j.relation === "related");
    if (relatedHit || data.fallback) {
      const target = relatedHit?.item ?? stepA.match ?? stepA.unsureCandidates[0];
      const matchName = pickPrimaryDisplayName(target);
      const msgs = formatSemanticMessages("related", matchName, kind);
      return {
        relation: "related",
        match: target,
        reason: relatedHit?.reason ?? stepA.reason,
        confidence: relatedHit?.confidence ?? stepA.confidence,
        uncertain: false,
        unsureCandidates: [],
        suggestedDisplayName: null,
        suggestedMessageAr: msgs.ar,
        suggestedMessageEn: msgs.en,
        keepId: null,
      };
    }

    if (judged.every((j) => j.relation === "different")) {
      return {
        relation: "different",
        match: null,
        reason: judged[0].reason,
        confidence: judged[0].confidence,
        uncertain: false,
        unsureCandidates: [],
        suggestedDisplayName: null,
        suggestedMessageAr: null,
        suggestedMessageEn: null,
        keepId: null,
      };
    }

    return { ...stepA, relation: "related", uncertain: false };
  } catch {
    return { ...stepA, relation: "related", uncertain: false };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export interface SavedDuplicatePair<
  T extends SemanticDedupeExistingItem = SemanticDedupeExistingItem
> {
  pairKey: string;
  kind: DedupeKind;
  keepItem: T;
  dropItem: T;
}

/**
 * Runs Step A once over saved habits and tasks (non-archived habits, open tasks)
 * and returns pairs with relation === "same" without deleting anything.
 */
export function findSavedDuplicatePairs<
  THabit extends SemanticDedupeExistingItem & { streakDays?: number; archived?: boolean },
  TTask extends SemanticDedupeExistingItem & { completed?: boolean }
>(habits: readonly THabit[], tasks: readonly TTask[]): Array<SavedDuplicatePair<THabit | TTask>> {
  const pairs: Array<SavedDuplicatePair<THabit | TTask>> = [];

  // Group same-meaning active habits so 3+ duplicates all merge into the single highest-streak winner
  const activeHabits = habits.filter((h) => !h.archived);
  const groupedHabitIds = new Set<string>();
  for (let i = 0; i < activeHabits.length; i++) {
    const seed = activeHabits[i];
    if (groupedHabitIds.has(seed.id)) continue;

    const group: THabit[] = [seed];
    groupedHabitIds.add(seed.id);

    for (let j = i + 1; j < activeHabits.length; j++) {
      const candidate = activeHabits[j];
      if (groupedHabitIds.has(candidate.id)) continue;
      const candidateName = pickPrimaryDisplayName(candidate);
      if (!candidateName) continue;
      const res = findSemanticDuplicate(
        { name: candidateName, type: candidate.type },
        group,
        "habit"
      );
      if (res.relation === "same") {
        group.push(candidate);
        groupedHabitIds.add(candidate.id);
      }
    }

    if (group.length >= 2) {
      let winner = group[0];
      for (let k = 1; k < group.length; k++) {
        winner = pickHabitToKeep(winner, group[k]);
      }
      for (const item of group) {
        if (item.id === winner.id) continue;
        pairs.push({
          pairKey: `habit:${[winner.id, item.id].sort().join(":")}`,
          kind: "habit",
          keepItem: winner,
          dropItem: item,
        });
      }
    }
  }

  // Group same-meaning open tasks so 3+ duplicates all merge into the first open task
  const openTasks = tasks.filter((t) => !t.completed);
  const groupedTaskIds = new Set<string>();
  for (let i = 0; i < openTasks.length; i++) {
    const seed = openTasks[i];
    if (groupedTaskIds.has(seed.id)) continue;

    const group: TTask[] = [seed];
    groupedTaskIds.add(seed.id);

    for (let j = i + 1; j < openTasks.length; j++) {
      const candidate = openTasks[j];
      if (groupedTaskIds.has(candidate.id)) continue;
      const candidateName = pickPrimaryDisplayName(candidate);
      if (!candidateName) continue;
      const res = findSemanticDuplicate(candidateName, group, "task");
      if (res.relation === "same") {
        group.push(candidate);
        groupedTaskIds.add(candidate.id);
      }
    }

    if (group.length >= 2) {
      const winner = group[0];
      for (let k = 1; k < group.length; k++) {
        const item = group[k];
        pairs.push({
          pairKey: `task:${[winner.id, item.id].sort().join(":")}`,
          kind: "task",
          keepItem: winner,
          dropItem: item,
        });
      }
    }
  }

  return pairs;
}



