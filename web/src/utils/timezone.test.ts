import assert from "node:assert/strict";
import { test } from "node:test";

import {
  formatTime,
  getCurrentHour,
  getTodayDateKey,
  getUserTimeZone,
  useTimeZone,
} from "./timezone.ts";

test("the app timezone is pinned to Africa/Cairo", () => {
  assert.equal(getUserTimeZone(), "Africa/Cairo");
  assert.equal(useTimeZone(), "Africa/Cairo");
});

test("the date key is an ISO calendar day", () => {
  assert.match(getTodayDateKey(), /^\d{4}-\d{2}-\d{2}$/);
});

test("the date key matches the Cairo calendar day, not the UTC one", () => {
  const cairo = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Africa/Cairo",
  }).format(new Date());

  assert.equal(getTodayDateKey(), cairo);
});

test("the current hour is a valid 24-hour value", () => {
  const hour = getCurrentHour();

  assert.ok(Number.isInteger(hour));
  assert.ok(hour >= 0 && hour <= 23);
});

test("times are formatted without throwing for both languages", () => {
  const date = new Date("2026-12-08T10:30:00Z");

  assert.ok(formatTime(date, "ar").length > 0);
  assert.ok(formatTime(date, "en").length > 0);
});
