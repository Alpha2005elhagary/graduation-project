import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkAppHabitDuplicate,
  checkHabitDuplicates,
  clearHabitNameTranslationCache,
  detectComplainedAddictionHabit,
  doesHabitNeedBilingualTranslation,
  doesTaskNeedBilingualTranslation,
  findSavedDuplicatePairs,
  findSemanticDuplicate,
  findSemanticDuplicateWithJudge,
  getIncompleteTitleError,
  hasAddictionComplaintSignal,
  isIncompleteHabitTitle,
  isProperNounHabitName,
  mergeHabitWithBilingualNames,
  parseHabitConcept,
  pickHabitToKeep,
  reconcileInconsistentHabitNames,
  requestHabitNameTranslationFromEndpoint,
  resolveHabitBilingualNames,
  resolveHabitBilingualNamesSync,
  resolveHabitBilingualNamesWithRetry,
} from "./habitDuplicateModel";

test("Section 1 & 2: normalizes Arabic, English, Franco-Arabic, wrappers, and attachment verbs to canonical core subjects", () => {
  assert.equal(parseHabitConcept("الاقلاع عن الشيشه", "quit").coreSubjectKey, "shisha");
  assert.equal(parseHabitConcept("شيشة", "quit").coreSubjectKey, "shisha");
  assert.equal(parseHabitConcept("نرجيلة", null).coreSubjectKey, "shisha");
  assert.equal(parseHabitConcept("sheesha", null).coreSubjectKey, "shisha");
  assert.equal(parseHabitConcept("hookah", null).coreSubjectKey, "shisha");
  assert.equal(parseHabitConcept("تدخين الشيشة", null).coreSubjectKey, "shisha");
  assert.equal(parseHabitConcept("شرب الشيشة", null).coreSubjectKey, "shisha");

  assert.equal(parseHabitConcept("بطّل سجاير", null).coreSubjectKey, "smoking");
  assert.equal(parseHabitConcept("smoke-free", null).coreSubjectKey, "smoking");
  assert.equal(parseHabitConcept("smoke-free", null).typeUsed, "quit");
  assert.equal(parseHabitConcept("smoke-free", null).typeSource, "inferred");

  assert.equal(parseHabitConcept("شرب الماء", "build").coreSubjectKey, "water");
  assert.equal(parseHabitConcept("مية", "build").coreSubjectKey, "water");
  assert.equal(parseHabitConcept("water", "build").coreSubjectKey, "water");

  assert.equal(
    parseHabitConcept("الابتعاد عن مواقع التواصل", null).coreSubjectKey,
    "social_media"
  );
  assert.equal(parseHabitConcept("السوشيال", null).coreSubjectKey, "social_media");
});

test("Section 3: infers quit for bare vices and explicit quit wrappers while marking opposite types as conflict", () => {
  const bareShisha = parseHabitConcept("شيشة", null);
  assert.equal(bareShisha.typeUsed, "quit");
  assert.equal(bareShisha.typeSource, "inferred");

  const bareReading = parseHabitConcept("قراءة", null);
  assert.equal(bareReading.typeUsed, "unknown");
  assert.equal(bareReading.typeSource, "unknown");

  const explicitQuit = parseHabitConcept("الامتناع عن القراءة", null);
  assert.equal(explicitQuit.typeUsed, "quit");
  assert.equal(explicitQuit.typeSource, "inferred");

  const conflictRes = checkHabitDuplicates(
    { name: "شيشة", type: "quit" },
    [{ id: "h1", name: "ممارسة الشيشة", type: "build", streakDays: 2 }]
  );
  assert.equal(conflictRes.has_duplicate, false);
  assert.equal(conflictRes.matches[0].relation, "conflict");
  assert.equal(conflictRes.matches[0].is_same_habit, false);
  assert.equal(conflictRes.suggested_message_ar, null);
});

