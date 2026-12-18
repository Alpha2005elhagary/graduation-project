import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeUserNameAndTitle,
  formatGreetingRecipient,
  formatUserDisplayName,
  prepareTtsTextForGender,
} from "./nameTitleModel";

test("analyzeUserNameAndTitle matches Section 8 formal title & title_corrected examples accurately", () => {
  const drHeba = analyzeUserNameAndTitle({ userName: "دكتور هبه" });
  assert.equal(drHeba.has_title, true);
  assert.equal(drHeba.gender, "female");
  assert.equal(drHeba.title_corrected, true);
  assert.equal(drHeba.title_normalized, "دكتورة");
  assert.equal(drHeba.address_ar, "يا دكتورة");
  assert.equal(drHeba.emoji, "🩺");
  assert.equal(drHeba.greeting_display, "ازيك يا دكتورة 🩺");
  assert.equal(drHeba.greeting_tts, "ازيكِ يا دكتورة");

  const engSara = analyzeUserNameAndTitle({ userName: "مهندس سارة" });
  assert.equal(engSara.has_title, true);
  assert.equal(engSara.gender, "female");
  assert.equal(engSara.title_corrected, true);
  assert.equal(engSara.title_normalized, "مهندسة");
  assert.equal(engSara.address_ar, "يا بشمهندسة");
  assert.equal(engSara.emoji, "⚙️");
  assert.equal(engSara.greeting_display, "ازيك يا بشمهندسة ⚙️");
  assert.equal(engSara.greeting_tts, "ازيكِ يا بشمهندسة");

  const ustazMona = analyzeUserNameAndTitle({ userName: "أستاذ منى" });
  assert.equal(ustazMona.has_title, true);
  assert.equal(ustazMona.gender, "female");
  assert.equal(ustazMona.title_corrected, true);
  assert.equal(ustazMona.title_normalized, "أستاذة");
  assert.equal(ustazMona.address_ar, "يا أستاذة");
  assert.equal(ustazMona.emoji, "📚");
  assert.equal(ustazMona.greeting_display, "ازيك يا أستاذة 📚");
  assert.equal(ustazMona.greeting_tts, "ازيكِ يا أستاذة");

  const drMohamed = analyzeUserNameAndTitle({ userName: "دكتور محمد" });
  assert.equal(drMohamed.gender, "male");
  assert.equal(drMohamed.title_corrected, false);
  assert.equal(drMohamed.address_ar, "يا دكتور");
  assert.equal(drMohamed.greeting_display, "ازيك يا دكتور 🩺");
  assert.equal(drMohamed.greeting_tts, "ازيكَ يا دكتور");

  const janaEng = analyzeUserNameAndTitle({ userName: "مهندسه جني" });
  assert.equal(janaEng.has_title, true);
  assert.equal(janaEng.title_category, "engineering");
  assert.equal(janaEng.title_normalized, "مهندسة");
  assert.equal(janaEng.title_corrected, false);
  assert.equal(janaEng.gender, "female");
  assert.equal(janaEng.gender_source, "first_name");
  assert.equal(janaEng.formality, "formal");
  assert.equal(janaEng.use_name_in_reply, false);
  assert.equal(janaEng.address_ar, "يا بشمهندسة");
  assert.equal(janaEng.emoji, "⚙️");
  assert.equal(janaEng.greeting_display, "ازيك يا بشمهندسة ⚙️");
  assert.equal(janaEng.greeting_tts, "ازيكِ يا بشمهندسة");

  const yousryMaleEng = analyzeUserNameAndTitle({ userName: "مهندس يسري" });
  assert.equal(yousryMaleEng.gender, "male");
  assert.equal(yousryMaleEng.gender_source, "title");
  assert.equal(yousryMaleEng.address_ar, "يا بشمهندس");
  assert.equal(yousryMaleEng.greeting_tts, "ازيكَ يا بشمهندس");

  const alexEng = analyzeUserNameAndTitle({ userName: "Eng. Alex" });
  assert.equal(alexEng.has_title, true);
  assert.equal(alexEng.gender, "unknown");
  assert.equal(alexEng.address_ar, "يا هندسة");
  assert.equal(alexEng.emoji, "⚙️");
  assert.equal(alexEng.greeting_display, "أهلاً بحضرتك يا هندسة ⚙️");
  assert.equal(alexEng.greeting_tts, "أهلاً بحضرتك يا هندسة");

  for (const raw of ["دكتوره منى", "د/ منى", "Dr. Mona", "دُكْتُورَة منى", "دكتوووره منى"]) {
    const drMona = analyzeUserNameAndTitle({ userName: raw });
    assert.equal(drMona.has_title, true, raw);
    assert.equal(drMona.title_normalized, "دكتورة", raw);
    assert.equal(drMona.gender, "female", raw);
    assert.equal(drMona.address_ar, "يا دكتورة", raw);
    assert.equal(drMona.greeting_tts, "ازيكِ يا دكتورة", raw);
  }

  const drNour = analyzeUserNameAndTitle({ userName: "د/ نور" });
  assert.equal(drNour.has_title, true);
  assert.equal(drNour.gender, "unknown");
  assert.equal(drNour.address_ar, null);
  assert.equal(drNour.emoji, "🌿");
  assert.equal(drNour.greeting_display, "أهلاً بحضرتك 🌿");
  assert.equal(drNour.greeting_tts, "أهلاً بحضرتك");

  const genMahmoud = analyzeUserNameAndTitle({ userName: "اللواء محمود" });
  assert.equal(genMahmoud.title_category, "military_police");
  assert.equal(genMahmoud.gender, "male");
  assert.equal(genMahmoud.title_corrected, false);
  assert.equal(genMahmoud.address_ar, "يا فندم");
  assert.equal(genMahmoud.emoji, "🎖️");
  assert.equal(genMahmoud.greeting_display, "ازيك يا فندم 🎖️");
  assert.equal(genMahmoud.greeting_tts, "ازيكَ يا فندم");
});

