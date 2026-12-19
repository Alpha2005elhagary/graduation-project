import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Info, X } from "lucide-react";
import type { Language } from "../types";
import {
  DEFAULT_TASK_DURATION_MINUTES,
  clampTaskDurationMinutes,
  getDurationLimitHint,
  normalizeTaskScheduledTime,
} from "../utils/taskTime";

export type ConfirmKind =
  | "create_habit"
  | "delete_habit"
  | "rename_habit"
  | "create_task"
  | "delete_task"
  | "rename_task"
  | "update_task_time"
  | "info"
  | "generic";

export interface ConfirmTaskTimeValues {
  scheduledTime?: string;
  durationMinutes: number;
}

export interface ConfirmRequestOptions {
  kind: ConfirmKind;
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  infoOnly?: boolean;
  showTaskTimeInputs?: boolean;
  initialTaskTime?: {
    scheduledTime?: string;
    durationMinutes?: number;
  };
}

export interface ConfirmDialogRequest extends ConfirmRequestOptions {
  id: string;
}

interface ConfirmDialogProps {
  open: boolean;
  lang: Language;
  request: ConfirmDialogRequest | null;
  onConfirm: (taskTime?: ConfirmTaskTimeValues) => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  lang,
  request,
  onConfirm,
  onCancel,
}) => {
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [timeDraft, setTimeDraft] = useState("");
  const [durationDraft, setDurationDraft] = useState<string>(
    String(DEFAULT_TASK_DURATION_MINUTES)
  );
  const [durationCapHint, setDurationCapHint] = useState(false);

  useEffect(() => {
    if (!open || !request) return;
    if (request.showTaskTimeInputs) {
      setTimeDraft(
        normalizeTaskScheduledTime(request.initialTaskTime?.scheduledTime) ?? ""
      );
      const initDur = clampTaskDurationMinutes(
        request.initialTaskTime?.durationMinutes,
        DEFAULT_TASK_DURATION_MINUTES
      );
      setDurationDraft(String(initDur.minutes));
      setDurationCapHint(initDur.exceededMax);
    } else {
      setTimeDraft("");
      setDurationDraft(String(DEFAULT_TASK_DURATION_MINUTES));
      setDurationCapHint(false);
    }
  }, [open, request?.id]);

  useEffect(() => {
    if (!open || !request) return;

    previousFocusRef.current =
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const rafId = window.requestAnimationFrame(() => {
      if (request?.infoOnly) {
        confirmButtonRef.current?.focus();
      } else {
        cancelButtonRef.current?.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", handleKeyDown);
      if (
        previousFocusRef.current &&
        typeof previousFocusRef.current.focus === "function"
      ) {
        previousFocusRef.current.focus();
      }
    };
  }, [open, request?.id, onCancel]);

  if (!open || !request) {
    return null;
  }

  const isDanger = Boolean(request.danger);
  const isInfoOnly = Boolean(request.infoOnly);
  const confirmLabel =
    request.confirmLabel?.trim() ||
    (isInfoOnly
      ? lang === "ar"
        ? "حسناً"
        : "OK"
      : lang === "ar"
      ? "نعم"
      : "Yes");
  const cancelLabel =
    request.cancelLabel?.trim() || (lang === "ar" ? "لا" : "No");
  const defaultTitle =
    request.title?.trim() ||
    (isInfoOnly
      ? lang === "ar"
        ? "تنبيه"
        : "Notice"
      : isDanger
      ? lang === "ar"
        ? "تأكيد الحذف"
        : "Confirm Deletion"
      : lang === "ar"
      ? "تأكيد الإجراء"
      : "Confirm Action");

  const handleConfirmClick = () => {
    if (!request.showTaskTimeInputs) {
      onConfirm();
      return;
    }
    const parsedDur = clampTaskDurationMinutes(
      durationDraft,
      DEFAULT_TASK_DURATION_MINUTES
    );
    const normalizedTime = normalizeTaskScheduledTime(timeDraft);
    onConfirm({
      scheduledTime: normalizedTime,
      durationMinutes: parsedDur.minutes,
    });
  };

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ma3ak-confirm-dialog-title"
      aria-describedby="ma3ak-confirm-dialog-message"
      data-testid="confirm-dialog"
      data-kind={request.kind}
      data-danger={isDanger ? "true" : "false"}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#182235] rounded-2xl border border-slate-200 dark:border-[#2A374C] shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                isDanger
                  ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60 text-rose-500"
                  : "bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60 text-[#0F766E] dark:text-teal-300"
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="w-5 h-5" />
              ) : isInfoOnly ? (
                <Info className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <h3
                id="ma3ak-confirm-dialog-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
              >
                {defaultTitle}
              </h3>
              <p
                id="ma3ak-confirm-dialog-message"
                data-testid="confirm-dialog-message"
                className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed break-words"
              >
                {request.message}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label={cancelLabel}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {request.showTaskTimeInputs && (
          <div
            data-testid="confirm-task-time-fields"
            className="rounded-xl border border-slate-200/90 dark:border-[#2A374C] bg-slate-50/80 dark:bg-[#111A2B]/65 p-3.5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#14B8A6]" />
                  <span>
                    {lang === "ar" ? "الوقت (اختياري)" : "Time (optional)"}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    data-testid="confirm-task-time-input"
                    value={timeDraft}
                    onChange={(e) => setTimeDraft(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                  {timeDraft && (
                    <button
                      type="button"
                      onClick={() => setTimeDraft("")}
                      aria-label={lang === "ar" ? "مسح الوقت" : "Clear time"}
                      title={lang === "ar" ? "مسح الوقت" : "Clear time"}
                      className="h-10 w-9 shrink-0 rounded-xl border border-slate-200 dark:border-[#2A374C] text-slate-400 hover:text-slate-700 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </label>

              <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                <span>
                  {lang === "ar" ? "المدة (بالدقائق)" : "Duration (minutes)"}
                </span>
                <input
                  type="number"
                  min={1}
                  data-testid="confirm-task-duration-input"
                  value={durationDraft}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (!raw.trim()) {
                      setDurationDraft("");
                      setDurationCapHint(false);
                      return;
                    }
                    const num = Number(raw);
                    if (Number.isNaN(num)) return;
                    const clamped = clampTaskDurationMinutes(
                      num,
                      DEFAULT_TASK_DURATION_MINUTES
                    );
                    setDurationDraft(String(clamped.minutes));
                    setDurationCapHint(clamped.exceededMax);
                  }}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </label>
            </div>

            {durationCapHint && (
              <div
                role="status"
                data-testid="confirm-task-duration-hint"
                className="text-[11px] font-medium text-amber-700 dark:text-amber-300"
              >
                {getDurationLimitHint(lang)}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          {!isInfoOnly && (
            <button
              ref={cancelButtonRef}
              type="button"
              data-testid="confirm-dialog-no"
              onClick={onCancel}
              className="min-h-[44px] px-5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40 transition-colors cursor-pointer"
            >
              {cancelLabel}
            </button>
          )}

          <button
            ref={confirmButtonRef}
            type="button"
            data-testid={isInfoOnly ? "confirm-dialog-ok" : "confirm-dialog-yes"}
            onClick={handleConfirmClick}
            className={`min-h-[44px] px-5 py-2 rounded-2xl text-white text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 transition-colors cursor-pointer ${
              isDanger
                ? "bg-rose-500 hover:bg-rose-600 focus:ring-rose-500/40"
                : "bg-[#0F766E] hover:bg-[#0D655E] dark:bg-teal-600 dark:hover:bg-teal-500 focus:ring-teal-500/40"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
