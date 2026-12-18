import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildCoachConfirmCopy,
  isSameHabitTitleAfterNormalization,
  resolveCoachBilingualNames,
} from "./coachConfirm";
import {
  buildUnifiedCoachSystemPrompt,
  classifyCoachQuery,
  isReadOnlyStatusQuestion,
} from "./coachPrompt";
import {
  findSemanticDuplicate,
  getIncompleteTitleError,
  isIncompleteHabitTitle,
} from "./habitDuplicateModel";
import {
  MAX_DURATION_MINUTES,
  applyTaskRename,
  clampFocusDurationMinutes,
  clampTaskDurationMinutes,
  formatTaskTimeLabelForConfirm,
  getDurationLimitHint,
  normalizeTaskScheduledTime,
} from "./taskTime";

test("applyTaskRename preserves id, durationMinutes, scheduledTime, subTasks, and completed while updating titleAr & titleEn", () => {
  const original = {
    id: "t-study-1",
    titleAr: "ذاكر رياضيات",
    titleEn: "Study math",
    durationMinutes: 45,
    scheduledTime: "18:30",
    priority: "high" as const,
    completed: false,
    category: "work" as const,
    translationPending: true,
    subTasks: [{ id: "st-1", title: "Chapter 3", completed: true }],
  };

  const renamed = applyTaskRename(original, {
    nameAr: "مذاكرة الرياضيات",
    nameEn: "Studying mathematics",
    translationPending: false,
  });

  assert.equal(renamed.id, "t-study-1");
  assert.equal(renamed.durationMinutes, 45);
  assert.equal(renamed.scheduledTime, "18:30");
  assert.equal(renamed.priority, "high");
  assert.equal(renamed.completed, false);
  assert.equal(renamed.category, "work");
  assert.equal(renamed.subTasks?.length, 1);
  assert.equal(renamed.titleAr, "مذاكرة الرياضيات");
  assert.equal(renamed.titleEn, "Studying mathematics");
  assert.equal("translationPending" in renamed, false);
  assert.equal(original.titleAr, "ذاكر رياضيات");
});

test("task semantic duplicate detection handles imperative vs verbal noun, cross-language, and distinct people/subjects", () => {
  const studyTask = {
    id: "t-1",
    titleAr: "ذاكر رياضيات",
    titleEn: "Study math",
    completed: false,
  };
  const callAhmedTask = {
    id: "t-2",
    titleAr: "اتصل بأحمد",
    titleEn: "Call Ahmed",
    completed: false,
  };

  // Same meaning, different wording ("ذاكر رياضيات" vs "مذاكرة الرياضيات")
  const dupStudy = findSemanticDuplicate("مذاكرة الرياضيات", [studyTask], "task");
  assert.equal(dupStudy.relation, "same");
  assert.equal(dupStudy.match?.id, "t-1");
  assert.equal(
    isSameHabitTitleAfterNormalization(
      { nameAr: "مذاكرة الرياضيات", nameEn: "Studying math" },
      { nameAr: studyTask.titleAr, nameEn: studyTask.titleEn }
    ),
    false
  );

  // Cross-language same task ("Call Ahmed" vs "اتصل بأحمد")
  const dupCross = findSemanticDuplicate("Call Ahmed", [callAhmedTask], "task");
  assert.equal(dupCross.relation, "same");
  assert.equal(dupCross.match?.id, "t-2");

  // Different person -> different
  const diffPerson = findSemanticDuplicate("اتصل بمحمد", [callAhmedTask], "task");
  assert.equal(diffPerson.relation, "different");

  // Different subject -> different
  const diffSubject = findSemanticDuplicate("مذاكرة الفيزياء", [studyTask], "task");
  assert.equal(diffSubject.relation, "different");

  // Completed tasks are ignored when adding new tasks
  const dupCompleted = findSemanticDuplicate(
    "مذاكرة الرياضيات",
    [{ ...studyTask, completed: true }],
    "task"
  );
  assert.equal(dupCompleted.relation, "different");
});

test("incomplete task titles are rejected with exact AR/EN copy", () => {
  for (const bare of ["ذاكر", "اتصل", "اشتري", "ابعت", "راجع", "call", "buy", "study"]) {
    assert.equal(isIncompleteHabitTitle(bare, "task"), true, `Expected ${bare} to be incomplete`);
  }
  assert.equal(isIncompleteHabitTitle("ذاكر الرياضيات", "task"), false);
  assert.equal(isIncompleteHabitTitle("Call Ahmed", "task"), false);

  assert.equal(
    getIncompleteTitleError("ar", "task"),
    "اسم المهمة ناقص. اكتب المطلوب كامل، مثل: «ذاكر الرياضيات»."
  );
  assert.equal(
    getIncompleteTitleError("en", "task"),
    "The task name is incomplete. Say what it is about, e.g. “Study math”."
  );
});

