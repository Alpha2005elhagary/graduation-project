import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyMessageDelete,
  applyUserMessageEdit,
  buildCoachAppStateBlock,
  buildUnifiedCoachSystemPrompt,
  buildUserNickname,
  classifyCoachQuery,
  detectEffectiveCoachLang,
  detectUserGender,
  isReadOnlyStatusQuestion,
  sanitizeCoachReplyText,
} from "./coachPrompt";

test("detectEffectiveCoachLang matches latest user script", () => {
  assert.equal(
    detectEffectiveCoachLang([{ role: "user", content: "What is 17 * 24?" }], "ar"),
    "en"
  );
  assert.equal(
    detectEffectiveCoachLang([{ role: "user", content: "عندي كام عادة النهاردة؟" }], "en"),
    "ar"
  );
  assert.equal(
    detectEffectiveCoachLang([], "ar", "onboarding"),
    "ar"
  );
});

test("classifyCoachQuery distinguishes factual QA, status checks, action commands, and casual chat", () => {
  assert.equal(classifyCoachQuery("What is 17 * 24 and why is the sky blue?"), "factual_qa");
  assert.equal(classifyCoachQuery("كيف يعمل التمثيل الضوئي في النبات؟"), "factual_qa");
  assert.equal(classifyCoachQuery("How many habits do I have done today?"), "status_check");
  assert.equal(classifyCoachQuery("عندي كام عادة خلصت النهاردة؟"), "status_check");
  assert.equal(classifyCoachQuery("Add a new task to drink water at 5pm"), "action_request");
  assert.equal(classifyCoachQuery("أضف عادة قراءة 10 صفحات"), "action_request");
  assert.equal(classifyCoachQuery("أهلاً يا بطل"), "casual_chat");
  assert.equal(classifyCoachQuery("hey!"), "casual_chat");
});

test("isReadOnlyStatusQuestion blocks tool triggers on factual and status questions", () => {
  assert.equal(isReadOnlyStatusQuestion("Why does coffee make me jittery?"), true);
  assert.equal(isReadOnlyStatusQuestion("What is on my habit list?"), true);
  assert.equal(isReadOnlyStatusQuestion("Create a habit for stretching"), false);
  assert.equal(isReadOnlyStatusQuestion("ضيف مهمة مراجعة التقرير"), false);
});

test("buildCoachAppStateBlock tracks doneToday and pending counts accurately", () => {
  const block = buildCoachAppStateBlock({
    userName: "Omar",
    lang: "en",
    habits: [
      { name: "Smoking", type: "quit", streakDays: 5, goalDays: 30, doneToday: true },
      { name: "Running", type: "build", streakDays: 3, goalDays: 21, doneToday: false },
    ],
    tasks: [
      { title: "Study", completed: true, scheduledTime: "10:00" },
      { title: "Stretch", completed: false },
    ],
  });

  assert.equal(block.completedHabitsCount, 1);
  assert.equal(block.pendingHabitsCount, 1);
  assert.match(block.exactSummaryHeader, /Done today: 1, Pending today: 1/);
  const parsed = JSON.parse(block.compactStateJson);
  assert.equal(parsed.completedHabitsToday, 1);
  assert.equal(parsed.pendingHabitsToday, 1);
  assert.deepEqual(parsed.completedHabitNames, ["Smoking"]);
  assert.deepEqual(parsed.pendingHabitNames, ["Running"]);
});

test("buildUnifiedCoachSystemPrompt prioritizes factual accuracy for QA without capping to 2 sentences", () => {
  const result = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "Explain how compound interest works and calculate 1000 * 1.05^2" }],
    userName: "Omar",
    lang: "ar",
    habits: [{ name: "Running", type: "build", streakDays: 2, goalDays: 21, doneToday: true }],
  });

  assert.equal(result.replyLang, "en");
  assert.equal(result.queryKind, "factual_qa");
  assert.match(result.systemInstruction, /ACCURATE Q&A MODE/);
  assert.match(result.systemInstruction, /Double-check all math/);
  assert.doesNotMatch(result.systemInstruction, /2-3 short sentences max/);
  assert.match(result.systemInstruction, /Done today: 1/);
});

