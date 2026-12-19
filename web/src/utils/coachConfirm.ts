import {
  cleanHabitDisplayName,
  isProperNounHabitName,
  normalizeHabitPhrase,
  requestHabitNameTranslationFromEndpoint,
  resolveHabitBilingualNamesSync,
  type HabitDuplicateTypeInput,
} from "./habitDuplicateModel.ts";

export type CoachConfirmCopyKind =
  | "create_habit"
  | "delete_habit"
  | "rename_habit"
  | "create_task"
  | "delete_task"
  | "rename_task"
  | "update_task_time"
  | "already_exists_habit"
  | "already_exists_task";

export interface CoachConfirmCopy {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  infoOnly?: boolean;
}

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;
const LATIN_CHAR_RE = /[a-zA-Z]/;

/**
 * Pure habit rename helper: preserves id, streakDays, checkIns, and all habit
 * settings while updating both nameAr and nameEn from the new names without
 * ever carrying over the old habit's name into either language field.
 */
export function applyHabitRename<
  T extends {
    id: string;
    nameAr: string;
    nameEn: string;
    streakDays?: number;
    translationPending?: boolean;
  }
>(
  habit: T,
  names: {
    nameAr: string;
    nameEn: string;
    translationPending?: boolean;
  }
): T {
  const nextAr = cleanHabitDisplayName(names.nameAr) || names.nameAr.trim();
  const nextEn = cleanHabitDisplayName(names.nameEn) || names.nameEn.trim();

  const updated: T = {
    ...habit,
    nameAr: nextAr,
    nameEn: nextEn,
  };

  if (names.translationPending) {
    updated.translationPending = true;
  } else if ("translationPending" in updated) {
    delete updated.translationPending;
  }

  return updated;
}

/**
 * Builds localized confirmation dialog copy for coach add, delete, and rename tools.
 */
export function buildCoachConfirmCopy(params: {
  kind: CoachConfirmCopyKind;
  lang: "ar" | "en";
  name?: string;
  oldName?: string;
  newName?: string;
  oldTime?: string;
  newTime?: string;
}): CoachConfirmCopy {
  const { kind, lang } = params;
  const confirmLabel = lang === "ar" ? "نعم" : "Yes";
  const cancelLabel = lang === "ar" ? "لا" : "No";
  const targetName = (params.name ?? "").trim();
  const oldName = (params.oldName ?? "").trim();
  const newName = (params.newName ?? "").trim();
  const oldTime = (params.oldTime ?? "").trim();
  const newTime = (params.newTime ?? "").trim();

  switch (kind) {
    case "create_habit":
      return {
        message:
          lang === "ar"
            ? `هل تريد إضافة العادة «${targetName}»؟`
            : `Do you want to add the habit “${targetName}”?`,
        confirmLabel,
        cancelLabel,
        danger: false,
      };
    case "delete_habit":
      return {
        message:
          lang === "ar"
            ? `هل تريد حذف العادة «${targetName}»؟`
            : `Do you want to delete the habit “${targetName}”?`,
        confirmLabel,
        cancelLabel,
        danger: true,
      };
    case "create_task":
      return {
        message:
          lang === "ar"
            ? `هل تريد إضافة المهمة «${targetName}»؟`
            : `Do you want to add the task “${targetName}”?`,
        confirmLabel,
        cancelLabel,
        danger: false,
      };
    case "delete_task":
      return {
        message:
          lang === "ar"
            ? `هل تريد حذف المهمة «${targetName}»؟`
            : `Do you want to delete the task “${targetName}”?`,
        confirmLabel,
        cancelLabel,
        danger: true,
      };
    case "rename_habit":
      return {
        message:
          lang === "ar"
            ? `هل ترغب في تغيير اسم العادة «${oldName}» إلى «${newName}»؟`
            : `Do you want to rename the habit “${oldName}” to “${newName}”?`,
        confirmLabel,
        cancelLabel,
        danger: false,
      };
    case "rename_task":
      return {
        message:
          lang === "ar"
            ? `هل تريد تعديل اسم المهمة من «${oldName}» إلى «${newName}»؟`
            : `Do you want to change the task name from “${oldName}” to “${newName}”?`,
        confirmLabel,
        cancelLabel,
        danger: false,
      };
    case "already_exists_habit":
      return {
        message:
          lang === "ar"
            ? `العادة «${targetName}» موجودة بالفعل.`
            : `The habit “${targetName}” already exists.`,
        confirmLabel: lang === "ar" ? "حسناً" : "OK",
        cancelLabel: lang === "ar" ? "حسناً" : "OK",
        danger: false,
        infoOnly: true,
      };
    case "already_exists_task":
      return {
        message:
          lang === "ar"
            ? `المهمة «${targetName}» موجودة بالفعل.`
            : `The task “${targetName}” already exists.`,
        confirmLabel: lang === "ar" ? "حسناً" : "OK",
        cancelLabel: lang === "ar" ? "حسناً" : "OK",
        danger: false,
        infoOnly: true,
      };
    case "update_task_time":
      return {
        message:
          lang === "ar"
            ? `هل تريد تغيير وقت المهمة «${targetName}» من ${oldTime} إلى ${newTime}؟`
            : `Do you want to change the time of “${targetName}” from ${oldTime} to ${newTime}?`,
        confirmLabel,
        cancelLabel,
        danger: false,
      };
  }
}