test("task time normalization and open durations with 1440 technical safety cap", () => {
  assert.equal(normalizeTaskScheduledTime("20:30"), "20:30");
  assert.equal(normalizeTaskScheduledTime("9:15"), "09:15");
  assert.equal(normalizeTaskScheduledTime("8:30 pm"), "20:30");
  assert.equal(normalizeTaskScheduledTime("  "), undefined);
  assert.equal(normalizeTaskScheduledTime(""), undefined);

  assert.deepEqual(clampTaskDurationMinutes(90), { minutes: 90, exceededMax: false });
  assert.deepEqual(clampTaskDurationMinutes(240), { minutes: 240, exceededMax: false });
  assert.deepEqual(clampTaskDurationMinutes(300), { minutes: 300, exceededMax: false });
  assert.deepEqual(clampTaskDurationMinutes(2000), {
    minutes: MAX_DURATION_MINUTES,
    exceededMax: true,
  });

  // Focus timer no longer caps at 180
  assert.deepEqual(clampFocusDurationMinutes(240), { minutes: 240, exceededMax: false });
  assert.deepEqual(clampFocusDurationMinutes(2000), {
    minutes: 1440,
    exceededMax: true,
  });

  assert.equal(getDurationLimitHint("ar"), "الحد الأقصى التقني 1440 دقيقة (24 ساعة)");
  assert.equal(getDurationLimitHint("en"), "Technical limit is 1440 minutes (24 hours)");
});

test("buildCoachConfirmCopy formats rename_task and update_task_time accurately in AR and EN", () => {
  const renameAr = buildCoachConfirmCopy({
    kind: "rename_task",
    lang: "ar",
    oldName: "ذاكر رياضيات",
    newName: "مذاكرة الرياضيات",
  });
  assert.equal(
    renameAr.message,
    "هل تريد تعديل اسم المهمة من «ذاكر رياضيات» إلى «مذاكرة الرياضيات»؟"
  );
  assert.equal(renameAr.confirmLabel, "نعم");
  assert.equal(renameAr.cancelLabel, "لا");
  assert.equal(renameAr.danger, false);

  const renameEn = buildCoachConfirmCopy({
    kind: "rename_task",
    lang: "en",
    oldName: "Study math",
    newName: "Studying mathematics",
  });
  assert.equal(
    renameEn.message,
    "Do you want to change the task name from “Study math” to “Studying mathematics”?"
  );
  assert.equal(renameEn.confirmLabel, "Yes");
  assert.equal(renameEn.cancelLabel, "No");

  const oldT = formatTaskTimeLabelForConfirm("20:00", 25, "ar");
  const newT = formatTaskTimeLabelForConfirm("21:30", 25, "ar");
  const timeAr = buildCoachConfirmCopy({
    kind: "update_task_time",
    lang: "ar",
    name: "مراجعة التقرير",
    oldTime: oldT,
    newTime: newT,
  });
  assert.equal(
    timeAr.message,
    "هل تريد تغيير وقت المهمة «مراجعة التقرير» من 20:00 إلى 21:30؟"
  );

  const timeEn = buildCoachConfirmCopy({
    kind: "update_task_time",
    lang: "en",
    name: "Review report",
    oldTime: formatTaskTimeLabelForConfirm(undefined, 25, "en"),
    newTime: formatTaskTimeLabelForConfirm("09:15", 25, "en"),
  });
  assert.equal(
    timeEn.message,
    "Do you want to change the time of “Review report” from unscheduled to 09:15?"
  );
});

test("resolveCoachBilingualNames keeps English titleEn clean for tasks in English UI", async () => {
  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        nameAr: "مذاكرة الرياضيات",
        nameEn: "Study mathematics",
        source: "gemini",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )) as typeof fetch;

  const res = await resolveCoachBilingualNames({
    titleAr: "مذاكرة الرياضيات",
    kind: "task",
    lang: "en",
    fetchFn: mockFetch,
  });

  assert.equal(res.nameAr, "مذاكرة الرياضيات");
  assert.equal(res.nameEn, "Study mathematics");
  assert.equal(res.popupName, "Study mathematics");
  assert.equal(res.translationPending, false);
});

test("coach prompt includes task time rules and classifies time update requests as action_request", () => {
  assert.equal(classifyCoachQuery("Change time of Study math to 20:30"), "action_request");
  assert.equal(classifyCoachQuery("غيّر وقت مهمة مراجعة التقرير إلى 9:15"), "action_request");
  assert.equal(isReadOnlyStatusQuestion("Change time of Study math to 20:30"), false);

  const promptAr = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "غيّر وقت مهمة مراجعة التقرير إلى 20:30" }],
    userName: "عمر",
    lang: "ar",
    habits: [],
    tasks: [],
    includeToolInstructions: true,
  });
  assert.match(promptAr.systemInstruction, /update_task_time/);
  assert.match(promptAr.systemInstruction, /scheduled_time/);
  assert.match(promptAr.systemInstruction, /updatedTime/);

  const promptEn = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "Add task Study math" }],
    userName: "Omar",
    lang: "en",
    habits: [],
    tasks: [],
    includeToolInstructions: true,
  });
  assert.match(promptEn.systemInstruction, /update_task_time/);
  assert.match(promptEn.systemInstruction, /NEVER invent/);
});