test("analyzeUserNameAndTitle filters honorifics, handles ambiguous names/ranks, and ignores lone-letter abbreviations", () => {
  const pasha = analyzeUserNameAndTitle({ userName: "محمد باشا" });
  assert.equal(pasha.ignored_honorific, "باشا");
  assert.equal(pasha.has_title, false);
  assert.equal(pasha.formality, "casual");
  assert.equal(pasha.gender, "male");
  assert.equal(pasha.first_name, "محمد");
  assert.equal(pasha.greeting_display, "ازيك يا محمد 😊");
  assert.equal(pasha.greeting_tts, "ازيكَ يا محمد");

  const usta = analyzeUserNameAndTitle({ userName: "اسطى محمود" });
  assert.equal(usta.has_title, true);
  assert.equal(usta.title_category, "respect");
  assert.equal(usta.title_normalized, "أسطى");
  assert.equal(usta.gender, "male");
  assert.equal(usta.first_name, "محمود");
  assert.equal(usta.address_ar, "يا أسطى محمود");
  assert.equal(usta.greeting_tts, "أهلاً بحضرتكَ يا أسطى محمود");

  const hajjaSuad = analyzeUserNameAndTitle({ userName: "الحاجة سعاد" });
  assert.equal(hajjaSuad.has_title, true);
  assert.equal(hajjaSuad.title_category, "respect");
  assert.equal(hajjaSuad.title_normalized, "الحاجة");
  assert.equal(hajjaSuad.title_corrected, false);
  assert.equal(hajjaSuad.gender, "female");
  assert.equal(hajjaSuad.first_name, "سعاد");
  assert.equal(hajjaSuad.address_ar, "يا حاجة سعاد");
  assert.equal(hajjaSuad.greeting_tts, "أهلاً بحضرتكِ يا حاجة سعاد");

  const jana = analyzeUserNameAndTitle({ userName: "جني" });
  assert.equal(jana.has_title, false);
  assert.equal(jana.gender, "female");
  assert.equal(jana.greeting_display, "ازيك يا جني 😊");
  assert.equal(jana.greeting_tts, "ازيكِ يا جني");

  const nour = analyzeUserNameAndTitle({ userName: "نور" });
  assert.equal(nour.has_title, false);
  assert.equal(nour.gender, "unknown");
  assert.equal(nour.greeting_display, "أهلاً بحضرتك يا نور 😊");
  assert.equal(nour.greeting_tts, "أهلاً بحضرتك يا نور");

  const raedName = analyzeUserNameAndTitle({ userName: "رائد أحمد" });
  assert.equal(raedName.has_title, false);
  assert.equal(raedName.formality, "casual");
  assert.equal(raedName.gender, "male");
  assert.equal(raedName.first_name, "رائد");

  const raedRank = analyzeUserNameAndTitle({ userName: "الرائد أحمد" });
  assert.equal(raedRank.has_title, true);
  assert.equal(raedRank.title_category, "military_police");
  assert.equal(raedRank.address_ar, "يا فندم");

  const loneLetter = analyzeUserNameAndTitle({ userName: "م أحمد" });
  assert.equal(loneLetter.has_title, false);
  assert.equal(loneLetter.formality, "casual");

  const saraEn = analyzeUserNameAndTitle({ userName: "Sara Ahmed" });
  assert.equal(saraEn.has_title, false);
  assert.equal(saraEn.gender, "female");
  assert.equal(saraEn.greeting_tts, "ازيكِ يا سارة");
});

