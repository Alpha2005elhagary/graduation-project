import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Eye,
  Flame,
  ImagePlus,
  ListChecks,
  Loader2,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Habit, HabitProofRecord, Language } from "../types";
import { LiveCameraModal } from "./LiveCameraModal";
import { TRANSLATIONS, formatStreakDays } from "../i18n";
import {
  clearCachedVerifiedProofForToday,
  compressImageToBase64,
  computeImageHash,
  getCachedVerifiedProofForToday,
  hasSubmittedProofImageForHabit,
  isQuitHabitTitle,
  validateProofImageFile,
  verifyHabitProof,
} from "../services/aiService";

interface ProofVerificationPanelProps {
  lang: Language;
  habits: Habit[];
  habitProofs: HabitProofRecord[];
  onToggleHabitProofSelected: (habitId: string) => void;
  onSelectAllHabitProofs: () => void;
  onClearHabitProofSelection: () => void;
  onUpdateHabitProof: (habitId: string, patch: Partial<HabitProofRecord>) => void;
  onAutoCompleteHabit?: (
    habit: Habit,
    reason: string,
    bonusPoints?: number
  ) => void;
}

function extractBase64Parts(dataUrl: string): {
  base64: string;
  mimeType: string;
} {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: "image/jpeg", base64: dataUrl };
}