test("Section 4 & 7: all specification examples return exact relation, confidence, and reason", () => {
  // 1. new "الاقلاع عن الشيشه" (quit) vs existing "شيشة" (quit) -> same, 0.95
  const ex1 = checkHabitDuplicates(
    { name: "الاقلاع عن الشيشه", type: "quit" },
    [{ id: "h1", name: "شيشة", type: "quit", streakDays: 5 }]
  );
  assert.equal(ex1.has_duplicate, true);
  assert.equal(ex1.matches[0].relation, "same");
  assert.equal(ex1.matches[0].is_same_habit, true);
  assert.equal(ex1.matches[0].confidence, 0.95);
  assert.equal(ex1.matches[0].keep_id, "h1");
  assert.equal(ex1.matches[0].suggested_display_name, "الاقلاع عن الشيشه");
  assert.equal(
    ex1.suggested_message_ar,
    "في عادة بنفس المعنى متسجلة: «شيشة». تحب ندمجهم؟"
  );
  assert.equal(ex1.suggested_message_ar?.includes("عندك"), false);
  assert.equal(ex1.suggested_message_ar?.includes("معاك"), false);
  assert.equal(ex1.suggested_message_ar?.includes("ليك"), false);

  // 2. new "ترك الشيشة" vs existing "نرجيلة" -> same (synonyms)
  const ex2 = checkHabitDuplicates(
    { name: "ترك الشيشة", type: null },
    [{ id: "h2", name: "نرجيلة", type: null, streakDays: 3 }]
  );
  assert.equal(ex2.has_duplicate, true);
  assert.equal(ex2.matches[0].relation, "same");
  assert.equal(ex2.matches[0].suggested_display_name, "ترك الشيشة");

  // 3. new "بطّل سجاير" vs existing "التدخين" -> same
  const ex3 = checkHabitDuplicates(
    { name: "بطّل سجاير", type: null },
    [{ id: "h3", name: "التدخين", type: null, streakDays: 10 }]
  );
  assert.equal(ex3.has_duplicate, true);
  assert.equal(ex3.matches[0].relation, "same");

  // 4. new "تقليل الشيشة" vs existing "الاقلاع عن الشيشة" -> related (reduce != quit)
  const ex4 = checkHabitDuplicates(
    { name: "تقليل الشيشة", type: "quit" },
    [{ id: "h4", name: "الاقلاع عن الشيشة", type: "quit", streakDays: 7 }]
  );
  assert.equal(ex4.has_duplicate, false);
  assert.equal(ex4.matches[0].relation, "related");
  assert.equal(ex4.matches[0].is_same_habit, false);
  assert.equal(
    ex4.suggested_message_ar,
    "في عادة قريبة منها: «الاقلاع عن الشيشة». تحب نخليهم عادتين منفصلتين؟"
  );

  // 5. new "ترك الشيشة" vs existing "ترك التدخين" -> related (different products)
  const ex5 = checkHabitDuplicates(
    { name: "ترك الشيشة", type: "quit" },
    [{ id: "h5", name: "ترك التدخين", type: "quit", streakDays: 4 }]
  );
  assert.equal(ex5.has_duplicate, false);
  assert.equal(ex5.matches[0].relation, "related");

  // 6. new "شرب الماء" (build) vs existing "مية" (build) -> same
  const ex6 = checkHabitDuplicates(
    { name: "شرب الماء", type: "build" },
    [{ id: "h6", name: "مية", type: "build", streakDays: 8 }]
  );
  assert.equal(ex6.has_duplicate, true);
  assert.equal(ex6.matches[0].relation, "same");
  assert.equal(ex6.matches[0].suggested_display_name, "شرب الماء");

  // 7. new "شرب الماء" vs existing "شرب الشاي" -> different
  const ex7 = checkHabitDuplicates(
    { name: "شرب الماء", type: "build" },
    [{ id: "h7", name: "شرب الشاي", type: "build", streakDays: 2 }]
  );
  assert.equal(ex7.has_duplicate, false);
  assert.equal(ex7.matches[0].relation, "different");
  assert.equal(ex7.suggested_message_ar, null);
});

test("Section 4: ignores frequency words, preserves place/time/quantity qualifiers, and detects subset vs distinct shared-verb habits", () => {
  // Frequency words ignored -> same
  const freq = checkHabitDuplicates(
    { name: "شرب الماء كل يوم", type: "build" },
    [{ id: "f1", name: "شرب المياه يومياً", type: "build", streakDays: 1 }]
  );
  assert.equal(freq.matches[0].relation, "same");

  // Place qualifier -> related
  const place = checkHabitDuplicates(
    { name: "شيشة في الشغل", type: "quit" },
    [{ id: "p1", name: "شيشة", type: "quit", streakDays: 1 }]
  );
  assert.equal(place.matches[0].relation, "related");

  // Quantity qualifier -> related
  const qty = checkHabitDuplicates(
    { name: "شرب 3 لتر ماء", type: "build" },
    [{ id: "q1", name: "شرب الماء", type: "build", streakDays: 1 }]
  );
  assert.equal(qty.matches[0].relation, "related");

  // Subset: "قراءة" vs "قراءة القرآن" -> related
  const subset = checkHabitDuplicates(
    { name: "قراءة", type: "build" },
    [{ id: "s1", name: "قراءة القرآن", type: "build", streakDays: 6 }]
  );
  assert.equal(subset.matches[0].relation, "related");

  // Distinct objects sharing verb: "قراءة كتاب" vs "قراءة القرآن" -> different
  const distinctObjs = checkHabitDuplicates(
    { name: "قراءة كتاب", type: "build" },
    [{ id: "d1", name: "قراءة القرآن", type: "build", streakDays: 6 }]
  );
  assert.equal(distinctObjs.matches[0].relation, "different");
});

test("Section 5: keeps higher streakDays habit or first listed when equal, and app adapter evaluates English titles too", () => {
  const hOlder = { id: "old", name: "شيشة", streakDays: 5 };
  const hHigher = { id: "high", name: "نرجيلة", streakDays: 12 };
  const hTie = { id: "tie", name: "شيشه", streakDays: 5 };

  assert.equal(pickHabitToKeep(hOlder, hHigher).id, "high");
  assert.equal(pickHabitToKeep(hOlder, hTie).id, "old");

  const multi = checkHabitDuplicates(
    { name: "الاقلاع عن الشيشة", type: "quit" },
    [hOlder, hHigher]
  );
  assert.equal(multi.matches[0].keep_id, "high");
  assert.equal(multi.matches[1].keep_id, "high");

  const appCheck = checkAppHabitDuplicate(
    { name: "sheesha", type: "quit" },
    [
      {
        id: "app-1",
        nameAr: "شيشة",
        nameEn: "Shisha",
        type: "quit",
        streakDays: 9,
      },
    ]
  );
  assert.equal(appCheck.sameHabit?.id, "app-1");
  assert.equal(appCheck.sameMatch?.keep_id, "app-1");
});

