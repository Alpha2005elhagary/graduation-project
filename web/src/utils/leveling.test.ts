import assert from "node:assert/strict";
import { test } from "node:test";

import type { Habit } from "../types.ts";
import { LEVEL_TIERS, calculateLevelProgress } from "./leveling.ts";

const habitsWithStreaks = (streaks: number[]): Habit[] =>
  streaks.map((streakDays) => ({ streakDays }) as unknown as Habit);

test("no habits is the starter tier with zero progress", () => {
  const result = calculateLevelProgress([]);

  assert.equal(result.totalStreakDays, 0);
  assert.equal(result.currentTier.id, "starter");
  assert.equal(result.nextTier?.id, "bronze");
  assert.equal(result.progressPercent, 0);
  assert.equal(result.daysToNext, 7);
});

test("streaks are summed across habits", () => {
  const result = calculateLevelProgress(habitsWithStreaks([3, 4]));

  assert.equal(result.totalStreakDays, 7);
  assert.equal(result.currentTier.id, "bronze");
  assert.equal(result.nextTier?.id, "silver");
});

test("negative streaks never reduce the total", () => {
  const result = calculateLevelProgress(habitsWithStreaks([5, -4]));

  assert.equal(result.totalStreakDays, 5);
});

test("partial progress toward the next tier is rounded", () => {
  const result = calculateLevelProgress(habitsWithStreaks([3]));

  assert.equal(result.currentTier.id, "starter");
  assert.equal(result.progressPercent, 43);
  assert.equal(result.daysToNext, 4);
});

test("diamond is the final tier", () => {
  const result = calculateLevelProgress(habitsWithStreaks([180]));

  assert.equal(result.currentTier.id, "diamond");
  assert.equal(result.nextTier, null);
  assert.equal(result.progressPercent, 100);
  assert.equal(result.daysToNext, 0);
});

test("badges exclude the starter tier and unlock by threshold", () => {
  const result = calculateLevelProgress(habitsWithStreaks([21]));

  assert.equal(result.badges.length, LEVEL_TIERS.length - 1);
  assert.ok(!result.badges.some((badge) => badge.id === "starter"));
  assert.ok(result.badges.find((badge) => badge.id === "bronze")?.unlocked);
  assert.ok(result.badges.find((badge) => badge.id === "silver")?.unlocked);
  assert.ok(!result.badges.find((badge) => badge.id === "gold")?.unlocked);
});
