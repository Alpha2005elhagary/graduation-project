import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Bell,
  Camera,
  Check,
  Download,
  Edit3,
  EyeOff,
  Loader2,
  X,
} from "lucide-react";
import {
  DailyReflection as DailyReflectionEntry,
  FocusSessionRecord,
  Habit,
  HabitProofRecord,
  Language,
  ProgressAnalysisReport,
  ScreenId,
  TaskItem,
  TrophyId,
  UserGenderPreference,
} from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";
import { calculateLevelProgress } from "../utils/leveling";
import { evaluateTrophies } from "../utils/trophies";
import { formatUserDisplayName } from "../utils/nameTitleModel";
import {
  ExportRangeDays,
  computeExportSummary,
  downloadHabitsCsv,
} from "../utils/exportCsv";
import {
  buildLocalProgressReport,
  generateProgressReport,
} from "../utils/progressAnalysis";
import { ProfileLevelIcon, TIER_VISUALS } from "./ProfileLevelIcon";
import { LevelStatusCard } from "./LevelStatusCard";
import { TrophiesSection } from "./TrophiesSection";
import { ProgressReportView } from "./ProgressReportView";
import { ProgressTrendsChart } from "./ProgressTrendsChart";
import { HabitTrendAnalysis } from "./HabitTrendAnalysis";
import { FocusHistory } from "./FocusHistory";
import { DailyReflection } from "./DailyReflection";

interface ProfileScreenProps {
  lang: Language;
  firstName: string;
  lastName: string;
  userName: string;
  userGender?: UserGenderPreference;
  userAvatar?: string | null;
  userProfileText: string;
  habits: Habit[];
  tasks: TaskItem[];
  focusHistory: FocusSessionRecord[];
  reflections: DailyReflectionEntry[];
  habitProofs: HabitProofRecord[];
  newlyUnlockedTrophyId?: TrophyId | null;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onUpdateProfile: (
    firstName: string,
    lastName: string,
    reflection: string,
    gender?: UserGenderPreference
  ) => void;
  onUpdateAvatar?: (avatarDataUrl: string | null) => void;
  onSaveReflection: (content: string, bedtimeMood: number) => void;
  onDeleteReflection: (id: string) => void;
  onDismissNewTrophy?: () => void;
  onCelebrateTrophy: (trophyId: TrophyId) => void;
  onNavigate: (screen: ScreenId) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  lang,
  firstName,
  lastName,
  userName,
  userGender = "auto",
  userAvatar,
  userProfileText,
  habits,
  tasks,
  focusHistory,
  reflections,
  habitProofs,
  newlyUnlockedTrophyId,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  onUpdateProfile,
  onUpdateAvatar,
  onSaveReflection,
  onDeleteReflection,
  onDismissNewTrophy,
  onCelebrateTrophy,
  onNavigate,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === "ar";

