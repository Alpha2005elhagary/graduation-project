import { test } from "vitest";
import assert from "node:assert/strict";
import {
  alignAndConditionPcm16,
  buildEgyptianVoiceDesignStyle,
  buildLiveTtsSystemInstruction,
  getLiveVoiceFallbackChain,
  getLiveVoiceNameForCoach,
  getVoiceFallbackChain,
  hasHeavyMsaMarkers,
  isFemaleCoachVoice,
  prepareArabicTextForEgyptianSpeech,
  selectPreferredSpeechVoice,
  splitTextForSpeechChunks,
  trimLiveTtsText,
} from "./egyptianTts";

test("prepareArabicTextForEgyptianSpeech converts MSA greetings, brand tokens, and percentages to spoken Egyptian", () => {
  const input = "**أهلاً بك** في MA3AK يا عمر! الآن يمكنك تحقيق 78% من هدفك اليوم... 🔥";
  const output = prepareArabicTextForEgyptianSpeech(input);

  assert.equal(output.includes("أهلاً بيك"), true);
  assert.equal(output.includes("معاك"), true);
  assert.equal(output.includes("دلوقتي"), true);
  assert.equal(output.includes("تقدر"), true);
  assert.equal(output.includes("78 في المية"), true);
  assert.equal(output.includes("النهاردة"), true);
  assert.equal(output.includes("**"), false);
  assert.equal(output.includes("🔥"), false);
});

test("prepareArabicTextForEgyptianSpeech converts standalone MSA connectors cleanly into Cairo Egyptian", () => {
  const input = "هذا التحدي الذي تستطيع إنجازه فقط عندما تركز معاً أيضاً";
  const output = prepareArabicTextForEgyptianSpeech(input);

  assert.equal(output.includes("ده"), true);
  assert.equal(output.includes("اللي"), true);
  assert.equal(output.includes("تقدر"), true);
  assert.equal(output.includes("بس"), true);
  assert.equal(output.includes("لما"), true);
  assert.equal(output.includes("سوا"), true);
  assert.equal(output.includes("كمان"), true);
});

test("prepareArabicTextForEgyptianSpeech preserves English text cleanly", () => {
  const input = "Hey **Atlas**! Let's hit 100% today 🚀";
  const output = prepareArabicTextForEgyptianSpeech(input);
  assert.equal(output, "Hey Atlas! Let's hit 100% today");
});

test("prepareArabicTextForEgyptianSpeech removes interrupting commas, colons, dashes, and brackets so speech flows continuously", () => {
  const input = "أهلاً بيك، يا صاحبي: 1. اشرب مية (كوباية كبيرة) — وبعدين نبدأ؛ تمام؟";
  const output = prepareArabicTextForEgyptianSpeech(input);
  assert.equal(output.includes("،"), false);
  assert.equal(output.includes(":"), false);
  assert.equal(output.includes("—"), false);
  assert.equal(output.includes("("), false);
  assert.equal(output.includes("؛"), false);
  assert.equal(output.includes("اشرب مية"), true);
});

test("hasHeavyMsaMarkers distinguishes natural Egyptian from formal MSA", () => {
  const egyptian = "إزيك يا بطل! يلا بينا نخلص مهام النهاردة عشان نحافظ على السلسلة";
  assert.equal(hasHeavyMsaMarkers(egyptian), false);

  const formalMsa =
    "ساعات المساء غالباً ما ترتبط بالرغبة، لذلك ينبغي أن تستعد من أجل تحقيق أهدافك التي خططت لها.";
  assert.equal(hasHeavyMsaMarkers(formalMsa), true);

  assert.equal(hasHeavyMsaMarkers("Ready to crush your goals today!"), false);
});

test("getVoiceFallbackChain preserves voice gender", () => {
  for (const voice of ["Puck", "Fenrir", "Charon"] as const) {
    assert.equal(isFemaleCoachVoice(voice), false);
    const chain = getVoiceFallbackChain(voice);
    assert.equal(chain[0], voice);
    assert.equal(chain.every((v) => !isFemaleCoachVoice(v)), true);
  }

  for (const voice of ["Aoede", "Kore", "Zephyr"] as const) {
    assert.equal(isFemaleCoachVoice(voice), true);
    const chain = getVoiceFallbackChain(voice);
    assert.equal(chain[0], voice);
    assert.equal(chain.every((v) => isFemaleCoachVoice(v)), true);
  }
});

test("getLiveVoiceNameForCoach maps every Arabic voice (including Fenrir) to native ar-EG voices", () => {
  assert.equal(getLiveVoiceNameForCoach("Fenrir", false), "Fenrir");

  for (const voice of ["Puck", "Fenrir", "Charon", "Aoede", "Kore", "Zephyr"] as const) {
    const arName = getLiveVoiceNameForCoach(voice, true);
    assert.match(arName, /^ar-eg-/);
    assert.equal(getLiveVoiceNameForCoach(voice, false), voice);
  }

  const fenrirChain = getLiveVoiceFallbackChain("Fenrir", true);
  assert.equal(fenrirChain[0], "ar-eg-podcaster-6");

  const femaleChain = getLiveVoiceFallbackChain("Aoede", true);
  assert.equal(femaleChain[0].startsWith("ar-eg-"), true);
  assert.equal(femaleChain.includes("Fenrir"), false);
});

