import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyHabitRename,
  buildCoachConfirmCopy,
  isSameHabitTitleAfterNormalization,
  resolveCoachBilingualNames,
  resolvePopupDisplayName,
} from "./coachConfirm";
import {
  buildUnifiedCoachSystemPrompt,
  classifyCoachQuery,
  isReadOnlyStatusQuestion,
} from "./coachPrompt";
import { findSemanticDuplicate } from "./habitDuplicateModel";

test("applyHabitRename preserves id, streakDays, checkIns, and settings while replacing both nameAr and nameEn", () => {
  const original = {
    id: "h-water-1",
    nameAr: "الماء",
    nameEn: "Water",
    type: "build" as const,
    category: "health" as const,
    frequency: "daily" as const,
    streakDays: 14,
    goalDays: 30,
    motivationWhy: "Stay hydrated",
    translationPending: true,
    checkIns: [
      { id: "ci-1", dateKey: "2026-03-01", timestamp: "Today", outcome: "succeeded" as const },
    ],
  };

  const renamed = applyHabitRename(original, {
    nameAr: "شرب كوب ماء",
    nameEn: "Drink a glass of water",
    translationPending: false,
  });

  assert.equal(renamed.id, "h-water-1");
  assert.equal(renamed.streakDays, 14);
  assert.equal(renamed.goalDays, 30);
  assert.equal(renamed.motivationWhy, "Stay hydrated");
  assert.equal(renamed.checkIns.length, 1);
  assert.equal(renamed.nameAr, "شرب كوب ماء");
  assert.equal(renamed.nameEn, "Drink a glass of water");
  assert.equal("translationPending" in renamed, false);
  // Original object must remain untouched
  assert.equal(original.nameAr, "الماء");
  assert.equal(original.nameEn, "Water");
});

test("buildCoachConfirmCopy returns localized AR/EN copy, Yes/No labels, and danger flags", () => {
  const createHabitAr = buildCoachConfirmCopy({
    kind: "create_habit",
    lang: "ar",
    name: "شرب كوب ماء",
  });
  assert.equal(createHabitAr.message, "هل تريد إضافة العادة «شرب كوب ماء»؟");
  assert.equal(createHabitAr.confirmLabel, "نعم");
  assert.equal(createHabitAr.cancelLabel, "لا");
  assert.equal(createHabitAr.danger, false);

  const deleteHabitEn = buildCoachConfirmCopy({
    kind: "delete_habit",
    lang: "en",
    name: "Smoking",
  });
  assert.equal(deleteHabitEn.message, "Do you want to delete the habit “Smoking”?");
  assert.equal(deleteHabitEn.confirmLabel, "Yes");
  assert.equal(deleteHabitEn.cancelLabel, "No");
  assert.equal(deleteHabitEn.danger, true);

  const createTaskAr = buildCoachConfirmCopy({
    kind: "create_task",
    lang: "ar",
    name: "مراجعة التقرير",
  });
  assert.equal(createTaskAr.message, "هل تريد إضافة المهمة «مراجعة التقرير»؟");
  assert.equal(createTaskAr.danger, false);

  const deleteTaskEn = buildCoachConfirmCopy({
    kind: "delete_task",
    lang: "en",
    name: "Review report",
  });
  assert.equal(deleteTaskEn.message, "Do you want to delete the task “Review report”?");
  assert.equal(deleteTaskEn.danger, true);

  const renameAr = buildCoachConfirmCopy({
    kind: "rename_habit",
    lang: "ar",
    oldName: "الماء",
    newName: "شرب كوب ماء",
  });
  assert.equal(
    renameAr.message,
    "هل ترغب في تغيير اسم العادة «الماء» إلى «شرب كوب ماء»؟"
  );
  assert.equal(renameAr.danger, false);

  const renameEn = buildCoachConfirmCopy({
    kind: "rename_habit",
    lang: "en",
    oldName: "Water",
    newName: "Drink a glass of water",
  });
  assert.equal(
    renameEn.message,
    "Do you want to rename the habit “Water” to “Drink a glass of water”?"
  );
  assert.equal(renameEn.danger, false);
});

test("isSameHabitTitleAfterNormalization distinguishes different phrasing while matching normalized equivalents", () => {
  assert.equal(
    isSameHabitTitleAfterNormalization(
      { nameAr: "ماء", nameEn: "Water" },
      { nameAr: "الماء", nameEn: "Water" }
    ),
    true
  );

  assert.equal(
    isSameHabitTitleAfterNormalization(
      { nameAr: "شرب كوب ماء", nameEn: "Drink a glass of water" },
      { nameAr: "الماء", nameEn: "Water" }
    ),
    false
  );
});