test("sanitizeCoachReplyText keeps code content while stripping tool tags and markdown clutter", () => {
  const raw = `<function=save_user_preference>{"fact":"x"}</function>
### Answer
**Step 1**: Use this snippet:
\`\`\`ts
const total = 17 * 24;
\`\`\`
- Fast result: \`408\``;

  const cleaned = sanitizeCoachReplyText(raw);
  assert.doesNotMatch(cleaned, /<function=/);
  assert.doesNotMatch(cleaned, /\*\*/);
  assert.doesNotMatch(cleaned, /###/);
  assert.match(cleaned, /const total = 17 \* 24;/);
  assert.match(cleaned, /• Fast result: 408/);
});

test("buildUserNickname matches profile name dynamically like عمور for عمر and جوجو for جني without mangling unmapped names", () => {
  assert.equal(buildUserNickname("عمر", "ar"), "عمور");
  assert.equal(buildUserNickname("عمر الدردير", "ar"), "عمور");
  assert.equal(buildUserNickname("أحمد علي", "ar"), "حمادة");
  assert.equal(buildUserNickname("عبدالرحمن", "ar"), "عبده");
  assert.equal(buildUserNickname("محمد", "ar"), "حمودي");
  assert.equal(buildUserNickname("سارة", "ar"), "سوسو");
  assert.equal(buildUserNickname("جني", "ar"), "جوجو");
  assert.equal(buildUserNickname("جنى", "ar"), "جوجو");
  assert.notEqual(buildUserNickname("جني", "ar"), "جنو");
  assert.equal(buildUserNickname("حور", "ar"), "حور");
  assert.equal(buildUserNickname("بسنت", "ar"), "بسنت");
  assert.equal(buildUserNickname("معاذ", "ar"), "معاذ");
  assert.equal(buildUserNickname("فادي", "ar"), "فيدو");
  assert.equal(buildUserNickname("رامز", "ar"), "رامزو");
  assert.equal(buildUserNickname("Ahmed Ali", "en"), "Hamada");
  assert.equal(buildUserNickname("Omar", "en"), "Ammour");
  assert.equal(buildUserNickname("Jana", "en"), "Jojo");
});

test("detectUserGender distinguishes male and female names cleanly and honors explicit overrides", () => {
  assert.equal(detectUserGender({ userName: "جني" }), "female");
  assert.equal(detectUserGender({ userName: "جنى أحمد" }), "female");
  assert.equal(detectUserGender({ userName: "سارة" }), "female");
  assert.equal(detectUserGender({ userName: "عمر" }), "male");
  assert.equal(detectUserGender({ userName: "حمزة" }), "male");
  assert.equal(
    detectUserGender({ userName: "نور", userProfileText: "أنا بنت وطالبة في كلية الهندسة" }),
    "female"
  );
  assert.equal(detectUserGender({ userName: "نور", userGender: "male" }), "male");
  assert.equal(detectUserGender({ userName: "نور", userGender: "female" }), "female");
});

test("buildUnifiedCoachSystemPrompt injects updated profile name, exact spelling rule, and female/male addressing", () => {
  const malePrompt = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "إزيك يا كوتش؟" }],
    userName: "أحمد سامي",
    lang: "ar",
  });

  assert.match(malePrompt.systemInstruction, /"أحمد"/);
  assert.match(malePrompt.systemInstruction, /"حمادة"/);
  assert.match(malePrompt.systemInstruction, /يا صاحبي/);
  assert.match(malePrompt.systemInstruction, /يا زميلي/);
  assert.match(malePrompt.systemInstruction, /قاعدة كتابة الاسم والدلع/);

  const femalePrompt = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "إزيك يا كوتش؟" }],
    userName: "جني",
    lang: "ar",
  });

  assert.match(femalePrompt.systemInstruction, /"جني"/);
  assert.match(femalePrompt.systemInstruction, /"جوجو"/);
  assert.match(femalePrompt.systemInstruction, /يا صاحبتي/);
  assert.match(femalePrompt.systemInstruction, /يا زميلتي/);
  assert.match(femalePrompt.systemInstruction, /المستخدم أنثى/);
  assert.match(femalePrompt.systemInstruction, /ممنوع تماماً تكرار كلمات مستهلكة/);
  assert.match(femalePrompt.systemInstruction, /قصيرة، مختصرة، ومباشرة/);
});

test("classifyCoachQuery detects habit removal and coach recommendation acceptance as action requests", () => {
  assert.equal(classifyCoachQuery("احذف عادة قراءة كتاب"), "action_request");
  assert.equal(classifyCoachQuery("تمام ضيفها"), "action_request");
  assert.equal(classifyCoachQuery("شيل عادة التدخين"), "action_request");
  assert.equal(classifyCoachQuery("Remove habit Read book"), "action_request");
  assert.equal(classifyCoachQuery("yes add it"), "action_request");
});