test("detectComplainedAddictionHabit detects new addiction complaints and skips already tracked habits", () => {
  const activeHabits = [
    {
      id: "smoking",
      nameAr: "التدخين",
      nameEn: "Quit Smoking",
      type: "quit" as const,
      streakDays: 6,
    },
  ];

  // Complaining about a NEW addiction ("الشيشة" is distinct from "التدخين") proposes adding it
  const newShisha = detectComplainedAddictionHabit(
    "أنا مدمن شيشة وتعبان منها ومش عارف أبطل",
    activeHabits,
    "ar"
  );
  assert.ok(newShisha);
  assert.equal(newShisha.title, "الإقلاع عن الشيشة");
  assert.equal(newShisha.type, "quit");
  assert.equal(newShisha.category, "health");

  // Complaining about an ALREADY tracked addiction ("التدخين" / "سجاير") returns null
  const existingSmoking = detectComplainedAddictionHabit(
    "أعاني من إدمان التدخين ومش قادر أبطل سجاير",
    activeHabits,
    "ar"
  );
  assert.equal(existingSmoking, null);

  // English social media complaint
  const socialMedia = detectComplainedAddictionHabit(
    "I'm addicted to social media and can't stop scrolling at night",
    activeHabits,
    "en"
  );
  assert.ok(socialMedia);
  assert.equal(socialMedia.title, "Quit Social Media");
  assert.equal(socialMedia.type, "quit");
  assert.equal(socialMedia.category, "social");

  // Custom unlisted addiction extraction
  const customAddiction = detectComplainedAddictionHabit(
    "بعاني من إدمان القهوة التركي كل يوم",
    activeHabits,
    "ar"
  );
  assert.ok(customAddiction);
  assert.equal(customAddiction.title, "الإقلاع عن القهوة");

  // Pure info question or explicit add command does NOT trigger passive addiction proposal
  assert.equal(hasAddictionComplaintSignal("ما هي أضرار التدخين؟"), false);
  assert.equal(hasAddictionComplaintSignal("أضف عادة شرب الماء"), false);
  assert.equal(
    detectComplainedAddictionHabit("أضف عادة الإقلاع عن الشيشة", activeHabits, "ar"),
    null
  );
});

test("resolveHabitBilingualNamesSync resolves Arabic, English, and Franco habit titles to localized Ar/En pairs", () => {
  for (const input of ["شيشه", "شيشة", "الشيشة", "shisha", "hookah"]) {
    const res = resolveHabitBilingualNamesSync(input, "quit");
    assert.deepEqual(
      { nameAr: res.nameAr, nameEn: res.nameEn, matchedCanonical: res.matchedCanonical },
      { nameAr: "الشيشة", nameEn: "Shisha", matchedCanonical: true },
      input
    );
  }

  const tarkShisha = resolveHabitBilingualNamesSync("ترك الشيشة", "quit");
  assert.equal(tarkShisha.nameAr, "ترك الشيشة");
  assert.equal(tarkShisha.nameEn, "Quit Shisha");
  assert.equal(tarkShisha.matchedCanonical, true);

  const quitShisha = resolveHabitBilingualNamesSync("الإقلاع عن الشيشة", "quit");
  assert.equal(quitShisha.nameAr, "الإقلاع عن الشيشة");
  assert.equal(quitShisha.nameEn, "Quit Shisha");
  assert.equal(quitShisha.matchedCanonical, true);

  const reduceCoffee = resolveHabitBilingualNamesSync("تقليل القهوة", "quit");
  assert.equal(reduceCoffee.nameAr, "تقليل القهوة");
  assert.equal(reduceCoffee.nameEn, "Reduce Coffee");
  assert.equal(reduceCoffee.matchedCanonical, true);

  const water = resolveHabitBilingualNamesSync("شرب الماء", "build");
  assert.equal(water.nameAr, "الماء");
  assert.equal(water.nameEn, "Water");
  assert.equal(water.matchedCanonical, true);

  const quran = resolveHabitBilingualNamesSync("قراءة القرآن", "build");
  assert.equal(quran.nameAr, "قراءة القرآن");
  assert.equal(quran.nameEn, "Reading Quran");
  assert.equal(quran.matchedCanonical, true);

  const unknown = resolveHabitBilingualNamesSync("تعلم التصوير الفوتوغرافي", "build");
  assert.equal(unknown.nameAr, "تعلم التصوير الفوتوغرافي");
  assert.equal(unknown.nameEn, "تعلم التصوير الفوتوغرافي");
  assert.equal(unknown.matchedCanonical, false);
  assert.equal(unknown.translationPending, true);

  const ibtiadShisha = resolveHabitBilingualNamesSync("الابتعاد عن الشيشة", "quit");
  assert.equal(ibtiadShisha.nameAr, "الابتعاد عن الشيشة");
  assert.equal(ibtiadShisha.nameEn, "Quit Shisha");
  assert.equal(ibtiadShisha.matchedCanonical, true);

  const reverseQuitShisha = resolveHabitBilingualNamesSync("Quit Shisha", "quit");
  assert.equal(reverseQuitShisha.nameEn, "Quit Shisha");
  assert.equal(reverseQuitShisha.nameAr, "الإقلاع عن الشيشة");
  assert.equal(reverseQuitShisha.matchedCanonical, true);

  const reduceShishaAr = resolveHabitBilingualNamesSync("تقليل الشيشة", "quit");
  assert.equal(reduceShishaAr.nameAr, "تقليل الشيشة");
  assert.equal(reduceShishaAr.nameEn, "Reduce Shisha");

  const reduceShishaEn = resolveHabitBilingualNamesSync("Reduce Shisha", "quit");
  assert.equal(reduceShishaEn.nameAr, "تقليل الشيشة");
  assert.equal(reduceShishaEn.nameEn, "Reduce Shisha");
});

