import React, { useMemo, useState } from "react";
import {
  Check,
  Clock,
  ListPlus,
  Pencil,
  Plus,
  ShieldAlert,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { FocusSessionRecord, Language, TaskItem } from "../types";
import { TRANSLATIONS } from "../i18n";
import { DeepWorkTimer } from "./DeepWorkTimer";
import {
  cleanHabitDisplayName,
  findSemanticDuplicateWithJudge,
  getIncompleteTitleError,
  isIncompleteHabitTitle,
} from "../utils/habitDuplicateModel";
import {
  DEFAULT_TASK_DURATION_MINUTES,
  clampTaskDurationMinutes,
  getDurationLimitHint,
  normalizeTaskScheduledTime,
} from "../utils/taskTime";

interface TasksFocusScreenProps {
  lang: Language;
  tasks: TaskItem[];
  focusHistory: FocusSessionRecord[];
  onRecordFocusMinutes: (minutes: number) => void;
  onToggleTask: (id: string) => void;
  onAddTask: (
    title: string,
    opts?: {
      bypassDuplicateCheck?: boolean;
      scheduledTime?: string;
      durationMinutes?: number;
    }
  ) => Promise<boolean> | boolean | void;
  onMergeTask?: (taskId: string, suggestedTitle: string) => void;
  onUpdateTaskTime: (
    taskId: string,
    durationMinutes: number,
    scheduledTime?: string
  ) => void;
  onDeleteTask: (id: string) => void;
  onAddSubTask: (taskId: string, title: string) => void;
  onToggleSubTask: (taskId: string, subTaskId: string) => void;
  onDeleteSubTask: (taskId: string, subTaskId: string) => void;
}

export const TasksFocusScreen: React.FC<TasksFocusScreenProps> = ({
  lang,
  tasks,
  focusHistory,
  onRecordFocusMinutes,
  onToggleTask,
  onAddTask,
  onMergeTask: _onMergeTask,
  onUpdateTaskTime,
  onDeleteTask,
  onAddSubTask,
  onToggleSubTask,
  onDeleteSubTask,
}) => {
  const t = TRANSLATIONS[lang];

  const todaySessions = useMemo(() => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
    return focusHistory.find((r) => r.dateKey === todayKey)?.sessions ?? 0;
  }, [focusHistory]);

  const [activeTaskId, setActiveTaskId] = useState<string | null>(
    tasks[0]?.id ?? null
  );
  const [sessionRequest, setSessionRequest] = useState<{
    taskId: string;
    key: number;
  } | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskScheduledTime, setNewTaskScheduledTime] = useState("");
  const [newTaskDuration, setNewTaskDuration] = useState<string>(
    String(DEFAULT_TASK_DURATION_MINUTES)
  );
  const [newTaskDurationCapHint, setNewTaskDurationCapHint] = useState(false);
  const [taskInputError, setTaskInputError] = useState<string | null>(null);
  const [isCheckingTaskDup, setIsCheckingTaskDup] = useState(false);
  const [taskDupPrompt, setTaskDupPrompt] = useState<{
    kind: "related" | "conflict";
    message: string;
    existingTaskId: string;
    existingTitle: string;
    pendingTitle: string;
  } | null>(null);
  const [openSubTaskFormId, setOpenSubTaskFormId] = useState<string | null>(
    null
  );
  const [subTaskInputs, setSubTaskInputs] = useState<Record<string, string>>({});
  const [editingTimeTaskId, setEditingTimeTaskId] = useState<string | null>(
    null
  );
  const [editTimeDraft, setEditTimeDraft] = useState("");
  const [editDurationDraft, setEditDurationDraft] = useState<string>(
    String(DEFAULT_TASK_DURATION_MINUTES)
  );
  const [editDurationCapHint, setEditDurationCapHint] = useState(false);

  const openTaskTimeEditor = (task: TaskItem) => {
    if (editingTimeTaskId === task.id) {
      setEditingTimeTaskId(null);
      return;
    }
    setEditingTimeTaskId(task.id);
    setEditTimeDraft(task.scheduledTime ?? "");
    const dur = clampTaskDurationMinutes(
      task.durationMinutes,
      DEFAULT_TASK_DURATION_MINUTES
    );
    setEditDurationDraft(String(dur.minutes));
    setEditDurationCapHint(dur.exceededMax);
  };

  const handleSaveTaskTimeEdit = (e: React.FormEvent, task: TaskItem) => {
    e.preventDefault();
    const parsedDur = clampTaskDurationMinutes(
      editDurationDraft,
      task.durationMinutes || DEFAULT_TASK_DURATION_MINUTES
    );
    const normalizedTime = normalizeTaskScheduledTime(editTimeDraft);
    onUpdateTaskTime(task.id, parsedDur.minutes, normalizedTime);
    setEditingTimeTaskId(null);
    setEditDurationCapHint(false);
  };

  const resetAddTaskForm = () => {
    setNewTaskTitle("");
    setNewTaskScheduledTime("");
    setNewTaskDuration(String(DEFAULT_TASK_DURATION_MINUTES));
    setNewTaskDurationCapHint(false);
    setTaskDupPrompt(null);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCheckingTaskDup) return;
    const cleaned = cleanHabitDisplayName(newTaskTitle) || newTaskTitle.trim();
    if (!cleaned) return;

    if (isIncompleteHabitTitle(cleaned, "task")) {
      setTaskDupPrompt(null);
      setTaskInputError(getIncompleteTitleError(lang, "task"));
      return;
    }

    const parsedDuration = clampTaskDurationMinutes(
      newTaskDuration,
      DEFAULT_TASK_DURATION_MINUTES
    ).minutes;
    const parsedScheduledTime = normalizeTaskScheduledTime(newTaskScheduledTime);

    setTaskInputError(null);
    setIsCheckingTaskDup(true);
    try {
      const dup = await findSemanticDuplicateWithJudge(
        cleaned,
        tasks,
        "task",
        lang
      );

      if (dup.relation === "same" && dup.match) {
        // Delegate to App.tsx handleAddTask so ConfirmDialog handles rename or silent no-op for identical wording
        const ok = await onAddTask(cleaned, {
          scheduledTime: parsedScheduledTime,
          durationMinutes: parsedDuration,
        });
        if (ok !== false) {
          resetAddTaskForm();
        }
        return;
      }

      if (dup.relation === "conflict" && dup.match) {
        const existingTitle =
          lang === "ar"
            ? dup.match.titleAr || dup.match.titleEn
            : dup.match.titleEn || dup.match.titleAr;
        setTaskDupPrompt({
          kind: "conflict",
          message:
            lang === "ar"
              ? `في تعارض في الهدف مع «${existingTitle}».`
              : `Goal conflict with "${existingTitle}".`,
          existingTaskId: dup.match.id,
          existingTitle,
          pendingTitle: cleaned,
        });
        return;
      }

      if (
        dup.relation === "related" &&
        dup.match &&
        taskDupPrompt?.kind !== "related"
      ) {
        const existingTitle =
          lang === "ar"
            ? dup.match.titleAr || dup.match.titleEn
            : dup.match.titleEn || dup.match.titleAr;
        setTaskDupPrompt({
          kind: "related",
          message:
            lang === "ar"
              ? `في عنصر قريب منها: «${existingTitle}». تحب نخليهم منفصلين؟`
              : `There is a similar item: "${existingTitle}". Keep them separate?`,
          existingTaskId: dup.match.id,
          existingTitle,
          pendingTitle: cleaned,
        });
        return;
      }

      const ok = await onAddTask(cleaned, {
        scheduledTime: parsedScheduledTime,
        durationMinutes: parsedDuration,
      });
      if (ok !== false) {
        resetAddTaskForm();
      }
    } finally {
      setIsCheckingTaskDup(false);
    }
  };

  const handleStartTaskPomodoro = (taskId: string) => {
    setActiveTaskId(taskId);
    setSessionRequest({ taskId, key: Date.now() });
  };

  const handleSubTaskSubmit = (e: React.FormEvent, taskId: string) => {
    e.preventDefault();
    const text = (subTaskInputs[taskId] ?? "").trim();
    if (!text) return;
    onAddSubTask(taskId, text);
    setSubTaskInputs((prev) => ({ ...prev, [taskId]: "" }));
  };

  const activeTask = tasks.find((task) => task.id === activeTaskId);

  return (
    <div className="space-y-6 sm:space-y-8 min-w-0 max-w-full">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          {t.tasks.title}
        </h1>
      </header>

      {/* Split Screen: Deep Work Pomodoro Timer + Task List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start min-w-0">
        <DeepWorkTimer
          lang={lang}
          activeTask={activeTask}
          sessionRequest={sessionRequest}
          todaySessions={todaySessions}
          onFocusSessionComplete={onRecordFocusMinutes}
          onCompleteTask={(taskId) => {
            const target = tasks.find((item) => item.id === taskId);
            if (target && !target.completed) {
              onToggleTask(taskId);
            }
          }}
        />

        {/* Task List */}
        <section
          aria-label={t.tasks.taskListTitle}
          className={`lg:col-span-7 bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 min-w-0 max-w-full ${
            lang === "en" ? "lg:order-1" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.tasks.taskListTitle}
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {tasks.filter((item) => !item.completed).length} / {tasks.length}
            </span>
          </div>

          {/* Add Task Input */}
          <form onSubmit={handleAdd} className="space-y-2.5 mb-5 sm:mb-6 min-w-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => {
                  setNewTaskTitle(e.target.value);
                  if (taskInputError) setTaskInputError(null);
                  if (taskDupPrompt) setTaskDupPrompt(null);
                }}
                placeholder={t.tasks.addPlaceholder}
                className="min-w-0 flex-1 h-12 px-3.5 sm:px-4 rounded-2xl border border-slate-200 dark:border-[#2A374C] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={isCheckingTaskDup}
                className="min-h-[48px] px-3.5 sm:px-5 rounded-2xl bg-[#1E293B] hover:bg-slate-800 dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white font-semibold text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                <span>{t.tasks.addBtn}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-[#F8FAFC] dark:bg-[#111A2B]/65 px-2.5 h-10 text-slate-600 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                <span className="font-semibold whitespace-nowrap">
                  {t.tasks.scheduledTimeLabel}
                </span>
                <input
                  type="time"
                  data-testid="add-task-time-input"
                  value={newTaskScheduledTime}
                  onChange={(e) => setNewTaskScheduledTime(e.target.value)}
                  className="bg-transparent text-slate-900 dark:text-white font-medium tabular-nums focus:outline-none"
                />
                {newTaskScheduledTime && (
                  <button
                    type="button"
                    onClick={() => setNewTaskScheduledTime("")}
                    aria-label={t.tasks.clearTimeBtn}
                    title={t.tasks.clearTimeBtn}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-[#F8FAFC] dark:bg-[#111A2B]/65 px-2.5 h-10 text-slate-600 dark:text-slate-300">
                <span className="font-semibold whitespace-nowrap">
                  {t.tasks.durationLabel}
                </span>
                <input
                  type="number"
                  min={1}
                  data-testid="add-task-duration-input"
                  value={newTaskDuration}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (!raw.trim()) {
                      setNewTaskDuration("");
                      setNewTaskDurationCapHint(false);
                      return;
                    }
                    const num = Number(raw);
                    if (Number.isNaN(num)) return;
                    const clamped = clampTaskDurationMinutes(
                      num,
                      DEFAULT_TASK_DURATION_MINUTES
                    );
                    setNewTaskDuration(String(clamped.minutes));
                    setNewTaskDurationCapHint(clamped.exceededMax);
                  }}
                  className="w-16 bg-transparent text-center text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none"
                />
              </label>
            </div>

            {newTaskDurationCapHint && (
              <div
                role="status"
                data-testid="add-task-duration-hint"
                className="text-[11px] font-medium text-amber-700 dark:text-amber-300 px-1"
              >
                {getDurationLimitHint(lang)}
              </div>
            )}

            {taskInputError && (
              <div
                role="alert"
                data-testid="add-task-error"
                className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/95 dark:bg-rose-950/45 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{taskInputError}</span>
              </div>
            )}

            {taskDupPrompt && (
              <div
                role="alert"
                data-testid="add-task-duplicate-prompt"
                className={`rounded-xl border px-3.5 py-3 text-xs space-y-2.5 ${
                  taskDupPrompt.kind === "conflict"
                    ? "border-rose-200 dark:border-rose-800/70 bg-rose-50/95 dark:bg-rose-950/45 text-rose-700 dark:text-rose-300"
                    : "border-blue-200 dark:border-blue-800/70 bg-blue-50/95 dark:bg-blue-950/45 text-blue-900 dark:text-blue-200"
                }`}
              >
                <div className="flex items-start gap-2 font-semibold leading-relaxed">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{taskDupPrompt.message}</span>
                </div>

                {taskDupPrompt.kind === "related" && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      data-testid="add-separate-related-task-btn"
                      onClick={async () => {
                        const ok = await onAddTask(taskDupPrompt.pendingTitle, {
                          bypassDuplicateCheck: true,
                          scheduledTime:
                            normalizeTaskScheduledTime(newTaskScheduledTime),
                          durationMinutes: clampTaskDurationMinutes(
                            newTaskDuration,
                            DEFAULT_TASK_DURATION_MINUTES
                          ).minutes,
                        });
                        if (ok !== false) {
                          resetAddTaskForm();
                        }
                      }}
                      className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      {lang === "ar" ? "إبقاء منفصلين" : "Keep separate"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskDupPrompt(null)}
                      className="min-h-[34px] px-3 py-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      {lang === "ar" ? "إلغاء" : "Cancel"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Task Rows with Clean Icon Actions & Tooltips */}
          {tasks.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.tasks.emptyTasks}
            </div>
          ) : (
            <div className="space-y-2.5">
              {tasks.map((task) => {
                const isFocused = activeTaskId === task.id;
                const subTasks = task.subTasks ?? [];
                const completedSubCount = subTasks.filter(
                  (s) => s.completed
                ).length;
                const isAddingSubTask = openSubTaskFormId === task.id;

                return (
                  <div
                    key={task.id}
                    className={`group/task p-3 sm:py-3.5 sm:px-4 rounded-2xl border transition-colors space-y-2.5 min-w-0 ${
                      isFocused
                        ? "border-[#14B8A6]/45 bg-teal-50/45 dark:bg-teal-950/20"
                        : "border-slate-200/80 dark:border-[#2A374C] hover:bg-slate-50/80 dark:hover:bg-[#1D2A40]/70"
                    }`}
                  >
                    <div className="flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-2.5 sm:gap-3 min-w-0">
                      <div className="flex items-start gap-3 sm:gap-3.5 flex-1 min-w-0 basis-full sm:basis-auto">
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          aria-label={
                            lang === "ar"
                              ? task.titleAr || task.titleEn
                              : task.titleEn || task.titleAr
                          }
                          className="mt-1 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <span
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-colors ${
                              task.completed
                                ? "bg-[#14B8A6] border-[#14B8A6] text-white"
                                : "border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {task.completed && (
                              <Check className="w-4 h-4 stroke-[2.25]" />
                            )}
                          </span>
                        </button>

                        <div className="min-w-0 flex-1 space-y-1">
                          <button
                            type="button"
                            onClick={() => onToggleTask(task.id)}
                            className="w-full text-start cursor-pointer min-h-[28px]"
                          >
                            <div
                              className={`text-sm sm:text-base font-semibold leading-snug break-words ${
                                task.completed
                                  ? "line-through decoration-slate-400/80 dark:decoration-slate-400/70 text-slate-500 dark:text-slate-300/80"
                                  : "text-slate-800 dark:text-slate-100"
                              }`}
                            >
                              {lang === "ar"
                                ? task.titleAr || task.titleEn
                                : task.titleEn || task.titleAr}
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <button
                              type="button"
                              onClick={() => openTaskTimeEditor(task)}
                              data-testid={`task-time-chip-${task.id}`}
                              aria-label={t.tasks.adjustTimeBtn}
                              title={t.tasks.adjustTimeBtn}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border border-slate-200/80 dark:border-[#2A374C] bg-slate-50/80 dark:bg-[#111A2B]/65 hover:border-[#14B8A6]/60 hover:text-[#0F766E] dark:hover:text-teal-300 transition-colors cursor-pointer"
                            >
                              <Clock className="w-3 h-3 text-[#14B8A6]" />
                              <span>
                                {task.durationMinutes} {t.tasks.minutes}
                              </span>
                              {task.scheduledTime && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-[#0F766E] dark:text-teal-300">
                                    {task.scheduledTime}
                                  </span>
                                </>
                              )}
                              <Pencil className="w-3 h-3 opacity-60" />
                            </button>

                            {subTasks.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#0F766E] dark:text-teal-300 font-semibold">
                                  {t.tasks.subTasksLabel}: {completedSubCount}/
                                  {subTasks.length}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Grouped Subtle Icon Actions with Hover Tooltips */}
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/85 dark:bg-[#111A2B]/75 border border-slate-200/60 dark:border-[#2A374C] shrink-0 ms-auto sm:ms-0 opacity-90 group-hover/task:opacity-100 transition-opacity">
                        <div className="relative group/btn">
                          <button
                            type="button"
                            onClick={() => openTaskTimeEditor(task)}
                            aria-label={t.tasks.adjustTimeBtn}
                            title={t.tasks.adjustTimeBtn}
                            data-testid={`task-edit-time-btn-${task.id}`}
                            className={`min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                              editingTimeTaskId === task.id
                                ? "bg-[#14B8A6] text-white"
                                : "text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-[#14B8A6]"
                            }`}
                          >
                            <Clock className="w-4 h-4" />
                          </button>
                          <span
                            role="tooltip"
                            className="hidden sm:block pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold whitespace-nowrap opacity-0 group-hover/btn:opacity-100 group-focus-within/btn:opacity-100 transition-opacity shadow-sm z-20"
                          >
                            {t.tasks.adjustTimeBtn}
                          </span>
                        </div>

                        <div className="relative group/btn">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenSubTaskFormId(
                                isAddingSubTask ? null : task.id
                              )
                            }
                            aria-label={t.tasks.addSubTaskBtn}
                            title={t.tasks.addSubTaskBtn}
                            data-testid={`task-subtask-btn-${task.id}`}
                            className={`min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                              isAddingSubTask
                                ? "bg-blue-500 text-white"
                                : "text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-[#3B82F6]"
                            }`}
                          >
                            <ListPlus className="w-4 h-4" />
                          </button>
                          <span
                            role="tooltip"
                            className="hidden sm:block pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold whitespace-nowrap opacity-0 group-hover/btn:opacity-100 group-focus-within/btn:opacity-100 transition-opacity shadow-sm z-20"
                          >
                            {t.tasks.addSubTaskBtn}
                          </span>
                        </div>

                        <div className="relative group/btn">
                          <button
                            type="button"
                            onClick={() => handleStartTaskPomodoro(task.id)}
                            aria-label={t.tasks.startForTask}
                            title={t.tasks.startForTask}
                            data-testid={`task-pomodoro-btn-${task.id}`}
                            className={`min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                              isFocused
                                ? "bg-[#14B8A6] text-white shadow-xs"
                                : "text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-[#14B8A6]"
                            }`}
                          >
                            <Timer className="w-4 h-4" />
                          </button>
                          <span
                            role="tooltip"
                            className="hidden sm:block pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold whitespace-nowrap opacity-0 group-hover/btn:opacity-100 group-focus-within/btn:opacity-100 transition-opacity shadow-sm z-20"
                          >
                            {t.tasks.startForTask}
                          </span>
                        </div>

                        <div className="relative group/btn">
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            aria-label={t.tasks.deleteTaskLabel}
                            title={t.tasks.deleteTaskLabel}
                            className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <span
                            role="tooltip"
                            className="hidden sm:block pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold whitespace-nowrap opacity-0 group-hover/btn:opacity-100 group-focus-within/btn:opacity-100 transition-opacity shadow-sm z-20"
                          >
                            {t.tasks.deleteTaskLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    {editingTimeTaskId === task.id && (
                      <form
                        onSubmit={(e) => handleSaveTaskTimeEdit(e, task)}
                        data-testid={`task-time-editor-${task.id}`}
                        className="ps-3 sm:ps-9 rounded-xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/45 dark:bg-teal-950/25 p-3 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] px-2.5 h-9 text-slate-700 dark:text-slate-200">
                            <span className="font-semibold">
                              {t.tasks.scheduledTimeLabel}
                            </span>
                            <input
                              type="time"
                              data-testid={`task-edit-time-input-${task.id}`}
                              value={editTimeDraft}
                              onChange={(e) => setEditTimeDraft(e.target.value)}
                              className="bg-transparent text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none"
                            />
                            {editTimeDraft && (
                              <button
                                type="button"
                                onClick={() => setEditTimeDraft("")}
                                aria-label={t.tasks.clearTimeBtn}
                                title={t.tasks.clearTimeBtn}
                                className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </label>

                          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-white dark:bg-[#182235] px-2.5 h-9 text-slate-700 dark:text-slate-200">
                            <span className="font-semibold">
                              {t.tasks.durationLabel}
                            </span>
                            <input
                              type="number"
                              min={1}
                              data-testid={`task-edit-duration-input-${task.id}`}
                              value={editDurationDraft}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (!raw.trim()) {
                                  setEditDurationDraft("");
                                  setEditDurationCapHint(false);
                                  return;
                                }
                                const num = Number(raw);
                                if (Number.isNaN(num)) return;
                                const clamped = clampTaskDurationMinutes(
                                  num,
                                  task.durationMinutes ||
                                    DEFAULT_TASK_DURATION_MINUTES
                                );
                                setEditDurationDraft(String(clamped.minutes));
                                setEditDurationCapHint(clamped.exceededMax);
                              }}
                              className="w-16 bg-transparent text-center text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none"
                            />
                          </label>

                          <div className="flex items-center gap-1.5 ms-auto">
                            <button
                              type="button"
                              onClick={() => setEditingTimeTaskId(null)}
                              className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {lang === "ar" ? "إلغاء" : "Cancel"}
                            </button>
                            <button
                              type="submit"
                              data-testid={`task-edit-time-save-${task.id}`}
                              className="min-h-[34px] px-3.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
                            >
                              {lang === "ar" ? "حفظ" : "Save"}
                            </button>
                          </div>
                        </div>

                        {editDurationCapHint && (
                          <div
                            role="status"
                            className="text-[11px] font-medium text-amber-700 dark:text-amber-300"
                          >
                            {getDurationLimitHint(lang)}
                          </div>
                        )}
                      </form>
                    )}

                    {/* Sub-Tasks Checklist */}
                    {subTasks.length > 0 && (
                      <ul className="ps-3 sm:ps-9 space-y-1.5">
                        {subTasks.map((sub) => (
                          <li
                            key={sub.id}
                            className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/90 dark:bg-[#111A2B]/65 px-3 py-1.5 border border-slate-200/75 dark:border-[#2A374C] min-w-0"
                          >
                            <button
                              type="button"
                              onClick={() => onToggleSubTask(task.id, sub.id)}
                              className="flex items-center gap-2.5 flex-1 min-w-0 text-start cursor-pointer min-h-[36px] sm:min-h-[28px]"
                            >
                              <span
                                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                  sub.completed
                                    ? "bg-[#14B8A6] border-[#14B8A6] text-white"
                                    : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                }`}
                              >
                                {sub.completed && (
                                  <Check className="w-3 h-3 stroke-[2.25]" />
                                )}
                              </span>
                              <span
                                className={`text-xs sm:text-sm truncate ${
                                  sub.completed
                                    ? "line-through decoration-slate-400/80 dark:decoration-slate-400/70 text-slate-500 dark:text-slate-300/80"
                                    : "text-slate-700 dark:text-slate-200"
                                }`}
                              >
                                {sub.title}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onDeleteSubTask(task.id, sub.id)}
                              aria-label={t.tasks.deleteSubTaskLabel}
                              title={t.tasks.deleteSubTaskLabel}
                              className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Inline Add Sub-Task Input */}
                    {isAddingSubTask && (
                      <form
                        onSubmit={(e) => handleSubTaskSubmit(e, task.id)}
                        className="ps-3 sm:ps-9 flex items-center gap-2 min-w-0"
                      >
                        <input
                          type="text"
                          value={subTaskInputs[task.id] ?? ""}
                          onChange={(e) =>
                            setSubTaskInputs((prev) => ({
                              ...prev,
                              [task.id]: e.target.value,
                            }))
                          }
                          placeholder={t.tasks.subTaskPlaceholder}
                          autoFocus
                          className="min-w-0 flex-1 h-11 sm:h-9 px-3 rounded-xl border border-slate-200 dark:border-[#2A374C] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                        <button
                          type="submit"
                          className="min-h-[44px] sm:min-h-[36px] px-3.5 rounded-xl bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t.tasks.addBtn}</span>
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