test("applyUserMessageEdit updates user message and truncates subsequent stale replies for coach regeneration", () => {
  const history = [
    { id: "m0", role: "assistant" as const, content: "أهلاً بك!" },
    { id: "m1", role: "user" as const, content: "عايز أذاكر ساعة" },
    { id: "m2", role: "assistant" as const, content: "ممتاز، ابدأ بساعة" },
    { id: "m3", role: "user" as const, content: "شكراً" },
  ];

  const result = applyUserMessageEdit(history, "m1", "  عايز أذاكر ساعتين  ");
  assert.equal(result.edited, true);
  assert.equal(result.updatedMessages.length, 2);
  assert.equal(result.updatedMessages[0].id, "m0");
  assert.equal(result.updatedMessages[1].id, "m1");
  assert.equal(result.updatedMessages[1].content, "عايز أذاكر ساعتين");

  // Assistant messages or missing IDs are not modified
  const untouched = applyUserMessageEdit(history, "m2", "تعديل غير مسموح");
  assert.equal(untouched.edited, false);
  assert.equal(untouched.updatedMessages.length, 4);
});

test("applyMessageDelete deletes user message and its paired coach reply without clearing the session", () => {
  const history = [
    { id: "m0", role: "assistant" as const, content: "أهلاً بك!" },
    { id: "m1", role: "user" as const, content: "نصيحة عن المية" },
    { id: "m2", role: "assistant" as const, content: "اشرب 8 كوبايات" },
    { id: "m3", role: "user" as const, content: "نصيحة عن النوم" },
    { id: "m4", role: "assistant" as const, content: "نام بدري" },
  ];

  // Deleting latest user turn removes m3 + m4, keeping m0..m2
  const delLatest = applyMessageDelete(history, "m3");
  assert.deepEqual(delLatest.deletedIds, ["m3", "m4"]);
  assert.deepEqual(
    delLatest.updatedMessages.map((m) => m.id),
    ["m0", "m1", "m2"]
  );

  // Deleting middle user turn removes m1 + m2, keeping m0, m3, m4
  const delMiddle = applyMessageDelete(history, "m1");
  assert.deepEqual(delMiddle.deletedIds, ["m1", "m2"]);
  assert.deepEqual(
    delMiddle.updatedMessages.map((m) => m.id),
    ["m0", "m3", "m4"]
  );

  // Deleting an assistant message removes only that message
  const delAi = applyMessageDelete(history, "m2");
  assert.deepEqual(delAi.deletedIds, ["m2"]);
  assert.deepEqual(
    delAi.updatedMessages.map((m) => m.id),
    ["m0", "m1", "m3", "m4"]
  );
});

test("buildUnifiedCoachSystemPrompt enforces title-only formal address for مهندسه جني and ignores باشا for محمد باشا", () => {
  const formalFemale = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "صباح الخير" }],
    userName: "مهندسه جني",
    lang: "ar",
  });

  assert.match(formalFemale.systemInstruction, /"يا بشمهندسة"/);
  assert.match(formalFemale.systemInstruction, /ممنوع تماماً ذكر اسم المستخدم/);
  assert.match(formalFemale.systemInstruction, /"useNameInReply":false/);
  assert.match(formalFemale.systemInstruction, /المستخدمة أنثى/);

  const honorificMale = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "صباح الخير" }],
    userName: "محمد باشا",
    lang: "ar",
  });

  assert.match(honorificMale.systemInstruction, /ممنوع استخدام كلمة "باشا"/);
  assert.match(honorificMale.systemInstruction, /"useNameInReply":true/);
  assert.match(honorificMale.systemInstruction, /"userFirstName":"محمد"/);

  const unknownGender = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "أهلاً" }],
    userName: "نور",
    lang: "ar",
  });

  assert.equal(detectUserGender({ userName: "نور" }), "unknown");
  assert.match(unknownGender.systemInstruction, /قاعدة الحياد اللغوي/);
  assert.match(unknownGender.systemInstruction, /"userGender":"unknown"/);

  const correctedDoctor = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "صباح الخير" }],
    userName: "دكتور هبه",
    lang: "ar",
  });

  assert.match(correctedDoctor.systemInstruction, /"يا دكتورة"/);
  assert.match(correctedDoctor.systemInstruction, /"titleCorrected":true/);
  assert.match(correctedDoctor.systemInstruction, /"roleEmoji":"🩺"/);
  assert.match(correctedDoctor.systemInstruction, /المستخدمة أنثى/);
});