test("buildEgyptianVoiceDesignStyle keeps unified (صاحبك الهزار) delivery across every personality without bugging shifts", () => {
  const puckFunny = buildEgyptianVoiceDesignStyle("Puck", "funny_best_friend", true);
  const puckStrict = buildEgyptianVoiceDesignStyle("Puck", "strict_sergeant", true);
  const puckCalm = buildEgyptianVoiceDesignStyle("Puck", "calm_mentor", true);
  const aoedeHype = buildEgyptianVoiceDesignStyle("Aoede", "hype_partner", true);
  const aoedeFunny = buildEgyptianVoiceDesignStyle("Aoede", "funny_best_friend", true);
  const puckEn = buildEgyptianVoiceDesignStyle("Puck", "funny_best_friend", false);

  assert.equal(puckFunny, puckStrict);
  assert.equal(puckFunny, puckCalm);
  assert.equal(aoedeHype, aoedeFunny);
  assert.match(puckFunny, /صاحبك الهزار/);
  assert.match(puckFunny, /Cairo dialect|العامية المصرية القاهرية/);
  assert.match(puckFunny, /hard 'g'/);
  assert.notEqual(puckFunny, aoedeFunny);
  assert.match(aoedeFunny, /Egyptian woman/);
  assert.doesNotMatch(puckEn, /العامية المصرية/);
});

test("buildLiveTtsSystemInstruction avoids prompt-leak delimiters and keeps Fenrir bold", () => {
  const atlasPrompt = buildLiveTtsSystemInstruction("Puck", true);
  const tarekPrompt = buildLiveTtsSystemInstruction("Fenrir", true);
  assert.match(atlasPrompt, /صاحبك الهزار/);
  assert.match(tarekPrompt, /حماسي/);
  assert.equal(atlasPrompt.includes("<<<"), false);
});

test("alignAndConditionPcm16 aligns odd byte lengths and fades edges smoothly to zero", () => {
  // 201 bytes (odd) -> aligned to 200 bytes (100 samples)
  const raw = new Uint8Array(201);
  const dv = new DataView(raw.buffer);
  for (let i = 0; i < 100; i++) {
    dv.setInt16(i * 2, 10000, true);
  }
  const conditioned = alignAndConditionPcm16(raw, 24000);
  assert.equal(conditioned.length, 200);
  const outView = new DataView(conditioned.buffer);
  assert.equal(outView.getInt16(0, true), 0); // start faded to 0
  assert.equal(outView.getInt16(198, true), 0); // tail faded to 0
  assert.equal(outView.getInt16(100, true), 10000); // middle preserved
});

test("trimLiveTtsText respects sentence boundaries under maxChars", () => {
  const longText = "إزيك يا بطل! يلا بينا نبدأ يومنا بنشاط. النهاردة عندك خطة جميلة جداً ومهام بسيطة هتحبها أوي.";
  const trimmed = trimLiveTtsText(longText, 50);
  assert.equal(trimmed.length <= 50, true);
  assert.equal(trimmed.endsWith("."), true);
});

test("selectPreferredSpeechVoice prefers Egyptian ar-EG voices matching gender", () => {
  const voices = [
    { name: "Microsoft Naayf - Arabic (Saudi Arabia)", lang: "ar-SA" },
    { name: "Microsoft Salma Online - Arabic (Egypt)", lang: "ar-EG" },
    { name: "Microsoft Shakir Online - Arabic (Egypt)", lang: "ar-EG" },
    { name: "Google US English", lang: "en-US" },
  ];

  const malePick = selectPreferredSpeechVoice(voices, "ar", "Puck");
  assert.equal(malePick?.name, "Microsoft Shakir Online - Arabic (Egypt)");

  const femalePick = selectPreferredSpeechVoice(voices, "ar", "Aoede");
  assert.equal(femalePick?.name, "Microsoft Salma Online - Arabic (Egypt)");

  const enPick = selectPreferredSpeechVoice(voices, "en", "Puck");
  assert.equal(enPick?.name, "Google US English");
});

test("splitTextForSpeechChunks preserves full speech without truncating any sentence", () => {
  const fullSpeech =
    "أهلاً بيك يا بطل! مبسوطة جداً إني معاك النهاردة. أول حاجة نعملها إننا نركز دقيقتين بس على عادة المشي عشان تحافظ على سلسلتك الحلوة. وبعدين نخلص أهم مهمة في يومك بهدوء من غير أي ضغط ولا تأجيل. افتكر دايماً إن الاستمرار البسيط كل يوم أهم بكتير من الحماس المؤقت!";
  const chunks = splitTextForSpeechChunks(fullSpeech, 160, 110);
  assert.equal(chunks.length >= 3, true);
  assert.equal(chunks[0].length <= 110, true);
  assert.equal(chunks.join(" ").replace(/\s+/g, " "), fullSpeech);
});
