import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanLinesRequest, keepGood, lineProblem, linesUserMessage } from "./lines.mjs";
import { practicePlan } from "./advice.mjs";
import { emptyProfile, soundRecord, updateProfile, profileSnapshot } from "./profile.mjs";
import { analyzeTurn } from "./analyze.mjs";

test("a line must open on a chosen sound, by the analysis's own spelling rules", () => {
  assert.equal(lineProblem("Phone me after five.", ["f"], 2), "");
  assert.equal(lineProblem("City traffic is slow on Sundays.", ["s"], 2), "");
  assert.equal(lineProblem("Think it over first.", ["t"], 2), "opener");
  assert.equal(lineProblem("Know anyone nearby?", ["n"], 1), "");
  assert.equal(lineProblem("Know nothing.", ["n"], 1), "");
});

test("lines must fit the length and carry enough of the sounds", () => {
  assert.equal(lineProblem("Coffee", ["k"], 0), "");
  assert.equal(lineProblem("Coffee please", ["k"], 0), "length");
  assert.equal(lineProblem("Please hand me that blue folder.", ["p"], 2), "thin");
  assert.equal(lineProblem("Please put the paper by the printer.", ["p"], 2), "");
});

test("lines about stuttering or breaking the copy rules are dropped", () => {
  assert.equal(lineProblem("So I stutter sometimes, so what?", ["s"], 2), "copy");
  assert.equal(lineProblem("Sit down and slow down, Sam.", ["s"], 2), "copy");
  assert.equal(lineProblem("Just the chowder.", ["j", "ch"], 1), "copy");
});

test("keepGood tidies, dedupes, and skips anything in avoid", () => {
  const out = keepGood(['1. "Pass the pepper, please."', "Pass the pepper, please.", "Bring the bags by noon.", "Totally fine here."], {
    sounds: ["p", "b"],
    length: 2,
    avoid: ["Bring the bags by noon."],
  });
  assert.deepEqual(out, ["Pass the pepper, please."]);
});

test("requests are cut to what's allowed", () => {
  assert.equal(cleanLinesRequest({ sounds: ["q"], length: 2 }), null);
  assert.equal(cleanLinesRequest({ sounds: ["p"], length: 9 }), null);
  const r = cleanLinesRequest({ sounds: ["p", "p", "sh", "zz"], length: 4, count: 99, avoid: ["x".repeat(900)] });
  assert.deepEqual(r.sounds, ["p", "sh"]);
  assert.equal(r.count, 16);
  assert.equal(r.avoid[0].length, 400);
  assert.match(linesUserMessage(r), /sh: sh/);
});

test("the record keeps lifetime counts that never fade", () => {
  let p = emptyProfile();
  const words = [
    { text: "pass", start: 0, end: 0.3 },
    { text: "the", start: 0.35, end: 0.45 },
    { text: "pepper", start: 0.5, end: 0.9 },
  ];
  for (let i = 0; i < 30; i++) p = updateProfile(p, analyzeTurn({ words }));
  const pRow = soundRecord(p).find((r) => r.key === "p");
  assert.equal(pRow.words, 60);
  assert.ok(pRow.now !== null);
});

test("a plan puts marked sounds first and picks a technique from the evidence", () => {
  const snap = {
    turns: 20,
    hotSounds: [{ key: "b", rate: 0.3, exposures: 10, events: 3 }],
    hotClasses: [],
    byPosition: [{ key: "mid", rate: 0.1 }],
    byType: { sound_repetition: 3 },
    targets: [],
    hardOnsetSounds: [],
  };
  const plan = practicePlan(snap, ["s"]);
  assert.deepEqual(plan.sounds, ["s", "b"]);
  assert.equal(plan.technique, "stretched syllable");
  assert.match(plan.why, /You marked s/);
  assert.equal(practicePlan({ ...snap, targets: [{ key: "hard_onset", rate: 0.4 }] }, []).technique, "gentle onset");
  assert.equal(practicePlan({ ...snap, turns: 3 }, []), null);
  assert.equal(practicePlan(profileSnapshot(emptyProfile()), []), null);
});