test("mergeHabitWithBilingualNames keeps nameAr & nameEn synchronized while preserving streakDays, checkIns, and id", () => {
  const existingCheckIns = [
    { id: "ci-1", outcome: "overcame", mood: 7, craving: 5, timestamp: "اليوم" },
    { id: "ci-2", outcome: "succeeded", mood: 8, craving: 3, timestamp: "أمس" },
  ];
  const existingHabit = {
    id: "h-shisha-1",
    nameAr: "الشيشة",
    nameEn: "Shisha",
    type: "quit" as const,
    streakDays: 14,
    goalDays: 30,
    checkIns: existingCheckIns,
  };

  // Core bug regression: merging "الابتعاد عن الشيشة" must update BOTH nameAr AND nameEn
  const merged = mergeHabitWithBilingualNames(existingHabit, "الابتعاد عن الشيشة");
  assert.ok(merged);
  assert.equal(merged.habit.nameAr, "الابتعاد عن الشيشة");
  assert.equal(merged.habit.nameEn, "Quit Shisha");
  assert.equal(merged.habit.id, "h-shisha-1");
  assert.equal(merged.habit.streakDays, 14);
  assert.equal(merged.habit.goalDays, 30);
  assert.deepEqual(merged.habit.checkIns, existingCheckIns);

  // Reverse language merge ("Quit Shisha") updates both fields cleanly
  const reverseMerged = mergeHabitWithBilingualNames(existingHabit, "Quit Shisha");
  assert.ok(reverseMerged);
  assert.equal(reverseMerged.habit.nameEn, "Quit Shisha");
  assert.equal(reverseMerged.habit.nameAr, "الإقلاع عن الشيشة");
  assert.equal(reverseMerged.habit.streakDays, 14);

  // Unknown non-canonical subject: safe synchronous fallback with no errors
  const unknownMerged = mergeHabitWithBilingualNames(
    {
      id: "h-custom",
      nameAr: "عادة مخصصة قديمة",
      nameEn: "Old Custom Habit",
      type: "build" as const,
      streakDays: 5,
      checkIns: existingCheckIns,
    },
    "تنظيم المكتب يومياً"
  );
  assert.ok(unknownMerged);
  assert.equal(unknownMerged.resolved.matchedCanonical, false);
  assert.equal(unknownMerged.habit.nameAr, "تنظيم المكتب يومياً");
  assert.equal(unknownMerged.habit.nameEn, "تنظيم المكتب يومياً");
  assert.equal(unknownMerged.habit.streakDays, 5);
  assert.deepEqual(unknownMerged.habit.checkIns, existingCheckIns);
});

test("reconcileInconsistentHabitNames migrates previously merged contradictory habits without touching consistent ones", () => {
  // 1. Contradictory wrapper mismatch from pre-fix merge: "الابتعاد عن الشيشة" vs "Shisha"
  const brokenMerged = reconcileInconsistentHabitNames({
    nameAr: "الابتعاد عن الشيشة",
    nameEn: "Shisha",
    type: "quit",
  });
  assert.equal(brokenMerged.changed, true);
  assert.equal(brokenMerged.habit.nameAr, "الابتعاد عن الشيشة");
  assert.equal(brokenMerged.habit.nameEn, "Quit Shisha");

  // 2. Contradictory reverse wrapper mismatch: "الشيشة" vs "Quit Shisha"
  const brokenReverse = reconcileInconsistentHabitNames({
    nameAr: "الشيشة",
    nameEn: "Quit Shisha",
    type: "quit",
  });
  assert.equal(brokenReverse.changed, true);
  assert.equal(brokenReverse.habit.nameAr, "الإقلاع عن الشيشة");
  assert.equal(brokenReverse.habit.nameEn, "Quit Shisha");

  // 3. Contradictory canonical subjects: "الشيشة" vs "Smoking"
  const brokenSubjects = reconcileInconsistentHabitNames({
    nameAr: "الشيشة",
    nameEn: "Smoking",
    type: "quit",
  });
  assert.equal(brokenSubjects.changed, true);
  assert.equal(brokenSubjects.habit.nameAr, "الشيشة");
  assert.equal(brokenSubjects.habit.nameEn, "Shisha");

  // 4. Legacy single-language duplicate fields: "شيشه" / "شيشه"
  const legacySingle = reconcileInconsistentHabitNames({
    nameAr: "شيشه",
    nameEn: "شيشه",
    type: "quit",
  });
  assert.equal(legacySingle.changed, true);
  assert.equal(legacySingle.habit.nameAr, "الشيشة");
  assert.equal(legacySingle.habit.nameEn, "Shisha");

  // 5. Consistent habits MUST stay untouched
  const consistentPairs = [
    { nameAr: "الشيشة", nameEn: "Shisha", type: "quit" as const },
    { nameAr: "الابتعاد عن الشيشة", nameEn: "Quit Shisha", type: "quit" as const },
    { nameAr: "ترك الشيشة", nameEn: "Quit Shisha", type: "quit" as const },
    { nameAr: "القراءة قبل النوم", nameEn: "Evening Reading", type: "build" as const },
    { nameAr: "تجنب السكر المضاف", nameEn: "No Added Sugar", type: "quit" as const },
    { nameAr: "عزف الجيتار", nameEn: "Play Guitar", type: "build" as const },
  ];
  for (const h of consistentPairs) {
    const res = reconcileInconsistentHabitNames(h);
    assert.equal(res.changed, false, `${h.nameAr} / ${h.nameEn}`);
    assert.equal(res.habit.nameAr, h.nameAr);
    assert.equal(res.habit.nameEn, h.nameEn);
  }
});

