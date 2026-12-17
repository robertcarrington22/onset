import { test } from "node:test";
import assert from "node:assert/strict";
import { headline, lineToUse, shapeOf, takeOf } from "../mobile/src/takes.ts";

const words = [{ text: "Pick", start: 1, end: 1.4 }, { text: "a", start: 1.5, end: 1.6 }, { text: "table", start: 2.8, end: 3.2 }];
const info = words.map((w, index) => ({ index, raw: w.text }));
const line = (analysis, more = {}) => ({ line: "Pick a table", text: "Pick a table", swaps: [], seconds: 4, words, again: false, analysis: analysis && { events: [], wordInfo: info, ...analysis }, ...more });
const starts = (gentle, checked) => ({ targets: { errors: [], onsets: { gentle, hard: checked - gentle, between: 0, checked } } });
const stuck = { events: [{ type: "block", index: 2, word: "table", confidence: 0.9, gap: 1.2 }] };

test("stuck, and where, with the silence before it lit too", () => {
  const t = takeOf(line(stuck));
  assert.equal(t.note, "Stuck on “table”, then finished it");
  assert.ok(Math.abs(t.from - 0.4) < 0.01 && Math.abs(t.to - 0.825) < 0.01, JSON.stringify(t));
});

test("an unsure block is never named", () => {
  assert.equal(takeOf(line({ events: [{ ...stuck.events[0], confidence: 0.5 }] })).note, "");
});

test("a changed word isn't called finished", () => {
  assert.match(takeOf(line(stuck, { swaps: [{ planned: "table", said: "desk" }] })).note, /kept going/);
});

test("the headline uses real numbers, and falls back to what's certain", () => {
  assert.equal(headline([line(starts(1, 1)), line(starts(1, 1)), line(starts(1, 1)), line(starts(0, 1))]), "You eased into three of four starts");
  assert.equal(headline([line(starts(0, 1)), line(starts(0, 1))]), "You said all two out loud".replace("all two", "both"));
  assert.equal(headline([line(stuck), line(starts(1, 1))]), "You stayed with “table”");
  assert.equal(headline([line(null), line(null), line(null)]), "You said all three out loud");
  assert.equal(headline([]), "It still counts");
  assert.equal(headline([line(stuck)], "Pick"), "You went back for “Pick”");
});

test("the drawing follows loudness and survives a click", () => {
  const x = new Float32Array(16000).map((_, i) => (i > 8000 ? 0.2 : 0.1) * Math.sin(i / 5));
  x[200] = 1;
  const s = shapeOf(x);
  assert.equal(s.length, 174);
  assert.ok(Math.abs(s[40] / s[150] - 0.5) < 0.06, `${s[40]} ${s[150]}`);
});

test("the line to use is short, and never a single word", () => {
  assert.equal(lineToUse([{ line: "Coffee" }, { line: "For here, thanks" }, { line: "Could I have that with no onions" }]), "For here, thanks");
  assert.equal(lineToUse([{ line: null }, { line: "Coffee" }]), "");
});