  const [editing, setEditing] = useState(false);
  const [draftFirstName, setDraftFirstName] = useState(firstName);
  const [draftLastName, setDraftLastName] = useState(lastName);
  const [draftNote, setDraftNote] = useState(userProfileText);
  const [draftGender, setDraftGender] = useState<UserGenderPreference>(userGender);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraftFirstName(firstName);
      setDraftLastName(lastName);
      setDraftNote(userProfileText);
      setDraftGender(userGender);
    }
  }, [editing, firstName, lastName, userProfileText, userGender]);

  const [rangeDays, setRangeDays] = useState<ExportRangeDays>(30);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressReport, setProgressReport] =
    useState<ProgressAnalysisReport | null>(null);
  const [exportedFile, setExportedFile] = useState<string | null>(null);

  const levelProgress = useMemo(
    () => calculateLevelProgress(habits),
    [habits]
  );
  const trophies = useMemo(() => evaluateTrophies(habits), [habits]);
  const unlockedTrophiesCount = trophies.filter((tr) => tr.unlocked).length;
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );
  const archivedCount = habits.length - activeHabits.length;

  const exportSummary = useMemo(
    () => computeExportSummary(habits, rangeDays),
    [habits, rangeDays]
  );

  const tierStyle = TIER_VISUALS[levelProgress.currentTier.id];
  const tierName = isAr
    ? levelProgress.currentTier.nameAr
    : levelProgress.currentTier.nameEn;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(
      draftFirstName.trim() || firstName || userName,
      draftLastName.trim(),
      draftNote,
      draftGender
    );
    setEditing(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleToggleAnalysis = async () => {
    if (progressReport) {
      setProgressReport(null);
      return;
    }
    if (analyzing) return;
    setAnalyzing(true);
    try {
      const report = await generateProgressReport({
        userName,
        lang,
        rangeDays,
        habits,
        tasks,
        focusHistory,
        reflections,
        habitProofs,
      });
      setProgressReport(report);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSelectRange = (days: ExportRangeDays) => {
    setRangeDays(days);
    if (progressReport) {
      setProgressReport(
        buildLocalProgressReport({
          userName,
          lang,
          rangeDays: days,
          habits,
          tasks,
          focusHistory,
          reflections,
          habitProofs,
        })
      );
    }
  };

  const handleExportCsv = () => {
    const filename = downloadHabitsCsv(habits, lang, rangeDays);
    setExportedFile(filename);
    window.setTimeout(() => setExportedFile(null), 4000);
  };

  return (
    <div className="space-y-6 sm:space-y-7 max-w-5xl w-full min-w-0">
      {/* Profile Identity Header with Level on Avatar Icon & Integrated Notifications */}
      <section
        aria-label={t.profile.title}
        className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 space-y-5 min-w-0"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 sm:gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <label
              className="relative group/avatar cursor-pointer shrink-0"
              title={t.profile.changePhoto}
            >
              <ProfileLevelIcon
                lang={lang}
                progress={levelProgress}
                avatarUrl={userAvatar}
                size="lg"
              />
              {onUpdateAvatar && (
                <>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={t.profile.changePhoto}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          onUpdateAvatar(reader.result);
                        }
                      };
                      reader.readAsDataURL(file);
                      e.target.value = "";
                    }}
                  />
                  <span className="absolute inset-0 rounded-full bg-slate-900/45 text-white flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity pointer-events-none">
                    <Camera className="w-5 h-5" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -start-1 w-7 h-7 rounded-full bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-[#2A374C] text-slate-600 dark:text-slate-200 ring-2 ring-white dark:ring-[#182235] shadow-xs flex items-center justify-center group-hover/avatar:border-[#14B8A6] group-hover/avatar:text-[#14B8A6] transition-colors pointer-events-none"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </span>
                </>
              )}
            </label>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                <span className={tierStyle.accentText}>
                  {t.profile.levelLabel} {levelProgress.currentTier.level} ·{" "}
                  {tierName}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {formatStreakDays(levelProgress.totalStreakDays, lang)}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                {formatUserDisplayName({
                  userName,
                  lang,
                  userGender,
                  userProfileText,
                })}
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {activeHabits.length} {t.profile.activeHabitsCount}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {archivedCount} {t.profile.archivedHabitsCount}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {unlockedTrophiesCount}/{trophies.length}{" "}
                  {t.profile.trophiesCount}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start w-full sm:w-auto shrink-0">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#14B8A6]">
                <Check className="w-3.5 h-3.5" />
                <span>{t.profile.savedToast}</span>
              </span>
            )}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label={t.notifications.bellLabel}
                data-testid="profile-notifications-bell"
                className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-[#2A374C] bg-slate-50/75 dark:bg-[#111A2B]/65 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#14B8A6]/60 hover:text-[#0F766E] dark:hover:text-teal-300 inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#14B8A6] shrink-0" />
                <span>{t.notifications.bellLabel}</span>
                {unreadNotificationsCount > 0 && (
                  <span
                    data-testid="profile-notifications-badge"
                    className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#3B82F6] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums leading-none"
                  >
                    {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            {userAvatar && onUpdateAvatar && (
              <button
                type="button"
                onClick={() => onUpdateAvatar(null)}
                className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-[#2A374C] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap cursor-pointer"
              >
                {t.profile.removePhoto}
              </button>
            )}

            <button
              type="button"
              data-testid="profile-edit-btn"
              onClick={() => {
                setDraftFirstName(firstName);
                setDraftLastName(lastName);
                setDraftNote(userProfileText);
                setDraftGender(userGender);
                setEditing((prev) => !prev);
              }}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-[#2E3D54] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              {editing ? (
                <>
                  <X className="w-4 h-4" />
                  <span>{t.habits.cancelBtn}</span>
                </>
              ) : (
                <>
                  <Edit3 className="w-4 h-4 text-[#14B8A6]" />
                  <span>{t.profile.editNameBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline Edit Form (collapsed by default for calm UX) */}
        {editing && (
          <form
            onSubmit={handleSaveProfile}
            className="pt-5 border-t border-slate-100 dark:border-[#2A374C]/80 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="profile-first-name-input"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {t.profile.firstNameLabel}
                </label>
                <input
                  id="profile-first-name-input"
                  type="text"
                  value={draftFirstName}
                  onChange={(e) => setDraftFirstName(e.target.value)}
                  required
                  className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-last-name-input"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {t.profile.lastNameLabel}
                </label>
                <input
                  id="profile-last-name-input"
                  type="text"
                  value={draftLastName}
                  onChange={(e) => setDraftLastName(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-gender-select"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {t.profile.genderLabel}
                </label>
                <select
                  id="profile-gender-select"
                  value={draftGender}
                  onChange={(e) =>
                    setDraftGender(e.target.value as UserGenderPreference)
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                >
                  <option value="auto">{t.profile.genderAuto}</option>
                  <option value="male">{t.profile.genderMale}</option>
                  <option value="female">{t.profile.genderFemale}</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-note-input"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {t.profile.personalNoteLabel}
                </label>
                <input
                  id="profile-note-input"
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder={t.profile.personalNotePlaceholder}
                  className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-[#2E3D54] bg-[#F8FAFC] dark:bg-[#111A2B]/65 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                data-testid="profile-save-btn"
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {t.profile.saveProfileBtn}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Level & Tier Progress */}
      <LevelStatusCard lang={lang} habits={habits} />

      {/* Trophies */}
      <TrophiesSection
        lang={lang}
        habits={habits}
        newlyUnlockedId={newlyUnlockedTrophyId}
        onDismissNewUnlock={onDismissNewTrophy}
        onCelebrateTrophy={onCelebrateTrophy}
      />

      {/* On-Demand Progress Analysis Trigger */}
      <section
        aria-label={t.profile.analysisTitle}
        className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.03)] p-4 sm:p-7 space-y-5 min-w-0"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BarChart3 className="w-5 h-5 text-[#3B82F6] shrink-0" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.profile.analysisTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
            {/* History Window Selector */}
            <div
              role="group"
              aria-label={t.settings.exportRangeLabel}
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl max-w-full"
            >
              {(
                [
                  { days: 7 as const, label: t.settings.exportDays7 },
                  { days: 30 as const, label: t.settings.exportDays30 },
                  { days: 60 as const, label: t.settings.exportDays60 },
                  { days: 90 as const, label: t.settings.exportDays90 },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => handleSelectRange(opt.days)}
                  aria-pressed={rangeDays === opt.days}
                  className={`min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                    rangeDays === opt.days
                      ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={habits.length === 0}
              className="min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 rounded-2xl border border-slate-200 dark:border-[#2A374C] hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#14B8A6]" />
              <span>{t.settings.exportBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleAnalysis()}
              disabled={habits.length === 0 || analyzing}
              data-testid="analyze-progress-btn"
              className={`min-h-[44px] sm:min-h-[42px] px-4 sm:px-5 py-2 rounded-2xl text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                progressReport
                  ? "bg-slate-700 hover:bg-slate-800 dark:bg-slate-600 dark:hover:bg-slate-500"
                  : "bg-[#3B82F6] hover:bg-blue-600"
              }`}
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.profile.analyzingBtn}</span>
                </>
              ) : progressReport ? (
                <>
                  <EyeOff className="w-4 h-4" />
                  <span>{t.profile.hideAnalysisBtn}</span>
                </>
              ) : (
                <>
                  <BarChart3 className="w-4 h-4" />
                  <span>{t.profile.analyzeBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Minimal inline metrics summary */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              {exportSummary.habitCount} {t.settings.exportHabitsUnit}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {exportSummary.rowCount} {t.settings.exportRowsUnit}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {exportSummary.avgConsistency}% {t.settings.exportAvgUnit}
            </span>
          </div>

          {exportedFile && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#14B8A6]">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>
                {t.settings.exportSuccessPrefix} {exportedFile}
              </span>
            </span>
          )}
        </div>

        {/* Revealed Data & Analysis Workspace (only shown when user clicks Analyze Progress) */}
        {progressReport && (
          <div
            data-testid="profile-analysis-data"
            className="pt-4 space-y-7 border-t border-slate-100 dark:border-slate-800"
          >
            <ProgressReportView
              lang={lang}
              userName={userName}
              report={progressReport}
              onClose={() => setProgressReport(null)}
            />

            <ProgressTrendsChart lang={lang} habits={habits} />

            <HabitTrendAnalysis
              lang={lang}
              habits={habits}
              reflections={reflections}
            />

            <FocusHistory lang={lang} focusHistory={focusHistory} />

            <DailyReflection
              lang={lang}
              userName={userName}
              habits={habits}
              reflections={reflections}
              onSaveReflection={onSaveReflection}
              onDeleteReflection={onDeleteReflection}
              onNavigate={onNavigate}
            />
          </div>
        )}
      </section>
    </div>
  );
};