test("1. Expanded offline dictionary & translation endpoint resolve المخدرات and new common subjects", async () => {
  clearHabitNameTranslationCache();

  // Offline dictionary coverage for newly added subjects
  const dictCases: Array<[string, "quit" | "build", string, string]> = [
    ["المخدرات", "quit", "المخدرات", "Drugs"],
    ["ترك المخدرات", "quit", "ترك المخدرات", "Quit Drugs"],
    ["حشيش", "quit", "الحشيش", "Cannabis"],
    ["ألعاب الفيديو", "quit", "ألعاب الفيديو", "Video Games"],
    ["ألعاب الموبايل", "quit", "ألعاب الموبايل", "Mobile Games"],
    ["الأفلام", "quit", "الأفلام والمسلسلات", "Movies & Netflix"],
    ["النوم المبكر", "build", "النوم المبكر", "Early Sleep"],
    ["التنظيم", "build", "التنظيم والترتيب", "Organizing"],
  ];
  for (const [input, type, expectedAr, expectedEn] of dictCases) {
    const syncRes = resolveHabitBilingualNamesSync(input, type);
    assert.equal(syncRes.matchedCanonical, true, input);
    assert.equal(syncRes.nameAr, expectedAr, input);
    assert.equal(syncRes.nameEn, expectedEn, input);
    assert.equal(syncRes.translationPending, false, input);
  }

  // Mocked POST /api/habits/translate-name test for "المخدرات" -> { nameAr: "المخدرات", nameEn: "Drugs" }
  let endpointCalls = 0;
  const mockedFetch = (async () => {
    endpointCalls++;
    return new Response(
      JSON.stringify({ nameAr: "المخدرات", nameEn: "Drugs" }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  const translated = await requestHabitNameTranslationFromEndpoint("المخدرات", {
    fetchFn: mockedFetch,
  });
  assert.equal(endpointCalls, 1);
  assert.equal(translated.nameAr, "المخدرات");
  assert.equal(translated.nameEn, "Drugs");
  assert.equal(translated.translationPending, false);
});

test("2. Endpoint failure falls back safely with translationPending=true and resolves on retry", async () => {
  clearHabitNameTranslationCache();

  // Synchronous creation does not block and flags pending translation
  const syncPending = resolveHabitBilingualNamesSync("اليوجا الصباحية", "build");
  assert.equal(syncPending.nameAr, "اليوجا الصباحية");
  assert.equal(syncPending.nameEn, "اليوجا الصباحية");
  assert.equal(syncPending.translationPending, true);

  let attemptCount = 0;
  const flakyFetch = (async () => {
    attemptCount++;
    if (attemptCount === 1) {
      throw new Error("Network offline");
    }
    if (attemptCount === 2) {
      return new Response(
        JSON.stringify({
          nameAr: "اليوجا الصباحية",
          nameEn: "اليوجا الصباحية",
          fallback: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({ nameAr: "اليوجا الصباحية", nameEn: "Morning Yoga" }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  // Single failed call returns original text + translationPending: true
  const failedOnce = await resolveHabitBilingualNames("اليوجا الصباحية", {
    type: "build",
    fetchFn: flakyFetch,
  });
  assert.equal(attemptCount, 1);
  assert.equal(failedOnce.nameAr, "اليوجا الصباحية");
  assert.equal(failedOnce.nameEn, "اليوجا الصباحية");
  assert.equal(failedOnce.translationPending, true);

  // Retrying resolves cleanly once endpoint recovers
  const retried = await resolveHabitBilingualNamesWithRetry("اليوجا الصباحية", {
    type: "build",
    fetchFn: flakyFetch,
    maxRetries: 2,
    retryDelaysMs: [0, 0],
  });
  assert.equal(attemptCount, 3);
  assert.equal(retried.nameAr, "اليوجا الصباحية");
  assert.equal(retried.nameEn, "Morning Yoga");
  assert.equal(retried.translationPending, false);
});

test("3. Self-healing detects and upgrades old single-script and wrong-script habits and tasks", async () => {
  clearHabitNameTranslationCache();

  // Old broken habit stored with Arabic in both fields for a canonical item ("المخدرات")
  const brokenCanonical = reconcileInconsistentHabitNames({
    nameAr: "المخدرات",
    nameEn: "المخدرات",
    type: "quit",
  });
  assert.equal(brokenCanonical.changed, true);
  assert.equal(brokenCanonical.habit.nameAr, "المخدرات");
  assert.equal(brokenCanonical.habit.nameEn, "Drugs");
  assert.equal(brokenCanonical.needsAsyncTranslation, false);

  // Old broken non-canonical habit ("اليوجا الصباحية" / "اليوجا الصباحية") triggers background healing
  const brokenCustomInput: {
    nameAr: string;
    nameEn: string;
    type?: "quit" | "build";
    translationPending?: boolean;
  } = {
    nameAr: "اليوجا الصباحية",
    nameEn: "اليوجا الصباحية",
    type: "build",
  };
  const brokenCustom = reconcileInconsistentHabitNames(brokenCustomInput);
  assert.equal(brokenCustom.changed, true);
  assert.equal(brokenCustom.habit.translationPending, true);
  assert.equal(brokenCustom.needsAsyncTranslation, true);
  assert.equal(
    doesHabitNeedBilingualTranslation(brokenCustom.habit),
    true
  );

  // Wrong-script pair (Arabic inside nameEn) is flagged for healing
  assert.equal(
    doesHabitNeedBilingualTranslation({
      nameAr: "التأمل العميق",
      nameEn: "التأمل العميق",
    }),
    true
  );
  assert.equal(
    doesHabitNeedBilingualTranslation({
      nameAr: "Deep Focus",
      nameEn: "التركيز العميق",
    }),
    true
  );

  // Tasks with single-script or wrong-script fields are also detected
  assert.equal(
    doesTaskNeedBilingualTranslation({
      titleAr: "مراجعة فاتورة الكهرباء",
      titleEn: "مراجعة فاتورة الكهرباء",
    }),
    true
  );
  assert.equal(
    doesTaskNeedBilingualTranslation({
      titleAr: "مراجعة فاتورة الكهرباء",
      titleEn: "Review Electricity Bill",
    }),
    false
  );
});

test("4. Client cache avoids duplicate endpoint calls for repeated unknown habit translations", async () => {
  clearHabitNameTranslationCache();

  let fetchCalls = 0;
  const countingFetch = (async () => {
    fetchCalls++;
    return new Response(
      JSON.stringify({ nameAr: "تنظيم الوقت", nameEn: "Time Management" }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  const first = await resolveHabitBilingualNames("تنظيم الوقت", {
    type: "build",
    fetchFn: countingFetch,
  });
  assert.equal(fetchCalls, 1);
  assert.equal(first.nameAr, "تنظيم الوقت");
  assert.equal(first.nameEn, "Time Management");

  const second = await resolveHabitBilingualNames("تنظيم الوقت", {
    type: "build",
    fetchFn: countingFetch,
  });
  assert.equal(fetchCalls, 1);
  assert.equal(second.nameAr, "تنظيم الوقت");
  assert.equal(second.nameEn, "Time Management");
  assert.equal(second.fromCache, true);
});

test("5. Dictionary items (شيشة, سكر, المخدرات, القهوة) resolve with zero endpoint calls", async () => {
  clearHabitNameTranslationCache();

  let fetchCalls = 0;
  const forbiddenFetch = (async () => {
    fetchCalls++;
    throw new Error("Should not call endpoint for dictionary items");
  }) as typeof fetch;

  for (const name of ["شيشة", "سكر", "المخدرات", "القهوة", "قراءة القرآن"]) {
    const res = await resolveHabitBilingualNames(name, {
      fetchFn: forbiddenFetch,
    });
    assert.equal(res.matchedCanonical, true, name);
    assert.equal(res.translationPending, false, name);
    assert.notEqual(res.nameAr, res.nameEn, name);
  }
  assert.equal(fetchCalls, 0);
});

test("6. Merging an unknown subject updates both nameAr and nameEn while preserving stats", async () => {
  clearHabitNameTranslationCache();

  const existing: {
    id: string;
    nameAr: string;
    nameEn: string;
    type: "build" | "quit";
    streakDays: number;
    translationPending?: boolean;
    checkIns: Array<{
      id: string;
      outcome: string;
      mood: number;
      craving: number;
      timestamp: string;
    }>;
  } = {
    id: "h-custom-yoga",
    nameAr: "يوجا",
    nameEn: "Yoga",
    type: "build",
    streakDays: 11,
    checkIns: [
      { id: "c1", outcome: "succeeded", mood: 9, craving: 1, timestamp: "Today" },
    ],
  };

  // Immediate sync merge marks translationPending for unknown custom name and keeps stats
  const syncMerged = mergeHabitWithBilingualNames(existing, "اليوجا الصباحية");
  assert.ok(syncMerged);
  assert.equal(syncMerged.habit.id, "h-custom-yoga");
  assert.equal(syncMerged.habit.streakDays, 11);
  assert.equal(syncMerged.habit.checkIns.length, 1);
  assert.equal(syncMerged.habit.translationPending, true);

  // Background translation finishes and updates BOTH nameAr & nameEn cleanly
  const asyncResolved = await resolveHabitBilingualNames("اليوجا الصباحية", {
    type: existing.type,
    fetchFn: (async () =>
      new Response(
        JSON.stringify({ nameAr: "اليوجا الصباحية", nameEn: "Morning Yoga" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch,
  });
  const finalized = {
    ...syncMerged.habit,
    nameAr: asyncResolved.nameAr,
    nameEn: asyncResolved.nameEn,
    translationPending: Boolean(asyncResolved.translationPending),
  };
  assert.equal(finalized.nameAr, "اليوجا الصباحية");
  assert.equal(finalized.nameEn, "Morning Yoga");
  assert.equal(finalized.translationPending, false);
  assert.equal(finalized.id, "h-custom-yoga");
  assert.equal(finalized.streakDays, 11);
  assert.equal(finalized.checkIns.length, 1);
});

test("7. Standalone proper nouns like TikTok stay intact without calling translation endpoint", async () => {
  clearHabitNameTranslationCache();

  assert.equal(isProperNounHabitName("TikTok"), true);
  assert.equal(isProperNounHabitName("Netflix"), true);
  assert.equal(doesHabitNeedBilingualTranslation({ nameAr: "TikTok", nameEn: "TikTok" }), false);

  let fetchCalls = 0;
  const forbiddenFetch = (async () => {
    fetchCalls++;
    throw new Error("Proper noun should never call translation endpoint");
  }) as typeof fetch;

  const res = await resolveHabitBilingualNames("TikTok", {
    type: "quit",
    fetchFn: forbiddenFetch,
  });
  assert.equal(fetchCalls, 0);
  assert.equal(res.nameAr, "TikTok");
  assert.equal(res.nameEn, "TikTok");
  assert.equal(res.isProperNoun, true);
  assert.equal(res.translationPending, false);
});

test("8. Shared semantic duplicate checker: habits same, related, different, and conflict", () => {
  // Habits same: "الماء" / "شرب كوب ماء", "مية" / "Water"
  assert.equal(
    findSemanticDuplicate("الماء", [{ id: "h1", name: "شرب كوب ماء", type: "build" }], "habit").relation,
    "same"
  );
  assert.equal(
    findSemanticDuplicate("شرب كوب ماء", [{ id: "h1", name: "الماء", type: "build" }], "habit").relation,
    "same"
  );
  assert.equal(
    findSemanticDuplicate("مية", [{ id: "h2", name: "Water", type: "build" }], "habit").relation,
    "same"
  );

  // Habits same (quit shisha variations)
  const existingQuitShisha = [{ id: "hs", name: "ترك الشيشة", type: "quit" as const, streakDays: 4 }];
  for (const variant of ["الاقلاع عن الشيشة", "شيشة", "الابتعاد عن الشيشة"]) {
    const res = findSemanticDuplicate({ name: variant, type: "quit" }, existingQuitShisha, "habit");
    assert.equal(res.relation, "same", variant);
    assert.equal(res.keepId, "hs", variant);
  }

  // Habits related: "شرب كوب ماء" vs "شرب 8 أكواب ماء", "تقليل الشيشة" vs "ترك الشيشة", "قراءة" vs "قراءة القرآن"
  assert.equal(
    findSemanticDuplicate("شرب كوب ماء", [{ id: "h3", name: "شرب 8 أكواب ماء", type: "build" }], "habit").relation,
    "related"
  );
  assert.equal(
    findSemanticDuplicate(
      { name: "تقليل الشيشة", type: "quit" },
      [{ id: "h4", name: "ترك الشيشة", type: "quit" }],
      "habit"
    ).relation,
    "related"
  );
  assert.equal(
    findSemanticDuplicate("قراءة", [{ id: "h5", name: "قراءة القرآن", type: "build" }], "habit").relation,
    "related"
  );

  // Habits different: "شرب الماء" vs "شرب الشاي"
  assert.equal(
    findSemanticDuplicate("شرب الماء", [{ id: "h6", name: "شرب الشاي", type: "build" }], "habit").relation,
    "different"
  );

  // Conflict: opposite quit vs build
  assert.equal(
    findSemanticDuplicate(
      { name: "شيشة", type: "quit" },
      [{ id: "h7", name: "تدخين الشيشة", type: "build" }],
      "habit"
    ).relation,
    "conflict"
  );
});

test("9. Shared semantic duplicate checker: tasks same, different, and active-only filtering", () => {
  // Tasks same: "ذاكر رياضيات" / "مذاكرة الرياضيات", "Call Ahmed" / "اتصل بأحمد"
  const studyRes = findSemanticDuplicate(
    "ذاكر رياضيات",
    [{ id: "t1", titleAr: "مذاكرة الرياضيات", titleEn: "Study Math", completed: false }],
    "task"
  );
  assert.equal(studyRes.relation, "same");
  assert.equal(studyRes.keepId, "t1");

  const callRes = findSemanticDuplicate(
    "Call Ahmed",
    [{ id: "t2", titleAr: "اتصل بأحمد", titleEn: "Call Ahmed", completed: false }],
    "task"
  );
  assert.equal(callRes.relation, "same");
  assert.equal(callRes.keepId, "t2");

  // Tasks different: "مذاكرة الرياضيات" vs "مذاكرة الفيزياء", "اتصل بأحمد" vs "اتصل بمحمد"
  assert.equal(
    findSemanticDuplicate("مذاكرة الرياضيات", [{ id: "t3", title: "مذاكرة الفيزياء", completed: false }], "task").relation,
    "different"
  );
  assert.equal(
    findSemanticDuplicate("اتصل بأحمد", [{ id: "t4", title: "اتصل بمحمد", completed: false }], "task").relation,
    "different"
  );

  // Active-only filter: archived habits & completed tasks are ignored
  assert.equal(
    findSemanticDuplicate("شرب الماء", [{ id: "ha", name: "مية", archived: true }], "habit").relation,
    "different"
  );
  assert.equal(
    findSemanticDuplicate("ذاكر رياضيات", [{ id: "tc", title: "مذاكرة الرياضيات", completed: true }], "task").relation,
    "different"
  );
});

test("10. Incomplete title detection blocks vague verbs/wrappers and accepts complete titles", () => {
  for (const bad of ["ذاكر", "call", "تقليل", "ترك", "  اتصل  ", "study"]) {
    assert.equal(isIncompleteHabitTitle(bad, "task"), true, bad);
  }
  for (const badHabit of ["تقليل", "ترك", "الإقلاع عن"]) {
    assert.equal(isIncompleteHabitTitle(badHabit, "habit"), true, badHabit);
  }
  for (const ok of ["ذاكر رياضيات", "call Ahmed", "تقليل الشيشة", "ترك التدخين"]) {
    assert.equal(isIncompleteHabitTitle(ok, "task"), false, ok);
  }

  assert.ok(getIncompleteTitleError("ar", "task").includes("ناقص"));
  assert.ok(getIncompleteTitleError("en", "task").toLowerCase().includes("incomplete"));
});

test("11. Step B AI judge resolves uncertain shared-word pairs and falls back safely to related on error", async () => {
  const existing = [
    { id: "h-custom", nameAr: "التدريب على الجيتار", nameEn: "Guitar practice", type: "build" as const },
  ];

  let judgeCalls = 0;
  const sameJudgeFetch = (async () => {
    judgeCalls++;
    return new Response(
      JSON.stringify({
        matches: [{ id: "h-custom", relation: "same", confidence: 0.91, reason: "Same guitar playing habit" }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  const promoted = await findSemanticDuplicateWithJudge(
    "العزف على الجيتار",
    existing,
    "habit",
    "ar",
    { fetchFn: sameJudgeFetch }
  );
  assert.equal(judgeCalls, 1);
  assert.equal(promoted.relation, "same");
  assert.equal(promoted.keepId, "h-custom");

  // Network/timeout failure must never throw and must fall back safely to "related"
  const failingFetch = (async () => {
    throw new Error("Timeout");
  }) as typeof fetch;
  const fallback = await findSemanticDuplicateWithJudge(
    "العزف على الجيتار",
    existing,
    "habit",
    "ar",
    { fetchFn: failingFetch }
  );
  assert.equal(fallback.relation, "related");
  assert.equal(fallback.uncertain, false);
});

test("12. Startup saved-duplicates scanner detects existing duplicate habits and tasks without mutating", () => {
  const habits = [
    { id: "h1", nameAr: "الشيشة", nameEn: "Shisha", type: "quit" as const, streakDays: 2, archived: false },
    { id: "h2", nameAr: "الابتعاد عن الشيشة", nameEn: "Quit Shisha", type: "quit" as const, streakDays: 9, archived: false },
    { id: "h3", nameAr: "الماء", nameEn: "Water", type: "build" as const, streakDays: 5, archived: true },
    { id: "h4", nameAr: "مية", nameEn: "Water", type: "build" as const, streakDays: 1, archived: false },
  ];
  const tasks = [
    { id: "t1", titleAr: "ذاكر رياضيات", titleEn: "Study Math", completed: false },
    { id: "t2", titleAr: "مذاكرة الرياضيات", titleEn: "Study Mathematics", completed: false },
    { id: "t3", titleAr: "اتصل بأحمد", titleEn: "Call Ahmed", completed: true },
    { id: "t4", titleAr: "Call Ahmed", titleEn: "Call Ahmed", completed: false },
  ];

  const pairs = findSavedDuplicatePairs(habits, tasks);
  assert.equal(pairs.length, 2);
  const habitPair = pairs.find((p) => p.kind === "habit");
  assert.ok(habitPair);
  assert.equal(habitPair.keepItem.id, "h2");
  assert.equal(habitPair.dropItem.id, "h1");

  const taskPair = pairs.find((p) => p.kind === "task");
  assert.ok(taskPair);
  assert.equal(taskPair.keepItem.id, "t1");
  assert.equal(taskPair.dropItem.id, "t2");
});