test("analyzeUserNameAndTitle respects multi-title priority and unknown-gender Dr. handling", () => {
  const multi = analyzeUserNameAndTitle({ userName: "م. أ.د سارة" });
  assert.equal(multi.has_title, true);
  assert.equal(multi.title_category, "academic");
  assert.equal(multi.emoji, "🎓");
  assert.equal(multi.address_ar, "يا دكتورة");
  assert.ok(multi.other_titles.includes("مهندسة") || multi.other_titles.includes("مهندس"));

  const drUnknown = analyzeUserNameAndTitle({ userName: "Dr. Alex" });
  assert.equal(drUnknown.has_title, true);
  assert.equal(drUnknown.gender, "unknown");
  assert.equal(drUnknown.address_ar, null);
  assert.equal(drUnknown.emoji, "🌿");
  assert.equal(drUnknown.greeting_display, "أهلاً بحضرتك 🌿");
  assert.equal(formatGreetingRecipient("مهندسه جني", "ar"), "يا بشمهندسة");
  assert.equal(formatGreetingRecipient("محمد باشا", "ar"), "محمد");
});

test("prepareTtsTextForGender strips emojis, marks second-person ك words, and leaves ملك/شريك/تحريك untouched", () => {
  const fem = prepareTtsTextForGender(
    "ازيك يا بشمهندسة ⚙️، يومك وعادتك معاك دايما وإنت جاهزة، ومفيش تحريك مع شريك أو ملك ✨",
    "female"
  );
  assert.ok(fem.includes("ازيكِ"));
  assert.ok(fem.includes("يومكِ"));
  assert.ok(fem.includes("عادتكِ"));
  assert.ok(fem.includes("معاكِ"));
  assert.ok(fem.includes("إنتِ"));
  assert.ok(fem.includes("تحريك"));
  assert.ok(fem.includes("شريك"));
  assert.ok(fem.includes("ملك"));
  assert.ok(!fem.includes("⚙️"));
  assert.ok(!fem.includes("✨"));

  const male = prepareTtsTextForGender(
    "ازيك يا بشمهندس، يومك وعادتك معاك دايما وإنت جاهز 🩺",
    "male"
  );
  assert.ok(male.includes("ازيكَ"));
  assert.ok(male.includes("يومكَ"));
  assert.ok(male.includes("عادتكَ"));
  assert.ok(male.includes("معاكَ"));
  assert.ok(male.includes("إنتَ"));
  assert.ok(!male.includes("🩺"));

  const unk = prepareTtsTextForGender("أهلاً بحضرتك يا نور 😊", "unknown");
  assert.equal(unk, "أهلاً بحضرتك يا نور");
});

