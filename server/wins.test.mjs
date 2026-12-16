import { test } from "node:test";
import assert from "node:assert/strict";
import { RANGES, winBars, winNear, winView } from "./wins.mjs";

const today = "2026-12-16", DAY = 86400000;
const key = (back) => new Date(Date.parse(today) - back * DAY).toISOString().slice(0, 10);
const days = Object.fromEntries(Array.from({ length: 320 }, (_, i) => [key(i), (i * 7) % 3]));
const sum = (from) => Object.entries(days).filter(([k]) => k >= from && k <= today).reduce((n, [, v]) => n + v, 0);

test("each range adds up to exactly the days it covers", () => {
  const spans = { week: key(6), month: key(29), "3m": key(90), "6m": key(181), year: "2026-01-01", all: "0000" };
  for (const r of RANGES) assert.equal(winView(days, today, r).total, sum(spans[r]), r);
});

test("bars are days, then weeks, then months", () => {
  assert.deepEqual(RANGES.map((r) => winBars(days, today, r).length), [7, 30, 13, 26, 12, 12]);
});

test("a clock change never loses or doubles a day", () => {
  const spring = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`2026-03-${String(5 + i).padStart(2, "0")}`, 1]));
  assert.deepEqual(winBars(spring, "2026-03-14", "week").map((b) => b.n), Array(7).fill(1));
});

test("all fits itself to a new person and an old one", () => {
  assert.equal(winBars({ [today]: 1 }, today, "all").length, 7);
  assert.equal(winBars({ [key(60)]: 1 }, today, "all").length, 9);
  assert.equal(winBars({ "2024-10-03": 1 }, today, "all").length, 27);
  assert.equal(winView({}, today, "all").total, 0);
});

test("touching a bar says what it is, and empty days are never called out", () => {
  const few = { [key(1)]: 2, [key(3)]: 1 };
  assert.equal(winView(few, today, "week").says, "wins since Dec 10");
  assert.equal(winView(few, today, "week", 5).says, "wins on Tuesday, Dec 15");
  assert.equal(winView(few, today, "week", 3).says, "win on Sunday, Dec 13");
  assert.equal(winNear(few, today, "week", 0), 3);          // the far left is empty, so the nearest win
  assert.equal(winView(few, today, "week", 0).n, 3);        // an empty bar shows the total, not a zero
  assert.ok(!/\b0\b/.test(winView(few, today, "week").read));
  assert.equal(winNear({}, today, "week", 100), null);
});
