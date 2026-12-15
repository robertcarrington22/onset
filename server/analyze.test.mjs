import { test } from "node:test";
import assert from "node:assert/strict";
import { alignWords, analyzeTurn, initialSound, syllables } from "./analyze.mjs";
import { updateProfile, profileSnapshot } from "./profile.mjs";

// Build word timings from a script: [text, duration, gapBefore]
function words(spec) {
  let t = 0.5;
  return spec.map(([text, dur = 0.25, gap = 0.1]) => {
    const start = t + gap;
    const end = start + dur;
    t = end;
    return { text, start, end };
  });
}

test("initial sounds and classes", () => {
  assert.deepEqual(initialSound("pretty"), { sound: "p", cls: "plosive" });
  assert.deepEqual(initialSound("Thursday"), { sound: "th", cls: "fricative" });
  assert.deepEqual(initialSound("city"), { sound: "s", cls: "fricative" });
  assert.deepEqual(initialSound("cat"), { sound: "k", cls: "plosive" });
  assert.deepEqual(initialSound("know"), { sound: "n", cls: "nasal" });
  assert.deepEqual(initialSound("apple"), { sound: "a", cls: "vowel" });
  assert.equal(syllables("pretty"), 2);
  assert.equal(syllables("Friday"), 2);
  assert.equal(syllables("the"), 1);
});

test("word repetition, sound repetition, interjection", () => {
  const w = words([["I"], ["I"], ["I"], ["had"], ["a"], ["p-p-pretty", 0.6], ["rough"], ["day."], ["um"], ["my"], ["b-"], ["boss"], ["wants"], ["the"], ["the"], ["deck"]]);
  const { events, summary } = analyzeTurn({ words: w });
  const types = events.map((e) => `${e.type}:${e.word}`);
  assert.ok(types.includes("word_repetition:i"), types.join(","));
  assert.ok(types.includes("sound_repetition:pretty"), types.join(","));
  assert.ok(types.includes("interjection:um"), types.join(","));
  assert.ok(types.includes("sound_repetition:boss"), types.join(","));
  assert.ok(types.includes("word_repetition:the"), types.join(","));
  const pretty = events.find((e) => e.word === "pretty");
  assert.equal(pretty.cls, "plosive");
  assert.equal(pretty.times, 2); // two stuttered onsets before the word
  assert.equal(summary.words, 16);
});

test("probable block from mid-phrase silence, not after a sentence end", () => {
  const w = words([["so"], ["I"], ["called", 0.3, 2.2], ["them."], ["then", 0.25, 1.2], ["nothing."]]);
  const { events } = analyzeTurn({ words: w });
  const blocks = events.filter((e) => e.type === "block");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].word, "called");
  assert.equal(blocks[0].position, "mid");
  assert.ok(blocks[0].confidence >= 0.8);
});

test("prolongation from an over-held word", () => {
  const w = words([["my"], ["name"], ["is"], ["sssam", 1.6], ["and"], ["I"], ["live"], ["in"], ["mmmemphis", 1.9]]);
  const { events } = analyzeTurn({ words: w });
  const pro = events.filter((e) => e.type === "prolongation").map((e) => e.word);
  assert.deepEqual(pro, ["sssam", "mmmemphis"]);
  assert.equal(events.find((e) => e.word === "sssam").cls, "fricative");
});

test("clean speech produces no events", () => {
  const w = words([["it"], ["was"], ["a"], ["good"], ["day"], ["and"], ["I"], ["went"], ["home"]]);
  const { events, summary } = analyzeTurn({ words: w });
  assert.equal(events.length, 0);
  assert.equal(summary.eventsPer100Words, 0);
  assert.ok(summary.wordsPerMinute > 100);
});