test("Section 4: first name decides gender and corrects mismatched titles in strict precedence order while keeping ranks & religious roles unchanged", () => {
  // 1. Explicit user_gender wins even over opposite name & title, and sets title_corrected if opposite
  const overrideMale = analyzeUserNameAndTitle({
    userName: "دكتورة نور",
    userGender: "male",
  });
  assert.equal(overrideMale.gender, "male");
  assert.equal(overrideMale.gender_source, "provided");
  assert.equal(overrideMale.title_normalized, "دكتور");
  assert.equal(overrideMale.title_corrected, true);
  assert.equal(overrideMale.address_ar, "يا دكتور");

  const overrideFemale = analyzeUserNameAndTitle({
    userName: "دكتور نور",
    userGender: "female",
  });
  assert.equal(overrideFemale.gender, "female");
  assert.equal(overrideFemale.gender_source, "provided");
  assert.equal(overrideFemale.title_normalized, "دكتورة");
  assert.equal(overrideFemale.title_corrected, true);
  assert.equal(overrideFemale.address_ar, "يا دكتورة");

  // 2. Clearly male first name overrides feminine title and corrects it to masculine
  const drAhmed = analyzeUserNameAndTitle({ userName: "دكتورة أحمد" });
  assert.equal(drAhmed.has_title, true);
  assert.equal(drAhmed.gender, "male");
  assert.equal(drAhmed.gender_source, "first_name");
  assert.equal(drAhmed.title_normalized, "دكتور");
  assert.equal(drAhmed.title_corrected, true);
  assert.equal(drAhmed.address_ar, "يا دكتور");
  assert.equal(drAhmed.greeting_tts, "ازيكَ يا دكتور");

  const engKarim = analyzeUserNameAndTitle({ userName: "مهندسة كريم" });
  assert.equal(engKarim.gender, "male");
  assert.equal(engKarim.title_normalized, "مهندس");
  assert.equal(engKarim.title_corrected, true);
  assert.equal(engKarim.address_ar, "يا بشمهندس");

  const mrsOmar = analyzeUserNameAndTitle({ userName: "Mrs. Omar", replyLanguage: "en" });
  assert.equal(mrsOmar.gender, "male");
  assert.equal(mrsOmar.title_normalized, "مستر");
  assert.equal(mrsOmar.title_corrected, true);
  assert.equal(mrsOmar.address_en, "Mr.");

  // 3. Clearly female first name overrides masculine title and corrects it to feminine
  const mrSara = analyzeUserNameAndTitle({ userName: "Mr. Sara", replyLanguage: "en" });
  assert.equal(mrSara.gender, "female");
  assert.equal(mrSara.title_normalized, "ميس");
  assert.equal(mrSara.title_corrected, true);
  assert.equal(mrSara.address_en, "Ms.");

  const drYasmine = analyzeUserNameAndTitle({ userName: "دكتور ياسمين" });
  assert.equal(drYasmine.gender, "female");
  assert.equal(drYasmine.title_normalized, "دكتورة");
  assert.equal(drYasmine.title_corrected, true);
  assert.equal(drYasmine.address_ar, "يا دكتورة");

  // 4. Ambiguous or missing first name -> title form decides; neutral title -> unknown
  const femTitleAmbiguous = analyzeUserNameAndTitle({ userName: "مهندسة نور" });
  assert.equal(femTitleAmbiguous.gender, "female");
  assert.equal(femTitleAmbiguous.title_normalized, "مهندسة");
  assert.equal(femTitleAmbiguous.title_corrected, false);

  const mrsAmbiguous = analyzeUserNameAndTitle({ userName: "Mrs. Nour" });
  assert.equal(mrsAmbiguous.gender, "female");
  assert.equal(mrsAmbiguous.title_corrected, false);

  const mascTitleAmbiguous = analyzeUserNameAndTitle({ userName: "أستاذ رحمة" });
  assert.equal(mascTitleAmbiguous.gender, "male");
  assert.equal(mascTitleAmbiguous.title_normalized, "أستاذ");
  assert.equal(mascTitleAmbiguous.title_corrected, false);

  const titleOnlyFem = analyzeUserNameAndTitle({ userName: "دكتورة" });
  assert.equal(titleOnlyFem.has_title, true);
  assert.equal(titleOnlyFem.gender, "female");
  assert.equal(titleOnlyFem.title_corrected, false);

  for (const raw of ["Eng. نور", "Dr. رحمة", "د. يسري", "م. ملك", "Eng."]) {
    const neutralTitle = analyzeUserNameAndTitle({ userName: raw });
    assert.equal(neutralTitle.has_title, true, raw);
    assert.equal(neutralTitle.gender, "unknown", raw);
    assert.equal(neutralTitle.title_corrected, false, raw);
  }

  // 5. Ranks & religious roles have NO feminine correction: keep them as typed, while gender guides verbs/pronouns
  const genSara = analyzeUserNameAndTitle({ userName: "لواء سارة" });
  assert.equal(genSara.title_category, "military_police");
  assert.equal(genSara.gender, "female");
  assert.equal(genSara.title_normalized, "لواء");
  assert.equal(genSara.title_corrected, false);
  assert.equal(genSara.address_ar, "يا فندم");

  const colMona = analyzeUserNameAndTitle({ userName: "عقيد منى" });
  assert.equal(colMona.title_category, "military_police");
  assert.equal(colMona.gender, "female");
  assert.equal(colMona.title_normalized, "عقيد");
  assert.equal(colMona.title_corrected, false);

  const officerHeba = analyzeUserNameAndTitle({ userName: "ضابط هبة" });
  assert.equal(officerHeba.title_category, "military_police");
  assert.equal(officerHeba.gender, "female");
  assert.equal(officerHeba.title_normalized, "ضابط");
  assert.equal(officerHeba.title_corrected, false);

  const sheikhHeba = analyzeUserNameAndTitle({ userName: "الشيخ هبة" });
  assert.equal(sheikhHeba.title_category, "religious");
  assert.equal(sheikhHeba.gender, "female");
  assert.equal(sheikhHeba.title_normalized, "شيخ");
  assert.equal(sheikhHeba.title_corrected, false);
  assert.equal(sheikhHeba.address_ar, "يا شيخ");
  assert.equal(sheikhHeba.greeting_tts, "ازيكِ يا شيخ");
});