test("steps, guides, problems, and info queries ask for helpful practical details while unlocking propose_habit on addiction complaints", () => {
  assert.equal(classifyCoachQuery("ممكن خطوات عملية لتنظيم النوم؟"), "factual_qa");
  assert.equal(classifyCoachQuery("عندي مشكلة مع السهر ومحتاج نصيحة"), "factual_qa");
  assert.equal(classifyCoachQuery("Give me a quick guide to manage morning cravings"), "factual_qa");

  const guidePromptAr = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "عايز دليل وخطوات عشان أبطل سهر" }],
    userName: "عمر",
    lang: "ar",
    includeToolInstructions: true,
  });
  assert.equal(guidePromptAr.queryKind, "factual_qa");
  assert.match(guidePromptAr.systemInstruction, /أضف تفاصيل مفيدة ومباشرة/);
  assert.match(guidePromptAr.systemInstruction, /3 إلى 5 خطوات مرقمة/);
  assert.match(guidePromptAr.systemInstruction, /propose_habit/);

  const guidePromptEn = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "I have a problem with procrastination, give me steps and info" }],
    userName: "Omar",
    lang: "en",
    includeToolInstructions: true,
  });
  assert.equal(guidePromptEn.queryKind, "factual_qa");
  assert.match(guidePromptEn.systemInstruction, /add a bit more practical detail/);
  assert.match(guidePromptEn.systemInstruction, /propose_habit/);

  // Tools stay unlocked on addiction complaints, blocked on pure factual trivia
  assert.equal(isReadOnlyStatusQuestion("أنا أعاني من إدمان الشيشة ومش قادر أبطل"), false);
  assert.equal(isReadOnlyStatusQuestion("I am addicted to social media and can't stop"), false);
  assert.equal(isReadOnlyStatusQuestion("Why does coffee make me jittery?"), true);
});

test("buildUnifiedCoachSystemPrompt aligns formal verbs and pronouns with resolved gender across reversed titles and neutral titles", () => {
  const reversedMale = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "صباح الخير" }],
    userName: "دكتورة أحمد",
    lang: "ar",
  });
  assert.match(reversedMale.systemInstruction, /"يا دكتور"/);
  assert.match(reversedMale.systemInstruction, /"titleCorrected":true/);
  assert.match(reversedMale.systemInstruction, /"userGender":"male"/);
  assert.match(reversedMale.systemInstruction, /\(تحب، تؤمر، لو سمحت، اتفضل/);
  assert.doesNotMatch(reversedMale.systemInstruction, /\(تحبي، تؤمري/);

  const formalFemale = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "صباح الخير" }],
    userName: "دكتور هبة",
    lang: "ar",
  });
  assert.match(formalFemale.systemInstruction, /"يا دكتورة"/);
  assert.match(formalFemale.systemInstruction, /\(تحبي، تؤمري، لو سمحتي، اتفضلي/);
  assert.doesNotMatch(formalFemale.systemInstruction, /\(تحب، تؤمر، لو سمحت، اتفضل\)/);

  const formalNeutral = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "صباح الخير" }],
    userName: "د. يسري",
    lang: "ar",
  });
  assert.match(formalNeutral.systemInstruction, /"userGender":"unknown"/);
  assert.match(formalNeutral.systemInstruction, /بصيغة محايدة تماماً في كل فعل وضمير/);
  assert.doesNotMatch(formalNeutral.systemInstruction, /\(تحب، تؤمر، لو سمحت، اتفضل\)/);
});

test("buildUnifiedCoachSystemPrompt formats respect titles (الحاج نوران / Hajj Noran) formally with corrected title + name and calm tone", () => {
  const hajjNoranPrompt = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "أهلاً" }],
    userName: "الحاج نوران",
    lang: "ar",
  });

  assert.match(hajjNoranPrompt.systemInstruction, /"يا حاجة نوران"/);
  assert.match(hajjNoranPrompt.systemInstruction, /"titleCorrected":true/);
  assert.match(hajjNoranPrompt.systemInstruction, /"userGender":"female"/);
  assert.match(hajjNoranPrompt.systemInstruction, /"useNameInReply":true/);
  assert.match(hajjNoranPrompt.systemInstruction, /قاعدة المخاطبة باللقب والاسم باحترام/);
  assert.match(hajjNoranPrompt.systemInstruction, /ممنوع الألقاب العامية أو الهزار/);
  assert.doesNotMatch(hajjNoranPrompt.systemInstruction, /ممنوع تماماً ذكر اسم المستخدم/);

  const hajjNoranEnPrompt = buildUnifiedCoachSystemPrompt({
    messages: [{ role: "user", content: "Hello!" }],
    userName: "الحاج نوران",
    lang: "en",
  });

  assert.match(hajjNoranEnPrompt.systemInstruction, /Hajja Noran/);
  assert.match(hajjNoranEnPrompt.systemInstruction, /RESPECTFUL TITLE \+ NAME RULE/);
  assert.doesNotMatch(hajjNoranEnPrompt.systemInstruction, /NEVER say the user's given or full name/);
});