export const ProofVerificationPanel: React.FC<ProofVerificationPanelProps> = ({
  lang,
  habits,
  habitProofs,
  onToggleHabitProofSelected,
  onSelectAllHabitProofs,
  onClearHabitProofSelection,
  onUpdateHabitProof,
  onAutoCompleteHabit,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === "ar";
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [habitErrors, setHabitErrors] = useState<Record<string, string>>({});
  const [cameraHabit, setCameraHabit] = useState<Habit | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke errors
        }
      });
      urls.clear();
    };
  }, []);

  const proofByHabitId = useMemo(() => {
    const map = new Map<string, HabitProofRecord>();
    for (const rec of habitProofs) {
      map.set(rec.habitId, rec);
    }
    return map;
  }, [habitProofs]);

  const selectedEntries = useMemo(
    () =>
      habits
        .map((habit) => {
          const proof: HabitProofRecord = proofByHabitId.get(habit.id) ?? {
            habitId: habit.id,
            selected: false,
            status: "pending",
          };
          return { habit, proof };
        })
        .filter((item) => item.proof.selected),
    [habits, proofByHabitId]
  );

  const verifiedCount = selectedEntries.filter(
    (item) => item.proof.status === "verified"
  ).length;

  const isAnyBusy = verifyingId !== null || uploadingId !== null;

  const handleFileChange = async (
    habit: Habit,
    file: File | undefined
  ) => {
    if (!file || isAnyBusy) return;
    setHabitErrors((prev) => {
      const next = { ...prev };
      delete next[habit.id];
      return next;
    });

    const validationError = validateProofImageFile(file, lang);
    if (validationError) {
      setHabitErrors((prev) => ({
        ...prev,
        [habit.id]: validationError,
      }));
      return;
    }

    setUploadingId(habit.id);
    try {
      const compressed = await compressImageToBase64(file, lang);
      const imageHash = computeImageHash(compressed.base64);
      if (hasSubmittedProofImageForHabit(habit.id, imageHash)) {
        setHabitErrors((prev) => ({
          ...prev,
          [habit.id]: t.habits.proof.duplicateImageError,
        }));
        return;
      }

      clearCachedVerifiedProofForToday(habit.id);
      onUpdateHabitProof(habit.id, {
        imageDataUrl: compressed.dataUrl,
        imageHash,
        status: "pending",
        matchScore: undefined,
        aiConfidence: undefined,
        aiFeedback: undefined,
        detectedItems: undefined,
        verifiedAt: undefined,
        visionVerifiedBadge: false,
      });
    } catch (err) {
      setHabitErrors((prev) => ({
        ...prev,
        [habit.id]:
          err instanceof Error && err.message
            ? err.message
            : t.habits.proof.errorGeneric,
      }));
    } finally {
      setUploadingId(null);
    }
  };

  const handleRemovePhoto = (habitId: string) => {
    if (isAnyBusy) return;
    clearCachedVerifiedProofForToday(habitId);
    setHabitErrors((prev) => {
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
    onUpdateHabitProof(habitId, {
      imageDataUrl: undefined,
      imageHash: undefined,
      status: "pending",
      matchScore: undefined,
      aiConfidence: undefined,
      aiFeedback: undefined,
      detectedItems: undefined,
      verifiedAt: undefined,
      visionVerifiedBadge: false,
    });
  };

  const handleVerifyWithCV = async (
    habit: Habit,
    proof: HabitProofRecord
  ) => {
    if (isAnyBusy || proof.status === "verified") {
      return;
    }

    if (!proof.imageDataUrl) {
      setHabitErrors((prev) => ({
        ...prev,
        [habit.id]: t.habits.proof.errorNoImage,
      }));
      return;
    }

    const { base64, mimeType } = extractBase64Parts(proof.imageDataUrl);
    const imageHash = computeImageHash(base64);
    if (hasSubmittedProofImageForHabit(habit.id, imageHash)) {
      setHabitErrors((prev) => ({
        ...prev,
        [habit.id]: t.habits.proof.duplicateImageError,
      }));
      return;
    }

    const cachedToday = getCachedVerifiedProofForToday(habit.id);
    const cachedScore = cachedToday?.matchScore ?? cachedToday?.confidence ?? 0;
    if (cachedToday && cachedToday.verified === true && cachedScore >= 80) {
      onUpdateHabitProof(habit.id, {
        status: "verified",
        imageHash,
        matchScore: cachedScore,
        aiConfidence: cachedScore,
        aiFeedback: cachedToday.reason,
        detectedItems: cachedToday.modelUsed ? [cachedToday.modelUsed] : [],
        visionVerifiedBadge: true,
        verifiedAt: new Date().toLocaleTimeString(
          isAr ? "ar-EG" : "en-US",
          { hour: "2-digit", minute: "2-digit" }
        ),
      });
      onAutoCompleteHabit?.(habit, cachedToday.reason, 1);
      return;
    }

    setVerifyingId(habit.id);
    setHabitErrors((prev) => {
      const next = { ...prev };
      delete next[habit.id];
      return next;
    });

    try {
      const habitTitle = isAr ? habit.nameAr : habit.nameEn;
      const effectiveHabitType = isQuitHabitTitle(habit.type, habitTitle)
        ? "quit"
        : "build";

      const result = await verifyHabitProof(
        base64,
        mimeType,
        habitTitle,
        lang,
        effectiveHabitType,
        habit.id
      );

      const matchScore = result.matchScore ?? result.confidence ?? 0;
      const isTrulyVerified = result.verified === true && matchScore >= 80;

      onUpdateHabitProof(habit.id, {
        status: isTrulyVerified ? "verified" : "rejected",
        imageHash: result.imageHash ?? imageHash,
        matchScore,
        aiConfidence: matchScore,
        aiFeedback: result.reason,
        detectedItems: result.modelUsed ? [result.modelUsed] : [],
        visionVerifiedBadge: isTrulyVerified,
        verifiedAt: new Date().toLocaleTimeString(
          isAr ? "ar-EG" : "en-US",
          { hour: "2-digit", minute: "2-digit" }
        ),
      });

      if (isTrulyVerified) {
        onAutoCompleteHabit?.(
          habit,
          result.reason,
          result.bonusPoints ?? 1
        );
      }
    } catch (err) {
      setHabitErrors((prev) => ({
        ...prev,
        [habit.id]:
          err instanceof Error ? err.message : t.habits.proof.errorGeneric,
      }));
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <>
    <section
      aria-label={t.habits.proof.sectionTitle}
      className="space-y-6"
    >
      {/* Top Card: CheckList of All Existing Habits (Quit + Build) */}
      <div className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ScanSearch className="w-5 h-5 text-[#14B8A6] shrink-0" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t.habits.proof.sectionTitle}
            </h2>
          </div>

          <div className="text-xs font-bold text-[#0F766E] dark:text-teal-300 tabular-nums whitespace-nowrap shrink-0">
            {t.habits.proof.verifiedCountLabel} {verifiedCount} /{" "}
            {selectedEntries.length}
          </div>
        </div>

        {/* Habit CheckList */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[#3B82F6] shrink-0" />
              <span>{t.habits.proof.checklistTitle}</span>
            </h3>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onSelectAllHabitProofs}
                className="min-h-[34px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0F766E] dark:text-teal-300 hover:bg-teal-50/70 dark:hover:bg-teal-950/30 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.habits.proof.selectAllBtn}
              </button>
              <button
                type="button"
                onClick={onClearHabitProofSelection}
                className="min-h-[34px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.habits.proof.clearAllBtn}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {habits.map((habit) => {
              const proof = proofByHabitId.get(habit.id);
              const isSelected = Boolean(proof?.selected);
              const habitName = isAr ? habit.nameAr : habit.nameEn;

              return (
                <button
                  key={habit.id}
                  type="button"
                  role="checkbox"
                  aria-checked={isSelected}
                  onClick={() => onToggleHabitProofSelected(habit.id)}
                  className={`min-h-[56px] px-4 py-3 rounded-2xl border text-start flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#14B8A6] bg-teal-50/60 dark:bg-teal-950/30 shadow-xs"
                      : "border-slate-200/80 dark:border-slate-700/80 bg-[#F8FAFC] dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? "bg-[#14B8A6] border-[#14B8A6] text-white"
                          : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </span>

                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {habitName}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span
                          className={`font-semibold ${
                            habit.type === "quit"
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-[#0F766E] dark:text-teal-300"
                          }`}
                        >
                          {habit.type === "quit"
                            ? t.habits.quitTag
                            : t.habits.buildTag}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t.habits.categories[habit.category]}</span>
                      </div>
                    </div>
                  </div>

                  <span className="text-xs font-bold text-[#14B8A6] tabular-nums whitespace-nowrap shrink-0">
                    {formatStreakDays(habit.streakDays, lang)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Habits for Photo Upload & CV Verification */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
          {t.habits.proof.selectedHabitsTitle} ({selectedEntries.length})
        </h3>

        {selectedEntries.length === 0 ? (
          <div className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t.habits.proof.noSelectedHabits}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {selectedEntries.map(({ habit, proof }) => {
              const isVerifying = verifyingId === habit.id;
              const isUploading = uploadingId === habit.id;
              const err = habitErrors[habit.id];
              const habitName = isAr ? habit.nameAr : habit.nameEn;
              const displayScore =
                typeof proof.matchScore === "number"
                  ? proof.matchScore
                  : proof.aiConfidence;
              const isLowConfidence =
                typeof displayScore === "number" &&
                displayScore < 80 &&
                proof.status !== "verified";
              const needsRetryAction =
                proof.status === "rejected" || isLowConfidence || Boolean(err);

              return (
                <article
                  key={habit.id}
                  className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-4"
                >
                  {/* Hidden file input */}
                  <input
                    ref={(el) => {
                      fileInputRefs.current[habit.id] = el;
                    }}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      void handleFileChange(habit, file);
                      e.target.value = "";
                    }}
                  />

                  {/* Habit Row Header with Explicit Upload Photo Button & Icon Right Next to Habit */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Flame
                            className={`w-3.5 h-3.5 ${
                              habit.type === "quit"
                                ? "text-amber-500"
                                : "text-[#14B8A6]"
                            }`}
                          />
                          <span>
                            {habit.type === "quit"
                              ? t.habits.quitTag
                              : t.habits.buildTag}
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        {proof.status === "verified" ? (
                          <span className="inline-flex items-center gap-1.5 text-[#0F766E] dark:text-teal-300">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{t.habits.proof.statusVerified}</span>
                          </span>
                        ) : proof.status === "rejected" ? (
                          <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <span>{t.habits.proof.statusRejected}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                            <Camera className="w-4 h-4 shrink-0" />
                            <span>{t.habits.proof.statusPending}</span>
                          </span>
                        )}

                        {typeof displayScore === "number" && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span
                              className={`tabular-nums font-bold ${
                                proof.status === "rejected"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {displayScore}% {t.habits.proof.matchWord}
                            </span>
                          </>
                        )}

                        {proof.status === "verified" &&
                          (proof.visionVerifiedBadge ||
                            (displayScore ?? 0) >= 80) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-[11px] font-bold text-[#0F766E] dark:text-teal-300">
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.habits.proof.visionVerifiedBadge}</span>
                            </span>
                          )}
                      </div>

                      <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                        {habitName}
                      </h4>
                    </div>

                    {/* Explicit "رفع صورة" Button with Upload Icon right beside the Habit */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCameraHabit(habit)}
                        disabled={isAnyBusy}
                        className="min-h-[42px] px-4 py-2 rounded-xl border border-[#14B8A6]/60 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 text-xs sm:text-sm font-bold text-[#0F766E] dark:text-teal-300 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        {isUploading ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <ImagePlus className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {proof.imageDataUrl
                            ? t.habits.proof.changePhotoBtn
                            : t.habits.proof.uploadPhotoLabel}
                        </span>
                      </button>

                      {proof.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(habit.id)}
                          disabled={isAnyBusy}
                          aria-label={t.habits.proof.deletePhotoBtn}
                          title={t.habits.proof.deletePhotoBtn}
                          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>{t.habits.proof.deletePhotoBtn}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={
                          isAnyBusy ||
                          !proof.imageDataUrl ||
                          proof.status === "verified"
                        }
                        onClick={() => void handleVerifyWithCV(habit, proof)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        {isVerifying ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{t.habits.proof.verifyingBtn}</span>
                          </>
                        ) : (
                          <>
                            <ScanSearch className="w-4 h-4" />
                            <span>
                              {proof.status === "pending"
                                ? t.habits.proof.verifyBtn
                                : t.habits.proof.reverifyBtn}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Image Preview when uploaded */}
                  {proof.imageDataUrl && (
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50">
                      <img
                        src={proof.imageDataUrl}
                        alt={habitName}
                        className="w-full max-h-56 object-cover"
                      />
                    </div>
                  )}

                  {/* Prominent Red Rejection Banner or Computer Vision Verification Feedback */}
                  {(proof.status === "rejected" || proof.aiFeedback) && (
                    <div
                      role={proof.status === "rejected" ? "alert" : "status"}
                      data-testid={`panel-proof-feedback-${habit.id}`}
                      className={`rounded-xl border p-3.5 space-y-2 text-xs leading-relaxed ${
                        proof.status === "verified"
                          ? "bg-teal-50/70 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-800/60 text-slate-700 dark:text-slate-200"
                          : "bg-rose-50 dark:bg-rose-950/45 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100"
                      }`}
                    >
                      {proof.status === "rejected" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-rose-200/80 dark:border-rose-800/60">
                          <span className="inline-flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <span>{t.habits.proof.rejectedResultTitle}</span>
                          </span>
                          {typeof displayScore === "number" && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/60 border border-rose-300 dark:border-rose-700 font-bold text-rose-700 dark:text-rose-200 tabular-nums">
                              {displayScore}% {t.habits.proof.matchWord}
                            </span>
                          )}
                        </div>
                      )}
                      {proof.aiFeedback && (
                        <p className="font-medium">{proof.aiFeedback}</p>
                      )}
                      {isLowConfidence && (
                        <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          {t.habits.proof.lowConfidenceHint}
                        </p>
                      )}
                      {proof.detectedItems && proof.detectedItems.length > 0 && (
                        <div className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-700/50">
                          <Eye className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#3B82F6]" />
                          <span>
                            <strong>{t.habits.proof.detectedLabel}</strong>{" "}
                            {proof.detectedItems.join(" · ")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {err && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-rose-600 dark:text-rose-400"
                    >
                      {err}
                    </p>
                  )}

                  {/* Explicit Retry Bar on Failure or Low Confidence (< 70%) */}
                  {needsRetryAction && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isAnyBusy}
                        onClick={() => setCameraHabit(habit)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#14B8A6]" />
                        <span>{t.habits.proof.retryUploadBtn}</span>
                      </button>

                      {proof.imageDataUrl && proof.status !== "verified" && (
                        <button
                          type="button"
                          disabled={isAnyBusy}
                          onClick={() => void handleVerifyWithCV(habit, proof)}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{t.habits.proof.retryVerifyBtn}</span>
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
    <LiveCameraModal
      open={cameraHabit !== null}
      lang={lang}
      title={cameraHabit ? `${t.habits.proof.uploadPhotoLabel} · ${isAr ? cameraHabit.nameAr : cameraHabit.nameEn}` : undefined}
      onClose={() => setCameraHabit(null)}
      onCapture={async (file) => {
        const habit = cameraHabit;
        if (!habit) return;
        await handleFileChange(habit, file);
      }}
    />
    </>
  );
};
