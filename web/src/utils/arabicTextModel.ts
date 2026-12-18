export interface NormalizedHabitTokens {
  normalizedText: string;
  collapsedText: string;
  tokens: string[];
  rawTokens: string[];
  altRawTokens: Array<string | null>;
}

export interface HabitComparisonResult {
  isSameHabit: boolean;
  score: number;
  sharedTokens: string[];
  onlyInA: string[];
  onlyInB: string[];
  reason:
    | "empty"
    | "exact_normalized"
    | "different_word_order"
    | "distinct_conflicting_tokens"
    | "partial_subset"
    | "disjoint";
}

export interface ArabicHabitMatchJson {
  habit_1_normalized: string;
  habit_2_normalized: string;
  is_same_habit: boolean;
  reason: string;
}

export interface HabitSearchResult<T> {
  match: T | null;
  ambiguous: boolean;
  candidates: T[];
  score: number;
}

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const EASTERN_ARABIC_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

// Diacritics (Tashkeel), grammatical case markers (Tanween/Harakat), Gemination (Shadda), Dagger Alif (ٰ), Madda (ٓ)
const ARABIC_DIACRITICS_AND_CASE_MARKS_REGEX =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

// Arabic Tatweel / Kashida (vowel/letter elongation bar)
const ARABIC_TATWEEL_REGEX = /\u0640+/g;

// Punctuation and non-word symbols (Arabic & Latin)
const PUNCTUATION_AND_SYMBOLS_REGEX = /[\p{P}\p{S}]+/gu;

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;

const FILLER_HABIT_WORDS = new Set<string>([
  "عاده",
  "يوميا",
  "يومي",
  "يوميه",
  "اسبوعيا",
  "اسبوعي",
  "اسبوعيه",
  "كل",
  "يوم",
  "في",
  "من",
  "علي",
  "عن",
  "الي",
  "مع",
  "ان",
  "او",
  "و",
  "a",
  "an",
  "the",
  "my",
  "habit",
  "daily",
  "weekly",
  "every",
  "day",
  "to",
  "of",
  "for",
  "in",
  "on",
]);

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

function collapseRepeatedLetters(text: string): string {
  // Collapse any letter repeated 3 or more times into 1 letter (e.g. تدخييييين -> تدخين, شرببب -> شرب),
  // and collapse doubled Alef (اا) which never occurs legitimately inside a word,
  // while preserving genuine 2-letter consonant roots (سبب، ممكن، محدد).
  return text
    .replace(/ا{2,}/g, "ا")
    .replace(/([^\s\d])\1{2,}/g, "$1");
}

/**
 * Strips leading/trailing stray punctuation from a user-entered habit title for clean display
 * (e.g. "التدخين ." -> "التدخين") while keeping meaningful inner punctuation intact.
 */
