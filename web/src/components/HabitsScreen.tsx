import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Award,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  History,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  CheckInOutcome,
  Habit,
  HabitCategory,
  HabitProofRecord,
  HabitReminder,
  HabitType,
  Language,
} from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";
import { formatTimeDisplay } from "../utils/notifications";
import { sanitizeHabitDisplayTitle } from "../utils/arabicTextModel";
import {
  cleanHabitDisplayName,
  findSemanticDuplicateWithJudge,
  getIncompleteTitleError,
  isIncompleteHabitTitle,
  resolveHabitBilingualNamesSync,
} from "../utils/habitDuplicateModel";
import { HabitCalendar } from "./HabitCalendar";
import { LiveCameraModal } from "./LiveCameraModal";
import {
  HabitDetailsModal,
  HabitMilestonesStrip,
  computeHabitMilestones,
} from "./HabitMilestones";
import { ProofVerificationPanel } from "./ProofVerificationPanel";
import {
  clearCachedVerifiedProofForToday,
  compressImageToBase64,
  computeImageHash,
  hasSubmittedProofImageForHabit,
  isQuitHabitTitle,
  validateProofImageFile,
  verifyHabitProof,
} from "../services/aiService";

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

function isHabitLoggedToday(habit: Habit, todayKey: string): boolean {
  return habit.checkIns.some(
    (ci) =>
      ci.outcome !== "relapsed" &&
      (ci.dateKey === todayKey ||
        (!ci.dateKey &&
          (ci.timestamp.startsWith("اليوم") ||
            ci.timestamp.toLowerCase().startsWith("today"))))
  );
}

interface HabitsScreenProps {
  lang: Language;
  habits: Habit[];
  habitProofs: HabitProofRecord[];
  reminders?: HabitReminder[];
  globalRemindersEnabled?: boolean;
  preselectedHabitId?: string | null;
  celebrationEvent?: { habitId: string; percent: number; key: number } | null;
  onReplayCelebration?: (habitId: string, percent: number) => void;
  onClearCelebration?: () => void;
  onClearPreselectedHabit?: () => void;
  onLogHabit: (
    habitId: string,
    outcome: CheckInOutcome,
    mood: number,
    craving: number,
    note: string,
    streakIncrement?: number
  ) => void;
  onAwardVisionStreakBonus?: (habitId: string, bonus?: number) => void;
  onAddHabit: (
    name: string,
    type: HabitType,
    goalDays: number,
    category: HabitCategory,
    opts?: { bypassDuplicateCheck?: boolean }
  ) => boolean | void;
  onMergeHabit?: (habitId: string, suggestedDisplayName: string) => void;
  onUpdateHabitMotivation: (habitId: string, why: string) => void;
  onArchiveHabit: (habitId: string) => void;
  onRestoreHabit: (habitId: string) => void;
  onDeleteHabit: (habitId: string) => void;
  onToggleHabitProofSelected: (habitId: string) => void;
  onSelectAllHabitProofs: () => void;
  onClearHabitProofSelection: () => void;
  onUpdateHabitProof: (habitId: string, patch: Partial<HabitProofRecord>) => void;
}