test("Issue 2: respect titles (الحاج / الحاجة) preserve title+name, correct gender mismatches, and localize UI display", () => {
  const hajjNoran = analyzeUserNameAndTitle({ userName: "الحاج نوران" });
  assert.equal(hajjNoran.has_title, true);
  assert.equal(hajjNoran.title_category, "respect");
  assert.equal(hajjNoran.gender, "female");
  assert.equal(hajjNoran.gender_source, "first_name");
  assert.equal(hajjNoran.title_normalized, "الحاجة");
  assert.equal(hajjNoran.title_corrected, true);
  assert.equal(hajjNoran.formality, "formal");
  assert.equal(hajjNoran.second_person, "حضرتك");
  assert.equal(hajjNoran.use_name_in_reply, true);
  assert.equal(hajjNoran.address_ar, "يا حاجة نوران");
  assert.equal(hajjNoran.address_en, "Hajja Noran");
  assert.equal(hajjNoran.emoji, "🌿");
  assert.equal(hajjNoran.greeting_display, "أهلاً بحضرتك يا حاجة نوران 🌿");
  assert.equal(hajjNoran.greeting_tts, "أهلاً بحضرتكِ يا حاجة نوران");
  assert.equal(
    formatUserDisplayName({ userName: "الحاج نوران", lang: "ar" }),
    "الحاجة نوران"
  );
  assert.equal(
    formatUserDisplayName({ userName: "الحاج نوران", lang: "en" }),
    "Hajja Noran"
  );
  assert.equal(formatGreetingRecipient("الحاج نوران", "ar"), "يا حاجة نوران");
  assert.equal(formatGreetingRecipient("الحاج نوران", "en"), "Hajja Noran");

  const hajjaNoran = analyzeUserNameAndTitle({ userName: "حاجة نوران" });
  assert.equal(hajjaNoran.has_title, true);
  assert.equal(hajjaNoran.gender, "female");
  assert.equal(hajjaNoran.title_normalized, "الحاجة");
  assert.equal(hajjaNoran.title_corrected, false);
  assert.equal(hajjaNoran.address_ar, "يا حاجة نوران");

  const hajjMohamed = analyzeUserNameAndTitle({ userName: "الحاج محمد" });
  assert.equal(hajjMohamed.has_title, true);
  assert.equal(hajjMohamed.title_category, "respect");
  assert.equal(hajjMohamed.gender, "male");
  assert.equal(hajjMohamed.title_normalized, "الحاج");
  assert.equal(hajjMohamed.title_corrected, false);
  assert.equal(hajjMohamed.address_ar, "يا حاج محمد");
  assert.equal(hajjMohamed.address_en, "Hajj Mohamed");
  assert.equal(hajjMohamed.greeting_display, "أهلاً بحضرتك يا حاج محمد 🌿");
  assert.equal(hajjMohamed.greeting_tts, "أهلاً بحضرتكَ يا حاج محمد");

  const hajjaMohamed = analyzeUserNameAndTitle({ userName: "حاجه محمد" });
  assert.equal(hajjaMohamed.has_title, true);
  assert.equal(hajjaMohamed.gender, "male");
  assert.equal(hajjaMohamed.title_normalized, "الحاج");
  assert.equal(hajjaMohamed.title_corrected, true);
  assert.equal(hajjaMohamed.address_ar, "يا حاج محمد");
  assert.equal(
    formatUserDisplayName({ userName: "حاجه محمد", lang: "ar" }),
    "الحاج محمد"
  );

  const hajjNoranEn = analyzeUserNameAndTitle({
    userName: "Hajj Noran",
    replyLanguage: "en",
  });
  assert.equal(hajjNoranEn.has_title, true);
  assert.equal(hajjNoranEn.gender, "female");
  assert.equal(hajjNoranEn.title_normalized, "الحاجة");
  assert.equal(hajjNoranEn.title_corrected, true);
  assert.equal(hajjNoranEn.address_ar, "يا حاجة نوران");
  assert.equal(hajjNoranEn.address_en, "Hajja Noran");

  const ambiguousFem = analyzeUserNameAndTitle({ userName: "حاجة نور" });
  assert.equal(ambiguousFem.gender, "female");
  assert.equal(ambiguousFem.gender_source, "title");
  assert.equal(ambiguousFem.title_corrected, false);
  assert.equal(ambiguousFem.address_ar, "يا حاجة نور");

  const ambiguousMale = analyzeUserNameAndTitle({ userName: "الحاج نور" });
  assert.equal(ambiguousMale.gender, "male");
  assert.equal(ambiguousMale.gender_source, "title");
  assert.equal(ambiguousMale.title_corrected, false);
  assert.equal(ambiguousMale.address_ar, "يا حاج نور");

  const explicitGenderOverride = analyzeUserNameAndTitle({
    userName: "الحاجة نور",
    userGender: "male",
  });
  assert.equal(explicitGenderOverride.gender, "male");
  assert.equal(explicitGenderOverride.gender_source, "provided");
  assert.equal(explicitGenderOverride.title_normalized, "الحاج");
  assert.equal(explicitGenderOverride.title_corrected, true);
  assert.equal(explicitGenderOverride.address_ar, "يا حاج نور");
});