export function sanitizeHabitDisplayTitle(raw: string): string {
  return raw
    .trim()
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes an Arabic/English phrase (without stripping "ال"):
 * 1. Removes diacritics, case markers, shadda, dagger alif, madda.
 * 2. Removes tatweel (ـ).
 * 3. Normalizes orthographic hamza/taa-marbuta/alef-maqsura variants.
 * 4. Strips punctuation & symbols.
 * 5. Collapses letters repeated 3+ times (and اا -> ا).
 */
export function normalizeArabicText(raw: string): string {
  if (!raw) return "";

  let text = normalizeDigits(raw.normalize("NFKC")).toLowerCase();

  text = text
    .replace(ARABIC_TATWEEL_REGEX, "")
    .replace(ARABIC_DIACRITICS_AND_CASE_MARKS_REGEX, "");

  text = foldOrthographicArabic(text);
  text = text.replace(PUNCTUATION_AND_SYMBOLS_REGEX, " ");
  text = collapseRepeatedLetters(text);

  return text.replace(/\s+/g, " ").trim();
}

/**
 * Normalizes a single word/token according to all 5 Arabic habit normalization steps:
 * - Strips diacritics, tatweel, punctuation, and collapses 3+ repeated letters.
 * - Removes leading bare "ال" (not "أل"/"إل") ONLY if more than 3 letters remain after removal.
 */
export function normalizeArabicHabitToken(token: string): string {
  if (!token) return "";

  let preFold = normalizeDigits(token.normalize("NFKC"))
    .toLowerCase()
    .replace(ARABIC_TATWEEL_REGEX, "")
    .replace(ARABIC_DIACRITICS_AND_CASE_MARKS_REGEX, "")
    .replace(PUNCTUATION_AND_SYMBOLS_REGEX, "")
    .trim();

  if (!preFold) return "";

  if (!ARABIC_CHAR_REGEX.test(preFold)) {
    return preFold.replace(/([a-z])\1{2,}/g, "$1");
  }

  preFold = collapseRepeatedLetters(preFold);

  // Strip leading bare definite article "ال" (or "ٱل") ONLY if remaining word has > 3 letters
  if (
    (preFold.startsWith("ال") || preFold.startsWith("ٱل")) &&
    preFold.slice(2).length > 3
  ) {
    preFold = preFold.slice(2);
  }

  let stem = foldOrthographicArabic(preFold);
  stem = collapseRepeatedLetters(stem);

  return stem;
}

const TRAILING_TANWEEN_ALEF_REGEX = /(?:\u064B[\u0651\u0652]*\u0627|\u0627[\u0651\u0652]*\u064B)$/u;

export function extractHabitTokens(raw: string): NormalizedHabitTokens {
  if (!raw || !raw.trim()) {
    return {
      normalizedText: "",
      collapsedText: "",
      tokens: [],
      rawTokens: [],
      altRawTokens: [],
    };
  }

  const normalizedText = normalizeArabicText(raw);
  if (!normalizedText) {
    return {
      normalizedText: "",
      collapsedText: "",
      tokens: [],
      rawTokens: [],
      altRawTokens: [],
    };
  }

  // Split cleaned words BEFORE removing \u064B so we detect explicit accusative tanween-alef (ًا / اً)
  const wordsWithTanween = normalizeDigits(raw.normalize("NFKC"))
    .toLowerCase()
    .replace(ARABIC_TATWEEL_REGEX, "")
    .replace(PUNCTUATION_AND_SYMBOLS_REGEX, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const rawTokens: string[] = [];
  const altRawTokens: Array<string | null> = [];

  for (const w of wordsWithTanween) {
    const primary = normalizeArabicHabitToken(w);
    if (!primary) continue;
    rawTokens.push(primary);
    if (TRAILING_TANWEEN_ALEF_REGEX.test(w)) {
      const withoutTanweenAlef = w.replace(TRAILING_TANWEEN_ALEF_REGEX, "");
      const alt = normalizeArabicHabitToken(withoutTanweenAlef);
      altRawTokens.push(alt && alt !== primary ? alt : null);
    } else {
      altRawTokens.push(null);
    }
  }

  const filtered = rawTokens.filter((t) => !FILLER_HABIT_WORDS.has(t));
  const tokens =
    filtered.length > 0
      ? Array.from(new Set(filtered))
      : Array.from(new Set(rawTokens));

  return {
    normalizedText,
    collapsedText: rawTokens.join(" "),
    tokens,
    rawTokens,
    altRawTokens,
  };
}

function resolveWordMatchAtIndex(
  parsedA: NormalizedHabitTokens,
  parsedB: NormalizedHabitTokens,
  index: number
): string | null {
  const a1 = parsedA.rawTokens[index];
  const a2 = parsedA.altRawTokens[index];
  const b1 = parsedB.rawTokens[index];
  const b2 = parsedB.altRawTokens[index];
  if (a1 === b1) return a1;
  if (a2 && a2 === b1) return a2;
  if (b2 && a1 === b2) return b2;
  if (a2 && b2 && a2 === b2) return a2;
  return null;
}

function areTokensEqualInOrder(
  parsedA: NormalizedHabitTokens,
  parsedB: NormalizedHabitTokens
): string[] | null {
  if (parsedA.rawTokens.length !== parsedB.rawTokens.length) return null;
  const resolved: string[] = [];
  for (let i = 0; i < parsedA.rawTokens.length; i++) {
    const matched = resolveWordMatchAtIndex(parsedA, parsedB, i);
    if (!matched) return null;
    resolved.push(matched);
  }
  return resolved;
}

/**
 * Compares two habit titles while:
 * 1) Ignoring Arabic diacritics, grammatical case markers, gemination (shadda), tatweel,
 *    3+ repeated elongated letters, leading "ال" (>3 remaining letters), and punctuation.
 * 2) Comparing normalized words IN ORDER so reordered sentences with different meanings do not merge.
 * 3) Distinguishing genuinely different habits that share a word (e.g. "قراءة القرآن" vs "قراءة كتاب").
 */
export function compareHabitNames(
  candidateTitle: string,
  existingTitle: string
): HabitComparisonResult {
  const parsedA = extractHabitTokens(candidateTitle);
  const parsedB = extractHabitTokens(existingTitle);

  if (parsedA.rawTokens.length === 0 || parsedB.rawTokens.length === 0) {
    return {
      isSameHabit: false,
      score: 0,
      sharedTokens: [],
      onlyInA: parsedA.tokens,
      onlyInB: parsedB.tokens,
      reason: "empty",
    };
  }

  // Exact word-by-word match in order (after full normalization)
  const matchedWords = areTokensEqualInOrder(parsedA, parsedB);
  if (matchedWords) {
    return {
      isSameHabit: true,
      score: 1,
      sharedTokens: Array.from(new Set(matchedWords)),
      onlyInA: [],
      onlyInB: [],
      reason: "exact_normalized",
    };
  }

  const setA = new Set(parsedA.rawTokens);
  const setB = new Set(parsedB.rawTokens);

  const sharedTokens = Array.from(setA).filter((t) => setB.has(t));
  const onlyInA = Array.from(setA).filter((t) => !setB.has(t));
  const onlyInB = Array.from(setB).filter((t) => !setA.has(t));

  if (sharedTokens.length === 0) {
    return {
      isSameHabit: false,
      score: 0,
      sharedTokens: [],
      onlyInA,
      onlyInB,
      reason: "disjoint",
    };
  }

  const unionCount = sharedTokens.length + onlyInA.length + onlyInB.length;
  const jaccard = unionCount > 0 ? sharedTokens.length / unionCount : 0;

  // Same words in a DIFFERENT order -> do NOT merge automatically
  if (onlyInA.length === 0 && onlyInB.length === 0) {
    return {
      isSameHabit: false,
      score: 0.72,
      sharedTokens,
      onlyInA,
      onlyInB,
      reason: "different_word_order",
    };
  }

  // Both habits have distinct non-overlapping words (e.g. "قراءة القرآن" vs "قراءة كتاب")
  if (onlyInA.length > 0 && onlyInB.length > 0) {
    return {
      isSameHabit: false,
      score: Number((jaccard * 0.65).toFixed(3)),
      sharedTokens,
      onlyInA,
      onlyInB,
      reason: "distinct_conflicting_tokens",
    };
  }

  return {
    isSameHabit: false,
    score: Number((0.6 + jaccard * 0.25).toFixed(3)),
    sharedTokens,
    onlyInA,
    onlyInB,
    reason: "partial_subset",
  };
}

/**
 * Structured Arabic Habit Normalizer & Matcher returning the JSON comparison payload.
 */
export function matchArabicHabits(
  habit1: string,
  habit2: string
): ArabicHabitMatchJson {
  const parsed1 = extractHabitTokens(habit1);
  const parsed2 = extractHabitTokens(habit2);
  const cmp = compareHabitNames(habit1, habit2);
  const matchedWords = areTokensEqualInOrder(parsed1, parsed2);

  let reason = "Words differ in root or meaning.";
  if (cmp.reason === "exact_normalized") {
    reason = "Normalized words match identically word-by-word in order.";
  } else if (cmp.reason === "different_word_order") {
    reason = "Same words appear in a different order, which may change meaning.";
  } else if (cmp.reason === "distinct_conflicting_tokens") {
    reason = "Habits share a word but contain distinct qualifying words.";
  } else if (cmp.reason === "partial_subset") {
    reason = "One habit has additional qualifying words.";
  } else if (cmp.reason === "empty") {
    reason = "One or both habit names are empty.";
  }

  return {
    habit_1_normalized: matchedWords ? matchedWords.join(" ") : parsed1.collapsedText,
    habit_2_normalized: matchedWords ? matchedWords.join(" ") : parsed2.collapsedText,
    is_same_habit: cmp.isSameHabit,
    reason,
  };
}

export function findDuplicateHabit<
  T extends { nameAr: string; nameEn: string }
>(candidateTitle: string, habits: readonly T[]): T | null {
  for (const habit of habits) {
    const cmpAr = compareHabitNames(candidateTitle, habit.nameAr);
    if (cmpAr.isSameHabit) return habit;

    if (habit.nameEn && habit.nameEn !== habit.nameAr) {
      const cmpEn = compareHabitNames(candidateTitle, habit.nameEn);
      if (cmpEn.isSameHabit) return habit;
    }
  }
  return null;
}

/**
 * Finds the best matching habit/task for completion or deletion, avoiding false positives
 * when multiple items share the same word (e.g., "قراءة القرآن" vs "قراءة كتاب").
 */
export function findBestNamedItemMatch<T>(
  query: string,
  items: readonly T[],
  getNames: (item: T) => readonly string[]
): HabitSearchResult<T> {
  const parsedQuery = extractHabitTokens(query);
  if (parsedQuery.rawTokens.length === 0) {
    return { match: null, ambiguous: false, candidates: [], score: 0 };
  }

  const exactMatches: Array<{ item: T; score: number }> = [];
  const subsetMatches: Array<{ item: T; score: number }> = [];
  const partialMatches: Array<{ item: T; score: number }> = [];

  for (const item of items) {
    const names = getNames(item).filter((n) => Boolean(n && n.trim()));
    let bestCmp: HabitComparisonResult | null = null;
    let queryIsSubsetOfName = false;

    for (const name of names) {
      const cmp = compareHabitNames(query, name);
      if (!bestCmp || cmp.score > bestCmp.score) {
        bestCmp = cmp;
      }
      if (cmp.onlyInA.length === 0 && cmp.sharedTokens.length > 0) {
        queryIsSubsetOfName = true;
      }
    }

    if (!bestCmp || bestCmp.sharedTokens.length === 0) continue;

    if (bestCmp.isSameHabit) {
      exactMatches.push({ item, score: bestCmp.score });
    } else if (queryIsSubsetOfName) {
      subsetMatches.push({ item, score: bestCmp.score });
    } else if (bestCmp.onlyInA.length === 0 || bestCmp.onlyInB.length === 0) {
      partialMatches.push({ item, score: bestCmp.score });
    }
  }

  if (exactMatches.length === 1) {
    return {
      match: exactMatches[0].item,
      ambiguous: false,
      candidates: [exactMatches[0].item],
      score: exactMatches[0].score,
    };
  }
  if (exactMatches.length > 1) {
    return {
      match: exactMatches[0].item,
      ambiguous: false,
      candidates: exactMatches.map((m) => m.item),
      score: exactMatches[0].score,
    };
  }

  if (subsetMatches.length === 1) {
    return {
      match: subsetMatches[0].item,
      ambiguous: false,
      candidates: [subsetMatches[0].item],
      score: subsetMatches[0].score,
    };
  }
  if (subsetMatches.length > 1) {
    return {
      match: null,
      ambiguous: true,
      candidates: subsetMatches.map((m) => m.item),
      score: subsetMatches[0].score,
    };
  }

  if (partialMatches.length === 1) {
    return {
      match: partialMatches[0].item,
      ambiguous: false,
      candidates: [partialMatches[0].item],
      score: partialMatches[0].score,
    };
  }
  if (partialMatches.length > 1) {
    return {
      match: null,
      ambiguous: true,
      candidates: partialMatches.map((m) => m.item),
      score: partialMatches[0].score,
    };
  }

  return { match: null, ambiguous: false, candidates: [], score: 0 };
}
