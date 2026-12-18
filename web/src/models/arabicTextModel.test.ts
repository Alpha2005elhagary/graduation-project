import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compareHabitNames,
  findBestNamedItemMatch,
  findDuplicateHabit,
  matchArabicHabits,
  normalizeArabicHabitToken,
  normalizeArabicText,
  sanitizeHabitDisplayTitle,
} from "./arabicTextModel";

test("normalizeArabicText ignores diacritics, grammatical case markers, shadda, tatweel, 3+ elongations, and punctuation", () => {
  assert.equal(normalizeArabicText("شـــــرْبُ المِيَاهِ!!"), "شرب المياه");
  assert.equal(normalizeArabicText("تَركُ التَّدْخِيييينِ؛"), "ترك التدخين");
  assert.equal(normalizeArabicText("مُمَآرَسَةُ الرِّيَاااضَةِ..."), "ممارسه الرياضه");
  assert.equal(normalizeArabicText("نَوْمُ ٨ سَاعَاتٍ؟"), "نوم 8 ساعات");
  assert.equal(normalizeArabicText("تدخينٌ تدخينٍ"), "تدخين تدخين");
  assert.equal(matchArabicHabits("تدخينًا", "تدخين").is_same_habit, true);
  assert.equal(matchArabicHabits("تدخينًا", "تدخين").habit_1_normalized, "تدخين");
  assert.equal(matchArabicHabits("تدخينٌ", "تدخين").is_same_habit, true);
  assert.equal(matchArabicHabits("تدخينٍ", "تدخين").is_same_habit, true);
});

test("normalizeArabicHabitToken strips leading definite 'ال' only when >3 letters remain and collapses 3+ stretched letters", () => {
  assert.equal(normalizeArabicHabitToken("التَّدْخِيييينِ"), "تدخين");
  assert.equal(normalizeArabicHabitToken("تدددخين"), "تدخين");
  assert.equal(normalizeArabicHabitToken("القرآااان"), "قران");
  assert.equal(normalizeArabicHabitToken("شرببب"), "شرب");
  assert.equal(normalizeArabicHabitToken("كتاااب"), "كتاب");
  // Preserve leading 'ال' when <= 3 letters remain ("الماء" -> "ماء" has 3 letters)
  assert.equal(normalizeArabicHabitToken("الماءِ"), "الماء");
  // Preserve hamza-initial words like "ألوان" rather than stripping "أل"
  assert.equal(normalizeArabicHabitToken("ألوان"), "الوان");
  // Preserve genuine 2-letter consonant roots like "سبب" or "محدد"
  assert.equal(normalizeArabicHabitToken("محدد"), "محدد");
});

test("compareHabitNames and matchArabicHabits match all specification examples accurately", () => {
  const ex1 = matchArabicHabits("التَّدْخِينِ", "تدخين");
  assert.equal(ex1.habit_1_normalized, "تدخين");
  assert.equal(ex1.habit_2_normalized, "تدخين");
  assert.equal(ex1.is_same_habit, true);

  const ex2 = matchArabicHabits("شُرْبُ الماءِ", "شرب الماء");
  assert.equal(ex2.habit_1_normalized, "شرب الماء");
  assert.equal(ex2.habit_2_normalized, "شرب الماء");
  assert.equal(ex2.is_same_habit, true);

  const ex3 = matchArabicHabits("قراءةٌ يوميًّا", "القراءة يوميا");
  assert.equal(ex3.is_same_habit, true);

  const ex4 = matchArabicHabits("تدخين", "تدريب");
  assert.equal(ex4.is_same_habit, false);

  // Trailing punctuation duplicate (e.g. "التدخين ." vs "التدخين")
  const exPunct = matchArabicHabits("التدخين .", "التدخين");
  assert.equal(exPunct.is_same_habit, true);

  // Tatweel and 3+ elongation
  assert.equal(compareHabitNames("تـــدخين", "تدخين").isSameHabit, true);
  assert.equal(compareHabitNames("تدخييييين", "تدخين").isSameHabit, true);

  // Different word order in a sentence must NOT merge
  const reordered = compareHabitNames("شرب الماء قبل القهوة", "شرب القهوة قبل الماء");
  assert.equal(reordered.isSameHabit, false);
  assert.equal(reordered.reason, "different_word_order");
});

