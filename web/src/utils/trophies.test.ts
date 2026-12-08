import assert from "node:assert/strict";
import { test } from "node:test";

import type { Habit, HabitCheckIn } from "../types.ts";
import { evaluateTrophies, parseCheckInHour } from "./trophies.ts";

const checkIn = (overrides: Partial<HabitCheckIn>): HabitCheckIn =>
  ({
    id: "c1",
    outcome: "succeeded",
    mood: 8,
    craving: 2,
    timestamp: "اليوم · 12:00 م",
    ...overrides,
  }) as unknown as HabitCheckIn;

const habit = (overrides: Partial<Habit>): Habit =>
  ({
    id: "h1",
    nameAr: "قراءة",
    nameEn: "Reading",
    type: "build",
    category: "mind",
    streakDays: 0,
    checkIns: [],
    archived: false,
    ...overrides,
  }) as unknown as Habit;

test("a stored loggedHour wins over the timestamp text", () => {
  const hour = parseCheckInHour(
    checkIn({ loggedHour: 6, timestamp: "اليوم · 09:30 م" })
  );

  assert.equal(hour, 6);
});

test("Arabic meridiem is understood", () => {
  assert.equal(parseCheckInHour(checkIn({ timestamp: "اليوم · 08:30 م" })), 20);
  assert.equal(parseCheckInHour(checkIn({ timestamp: "اليوم · 12:15 ص" })), 0);
  assert.equal(parseCheckInHour(checkIn({ timestamp: "اليوم · 07:15 ص" })), 7);
});

test("Arabic-Indic digits are handled", () => {
  assert.equal(parseCheckInHour(checkIn({ timestamp: "اليوم · ٠٩:٠٠ ص" })), 9);
});

test("an unreadable timestamp yields null", () => {
  assert.equal(parseCheckInHour(checkIn({ timestamp: "اليوم" })), null);
});

test("an early check-in unlocks the early bird trophy", () => {
  const trophies = evaluateTrophies([
    habit({ checkIns: [checkIn({ loggedHour: 7 })] }),
  ]);

  const earlyBird = trophies.find((trophy) => trophy.id === "early_bird");
  assert.ok(earlyBird?.unlocked);
});

test("a late check-in leaves the early bird trophy locked", () => {
  const trophies = evaluateTrophies([
    habit({ checkIns: [checkIn({ loggedHour: 21 })] }),
  ]);

  const earlyBird = trophies.find((trophy) => trophy.id === "early_bird");
  assert.ok(!earlyBird?.unlocked);
});

test("streak trophies unlock at their thresholds", () => {
  const trophies = evaluateTrophies([habit({ streakDays: 7 })]);

  assert.ok(trophies.find((trophy) => trophy.id === "streak_7")?.unlocked);
  assert.ok(!trophies.find((trophy) => trophy.id === "streak_21")?.unlocked);
});

test("three overcame check-ins unlock the urge trophy", () => {
  const trophies = evaluateTrophies([
    habit({
      checkIns: [
        checkIn({ outcome: "overcame" }),
        checkIn({ outcome: "overcame" }),
        checkIn({ outcome: "overcame" }),
      ],
    }),
  ]);

  assert.ok(trophies.find((trophy) => trophy.id === "urge_conqueror")?.unlocked);
});

test("no habits leaves every trophy locked", () => {
  const trophies = evaluateTrophies([]);

  assert.equal(trophies.length, 6);
  assert.ok(trophies.every((trophy) => !trophy.unlocked));
});
