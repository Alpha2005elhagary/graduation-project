import React, { useMemo, useState } from "react";
import { Check, Flame, Trophy, Users } from "lucide-react";
import { CommunityChallenge, Habit, Language } from "../types";
import { TRANSLATIONS, formatStreakDays } from "../i18n";

interface CommunityChallengesProps {
  lang: Language;
  userName: string;
  habits: Habit[];
  joinedChallengeIds: string[];
  onToggleJoinChallenge: (challengeId: string) => void;
}

type ChallengeFilter = "all" | "joined" | "available";
type LeaderboardCategory = "total" | "smoking" | "exercise";

const COMMUNITY_CHALLENGES: CommunityChallenge[] = [
  {
    id: "ch-smoke-free",
    titleAr: "تحدي 30 يوم بدون تدخين",
    titleEn: "30-Day Smoke-Free Circle",
    descriptionAr:
      "مجموعة دعم متبادلة لتجاوز رغبات المساء والوصول معاً إلى 1,200 يوم نظيف.",
    descriptionEn:
      "Peer accountability circle overcoming evening cravings toward 1,200 collective smoke-free days.",
    type: "quit",
    linkedHabitId: "smoking",
    individualGoalDays: 30,
    sharedGoalDays: 1200,
    communityBaseDays: 942,
    participantsCount: 48,
  },
  {
    id: "ch-morning-move",
    titleAr: "تحدي 21 يوم للنشاط البدني",
    titleEn: "21-Day Movement Momentum",
    descriptionAr:
      "التزام يومي بـ 20 دقيقة حركة لبناء روتين صباحي نشيط لهدف جماعي 900 يوم.",
    descriptionEn:
      "Daily 20-minute movement commitment building toward 900 shared active days.",
    type: "build",
    linkedHabitId: "exercise",
    individualGoalDays: 21,
    sharedGoalDays: 900,
    communityBaseDays: 718,
    participantsCount: 64,
  },
  {
    id: "ch-no-sugar",
    titleAr: "أسبوعان بدون سكر مضاف",
    titleEn: "14-Day Clean Energy Reset",
    descriptionAr:
      "تقليل السكر المضاف لتحسين التركيز والمزاج نحو هدف مشترك 500 يوم.",
    descriptionEn:
      "Cut added sugar to stabilize daily energy and mood toward a 500-day group milestone.",
    type: "quit",
    linkedHabitId: "sugar",
    individualGoalDays: 14,
    sharedGoalDays: 500,
    communityBaseDays: 365,
    participantsCount: 37,
  },
  {
    id: "ch-evening-read",
    titleAr: "نادي القراءة المسائية الهادئة",
    titleEn: "Quiet Evening Reading Club",
    descriptionAr:
      "استبدال تصفح الشاشات قبل النوم بـ 15 دقيقة قراءة نحو 650 ليلة هادئة.",
    descriptionEn:
      "Swap late-night scrolling for 15 minutes of reading toward 650 calm nights together.",
    type: "build",
    linkedHabitId: "reading",
    individualGoalDays: 30,
    sharedGoalDays: 650,
    communityBaseDays: 484,
    participantsCount: 29,
  },
];

interface PeerSeed {
  id: string;
  nameAr: string;
  nameEn: string;
  cityAr: string;
  cityEn: string;
  totalDays: number;
  smokingDays: number;
  exerciseDays: number;
}

const COMMUNITY_PEERS: PeerSeed[] = [
  {
    id: "p-1",
    nameAr: "سارة المنصور",
    nameEn: "Sara Al-Mansour",
    cityAr: "الرياض",
    cityEn: "Riyadh",
    totalDays: 64,
    smokingDays: 24,
    exerciseDays: 21,
  },
  {
    id: "p-2",
    nameAr: "كريم الشريف",
    nameEn: "Karim El-Sherif",
    cityAr: "القاهرة",
    cityEn: "Cairo",
    totalDays: 51,
    smokingDays: 19,
    exerciseDays: 17,
  },
  {
    id: "p-3",
    nameAr: "نور الهدى",
    nameEn: "Nour El-Hoda",
    cityAr: "دبي",
    cityEn: "Dubai",
    totalDays: 39,
    smokingDays: 14,
    exerciseDays: 15,
  },
  {
    id: "p-4",
    nameAr: "طارق حداد",
    nameEn: "Tarek Haddad",
    cityAr: "عمّان",
    cityEn: "Amman",
    totalDays: 24,
    smokingDays: 8,
    exerciseDays: 10,
  },
  {
    id: "p-5",
    nameAr: "ليلى حسن",
    nameEn: "Laila Hassan",
    cityAr: "الإسكندرية",
    cityEn: "Alexandria",
    totalDays: 18,
    smokingDays: 4,
    exerciseDays: 9,
  },
];

