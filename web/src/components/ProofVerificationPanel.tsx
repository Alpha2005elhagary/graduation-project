import React, { useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Eye,
  Flame,
  ImagePlus,
  ListChecks,
  Loader2,
  ScanSearch,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Habit, HabitProofRecord, Language } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";

interface ProofVerificationPanelProps {
  lang: Language;
  habits: Habit[];
  habitProofs: HabitProofRecord[];
  onToggleHabitProofSelected: (habitId: string) => void;
  onSelectAllHabitProofs: () => void;
  onClearHabitProofSelection: () => void;
  onUpdateHabitProof: (habitId: string, patch: Partial<HabitProofRecord>) => void;
}

async function compressImageToDataUrl(file: File): Promise<{
  dataUrl: string;
  base64: string;
  mimeType: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result ?? "");
      const img = new Image();
      img.onload = () => {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          const commaIdx = rawUrl.indexOf(",");
          resolve({
            dataUrl: rawUrl,
            base64: commaIdx >= 0 ? rawUrl.slice(commaIdx + 1) : rawUrl,
            mimeType: file.type || "image/jpeg",
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outUrl = canvas.toDataURL("image/jpeg", 0.84);
        const commaIdx = outUrl.indexOf(",");
        resolve({
          dataUrl: outUrl,
          base64: commaIdx >= 0 ? outUrl.slice(commaIdx + 1) : outUrl,
          mimeType: "image/jpeg",
        });
      };
      img.onerror = () => reject(new Error("Invalid image file"));
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });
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
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === "ar";
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [habitErrors, setHabitErrors] = useState<Record<string, string>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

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

  const handleFileChange = async (
    habit: Habit,
    file: File | undefined
  ) => {
    if (!file) return;
    setHabitErrors((prev) => {
      const next = { ...prev };
      delete next[habit.id];
      return next;
    });
    try {
      const compressed = await compressImageToDataUrl(file);
      onUpdateHabitProof(habit.id, {
        imageDataUrl: compressed.dataUrl,
        status: "pending",
        aiConfidence: undefined,
        aiFeedback: undefined,
        detectedItems: undefined,
        verifiedAt: undefined,
      });
    } catch {
      setHabitErrors((prev) => ({
        ...prev,
        [habit.id]: t.habits.proof.errorGeneric,
      }));
    }
  };

  const handleRemovePhoto = (habitId: string) => {
    setHabitErrors((prev) => {
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
    onUpdateHabitProof(habitId, {
      imageDataUrl: undefined,
      status: "pending",
      aiConfidence: undefined,
      aiFeedback: undefined,
      detectedItems: undefined,
      verifiedAt: undefined,
    });
  };

  const handleVerifyWithCV = async (
    habit: Habit,
    proof: HabitProofRecord
  ) => {
    if (!proof.imageDataUrl) {
      setHabitErrors((prev) => ({
        ...prev,
        [habit.id]: t.habits.proof.errorNoImage,
      }));
      return;
    }

    setVerifyingId(habit.id);
    setHabitErrors((prev) => {
      const next = { ...prev };
      delete next[habit.id];
      return next;
    });

    try {
      const { base64, mimeType } = extractBase64Parts(proof.imageDataUrl);
      const habitTitle = isAr ? habit.nameAr : habit.nameEn;
      const habitTypeText =
        habit.type === "quit" ? t.habits.quitTag : t.habits.buildTag;
      const habitCategoryText = t.habits.categories[habit.category];
      const requirementNote = `${habitTypeText} · ${habitCategoryText}`;

      const res = await fetch("/api/habits/verify-proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskTitle: habitTitle,
          requirementNote,
          imageBase64: base64,
          mimeType,
          lang,
        }),
      });

      const data = (await res.json()) as {
        verified?: boolean;
        confidence?: number;
        feedback?: string;
        detectedItems?: string[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || t.habits.proof.errorGeneric);
      }

      const verified = Boolean(data.verified);
      const confidence =
        typeof data.confidence === "number"
          ? Math.max(0, Math.min(100, Math.round(data.confidence)))
          : verified
          ? 90
          : 35;

      onUpdateHabitProof(habit.id, {
        status: verified ? "verified" : "rejected",
        aiConfidence: confidence,
        aiFeedback: data.feedback ?? "",
        detectedItems: Array.isArray(data.detectedItems)
          ? data.detectedItems
          : [],
        verifiedAt: new Date().toLocaleTimeString(
          isAr ? "ar" : "en-US",
          { hour: "2-digit", minute: "2-digit", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
        ),
      });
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
              const err = habitErrors[habit.id];
              const habitName = isAr ? habit.nameAr : habit.nameEn;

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

                        {typeof proof.aiConfidence === "number" && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {t.habits.proof.confidenceLabel}{" "}
                              {proof.aiConfidence}%
                            </span>
                          </>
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
                        onClick={() => fileInputRefs.current[habit.id]?.click()}
                        disabled={isVerifying}
                        className="min-h-[42px] px-4 py-2 rounded-xl border border-[#14B8A6]/60 bg-teal-50/70 dark:bg-teal-950/30 hover:bg-teal-100/70 dark:hover:bg-teal-900/40 text-xs sm:text-sm font-bold text-[#0F766E] dark:text-teal-300 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <ImagePlus className="w-4 h-4 shrink-0" />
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
                          disabled={isVerifying}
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
                        disabled={isVerifying || !proof.imageDataUrl}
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

                  {/* Computer Vision Verification Feedback */}
                  {proof.aiFeedback && (
                    <div
                      className={`rounded-xl border p-3.5 space-y-2 text-xs leading-relaxed ${
                        proof.status === "verified"
                          ? "bg-teal-50/70 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-800/60 text-slate-700 dark:text-slate-200"
                          : "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      <p className="font-medium">{proof.aiFeedback}</p>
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
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
