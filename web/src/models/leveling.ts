import { BadgeTier, Habit, LevelProgress } from "../types";

export const LEVEL_TIERS: BadgeTier[] = [
  {
    id: "starter",
    level: 1,
    minDays: 0,
    nameAr: "المبتدئ",
    nameEn: "Starter",
  },
  {
    id: "bronze",
    level: 2,
    minDays: 7,
    nameAr: "البرونزي",
    nameEn: "Bronze",
  },
  {
    id: "silver",
    level: 3,
    minDays: 21,
    nameAr: "الفضي",
    nameEn: "Silver",
  },
  {
    id: "gold",
    level: 4,
    minDays: 45,
    nameAr: "الذهبي",
    nameEn: "Gold",
  },
  {
    id: "platinum",
    level: 5,
    minDays: 90,
    nameAr: "البلاتيني",
    nameEn: "Platinum",
  },
  {
    id: "diamond",
    level: 6,
    minDays: 180,
    nameAr: "الماسي",
    nameEn: "Diamond",
  },
];

export function calculateLevelProgress(habits: Habit[]): LevelProgress {
  const totalStreakDays = habits.reduce(
    (sum, h) => sum + Math.max(0, h.streakDays),
    0
  );

  let currentIdx = 0;
  for (let i = 0; i < LEVEL_TIERS.length; i++) {
    if (totalStreakDays >= LEVEL_TIERS[i].minDays) {
      currentIdx = i;
    }
  }

  const currentTier = LEVEL_TIERS[currentIdx];
  const nextTier =
    currentIdx + 1 < LEVEL_TIERS.length ? LEVEL_TIERS[currentIdx + 1] : null;

  let progressPercent = 100;
  let daysToNext = 0;

  if (nextTier) {
    const span = Math.max(1, nextTier.minDays - currentTier.minDays);
    const covered = Math.max(0, totalStreakDays - currentTier.minDays);
    progressPercent = Math.min(100, Math.round((covered / span) * 100));
    daysToNext = Math.max(0, nextTier.minDays - totalStreakDays);
  }

  // Earnable milestone badges (Bronze -> Diamond)
  const badges = LEVEL_TIERS.filter((tier) => tier.id !== "starter").map(
    (tier) => ({
      ...tier,
      unlocked: totalStreakDays >= tier.minDays,
    })
  );

  return {
    totalStreakDays,
    currentTier,
    nextTier,
    progressPercent,
    daysToNext,
    badges,
  };
}