export function isValidArabicTitle(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (isProperNounHabitName(trimmed)) return true;
  return ARABIC_CHAR_RE.test(trimmed);
}

export function isValidEnglishTitle(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (isProperNounHabitName(trimmed)) return true;
  return LATIN_CHAR_RE.test(trimmed) && !ARABIC_CHAR_RE.test(trimmed);
}

export function areNormalizedTitlesIdentical(a: string, b: string): boolean {
  const normA = normalizeHabitPhrase(cleanHabitDisplayName(a) || a.trim());
  const normB = normalizeHabitPhrase(cleanHabitDisplayName(b) || b.trim());
  if (!normA || !normB) return false;
  return normA === normB;
}

export function isSameHabitTitleAfterNormalization(
  candidateNames: { nameAr?: string; nameEn?: string },
  existingHabit: { nameAr: string; nameEn: string }
): boolean {
  if (
    candidateNames.nameAr &&
    existingHabit.nameAr &&
    areNormalizedTitlesIdentical(candidateNames.nameAr, existingHabit.nameAr)
  ) {
    return true;
  }
  if (
    candidateNames.nameEn &&
    existingHabit.nameEn &&
    areNormalizedTitlesIdentical(candidateNames.nameEn, existingHabit.nameEn)
  ) {
    return true;
  }
  return false;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

/**
 * Ensures an existing item's name is localized into the active UI language (`lang`)
 * before displaying a confirmation popup (max 4s; falls back to existing name).
 */
export async function resolvePopupDisplayName(params: {
  nameAr?: string;
  nameEn?: string;
  lang: "ar" | "en";
  kind: "habit" | "task";
  type?: HabitDuplicateTypeInput;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}): Promise<string> {
  const { lang, kind, type, timeoutMs = 4000, fetchFn } = params;
  const rawAr = cleanHabitDisplayName(params.nameAr ?? "") || (params.nameAr ?? "").trim();
  const rawEn = cleanHabitDisplayName(params.nameEn ?? "") || (params.nameEn ?? "").trim();

  if (lang === "ar") {
    if (isValidArabicTitle(rawAr)) return rawAr;
    const source = rawEn || rawAr;
    if (!source) return "";
    const sync = resolveHabitBilingualNamesSync(source, { kind, type });
    if (
      !sync.translationPending &&
      isValidArabicTitle(sync.nameAr) &&
      (sync.matchedCanonical || sync.fromCache || sync.isProperNoun)
    ) {
      return sync.nameAr;
    }
    const ep = await withTimeout(
      requestHabitNameTranslationFromEndpoint(source, {
        kind,
        type,
        fetchFn,
      }),
      timeoutMs
    );
    if (ep && !ep.translationPending && isValidArabicTitle(ep.nameAr)) {
      return ep.nameAr;
    }
    return rawAr || rawEn;
  }

  // lang === "en"
  if (isValidEnglishTitle(rawEn)) return rawEn;
  const source = rawAr || rawEn;
  if (!source) return "";
  const sync = resolveHabitBilingualNamesSync(source, { kind, type });
  if (
    !sync.translationPending &&
    isValidEnglishTitle(sync.nameEn) &&
    (sync.matchedCanonical || sync.fromCache || sync.isProperNoun)
  ) {
    return sync.nameEn;
  }
  const ep = await withTimeout(
    requestHabitNameTranslationFromEndpoint(source, {
      kind,
      type,
      fetchFn,
    }),
    timeoutMs
  );
  if (ep && !ep.translationPending && isValidEnglishTitle(ep.nameEn)) {
    return ep.nameEn;
  }
  return rawEn || rawAr;
}

/**
 * Resolves a clean bilingual pair `{ nameAr, nameEn }` for saving or renaming
 * from tool arguments (`title_ar`, `title_en`, `title`), ensuring wrong-script text
 * is never placed into the opposite language field.
 */
export async function resolveCoachBilingualNames(params: {
  titleAr?: string;
  titleEn?: string;
  fallbackTitle?: string;
  kind: "habit" | "task";
  type?: HabitDuplicateTypeInput;
  lang: "ar" | "en";
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}): Promise<{
  nameAr: string;
  nameEn: string;
  popupName: string;
  translationPending: boolean;
}> {
  const { kind, type, lang, timeoutMs = 4000, fetchFn } = params;
  const rawAr = cleanHabitDisplayName(params.titleAr ?? "") || (params.titleAr ?? "").trim();
  const rawEn = cleanHabitDisplayName(params.titleEn ?? "") || (params.titleEn ?? "").trim();
  const rawFallback =
    cleanHabitDisplayName(params.fallbackTitle ?? "") || (params.fallbackTitle ?? "").trim();

  let validAr = isValidArabicTitle(rawAr) ? rawAr : "";
  let validEn = isValidEnglishTitle(rawEn) ? rawEn : "";

  if (rawFallback) {
    if (isProperNounHabitName(rawFallback)) {
      if (!validAr) validAr = rawFallback;
      if (!validEn) validEn = rawFallback;
    } else if (ARABIC_CHAR_RE.test(rawFallback) && LATIN_CHAR_RE.test(rawFallback)) {
      if (!validAr) validAr = rawFallback;
      if (!validEn) validEn = rawFallback;
    } else if (ARABIC_CHAR_RE.test(rawFallback) && !validAr) {
      validAr = rawFallback;
    } else if (LATIN_CHAR_RE.test(rawFallback) && !ARABIC_CHAR_RE.test(rawFallback) && !validEn) {
      validEn = rawFallback;
    }
  }

  if (validAr && validEn) {
    return {
      nameAr: validAr,
      nameEn: validEn,
      popupName: lang === "ar" ? validAr : validEn,
      translationPending: false,
    };
  }

  const source = validAr || validEn || rawFallback;
  if (!source) {
    return {
      nameAr: "",
      nameEn: "",
      popupName: "",
      translationPending: false,
    };
  }

  const sync = resolveHabitBilingualNamesSync(source, { kind, type });
  if (sync.isProperNoun || sync.fromCache) {
    const finalAr = validAr || (isValidArabicTitle(sync.nameAr) ? sync.nameAr : "");
    const finalEn = validEn || (isValidEnglishTitle(sync.nameEn) ? sync.nameEn : "");
    return {
      nameAr: finalAr,
      nameEn: finalEn,
      popupName: (lang === "ar" ? finalAr : finalEn) || source,
      translationPending: !finalAr || !finalEn,
    };
  }

  // Only short-circuit with canonical sync result when the user input already matches
  // the canonical dictionary display form (so descriptive phrases like "شرب كوب ماء"
  // preserve their phrasing and get an accurate full-phrase English translation).
  const isExactCanonicalPhrasing =
    sync.matchedCanonical &&
    (areNormalizedTitlesIdentical(source, sync.nameAr) ||
      areNormalizedTitlesIdentical(source, sync.nameEn));

  if (isExactCanonicalPhrasing) {
    const finalAr = validAr || (isValidArabicTitle(sync.nameAr) ? sync.nameAr : "");
    const finalEn = validEn || (isValidEnglishTitle(sync.nameEn) ? sync.nameEn : "");
    return {
      nameAr: finalAr,
      nameEn: finalEn,
      popupName: (lang === "ar" ? finalAr : finalEn) || source,
      translationPending: !finalAr || !finalEn,
    };
  }

  const ep = await withTimeout(
    requestHabitNameTranslationFromEndpoint(source, {
      kind,
      type,
      fetchFn,
    }),
    timeoutMs
  );

  if (ep && !ep.translationPending) {
    const epAr = isValidArabicTitle(ep.nameAr) ? ep.nameAr : "";
    const epEn = isValidEnglishTitle(ep.nameEn) ? ep.nameEn : "";
    const finalAr = validAr || epAr;
    const finalEn = validEn || epEn;
    if (finalAr && finalEn) {
      return {
        nameAr: finalAr,
        nameEn: finalEn,
        popupName: lang === "ar" ? finalAr : finalEn,
        translationPending: false,
      };
    }
  }

  // Fallback to sync dictionary if endpoint timed out/failed (never keep wrong script)
  const syncAr =
    sync.matchedCanonical && isValidArabicTitle(sync.nameAr) ? sync.nameAr : "";
  const syncEn =
    sync.matchedCanonical && isValidEnglishTitle(sync.nameEn) ? sync.nameEn : "";

  const finalAr = validAr || syncAr;
  const finalEn = validEn || syncEn;

  return {
    nameAr: finalAr,
    nameEn: finalEn,
    popupName: (lang === "ar" ? finalAr : finalEn) || source,
    translationPending: !finalAr || !finalEn,
  };
}
