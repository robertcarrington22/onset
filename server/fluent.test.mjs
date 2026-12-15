// Fluent speech must not be told it stuttered. These are the saved measurements
// of 80 fluent lines in four synthetic voices, put through the same steps the
// app uses. Loosening a threshold in targets.mjs has to get past this first.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { alignWords, analyzeTurn } from "./analyze.mjs";
import { withSound } from "./targets.mjs";

const saved = JSON.parse(fs.readFileSync(new URL("../eval/corpus-words.json", import.meta.url), "utf8"));
const turns = (name) => saved[name].map((l) => withSound(analyzeTurn({ text: l.text, words: alignWords(l.words, l.acoustic), recordingStart: 0 }), l.acoustic, {}));
const linesWith = (list, type) => list.filter((a) => [...a.events, ...a.targets.errors].some((e) => e.type === type)).length;

test("fluent lines are never given a stutter", () => {
  const fluent = turns("fluent");
  assert.equal(fluent.length, 80);
  for (const type of ["block", "prolongation", "sound_repetition", "word_repetition"]) assert.equal(linesWith(fluent, type), 0, type);
});

test("fluent lines are rarely given a target to work on", () => {
  const fluent = turns("fluent");
  const most = { hard_onset: 12, loudness_spike: 3, cut_off: 2, trail_off: 1, pressed_contact: 1, rushed: 0, voicing_break: 0 };
  for (const [type, n] of Object.entries(most)) assert.ok(linesWith(fluent, type) <= n, `${type} on ${linesWith(fluent, type)} lines, at most ${n}`);
});

test("lines edited to repeat a sound or word are still caught", () => {
  const caught = turns("repeat").filter((a) => a.events.some((e) => /_repetition$/.test(e.type))).length;
  assert.ok(caught >= 62, `${caught} of 80`);
});