test("profile ranks hotspots by rate and tracks a trend", () => {
  let profile = { version: 1, turns: 0, updatedAt: null, bySound: {}, byClass: {}, byType: {}, byPosition: { "phrase-initial": { exposures: 0, events: 0 }, mid: { exposures: 0, events: 0 } }, emaEventsPer100: null, recent: [] };
  const rough = words([["p-p-please"], ["pass"], ["the"], ["p-p-pepper"], ["and"], ["the"], ["b-b-butter"], ["thanks"]]);
  for (let i = 0; i < 6; i++) profile = updateProfile(profile, analyzeTurn({ words: rough }));
  const snap1 = profileSnapshot(profile);
  assert.equal(snap1.hotClasses[0].key, "plosive");
  // Ranked by rate: every /b/ word carried an event, two of three /p/ words did.
  assert.deepEqual(snap1.hotSounds.slice(0, 2).map((h) => h.key).sort(), ["b", "p"]);
  assert.ok(snap1.hotSounds[0].rate >= snap1.hotSounds[1].rate);

  const clean = words([["please"], ["pass"], ["the"], ["pepper"], ["and"], ["the"], ["butter"], ["thanks"]]);
  for (let i = 0; i < 8; i++) profile = updateProfile(profile, analyzeTurn({ words: clean }));
  const snap2 = profileSnapshot(profile);
  assert.equal(snap2.trend, "improving");
  assert.ok(snap2.hotSounds[0].rate < snap1.hotSounds[0].rate);
});

// Clips from the Worker: Whisper squeezed these turns by up to 6 seconds.
const stretch = (start, end, nuclei) => ({ start, end, contour: { nuclei } });
const sound = (phrases) => ({ quality: { ok: true }, phrases });
const said = (rows) => rows.map(([text, start, end]) => ({ text, start, end }));

test("words go back onto the speech that was measured, across a long block", () => {
  const words = said([["I", 0, 0.5], ["would", 0.5, 0.6], ["like", 0.6, 0.8], ["to", 0.8, 1], ["order", 1, 1.3], ["a", 1.3, 1.6], ["coffee", 9.8, 10.9], ["please.", 11.8, 11.9]]);
  const out = alignWords(words, sound([stretch(0.6, 2.6, 5), stretch(15.9, 18.4, 3)]));
  assert.equal(out[5].text, "a");
  assert.ok(out[5].end <= 2.6);
  assert.equal(out[6].start, 15.9);
  assert.ok(out[7].end <= 18.4);
});

test("syllable counts place words Whisper timed badly", () => {
  const words = said([["I,", 0, 0.7], ["I,", 0.8, 2.1], ["I", 2.5, 3.5], ["had", 3.5, 4.8], ["a", 4.8, 4.9], ["long", 4.9, 5.5], ["day.", 5.5, 6]]);
  const out = alignWords(words, sound([stretch(0.6, 1.3, 1), stretch(2.8, 3.4, 1), stretch(4.9, 5.5, 1), stretch(7, 8.4, 4)]));
  assert.deepEqual(out.map((w) => w.start > 6.9), [false, false, false, true, true, true, true]);
  assert.equal(out[2].start, 4.9);
  assert.equal(out[1].end, 3.4);
});

test("the start of a repeat that Whisper dropped stays empty, and every word survives in order", () => {
  const words = said([["boss", 0.2, 0.6], ["said", 0.6, 0.9], ["no.", 0.9, 1.2]]);
  const out = alignWords(words, sound([stretch(0.5, 0.65, 1), stretch(1, 1.15, 1), stretch(1.5, 2.3, 3)]));
  assert.deepEqual(out.map((w) => w.text), ["boss", "said", "no."]);
  assert.ok(out.every((w, i) => w.end > w.start && (i === 0 || w.start >= out[i - 1].end)));
  assert.equal(out[0].start, 1.5);
});

test("timing that is already close is left alone", () => {
  const words = said([["good", 0.43, 0.7], ["morning", 0.7, 1.1]]);
  assert.deepEqual(alignWords(words, sound([stretch(0.52, 1.4, 3)])), words);
});

test("with no usable sound the words keep Whisper's times", () => {
  const words = said([["hello", 0, 0.5]]);
  assert.equal(alignWords(words, null), words);
  assert.equal(alignWords(words, { quality: { ok: false }, phrases: [stretch(1, 2, 2)] }), words);
  assert.equal(alignWords(words, sound([])), words);
});

test("a phrase said again is a repetition, marked where it went on", () => {
  const w = (text, start) => ({ text, start, end: start + 0.2 });
  const out = analyzeTurn({ words: [w("I", 0), w("want", 0.3), w("I", 0.6), w("want", 0.9), w("to", 1.2), w("go.", 1.5)] });
  const e = out.events.find((x) => x.type === "word_repetition");
  assert.ok(e);
  assert.equal(e.phrase, "I want");
  assert.equal(e.index, 2);
  assert.equal(e.times, 2);
});