export const HabitsScreen: React.FC<HabitsScreenProps> = ({
  lang,
  habits,
  habitProofs,
  reminders = [],
  globalRemindersEnabled = true,
  preselectedHabitId,
  celebrationEvent,
  onReplayCelebration,
  onClearCelebration,
  onClearPreselectedHabit,
  onLogHabit,
  onAwardVisionStreakBonus,
  onAddHabit,
  onMergeHabit,
  onUpdateHabitMotivation,
  onArchiveHabit,
  onRestoreHabit,
  onDeleteHabit,
  onToggleHabitProofSelected,
  onSelectAllHabitProofs,
  onClearHabitProofSelection,
  onUpdateHabitProof,
}) => {
  const t = TRANSLATIONS[lang];

  const [filter, setFilter] = useState<"all" | HabitType | "proof">("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | HabitCategory>(
    "all"
  );
  const [selectedCalendarHabitId, setSelectedCalendarHabitId] = useState<string>(
    habits.find((h) => !h.archived)?.id ?? habits[0]?.id ?? ""
  );
  const [detailsHabitId, setDetailsHabitId] = useState<string | null>(null);
  const [habitPendingDelete, setHabitPendingDelete] = useState<Habit | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(true);
  const [archiveFeedback, setArchiveFeedback] = useState<{
    type: "archived" | "restored" | "deleted";
    habitId: string;
    habitName: string;
  } | null>(null);
  const calendarRef = useRef<HTMLDivElement | null>(null);
  const archivedSectionRef = useRef<HTMLElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const [activeHabit, setActiveHabit] = useState<Habit | null>(null);
  const [outcome, setOutcome] = useState<CheckInOutcome>("succeeded");
  const [mood, setMood] = useState(7);
  const [craving, setCraving] = useState(4);
  const [note, setNote] = useState("");
  const [inlineVerifyingHabitId, setInlineVerifyingHabitId] = useState<string | null>(null);
  const [inlineProofErrors, setInlineProofErrors] = useState<Record<string, string>>({});
  const inlineFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [cameraProofHabit, setCameraProofHabit] = useState<Habit | null>(null);

  // Add Habit Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<HabitType>("build");
  const [newCategory, setNewCategory] = useState<HabitCategory>("health");
  const [newGoal, setNewGoal] = useState(21);
  const [addError, setAddError] = useState<string | null>(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    kind: "same" | "related" | "conflict";
    message: string;
    existingHabitId: string;
    existingName: string;
    suggestedDisplayName: string | null;
    displayMergedName: string | null;
    resolvedNameAr: string | null;
    resolvedNameEn: string | null;
  } | null>(null);
  const [mergeFeedback, setMergeFeedback] = useState<{
    habitId: string;
    nameAr: string;
    nameEn: string;
  } | null>(null);
  const [aiGoalLoading, setAiGoalLoading] = useState(false);
  const [goalAppliedNotice, setGoalAppliedNotice] = useState(false);

  const getFallbackRecommendation = useCallback(
    (cat: HabitCategory, type: HabitType) => {
      const isAr = lang === "ar";
      if (cat === "health") {
        return type === "quit"
          ? {
              recommendedDays: 30,
              suggestedTitle: isAr
                ? "استبدال السكر أو التدخين بمشروب عشبي"
                : "Swap evening cravings for herbal tea",
              rationale: isAr
                ? "30 يوماً تمنح جسمك وقتاً كافياً لتقليل التعلق الجسدي وبناء بديل صحي."
                : "30 days gives your body enough time to reset physical cues with a healthy swap.",
            }
          : {
              recommendedDays: 21,
              suggestedTitle: isAr
                ? "مشي سريع 20 دقيقة يومياً"
                : "20-minute brisk walk every day",
              rationale: isAr
                ? "21 يوماً هي المدة المثالية لترسيخ عادة صحية يومية دون إرهاق."
                : "21 days is an achievable baseline to anchor a new daily health routine.",
            };
      }
      if (cat === "productivity") {
        return type === "quit"
          ? {
              recommendedDays: 21,
              suggestedTitle: isAr
                ? "تجنب تصفح الهاتف أول 45 دقيقة"
                : "No phone scrolling for first 45m",
              rationale: isAr
                ? "ثلاثة أسابيع تساعدك على استعادة تركيز الصباح وتقليل التشتت الرقمي."
                : "Three weeks helps rewire morning focus triggers and cut digital distraction.",
            }
          : {
              recommendedDays: 14,
              suggestedTitle: isAr
                ? "جلسة عمل عميق 25 دقيقة صباحاً"
                : "25-minute distraction-free morning block",
              rationale: isAr
                ? "أسبوعان يمنحانك زخم إنجاز سريع وقابل للقياس دون ضغط مفرط."
                : "14 days builds quick, measurable focus momentum without burnout.",
            };
      }
      if (cat === "mind") {
        return {
          recommendedDays: 21,
          suggestedTitle: isAr
            ? "10 دقائق قراءة أو تدوين قبل النوم"
            : "10 minutes of quiet journaling before bed",
          rationale: isAr
            ? "21 يوماً تثبّت طقساً ذهنياً هادئاً يخفف التوتر المسائي ويحسّن النوم."
            : "21 days establishes a calming wind-down anchor that eases evening stress.",
        };
      }
      return {
        recommendedDays: 14,
        suggestedTitle: isAr
          ? "رسالة أو اتصال صادق مع صديق يومياً"
          : "One meaningful check-in with a friend",
        rationale: isAr
          ? "هدف 14 يوماً يجعل التواصل الاجتماعي خفيفاً ومستمراً وسهل الالتزام."
          : "A 14-day window keeps social connection light, consistent, and realistic.",
      };
    },
    [lang]
  );

  const [goalSuggestion, setGoalSuggestion] = useState<{
    recommendedDays: number;
    suggestedTitle: string;
    rationale: string;
  }>(() => getFallbackRecommendation("health", "build"));

  const fetchAiGoalRecommendation = useCallback(
    async (cat: HabitCategory, type: HabitType, habitName: string) => {
      setGoalSuggestion(getFallbackRecommendation(cat, type));
      setAiGoalLoading(true);
      try {
        const res = await fetch("/api/habits/goal-recommendation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: cat,
            type,
            habitName,
            lang,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            recommendedDays?: number;
            suggestedTitle?: string;
            rationale?: string;
          };
          if (
            typeof data.recommendedDays === "number" &&
            data.suggestedTitle &&
            data.rationale
          ) {
            setGoalSuggestion({
              recommendedDays: Math.max(7, Math.min(90, data.recommendedDays)),
              suggestedTitle: data.suggestedTitle,
              rationale: data.rationale,
            });
          }
        }
      } catch {
        // Keep category-specific fallback recommendation
      } finally {
        setAiGoalLoading(false);
      }
    },
    [getFallbackRecommendation, lang]
  );

  useEffect(() => {
    if (!addOpen) return;
    let active = true;
    setGoalSuggestion(getFallbackRecommendation(newCategory, newType));
    setGoalAppliedNotice(false);

    const timer = window.setTimeout(async () => {
      if (!active) return;
      setAiGoalLoading(true);
      try {
        const res = await fetch("/api/habits/goal-recommendation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: newCategory,
            type: newType,
            habitName: newName,
            lang,
          }),
        });
        if (res.ok && active) {
          const data = (await res.json()) as {
            recommendedDays?: number;
            suggestedTitle?: string;
            rationale?: string;
          };
          if (
            typeof data.recommendedDays === "number" &&
            data.suggestedTitle &&
            data.rationale
          ) {
            setGoalSuggestion({
              recommendedDays: Math.max(7, Math.min(90, data.recommendedDays)),
              suggestedTitle: data.suggestedTitle,
              rationale: data.rationale,
            });
          }
        }
      } catch {
        // Keep fallback
      } finally {
        if (active) setAiGoalLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [addOpen, newCategory, newType, lang, getFallbackRecommendation]);

  const activeHabits = habits.filter((h) => !h.archived);
  const archivedHabits = habits.filter((h) => Boolean(h.archived));

  const todayKey = getTodayDateKey();

  const filteredHabits = activeHabits
    .filter((h) => {
      const matchesType =
        filter === "all" || filter === "proof" ? true : h.type === filter;
      const matchesCategory =
        categoryFilter === "all" ? true : h.category === categoryFilter;
      return matchesType && matchesCategory;
    })
    .sort((a, b) => {
      const aDone = Number(isHabitLoggedToday(a, todayKey));
      const bDone = Number(isHabitLoggedToday(b, todayKey));
      return bDone - aDone;
    });

  const selectedArchivedForCalendar = archivedHabits.find(
    (h) => h.id === selectedCalendarHabitId
  );
  const calendarHabits = selectedArchivedForCalendar
    ? [...activeHabits, selectedArchivedForCalendar]
    : activeHabits;

  const showArchiveBanner = useCallback(
    (type: "archived" | "restored" | "deleted", habit: Habit) => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      setArchiveFeedback({
        type,
        habitId: habit.id,
        habitName: lang === "ar" ? habit.nameAr : habit.nameEn,
      });
      feedbackTimerRef.current = window.setTimeout(() => {
        setArchiveFeedback(null);
        feedbackTimerRef.current = null;
      }, 6000);
    },
    [lang]
  );

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const handleArchiveAction = useCallback(
    (habit: Habit) => {
      onArchiveHabit(habit.id);
      if (selectedCalendarHabitId === habit.id) {
        const nextActive = activeHabits.find((h) => h.id !== habit.id);
        if (nextActive) {
          setSelectedCalendarHabitId(nextActive.id);
        }
      }
      showArchiveBanner("archived", habit);
    },
    [onArchiveHabit, selectedCalendarHabitId, activeHabits, showArchiveBanner]
  );

  const handleRestoreAction = useCallback(
    (habit: Habit) => {
      onRestoreHabit(habit.id);
      showArchiveBanner("restored", habit);
    },
    [onRestoreHabit, showArchiveBanner]
  );

  const handleConfirmDeleteHabit = useCallback(() => {
    if (!habitPendingDelete) return;
    const target = habitPendingDelete;
    onDeleteHabit(target.id);
    if (selectedCalendarHabitId === target.id) {
      const nextHabit = habits.find((h) => h.id !== target.id && !h.archived) ?? habits.find((h) => h.id !== target.id);
      setSelectedCalendarHabitId(nextHabit?.id ?? "");
    }
    if (detailsHabitId === target.id) {
      setDetailsHabitId(null);
    }
    if (activeHabit?.id === target.id) {
      setActiveHabit(null);
    }
    setHabitPendingDelete(null);
    showArchiveBanner("deleted", target);
  }, [
    habitPendingDelete,
    onDeleteHabit,
    selectedCalendarHabitId,
    habits,
    detailsHabitId,
    activeHabit,
    showArchiveBanner,
  ]);

  const handleJumpToArchived = () => {
    setArchivedOpen(true);
    window.setTimeout(() => {
      archivedSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 40);
  };

  const handleOpenHabitCalendar = (habitId: string) => {
    setSelectedCalendarHabitId(habitId);
    calendarRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const openLogModal = (habit: Habit) => {
    if (habit.archived) return;
    setActiveHabit(habit);
    setOutcome("succeeded");
    setMood(habit.checkIns[0]?.mood ?? 7);
    setCraving(habit.checkIns[0]?.craving ?? 4);
    setNote("");
  };

  useEffect(() => {
    if (!preselectedHabitId) return;
    const target = habits.find((h) => h.id === preselectedHabitId);
    if (target) {
      openLogModal(target);
      onClearPreselectedHabit?.();
    }
  }, [preselectedHabitId, habits, onClearPreselectedHabit]);

  // Automatically open Habit Details & Milestones modal when a milestone celebration triggers
  useEffect(() => {
    if (celebrationEvent?.habitId) {
      setDetailsHabitId(celebrationEvent.habitId);
    }
  }, [celebrationEvent]);

  const detailsHabit = habits.find((h) => h.id === detailsHabitId) ?? null;

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHabit) return;
    onLogHabit(activeHabit.id, outcome, mood, craving, note.trim());
    setActiveHabit(null);
  };

  const resetAddModalState = useCallback(() => {
    setAddError(null);
    setDuplicatePrompt(null);
    setIsCheckingDuplicate(false);
    setNewName("");
    setNewType("build");
    setNewCategory("health");
    setNewGoal(21);
    setAddOpen(false);
  }, []);

  const commitNewHabit = useCallback(
    (cleanedTitle: string, bypassDuplicateCheck = false) => {
      const added = onAddHabit(
        cleanedTitle,
        newType,
        Math.max(1, Number(newGoal) || 21),
        newCategory,
        bypassDuplicateCheck ? { bypassDuplicateCheck: true } : undefined
      );
      if (added === false) {
        setAddError(
          lang === "ar"
            ? "هذه العادة موجودة بالفعل."
            : "This habit already exists."
        );
        return false;
      }
      resetAddModalState();
      return true;
    },
    [onAddHabit, newType, newGoal, newCategory, lang, resetAddModalState]
  );

  const handleCreateHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCheckingDuplicate) return;
    const cleaned =
      cleanHabitDisplayName(newName) ||
      sanitizeHabitDisplayTitle(newName) ||
      newName.trim();
    if (!cleaned) return;

    if (isIncompleteHabitTitle(cleaned, "habit")) {
      setDuplicatePrompt(null);
      setAddError(getIncompleteTitleError(lang, "habit"));
      return;
    }

    setAddError(null);
    setIsCheckingDuplicate(true);
    try {
      const dupResult = await findSemanticDuplicateWithJudge(
        { name: cleaned, type: newType },
        habits,
        "habit",
        lang
      );

      if (dupResult.relation === "same" && dupResult.match) {
        const matchedHabit = dupResult.match;
        const existingName =
          lang === "ar" ? matchedHabit.nameAr : matchedHabit.nameEn;
        const rawSuggestedName =
          dupResult.suggestedDisplayName || existingName;
        const resolvedMerged = resolveHabitBilingualNamesSync(rawSuggestedName, {
          type: matchedHabit.type,
          existing: {
            nameAr: matchedHabit.nameAr,
            nameEn: matchedHabit.nameEn,
          },
        });
        const displayMergedName =
          (lang === "ar" ? resolvedMerged.nameAr : resolvedMerged.nameEn) ||
          rawSuggestedName;
        setDuplicatePrompt({
          kind: "same",
          message:
            lang === "ar"
              ? `في عادة بنفس المعنى: «${existingName}». تحب ندمجهم؟`
              : `There is already a habit with the same meaning: "${existingName}". Merge them?`,
          existingHabitId: dupResult.keepId || matchedHabit.id,
          existingName,
          suggestedDisplayName: rawSuggestedName,
          displayMergedName,
          resolvedNameAr: resolvedMerged.nameAr || rawSuggestedName,
          resolvedNameEn: resolvedMerged.nameEn || rawSuggestedName,
        });
        return;
      }

      if (dupResult.relation === "conflict" && dupResult.match) {
        const matchedHabit = dupResult.match;
        const existingName =
          lang === "ar" ? matchedHabit.nameAr : matchedHabit.nameEn;
        setDuplicatePrompt({
          kind: "conflict",
          message:
            lang === "ar"
              ? `في تعارض في الهدف مع «${existingName}» (${
                  matchedHabit.type === "quit" ? "عادة إقلاع" : "عادة يومية"
                }). راجع نوع العادة قبل الحفظ.`
              : `Opposite goal conflict with "${existingName}" (${matchedHabit.type}). Please review the habit type.`,
          existingHabitId: matchedHabit.id,
          existingName,
          suggestedDisplayName: null,
          displayMergedName: null,
          resolvedNameAr: null,
          resolvedNameEn: null,
        });
        return;
      }

      if (
        dupResult.relation === "related" &&
        dupResult.match &&
        duplicatePrompt?.kind !== "related"
      ) {
        const matchedHabit = dupResult.match;
        const existingName =
          lang === "ar" ? matchedHabit.nameAr : matchedHabit.nameEn;
        setDuplicatePrompt({
          kind: "related",
          message:
            lang === "ar"
              ? `في عنصر قريب منها: «${existingName}». تحب نخليهم منفصلين؟`
              : `There is a similar item: "${existingName}". Keep them separate?`,
          existingHabitId: matchedHabit.id,
          existingName,
          suggestedDisplayName: null,
          displayMergedName: null,
          resolvedNameAr: null,
          resolvedNameEn: null,
        });
        return;
      }

      commitNewHabit(cleaned);
    } finally {
      setIsCheckingDuplicate(false);
    }
  };

  const handleAutoCompleteFromProof = useCallback(
    (habit: Habit, reason: string, bonusPoints = 0) => {
      const todayDate = getTodayDateKey();
      const existingProof = habitProofs.find((p) => p.habitId === habit.id);
      const alreadyBonusToday = existingProof?.bonusAwardedDateKey === todayDate;
      const effectiveBonus = !alreadyBonusToday && bonusPoints > 0 ? bonusPoints : 0;

      if (!isHabitLoggedToday(habit, todayDate)) {
        onLogHabit(habit.id, "succeeded", 8, 2, reason, 1 + effectiveBonus);
      } else if (effectiveBonus > 0) {
        onAwardVisionStreakBonus?.(habit.id, effectiveBonus);
      }

      if (effectiveBonus > 0) {
        onUpdateHabitProof(habit.id, { bonusAwardedDateKey: todayDate });
      }
    },
    [habitProofs, onAwardVisionStreakBonus, onLogHabit, onUpdateHabitProof]
  );

  const handleInlineProofUpload = async (
    habit: Habit,
    file: File | undefined
  ) => {
    if (!file || inlineVerifyingHabitId !== null) return;
    setInlineProofErrors((prev) => {
      const next = { ...prev };
      delete next[habit.id];
      return next;
    });

    const validationError = validateProofImageFile(file, lang);
    if (validationError) {
      setInlineProofErrors((prev) => ({
        ...prev,
        [habit.id]: validationError,
      }));
      return;
    }

    setInlineVerifyingHabitId(habit.id);

    try {
      const compressed = await compressImageToBase64(file, lang);
      const imageHash = computeImageHash(compressed.base64);
      if (hasSubmittedProofImageForHabit(habit.id, imageHash)) {
        setInlineProofErrors((prev) => ({
          ...prev,
          [habit.id]: t.habits.proof.duplicateImageError,
        }));
        return;
      }

      onUpdateHabitProof(habit.id, {
        selected: true,
        imageDataUrl: compressed.dataUrl,
        imageHash,
        status: "pending",
        matchScore: undefined,
        aiConfidence: undefined,
        aiFeedback: undefined,
        verifiedAt: undefined,
        visionVerifiedBadge: false,
      });

      const habitTitle = lang === "ar" ? habit.nameAr : habit.nameEn;
      const effectiveHabitType = isQuitHabitTitle(habit.type, habitTitle)
        ? "quit"
        : "build";
      const result = await verifyHabitProof(
        compressed.base64,
        compressed.mimeType,
        habitTitle,
        lang,
        effectiveHabitType,
        habit.id
      );

      const matchScore = result.matchScore ?? result.confidence ?? 0;
      const isTrulyVerified = result.verified === true && matchScore >= 80;

      onUpdateHabitProof(habit.id, {
        selected: true,
        imageDataUrl: compressed.dataUrl,
        imageHash: result.imageHash ?? imageHash,
        status: isTrulyVerified ? "verified" : "rejected",
        matchScore,
        aiConfidence: matchScore,
        aiFeedback: result.reason,
        detectedItems: result.modelUsed ? [result.modelUsed] : [],
        visionVerifiedBadge: isTrulyVerified,
        verifiedAt: new Date().toLocaleTimeString(
          lang === "ar" ? "ar-EG" : "en-US",
          { hour: "2-digit", minute: "2-digit" }
        ),
      });

      if (isTrulyVerified) {
        handleAutoCompleteFromProof(
          habit,
          result.reason,
          result.bonusPoints ?? 1
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : t.habits.proof.errorGeneric;
      setInlineProofErrors((prev) => ({
        ...prev,
        [habit.id]: msg,
      }));
    } finally {
      setInlineVerifyingHabitId(null);
    }
  };

  return (
    <>
    <div className="space-y-6 sm:space-y-8 min-w-0 max-w-full">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white break-words">
            {t.habits.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {filter !== "proof" && archivedHabits.length > 0 && (
            <button
              type="button"
              onClick={handleJumpToArchived}
              className="min-h-[44px] px-4 py-2 rounded-2xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] hover:border-amber-300 dark:hover:border-amber-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>
                {t.habits.archive.viewArchivedJump} ({archivedHabits.length})
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.habits.addHabit}</span>
          </button>
        </div>
      </header>

      {/* Non-intrusive Merge Feedback Banner */}
      {mergeFeedback && (() => {
        const liveMergedHabit = habits.find((h) => h.id === mergeFeedback.habitId);
        const liveAr = liveMergedHabit?.nameAr || mergeFeedback.nameAr;
        const liveEn = liveMergedHabit?.nameEn || mergeFeedback.nameEn;
        return (
          <div
            role="status"
            data-testid="merge-habit-feedback"
            className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/75 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-medium min-w-0">
              <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="break-words">
                {lang === "ar"
                  ? `تم دمج العادة باسم «${liveAr}» مع الحفاظ على سجل التقدم.`
                  : `Merged habit as "${liveEn}" while keeping your progress.`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMergeFeedback(null)}
              aria-label={lang === "ar" ? "إغلاق" : "Close"}
              className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Non-intrusive Archive / Restore Feedback Banner */}
      {archiveFeedback && (
        <div
          role="status"
          className="rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-medium min-w-0">
            {archiveFeedback.type === "archived" ? (
              <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : archiveFeedback.type === "deleted" ? (
              <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
            ) : (
              <ArchiveRestore className="w-4 h-4 text-[#14B8A6] shrink-0" />
            )}
            <span className="break-words">
              <strong className="font-bold">{archiveFeedback.habitName}</strong>
              {" · "}
              {archiveFeedback.type === "archived"
                ? t.habits.archive.archiveSuccessToast
                : archiveFeedback.type === "deleted"
                ? t.habits.deleteSuccessToast
                : t.habits.archive.restoreSuccessToast}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {archiveFeedback.type === "archived" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreHabit(archiveFeedback.habitId);
                    setArchiveFeedback(null);
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-white dark:bg-[#182235] border border-slate-200 dark:border-[#2A374C] text-xs font-bold text-[#0F766E] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {t.habits.archive.undoBtn}
                </button>
                <button
                  type="button"
                  onClick={handleJumpToArchived}
                  className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {t.habits.archive.viewArchivedJump}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setArchiveFeedback(null)}
              aria-label={t.dashboard.weeklySummary.closeBtn}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Type & Category Filter Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl w-full sm:w-auto max-w-full">
          {(
            [
              { key: "all", label: t.habits.filterAll },
              { key: "quit", label: t.habits.filterQuit },
              { key: "build", label: t.habits.filterBuild },
              { key: "proof", label: t.habits.filterProof },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[40px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                filter === tab.key
                  ? "bg-white dark:bg-[#182235] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filter !== "proof" && (
          <div
            role="group"
            aria-label={t.habits.categoryLabel}
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl w-full sm:w-auto max-w-full"
          >
            {(
              [
                { key: "all", label: t.habits.filterCategoryAll },
                { key: "health", label: t.habits.categories.health },
                { key: "productivity", label: t.habits.categories.productivity },
                { key: "mind", label: t.habits.categories.mind },
                { key: "social", label: t.habits.categories.social },
              ] as const
            ).map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategoryFilter(cat.key)}
                aria-pressed={categoryFilter === cat.key}
                className={`min-h-[38px] sm:min-h-[36px] px-3 sm:px-3.5 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat.key
                    ? "bg-white dark:bg-[#182235] text-[#0F766E] dark:text-teal-300 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {filter === "proof" ? (
        <ProofVerificationPanel
          lang={lang}
          habits={activeHabits}
          habitProofs={habitProofs}
          onToggleHabitProofSelected={onToggleHabitProofSelected}
          onSelectAllHabitProofs={onSelectAllHabitProofs}
          onClearHabitProofSelection={onClearHabitProofSelection}
          onUpdateHabitProof={onUpdateHabitProof}
          onAutoCompleteHabit={handleAutoCompleteFromProof}
        />
      ) : (
        <>
          {/* Active Habit Cards Grid */}
          {filteredHabits.length === 0 ? (
        <div className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] p-8 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {activeHabits.length === 0
              ? t.habits.archive.noActiveHabitsEmpty
              : t.habits.emptyFilteredHabits}
          </p>
          <button
            type="button"
            onClick={() => {
              if (categoryFilter !== "all") {
                setNewCategory(categoryFilter);
              }
              setAddOpen(true);
            }}
            className="min-h-[40px] px-5 py-2 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.habits.addHabit}</span>
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 min-w-0">
        {filteredHabits.map((habit) => {
          const latest = habit.checkIns[0];
          const progressPct = Math.min(100, Math.round((habit.streakDays / habit.goalDays) * 100));
          const reminder = reminders.find((r) => r.habitId === habit.id);
          const loggedToday = isHabitLoggedToday(habit, todayKey);

          const proofRecord = habitProofs.find((p) => p.habitId === habit.id);
          const isInlineAnalyzing = inlineVerifyingHabitId === habit.id;
          const inlineError = inlineProofErrors[habit.id];

          return (
            <article
              key={habit.id}
              data-testid={`habit-card-${habit.id}`}
              data-completed-today={loggedToday ? "true" : "false"}
              className={`rounded-2xl border shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 transition-all min-w-0 bg-white dark:bg-[#182235] opacity-100 ${
                loggedToday
                  ? "border-teal-300/90 dark:border-teal-700/70 hover:border-teal-400 dark:hover:border-teal-600"
                  : "border-slate-200 dark:border-[#2E3D54] hover:border-slate-300 dark:hover:border-slate-600"
              }`}
            >
              {/* Hidden file input for inline per-card habit photo proof */}
              <input
                ref={(el) => {
                  inlineFileInputRefs.current[habit.id] = el;
                }}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                data-testid={`habit-proof-input-${habit.id}`}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  void handleInlineProofUpload(habit, file);
                  e.target.value = "";
                }}
              />

              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 min-w-0">
                <div className="space-y-1.5 sm:space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Flame
                        className={`w-4 h-4 shrink-0 ${
                          habit.type === "quit" ? "text-amber-500" : "text-[#14B8A6]"
                        }`}
                      />
                      <span>{habit.type === "quit" ? t.habits.quitTag : t.habits.buildTag}</span>
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="tabular-nums">
                      {t.dashboard.goalLabel}: {formatStreakDays(habit.goalDays, lang)}
                    </span>
                    {globalRemindersEnabled && reminder?.enabled && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="tabular-nums text-[#3B82F6] dark:text-blue-400">
                          {formatTimeDisplay(reminder.time, lang)}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug flex items-start gap-2 min-w-0 break-words">
                    {loggedToday && (
                      <CheckCircle2
                        data-testid={`habit-completed-icon-${habit.id}`}
                        className="w-5 h-5 text-[#14B8A6] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span className="min-w-0 break-words">
                      {lang === "ar"
                        ? habit.nameAr || habit.nameEn
                        : habit.nameEn || habit.nameAr}
                    </span>
                  </h2>

                  <div className="text-xl sm:text-2xl font-extrabold text-[#14B8A6] tabular-nums">
                    {formatStreakDays(habit.streakDays, lang)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    disabled={
                      inlineVerifyingHabitId !== null ||
                      proofRecord?.status === "verified"
                    }
                    onClick={() => setCameraProofHabit(habit)}
                    data-testid={`habit-upload-proof-btn-${habit.id}`}
                    aria-label={`${t.habits.proof.uploadInlineBtn} · ${
                      lang === "ar" ? habit.nameAr : habit.nameEn
                    }`}
                    title={t.habits.proof.uploadInlineBtn}
                    className="min-h-[44px] px-3 py-2 rounded-2xl border border-blue-200/90 dark:border-blue-800/70 bg-blue-50/75 dark:bg-blue-950/30 text-[#2563EB] dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-900/40 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isInlineAnalyzing ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Camera className="w-4 h-4 shrink-0" />
                    )}
                    <span>{t.habits.proof.uploadInlineBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenHabitCalendar(habit.id)}
                    aria-label={`${t.habits.calendar.viewCalendarBtn} · ${
                      lang === "ar" ? habit.nameAr : habit.nameEn
                    }`}
                    className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl border transition-colors cursor-pointer ${
                      selectedCalendarHabitId === habit.id
                        ? "border-[#14B8A6] bg-teal-50/70 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <CalendarDays className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openLogModal(habit)}
                    className={`min-h-[44px] flex-1 sm:flex-initial px-4 sm:px-5 py-2 rounded-2xl font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      loggedToday
                        ? "bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 border border-teal-200 dark:border-teal-700/70 hover:bg-teal-100 dark:hover:bg-teal-900"
                        : "bg-[#1E293B] hover:bg-slate-800 dark:bg-[#0D9488] dark:hover:bg-[#14B8A6] text-white shadow-xs"
                    }`}
                  >
                    {loggedToday && <Check className="w-4 h-4 shrink-0" />}
                    <span>{loggedToday ? t.habits.loggedTodayBtn : t.habits.logTodayBtn}</span>
                  </button>
                </div>
              </div>

              {/* Inline Analyzing Spinner or Verification Result Card */}
              {isInlineAnalyzing && (
                <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-[#2563EB] dark:text-blue-300">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{t.habits.proof.analyzingShort}</span>
                </div>
              )}

              {!isInlineAnalyzing &&
                proofRecord?.imageDataUrl &&
                (proofRecord.status === "verified" ||
                  proofRecord.status === "rejected") && (() => {
                  const displayScore =
                    typeof proofRecord.matchScore === "number"
                      ? proofRecord.matchScore
                      : proofRecord.aiConfidence;
                  return (
                  <div
                    role={proofRecord.status === "rejected" ? "alert" : "status"}
                    data-testid={`habit-proof-result-${habit.id}`}
                    className={`rounded-xl border p-3 flex items-start gap-3 text-xs ${
                      proofRecord.status === "verified"
                        ? "bg-teal-50/75 dark:bg-teal-950/30 border-teal-200/90 dark:border-teal-800/60"
                        : "bg-rose-50 dark:bg-rose-950/45 border-rose-300 dark:border-rose-800"
                    }`}
                  >
                    <img
                      src={proofRecord.imageDataUrl}
                      alt={lang === "ar" ? habit.nameAr : habit.nameEn}
                      className="w-14 h-14 rounded-lg object-cover border border-slate-200/80 dark:border-slate-700 shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 font-bold ${
                              proofRecord.status === "verified"
                                ? "text-[#0F766E] dark:text-teal-300"
                                : "text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {proofRecord.status === "verified" ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                            ) : (
                              <ShieldAlert className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {proofRecord.status === "verified"
                                ? t.habits.proof.verifiedResultTitle
                                : t.habits.proof.rejectedResultTitle}
                            </span>
                          </span>

                          {proofRecord.status === "verified" &&
                            (proofRecord.visionVerifiedBadge ||
                              (displayScore ?? 0) >= 80) && (
                              <span
                                data-testid={`habit-vision-verified-badge-${habit.id}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-700 text-[10px] font-bold text-[#0F766E] dark:text-teal-300"
                              >
                                <ShieldCheck className="w-3 h-3 shrink-0" />
                                <span>{t.habits.proof.visionVerifiedBadge}</span>
                              </span>
                            )}
                        </div>

                        {typeof displayScore === "number" && (
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold tabular-nums ${
                              proofRecord.status === "rejected"
                                ? "bg-rose-100 dark:bg-rose-900/60 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200"
                                : "text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {displayScore}% {t.habits.proof.matchWord}
                          </span>
                        )}
                      </div>

                      {proofRecord.aiFeedback && (
                        <p className={`leading-relaxed break-words ${
                          proofRecord.status === "rejected"
                            ? "text-rose-800 dark:text-rose-200"
                            : "text-slate-700 dark:text-slate-200"
                        }`}>
                          {proofRecord.aiFeedback}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        {proofRecord.status === "verified" ? (
                          <span className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-400">
                            {t.habits.proof.autoCompletedNote}
                            {(proofRecord.visionVerifiedBadge ||
                              (displayScore ?? 0) >= 80) &&
                              ` · ${t.habits.proof.streakBonusAwarded}`}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCameraProofHabit(habit)}
                            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#182235] border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>{t.habits.proof.uploadAnotherBtn}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            clearCachedVerifiedProofForToday(habit.id);
                            onUpdateHabitProof(habit.id, {
                              imageDataUrl: undefined,
                              imageHash: undefined,
                              status: "pending",
                              matchScore: undefined,
                              aiConfidence: undefined,
                              aiFeedback: undefined,
                              verifiedAt: undefined,
                              visionVerifiedBadge: false,
                            });
                          }}
                          aria-label={t.habits.proof.deletePhotoBtn}
                          className="text-[11px] font-medium text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          {t.habits.proof.deletePhotoBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })()}

              {inlineError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-600 dark:text-rose-400 break-words"
                >
                  {inlineError}
                </p>
              )}

              {/* Progress Bar & Milestones Strip */}
              <div className="space-y-3 min-w-0">
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#14B8A6] transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <HabitMilestonesStrip habit={habit} />

                <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  {latest ? (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>
                        {t.habits.lastMood}: <strong className="font-semibold text-slate-800 dark:text-slate-100">{latest.mood}/10</strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span>
                        {t.habits.lastCraving}: <strong className="font-semibold text-slate-800 dark:text-slate-100">{latest.craving}/10</strong>
                      </span>
                    </div>
                  ) : (
                    <span />
                  )}

                  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailsHabitId(habit.id)}
                      className="min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[#3B82F6] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>{t.habits.detailsBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleArchiveAction(habit)}
                      aria-label={`${t.habits.archive.archiveHabitAction} · ${
                        lang === "ar" ? habit.nameAr : habit.nameEn
                      }`}
                      title={t.habits.archive.archiveHabitAction}
                      className="min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{t.habits.archive.archiveBtn}</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`delete-habit-btn-${habit.id}`}
                      onClick={() => setHabitPendingDelete(habit)}
                      aria-label={`${t.habits.deleteHabitAction} · ${
                        lang === "ar" ? habit.nameAr : habit.nameEn
                      }`}
                      title={t.habits.deleteHabitAction}
                      className="min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.habits.deleteBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {/* Archived Habits Section */}
      {archivedHabits.length === 0 ? (
        <section
          id="archived-habits-section"
          ref={archivedSectionRef}
          aria-label={t.habits.archive.archivedSectionTitle}
          className="rounded-2xl bg-slate-50/85 dark:bg-[#182235]/65 border border-slate-200/75 dark:border-[#2A374C] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5">
            <Archive className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <span>{t.habits.archive.archivedSectionTitle}</span>
              <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                (0)
              </span>
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.habits.archive.archivedEmptyShort}
          </p>
        </section>
      ) : (
      <section
        id="archived-habits-section"
        ref={archivedSectionRef}
        aria-label={t.habits.archive.archivedSectionTitle}
        className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-4 sm:p-7 space-y-5 min-w-0"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Archive className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{t.habits.archive.archivedSectionTitle}</span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                ({archivedHabits.length})
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setArchivedOpen((prev) => !prev)}
            aria-expanded={archivedOpen}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            {archivedOpen ? (
              <>
                <ChevronUp className="w-4 h-4" />
                <span>{t.habits.archive.hideArchivedBtn}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                <span>{t.habits.archive.showArchivedBtn}</span>
              </>
            )}
          </button>
        </div>

        {archivedOpen && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
              {archivedHabits.map((habit) => {
                const latest = habit.checkIns[0];
                const progressPct = Math.min(
                  100,
                  Math.round((habit.streakDays / Math.max(1, habit.goalDays)) * 100)
                );
                const archivedDateFormatted = habit.archivedAt
                  ? new Intl.DateTimeFormat(
                      lang === "ar" ? "ar-EG" : "en-US",
                      { month: "short", day: "numeric", year: "numeric" }
                    ).format(new Date(habit.archivedAt))
                  : null;

                return (
                  <article
                    key={habit.id}
                    className="rounded-2xl bg-[#F8FAFC] dark:bg-[#111A2B] border border-slate-200/80 dark:border-[#2A374C] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                            <Archive className="w-3.5 h-3.5" />
                            <span>{t.habits.archive.archivedTag}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {habit.type === "quit"
                              ? t.habits.quitTag
                              : t.habits.buildTag}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#0F766E] dark:text-teal-300 font-semibold">
                            {t.habits.categories[habit.category]}
                          </span>
                          {archivedDateFormatted && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {t.habits.archive.archivedOnPrefix}{" "}
                                {archivedDateFormatted}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 break-words">
                          {lang === "ar" ? habit.nameAr : habit.nameEn}
                        </h3>

                        {habit.motivationWhy?.trim() && (
                          <p className="text-xs italic text-slate-500 dark:text-slate-400 line-clamp-1">
                            “{habit.motivationWhy.trim()}”
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRestoreAction(habit)}
                        className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#182235] border border-[#14B8A6]/60 text-[#0F766E] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 self-start cursor-pointer"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>{t.habits.archive.restoreBtn}</span>
                      </button>
                    </div>

                    {/* Preserved Historical Metrics */}
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>
                          <strong className="font-bold text-slate-900 dark:text-white">
                            {formatStreakDays(habit.streakDays, lang)}
                          </strong>{" "}
                          / {formatStreakDays(habit.goalDays, lang)} ({progressPct}%)
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span>
                          {t.habits.archive.totalCheckInsLabel}:{" "}
                          <strong className="font-bold text-slate-900 dark:text-white">
                            {habit.checkIns.length}
                          </strong>
                        </span>
                        {latest && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span>
                              {t.habits.lastMood}: {latest.mood}/10
                            </span>
                          </>
                        )}
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-slate-400 dark:bg-slate-500 transition-all duration-500"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      <HabitMilestonesStrip habit={habit} />
                    </div>

                    {/* Historical Inspection Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-[#2A374C]/80">
                      <button
                        type="button"
                        onClick={() => handleOpenHabitCalendar(habit.id)}
                        className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <CalendarDays className="w-3.5 h-3.5 text-[#14B8A6]" />
                        <span>{t.habits.calendar.viewCalendarBtn}</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailsHabitId(habit.id)}
                          className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#3B82F6] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>{t.habits.detailsBtn}</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`delete-habit-btn-${habit.id}`}
                          onClick={() => setHabitPendingDelete(habit)}
                          aria-label={`${t.habits.deleteHabitAction} · ${
                            lang === "ar" ? habit.nameAr : habit.nameEn
                          }`}
                          title={t.habits.deleteHabitAction}
                          className="min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t.habits.deleteBtn}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
        )}
      </section>
      )}

      {/* Monthly Habit Completion Calendar */}
      <div ref={calendarRef}>
        <HabitCalendar
          lang={lang}
          habits={calendarHabits}
          selectedHabitId={selectedCalendarHabitId}
          onSelectHabit={setSelectedCalendarHabitId}
        />
      </div>
        </>
      )}

      {/* Habit Details & Milestones Modal */}
      <HabitDetailsModal
        habit={detailsHabit}
        lang={lang}
        celebratingPercent={
          detailsHabit && celebrationEvent?.habitId === detailsHabit.id
            ? celebrationEvent.percent
            : null
        }
        onReplayCelebration={() => {
          if (!detailsHabit) return;
          const reached = computeHabitMilestones(detailsHabit).filter((m) => m.reached);
          const pct = reached[reached.length - 1]?.percent ?? 25;
          onReplayCelebration?.(detailsHabit.id, pct);
        }}
        onUpdateMotivation={onUpdateHabitMotivation}
        onArchiveHabit={(habitId) => {
          const target = habits.find((h) => h.id === habitId);
          if (target) handleArchiveAction(target);
        }}
        onRestoreHabit={(habitId) => {
          const target = habits.find((h) => h.id === habitId);
          if (target) handleRestoreAction(target);
        }}
        onDeleteHabit={(habitId) => {
          const target = habits.find((h) => h.id === habitId);
          if (target) setHabitPendingDelete(target);
        }}
        onLogNow={openLogModal}
        onClose={() => {
          setDetailsHabitId(null);
          onClearCelebration?.();
        }}
      />

      {/* Check-in Modal (e.g. "تسجيل حالة التدخين") */}
      {activeHabit && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkin-modal-title"
        >
          <form
            onSubmit={handleSaveLog}
            className="ma3ak-scrollbar relative overflow-y-auto max-h-[90vh] w-full max-w-lg bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl p-5 sm:p-8 space-y-5 sm:space-y-6"
          >
            {activeHabit.motivationWhy?.trim() && (
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 z-0 flex flex-col items-center justify-center px-6 sm:px-8 text-center"
              >
                <span className="text-[11px] font-bold uppercase tracking-widest text-teal-600/[0.18] dark:text-teal-300/[0.16] mb-1">
                  {t.habits.motivation.bgLabel}
                </span>
                <p className="text-2xl sm:text-3xl font-extrabold leading-relaxed text-slate-900/[0.065] dark:text-white/[0.075] max-w-md">
                  “{activeHabit.motivationWhy.trim()}”
                </p>
              </div>
            )}

            <div className="relative z-10 flex items-start justify-between gap-3">
              <h3
                id="checkin-modal-title"
                className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white break-words min-w-0"
              >
                {t.habits.modalTitlePrefix}{" "}
                {lang === "ar" ? activeHabit.nameAr : activeHabit.nameEn}
              </h3>

              <button
                type="button"
                onClick={() => setActiveHabit(null)}
                aria-label={t.habits.cancelBtn}
                className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Outcome Buttons: نجحت, تجاوزت, انتكست */}
            <div className="relative z-10 space-y-2.5">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                {t.habits.outcomeQuestion}
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => setOutcome("succeeded")}
                  className={`min-h-[48px] px-3 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    outcome === "succeeded"
                      ? "bg-[#14B8A6] border-[#14B8A6] text-white shadow-sm"
                      : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>{t.habits.succeeded}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOutcome("overcame")}
                  className={`min-h-[48px] px-3 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    outcome === "overcame"
                      ? "bg-[#3B82F6] border-[#3B82F6] text-white shadow-sm"
                      : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t.habits.overcame}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOutcome("relapsed")}
                  className={`min-h-[48px] px-3 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    outcome === "relapsed"
                      ? "bg-rose-500 border-rose-500 text-white shadow-sm"
                      : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t.habits.relapsed}</span>
                </button>
              </div>
            </div>

            {/* Mood Slider */}
            <div className="relative z-10 space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="mood-slider"
                  className="text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  {t.habits.moodLabel}
                </label>
                <span className="text-sm font-bold text-[#14B8A6] tabular-nums">
                  {mood} / 10
                </span>
              </div>
              <input
                id="mood-slider"
                type="range"
                min={1}
                max={10}
                value={mood}
                onChange={(e) => setMood(Number(e.target.value))}
                className="w-full ma3ak-range"
              />
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{t.habits.moodLow}</span>
                <span>{t.habits.moodHigh}</span>
              </div>
            </div>

            {/* Craving Slider */}
            <div className="relative z-10 space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="craving-slider"
                  className="text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  {t.habits.cravingLabel}
                </label>
                <span className="text-sm font-bold text-[#3B82F6] tabular-nums">
                  {craving} / 10
                </span>
              </div>
              <input
                id="craving-slider"
                type="range"
                min={1}
                max={10}
                value={craving}
                onChange={(e) => setCraving(Number(e.target.value))}
                className="w-full ma3ak-range ma3ak-range-blue"
              />
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{t.habits.cravingLow}</span>
                <span>{t.habits.cravingHigh}</span>
              </div>
            </div>

            {/* Optional Note */}
            <div className="relative z-10">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                {t.habits.noteLabel}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.habits.notePlaceholder}
                className="w-full h-11 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC]/90 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>

            {/* Actions */}
            <div className="relative z-10 flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveHabit(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-2xl text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {t.habits.cancelBtn}
              </button>

              <button
                type="submit"
                className="min-h-[44px] px-7 py-2.5 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                {t.habits.saveBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Habit Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-habit-modal-title"
        >
          <form
            onSubmit={handleCreateHabit}
            className="w-full max-w-md max-h-[90vh] bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Fixed Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3
                id="add-habit-modal-title"
                className="text-lg font-bold text-slate-900 dark:text-white"
              >
                {t.habits.newHabitTitle}
              </h3>
              <button
                type="button"
                onClick={resetAddModalState}
                aria-label={t.habits.cancelBtn}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sleek Custom-Scrolled Body */}
            <div className="ma3ak-scrollbar flex-1 overflow-y-auto px-6 py-5 space-y-5">

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
                {t.habits.newHabitName}
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (addError) setAddError(null);
                  if (duplicatePrompt) setDuplicatePrompt(null);
                }}
                placeholder={t.habits.newHabitNamePlaceholder}
                className="w-full h-11 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
                {t.habits.newHabitType}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setNewType("build");
                    if (duplicatePrompt) setDuplicatePrompt(null);
                  }}
                  className={`min-h-[42px] rounded-2xl border text-sm font-semibold cursor-pointer ${
                    newType === "build"
                      ? "bg-[#14B8A6] border-[#14B8A6] text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {t.habits.buildTag}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewType("quit");
                    if (duplicatePrompt) setDuplicatePrompt(null);
                  }}
                  className={`min-h-[42px] rounded-2xl border text-sm font-semibold cursor-pointer ${
                    newType === "quit"
                      ? "bg-[#1E293B] border-[#1E293B] dark:bg-blue-600 dark:border-blue-600 text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {t.habits.quitTag}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
                {t.habits.categoryLabel}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    "health",
                    "productivity",
                    "mind",
                    "social",
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setNewCategory(cat)}
                    className={`min-h-[40px] px-3 rounded-2xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      newCategory === cat
                        ? "bg-[#3B82F6] border-[#3B82F6] text-white"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {t.habits.categories[cat]}
                  </button>
                ))}
              </div>
            </div>

            {/* AI Goal Recommendation Panel */}
            <div className="rounded-2xl bg-gradient-to-br from-[#EFF6FF] via-[#F0FDF9] to-white dark:from-[#172554]/50 dark:via-teal-950/30 dark:to-slate-900 border border-blue-200/80 dark:border-blue-800/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#3B82F6] dark:text-blue-300">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.habits.aiGoalTitle}</span>
                </div>

                <button
                  type="button"
                  disabled={aiGoalLoading}
                  onClick={() =>
                    fetchAiGoalRecommendation(newCategory, newType, newName)
                  }
                  aria-label={t.habits.aiGoalRefresh}
                  title={t.habits.aiGoalRefresh}
                  className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-lg text-[#3B82F6] dark:text-blue-300 hover:bg-blue-100/60 dark:hover:bg-blue-900/40 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${aiGoalLoading ? "animate-spin" : ""}`}
                  />
                </button>
              </div>

              {aiGoalLoading ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.habits.aiGoalLoading}
                </p>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {goalSuggestion.suggestedTitle}
                    </span>
                    <span className="text-xs font-extrabold text-[#14B8A6] tabular-nums whitespace-nowrap shrink-0">
                      {formatStreakDays(goalSuggestion.recommendedDays, lang)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNewGoal(goalSuggestion.recommendedDays);
                        if (!newName.trim()) {
                          setNewName(goalSuggestion.suggestedTitle);
                        }
                        setGoalAppliedNotice(true);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {goalAppliedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{t.habits.aiGoalApplied}</span>
                        </>
                      ) : (
                        <span>
                          {t.habits.aiGoalApplyBtn} (
                          {formatStreakDays(goalSuggestion.recommendedDays, lang)})
                        </span>
                      )}
                    </button>

                    {newName.trim() !== goalSuggestion.suggestedTitle.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewName(goalSuggestion.suggestedTitle);
                          setNewGoal(goalSuggestion.recommendedDays);
                          setGoalAppliedNotice(true);
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-xl border border-blue-200 dark:border-blue-800 text-xs font-semibold text-[#3B82F6] dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                      >
                        {t.habits.aiGoalUseTitleBtn}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Sleek Goal (in days) Slider + Stepper Control */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-[#2A374C] bg-[#F8FAFC]/80 dark:bg-[#111A2B]/55 p-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="new-habit-goal-slider"
                  className="text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  {t.habits.newHabitGoal}
                </label>
                <span className="px-2.5 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/60 text-xs font-extrabold text-[#0F766E] dark:text-teal-300 tabular-nums">
                  {formatStreakDays(Math.max(1, Math.min(365, Number(newGoal) || 21)), lang)}
                </span>
              </div>

              <input
                id="new-habit-goal-slider"
                type="range"
                min={1}
                max={365}
                value={Math.max(1, Math.min(365, Number(newGoal) || 21))}
                onChange={(e) => {
                  setNewGoal(Number(e.target.value));
                  setGoalAppliedNotice(false);
                }}
                className="w-full ma3ak-range"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                  1 {lang === "ar" ? "يوم" : "day"}
                </span>

                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewGoal((prev) => Math.max(1, (Number(prev) || 21) - 1));
                      setGoalAppliedNotice(false);
                    }}
                    aria-label="-1"
                    className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#182235] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    id="new-habit-goal-input"
                    type="number"
                    min={1}
                    max={365}
                    value={newGoal}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setNewGoal(Number.isNaN(val) ? 1 : Math.max(1, Math.min(365, val)));
                      setGoalAppliedNotice(false);
                    }}
                    className="ma3ak-no-spinner w-16 h-8 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#182235] text-center text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setNewGoal((prev) => Math.min(365, (Number(prev) || 21) + 1));
                      setGoalAppliedNotice(false);
                    }}
                    aria-label="+1"
                    className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#182235] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                  365 {lang === "ar" ? "يوم" : "days"}
                </span>
              </div>
            </div>
            </div>

            {/* Fixed Modal Footer */}
            <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 space-y-3 shrink-0">
              {duplicatePrompt && (
                <div
                  role="alert"
                  data-testid="add-habit-duplicate-prompt"
                  className={`rounded-xl border px-3.5 py-3 text-xs space-y-2.5 ${
                    duplicatePrompt.kind === "conflict"
                      ? "border-rose-200 dark:border-rose-800/70 bg-rose-50/95 dark:bg-rose-950/45 text-rose-700 dark:text-rose-300"
                      : duplicatePrompt.kind === "same"
                      ? "border-amber-200 dark:border-amber-800/70 bg-amber-50/95 dark:bg-amber-950/45 text-amber-900 dark:text-amber-200"
                      : "border-blue-200 dark:border-blue-800/70 bg-blue-50/95 dark:bg-blue-950/45 text-blue-900 dark:text-blue-200"
                  }`}
                >
                  <div className="flex items-start gap-2 font-semibold leading-relaxed">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{duplicatePrompt.message}</span>
                  </div>

                  {duplicatePrompt.kind === "same" &&
                    duplicatePrompt.suggestedDisplayName && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {onMergeHabit && (
                          <button
                            type="button"
                            data-testid="merge-duplicate-habit-btn"
                            onClick={() => {
                              onMergeHabit(
                                duplicatePrompt.existingHabitId,
                                duplicatePrompt.suggestedDisplayName ||
                                  duplicatePrompt.existingName
                              );
                              setMergeFeedback({
                                habitId: duplicatePrompt.existingHabitId,
                                nameAr:
                                  duplicatePrompt.resolvedNameAr ||
                                  duplicatePrompt.displayMergedName ||
                                  duplicatePrompt.existingName,
                                nameEn:
                                  duplicatePrompt.resolvedNameEn ||
                                  duplicatePrompt.displayMergedName ||
                                  duplicatePrompt.existingName,
                              });
                              resetAddModalState();
                            }}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            {lang === "ar" ? "دمج" : "Merge"}
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="dismiss-duplicate-habit-btn"
                          onClick={() => setDuplicatePrompt(null)}
                          className="min-h-[34px] px-3.5 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white/80 dark:bg-slate-800 text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 text-xs font-bold transition-colors cursor-pointer"
                        >
                          {lang === "ar" ? "حسناً" : "OK"}
                        </button>
                      </div>
                    )}

                  {duplicatePrompt.kind === "related" && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        data-testid="add-separate-related-habit-btn"
                        onClick={() => {
                          const cleanedTitle =
                            cleanHabitDisplayName(newName) ||
                            sanitizeHabitDisplayTitle(newName) ||
                            newName.trim();
                          if (cleanedTitle) {
                            commitNewHabit(cleanedTitle, true);
                          }
                        }}
                        className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        {lang === "ar" ? "إبقاء منفصلين" : "Keep separate"}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {addError && (
                <div
                  role="alert"
                  data-testid="add-habit-error"
                  className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/95 dark:bg-rose-950/45 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{addError}</span>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetAddModalState}
                  className="min-h-[44px] px-5 rounded-2xl text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {t.habits.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-6 rounded-2xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-sm font-semibold cursor-pointer"
                >
                  {t.habits.saveBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Safe Delete Habit Confirmation Modal */}
      {habitPendingDelete && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-habit-confirm-title"
          aria-describedby="delete-habit-confirm-desc"
          onClick={() => setHabitPendingDelete(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 text-rose-500 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>

              <div className="space-y-1.5 min-w-0">
                <h3
                  id="delete-habit-confirm-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  {t.habits.deleteConfirmTitle}
                </h3>
                <p className="text-sm font-bold text-[#0F766E] dark:text-teal-300 break-words">
                  {lang === "ar"
                    ? habitPendingDelete.nameAr
                    : habitPendingDelete.nameEn}
                </p>
                <p
                  id="delete-habit-confirm-desc"
                  className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed"
                >
                  {t.habits.deleteConfirmDesc}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                data-testid="delete-habit-cancel-btn"
                onClick={() => setHabitPendingDelete(null)}
                className="min-h-[44px] px-5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {t.habits.cancelBtn}
              </button>
              <button
                type="button"
                data-testid="delete-habit-confirm-btn"
                onClick={handleConfirmDeleteHabit}
                className="min-h-[44px] px-5 py-2 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.habits.deleteConfirmBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    <LiveCameraModal
      open={cameraProofHabit !== null}
      lang={lang}
      title={cameraProofHabit ? `${t.habits.proof.uploadInlineBtn} · ${lang === "ar" ? cameraProofHabit.nameAr : cameraProofHabit.nameEn}` : undefined}
      onClose={() => setCameraProofHabit(null)}
      onCapture={async (file) => {
        const habit = cameraProofHabit;
        if (!habit) return;
        await handleInlineProofUpload(habit, file);
      }}
    />
    </>
  );
};