test("resolvePopupDisplayName translates wrong-script habit title for active UI language and falls back safely", async () => {
  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        nameAr: "تنظيم المكتب يومياً",
        nameEn: "Organize desk daily",
        source: "gemini",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )) as typeof fetch;

  const localizedEn = await resolvePopupDisplayName({
    nameAr: "تنظيم المكتب يومياً",
    nameEn: "تنظيم المكتب يومياً",
    lang: "en",
    kind: "habit",
    fetchFn: mockFetch,
  });
  assert.equal(localizedEn, "Organize desk daily");

  const failingFetch = (async () => {
    throw new Error("Network unavailable");
  }) as typeof fetch;

  const fallback = await resolvePopupDisplayName({
    nameAr: "عادة نادرة جداً",
    nameEn: "",
    lang: "en",
    kind: "habit",
    timeoutMs: 100,
    fetchFn: failingFetch,
  });
  assert.equal(fallback, "عادة نادرة جداً");
});

test("resolveCoachBilingualNames preserves descriptive Arabic phrasing and never writes wrong-script text", async () => {
  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        nameAr: "شرب كوب ماء",
        nameEn: "Drink a glass of water",
        source: "gemini",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )) as typeof fetch;

  const resolved = await resolveCoachBilingualNames({
    titleAr: "شرب كوب ماء",
    kind: "habit",
    type: "build",
    lang: "en",
    fetchFn: mockFetch,
  });

  assert.equal(resolved.nameAr, "شرب كوب ماء");
  assert.equal(resolved.nameEn, "Drink a glass of water");
  assert.equal(resolved.popupName, "Drink a glass of water");
  assert.equal(resolved.translationPending, false);

  const failingFetch = (async () =>
    new Response("error", { status: 503 })) as typeof fetch;

  const offlineArabic = await resolveCoachBilingualNames({
    titleAr: "مراجعة مصاريف البيت أسبوعياً",
    titleEn: "مراجعة مصاريف البيت أسبوعياً",
    kind: "task",
    lang: "en",
    timeoutMs: 100,
    fetchFn: failingFetch,
  });

  assert.equal(offlineArabic.nameAr, "مراجعة مصاريف البيت أسبوعياً");
  assert.equal(offlineArabic.nameEn, "");
  assert.equal(/[\u0600-\u06FF]/.test(offlineArabic.nameEn), false);
  assert.equal(offlineArabic.translationPending, true);
});

test("coach prompt treats rename requests as action requests and includes confirmation safety rules", () => {
  assert.equal(classifyCoachQuery("Rename habit Water to Drink a glass of water"), "action_request");
  assert.equal(classifyCoachQuery("غيّر اسم عادة الماء إلى شرب كوب ماء"), "action_request");
  assert.equal(isReadOnlyStatusQuestion("Rename habit Water to Drink a glass of water"), false);
  assert.equal(isReadOnlyStatusQuestion("غيّر اسم عادة الماء إلى شرب كوب ماء"), false);

  const promptAr = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "غيّر اسم عادة الماء إلى شرب كوب ماء" }],
    userName: "عمر",
    lang: "ar",
    habits: [],
    includeToolInstructions: true,
  });
  assert.match(promptAr.systemInstruction, /تأكيد|rename_habit|نافذة التأكيد/i);
  assert.match(promptAr.systemInstruction, /هذه العادة مسجلة بالفعل/);
  assert.match(promptAr.systemInstruction, /complete_habit/);

  const promptEn = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "Add a habit for stretching" }],
    userName: "Omar",
    lang: "en",
    habits: [],
    includeToolInstructions: true,
  });
  assert.match(promptEn.systemInstruction, /cancelledByUser/);
  assert.match(promptEn.systemInstruction, /rename_habit/);
  assert.match(promptEn.systemInstruction, /complete_habit/);
});