test("compareHabitNames distinguishes very similar habits that share the same word", () => {
  const quranVsBook = compareHabitNames("قراءة القرآن", "قراءة كتاب");
  assert.equal(quranVsBook.isSameHabit, false);
  assert.equal(quranVsBook.reason, "distinct_conflicting_tokens");

  assert.equal(compareHabitNames("شرب الماء", "شرب الشاي").isSameHabit, false);
  assert.equal(compareHabitNames("ترك التدخين", "ترك السكر").isSameHabit, false);
  assert.equal(compareHabitNames("تمارين الصباح", "تمارين المساء").isSameHabit, false);
  assert.equal(compareHabitNames("مذاكرة الرياضيات", "مذاكرة الفيزياء").isSameHabit, false);
});

test("findDuplicateHabit blocks true duplicates with diacritics, tatweel, elongation, or punctuation while allowing distinct shared-word habits", () => {
  const existingHabits = [
    { id: "h0", nameAr: "التدخين", nameEn: "Smoking" },
    { id: "h1", nameAr: "قراءة القرآن", nameEn: "Read Quran" },
    { id: "h2", nameAr: "شرب المياه", nameEn: "Drink Water" },
  ];

  // Different habit containing same word "قراءة" -> NOT duplicate
  assert.equal(findDuplicateHabit("قراءة كتاب", existingHabits), null);
  assert.equal(findDuplicateHabit("شرب القهوة", existingHabits), null);

  // Exact duplicate variants -> IS duplicate
  assert.equal(findDuplicateHabit("التدخين .", existingHabits)?.id, "h0");
  assert.equal(findDuplicateHabit("تَدْخِينٌ", existingHabits)?.id, "h0");
  assert.equal(findDuplicateHabit("تـــدخييييين", existingHabits)?.id, "h0");
  assert.equal(findDuplicateHabit("قِرَاءَةُ القُرْآااانِ!!", existingHabits)?.id, "h1");
  assert.equal(findDuplicateHabit("شـــرْبُ الميَاهِ...", existingHabits)?.id, "h2");
});

test("findBestNamedItemMatch resolves specific shared-word targets accurately and flags ambiguous single-word queries", () => {
  const existingHabits = [
    { id: "h1", nameAr: "قراءة القرآن", nameEn: "Read Quran" },
    { id: "h2", nameAr: "قراءة كتاب", nameEn: "Read Book" },
    { id: "h3", nameAr: "ترك التدخين", nameEn: "Quit Smoking" },
  ];

  const bookRes = findBestNamedItemMatch(
    "قرآءة الكتااابّ!!",
    existingHabits,
    (h) => [h.nameAr, h.nameEn]
  );
  assert.equal(bookRes.ambiguous, false);
  assert.equal(bookRes.match?.id, "h2");

  const smokeRes = findBestNamedItemMatch(
    "ترك التَّدخييين",
    existingHabits,
    (h) => [h.nameAr, h.nameEn]
  );
  assert.equal(smokeRes.ambiguous, false);
  assert.equal(smokeRes.match?.id, "h3");

  // Querying just "قراءة" matches both h1 and h2 -> must report ambiguous instead of deleting the wrong one
  const ambiguousRes = findBestNamedItemMatch(
    "قراءة",
    existingHabits,
    (h) => [h.nameAr, h.nameEn]
  );
  assert.equal(ambiguousRes.ambiguous, true);
  assert.equal(ambiguousRes.match, null);
  assert.equal(ambiguousRes.candidates.length, 2);
});

test("sanitizeHabitDisplayTitle trims stray leading/trailing punctuation", () => {
  assert.equal(sanitizeHabitDisplayTitle("  التدخين .  "), "التدخين");
  assert.equal(sanitizeHabitDisplayTitle("قراءة كتاب!"), "قراءة كتاب");
});