export const CommunityChallenges: React.FC<CommunityChallengesProps> = ({
  lang,
  userName,
  habits,
  joinedChallengeIds,
  onToggleJoinChallenge,
}) => {
  const t = TRANSLATIONS[lang];
  const cm = t.dashboard.community;

  const [challengeFilter, setChallengeFilter] = useState<ChallengeFilter>("all");
  const [boardCategory, setBoardCategory] = useState<LeaderboardCategory>("total");

  const filteredChallenges = useMemo(() => {
    return COMMUNITY_CHALLENGES.filter((ch) => {
      const isJoined = joinedChallengeIds.includes(ch.id);
      if (challengeFilter === "joined") return isJoined;
      if (challengeFilter === "available") return !isJoined;
      return true;
    });
  }, [challengeFilter, joinedChallengeIds]);

  const userTotalStreak = useMemo(
    () => habits.reduce((sum, h) => sum + Math.max(0, h.streakDays), 0),
    [habits]
  );
  const userSmokingStreak =
    habits.find((h) => h.id === "smoking")?.streakDays ?? 0;
  const userExerciseStreak =
    habits.find((h) => h.id === "exercise")?.streakDays ?? 0;

  const leaderboard = useMemo(() => {
    const userScore =
      boardCategory === "total"
        ? userTotalStreak
        : boardCategory === "smoking"
        ? userSmokingStreak
        : userExerciseStreak;

    const entries = [
      ...COMMUNITY_PEERS.map((peer) => ({
        id: peer.id,
        name: lang === "ar" ? peer.nameAr : peer.nameEn,
        city: lang === "ar" ? peer.cityAr : peer.cityEn,
        score:
          boardCategory === "total"
            ? peer.totalDays
            : boardCategory === "smoking"
            ? peer.smokingDays
            : peer.exerciseDays,
        isCurrentUser: false,
      })),
      {
        id: "current-user",
        name: `${userName} (${cm.youTag})`,
        city: lang === "ar" ? "أنت" : "You",
        score: userScore,
        isCurrentUser: true,
      },
    ];

    entries.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.isCurrentUser ? -1 : 1;
    });

    return entries.map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));
  }, [
    boardCategory,
    userTotalStreak,
    userSmokingStreak,
    userExerciseStreak,
    userName,
    cm.youTag,
    lang,
  ]);

  const currentUserRank =
    leaderboard.find((item) => item.isCurrentUser)?.rank ?? leaderboard.length;

  return (
    <section aria-label={cm.sectionTitle} className="space-y-5">
      {/* Section Header + Challenge Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#14B8A6] shrink-0" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {cm.sectionTitle}
            </h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {cm.sectionSubtitle}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl self-start sm:self-auto">
          {(
            [
              { key: "all", label: cm.filterAll },
              { key: "joined", label: cm.filterJoined },
              { key: "available", label: cm.filterAvailable },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setChallengeFilter(tab.key)}
              className={`min-h-[34px] px-3.5 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                challengeFilter === tab.key
                  ? "bg-white dark:bg-[#182235] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Group Challenges (7 cols) + Leaderboard (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Group Challenges */}
        <div className="lg:col-span-7 space-y-4">
          {filteredChallenges.length === 0 ? (
            <div className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {cm.noChallengesFilter}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredChallenges.map((challenge) => {
                const isJoined = joinedChallengeIds.includes(challenge.id);
                const linkedHabit = habits.find(
                  (h) => h.id === challenge.linkedHabitId
                );
                const userContribution = isJoined
                  ? linkedHabit?.streakDays ?? 0
                  : 0;
                const totalSharedDays =
                  challenge.communityBaseDays + userContribution;
                const sharedPct = Math.min(
                  100,
                  Math.round((totalSharedDays / challenge.sharedGoalDays) * 100)
                );
                const totalMembers =
                  challenge.participantsCount + (isJoined ? 1 : 0);

                return (
                  <article
                    key={challenge.id}
                    className="bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      {/* Unboxed metadata line */}
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        <Flame
                          className={`w-3.5 h-3.5 shrink-0 ${
                            challenge.type === "quit"
                              ? "text-amber-500"
                              : "text-[#14B8A6]"
                          }`}
                        />
                        <span>
                          {challenge.type === "quit"
                            ? t.habits.quitTag
                            : t.habits.buildTag}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {totalMembers} {cm.participants}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {lang === "ar" ? challenge.titleAr : challenge.titleEn}
                      </h3>

                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {lang === "ar"
                          ? challenge.descriptionAr
                          : challenge.descriptionEn}
                      </p>
                    </div>

                    <div className="space-y-3 pt-1">
                      {/* Shared Goal Progress */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-medium text-slate-500 dark:text-slate-400">
                            {cm.sharedGoal}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {totalSharedDays} / {challenge.sharedGoalDays}{" "}
                            <span className="text-[#14B8A6]">({sharedPct}%)</span>
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#14B8A6] transition-all duration-500"
                            style={{ width: `${sharedPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Footer: Contribution & Join/Leave Button */}
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {isJoined
                            ? `${cm.yourContribution}: +${formatStreakDays(
                                userContribution,
                                lang
                              )}`
                            : `${t.dashboard.goalLabel}: ${formatStreakDays(
                                challenge.individualGoalDays,
                                lang
                              )}`}
                        </span>

                        <button
                          type="button"
                          onClick={() => onToggleJoinChallenge(challenge.id)}
                          className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isJoined
                              ? "border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-[#0F766E] dark:text-teal-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                              : "bg-[#1E293B] hover:bg-slate-800 dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white"
                          }`}
                        >
                          {isJoined && <Check className="w-3.5 h-3.5" />}
                          <span>{isJoined ? cm.joinedBtn : cm.joinBtn}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Community Top Streaks Leaderboard */}
        <aside className="lg:col-span-5 bg-white dark:bg-[#182235] rounded-2xl border border-slate-200/80 dark:border-[#2A374C] shadow-[0_4px_20px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {cm.leaderboardTitle}
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {cm.yourRankPrefix} #{currentUserRank}
              </p>
            </div>
          </div>

          {/* Leaderboard Category Switcher */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-full">
            {(
              [
                { key: "total", label: cm.boardTotal },
                { key: "smoking", label: cm.boardSmoking },
                { key: "exercise", label: cm.boardExercise },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setBoardCategory(tab.key)}
                className={`flex-1 min-h-[34px] px-2 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap truncate cursor-pointer ${
                  boardCategory === tab.key
                    ? "bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Ranked List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {leaderboard.map((entry) => {
              const rankColor =
                entry.rank === 1
                  ? "text-amber-500"
                  : entry.rank === 2
                  ? "text-slate-400"
                  : entry.rank === 3
                  ? "text-amber-700 dark:text-amber-600"
                  : "text-slate-500 dark:text-slate-400";

              return (
                <div
                  key={entry.id}
                  className={`py-3 px-2.5 -mx-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                    entry.isCurrentUser
                      ? "bg-teal-50/70 dark:bg-teal-950/25"
                      : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 text-center text-sm font-extrabold tabular-nums shrink-0 ${rankColor}`}
                    >
                      #{entry.rank}
                    </span>

                    <div className="min-w-0">
                      <div
                        className={`text-sm truncate ${
                          entry.isCurrentUser
                            ? "font-bold text-[#0F766E] dark:text-teal-300"
                            : "font-semibold text-slate-900 dark:text-white"
                        }`}
                      >
                        {entry.name}
                      </div>
                      {!entry.isCurrentUser && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {entry.city}
                        </div>
                      )}
                    </div>
                  </div>

                  <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap shrink-0">
                    {formatStreakDays(entry.score, lang)}
                  </span>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </section>
  );
};