test("acceptance scenarios for semantic same-meaning rename vs related vs different habits", async () => {
  const smokingHabit = {
    id: "smoking",
    nameAr: "التدخين",
    nameEn: "Smoking",
    type: "quit" as const,
    streakDays: 5,
    checkIns: [{ id: "c1", dateKey: "2026-03-01", timestamp: "Today", outcome: "succeeded" as const }],
  };
  const waterHabit = {
    id: "water",
    nameAr: "الماء",
    nameEn: "Water",
    type: "build" as const,
    streakDays: 3,
    checkIns: [],
  };
  const shishaHabit = {
    id: "shisha",
    nameAr: "الإقلاع عن الشيشة",
    nameEn: "Quit Shisha",
    type: "quit" as const,
    streakDays: 7,
    checkIns: [],
  };
  const cupWaterHabit = {
    id: "water-cup",
    nameAr: "شرب كوب ماء",
    nameEn: "Drink a glass of water",
    type: "build" as const,
    streakDays: 2,
    checkIns: [],
  };

  // 1. "التدخين" + "التوقف عن شرب السجاير" -> same, not identical -> rename popup -> rename preserves streak & both languages
  const dup1 = findSemanticDuplicate(
    { name: "التوقف عن شرب السجاير", type: "quit" },
    [smokingHabit],
    "habit"
  );
  assert.equal(dup1.relation, "same");
  assert.equal(dup1.match?.id, "smoking");
  assert.equal(
    isSameHabitTitleAfterNormalization(
      { nameAr: "التوقف عن شرب السجاير", nameEn: "Quit smoking cigarettes" },
      smokingHabit
    ),
    false
  );
  const renamedSmoking = applyHabitRename(smokingHabit, {
    nameAr: "التوقف عن شرب السجاير",
    nameEn: "Quit smoking cigarettes",
  });
  assert.equal(renamedSmoking.id, "smoking");
  assert.equal(renamedSmoking.streakDays, 5);
  assert.equal(renamedSmoking.nameAr, "التوقف عن شرب السجاير");
  assert.equal(renamedSmoking.nameEn, "Quit smoking cigarettes");

  // 2. "الماء" + "شرب كوب ماء" -> same, not identical -> rename popup
  const dup2 = findSemanticDuplicate(
    { name: "شرب كوب ماء", type: "build" },
    [waterHabit],
    "habit"
  );
  assert.equal(dup2.relation, "same");
  assert.equal(
    isSameHabitTitleAfterNormalization(
      { nameAr: "شرب كوب ماء", nameEn: "Drink a glass of water" },
      waterHabit
    ),
    false
  );

  // 3. "الإقلاع عن الشيشة" + "شيشة" -> same, not identical -> rename popup
  const dup3 = findSemanticDuplicate(
    { name: "شيشة", type: "quit" },
    [shishaHabit],
    "habit"
  );
  assert.equal(dup3.relation, "same");
  assert.equal(
    isSameHabitTitleAfterNormalization(
      { nameAr: "شيشة", nameEn: "Shisha" },
      shishaHabit
    ),
    false
  );

  // 4. "شرب كوب ماء" + "شرب 8 أكواب ماء" -> related (NO rename, normal add popup)
  const dup4 = findSemanticDuplicate(
    { name: "شرب 8 أكواب ماء", type: "build" },
    [cupWaterHabit],
    "habit"
  );
  assert.equal(dup4.relation, "related");

  // 5. "شرب الماء" + "شرب الشاي" -> different (normal add popup)
  const dup5 = findSemanticDuplicate(
    { name: "شرب الشاي", type: "build" },
    [{ id: "w", nameAr: "شرب الماء", nameEn: "Drink water", type: "build" }],
    "habit"
  );
  assert.equal(dup5.relation, "different");

  // 6. Archived habits are ignored
  const dupArchived = findSemanticDuplicate(
    { name: "التوقف عن شرب السجاير", type: "quit" },
    [{ ...smokingHabit, archived: true }],
    "habit"
  );
  assert.equal(dupArchived.relation, "different");

  // 7. English UI shows English rename popup and saves English nameEn
  const bilingualEn = await resolveCoachBilingualNames({
    titleAr: "التوقف عن شرب السجاير",
    titleEn: "Quit smoking cigarettes",
    kind: "habit",
    type: "quit",
    lang: "en",
  });
  const enPopup = buildCoachConfirmCopy({
    kind: "rename_habit",
    lang: "en",
    oldName: smokingHabit.nameEn,
    newName: bilingualEn.popupName,
  });
  assert.equal(
    enPopup.message,
    "Do you want to rename the habit “Smoking” to “Quit smoking cigarettes”?"
  );
  assert.equal(bilingualEn.nameEn, "Quit smoking cigarettes");
});
